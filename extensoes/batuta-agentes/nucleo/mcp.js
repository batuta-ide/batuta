'use strict';
const { eventos } = require('./sse');

/** Cliente MCP: programas locais (stdio) e enderecos http. */
class ServidorMcp {
	constructor(nome, cfg, raiz, maquina) { Object.assign(this, { nome, cfg, raiz, maquina, id: 0, espera: new Map(), ferramentas: [], estado: 'parado', erro: '' }); }

	async liga() {
		this.estado = 'ligando';
		try {
			if (!this.cfg.url) {
				if (!this.maquina?.processoMcp) { throw new Error('esta versão não roda programas locais'); }
				this.p = this.maquina.processoMcp(this.raiz, this.cfg, { aoLer: m => this.chegou(m), aoFim: x => this.caiu(x) });
			}
			await this.pede('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'batuta', version: '1.0.0' } }, /mcp-remote/.test(String(this.cfg.args)) ? 300000 : 60000);
			await this.avisa('notifications/initialized');
			let cursor;
			this.ferramentas = [];
			do {
				const r = await this.pede('tools/list', cursor ? { cursor } : {}, 30000);
				this.ferramentas.push(...(r.tools ?? []));
				cursor = r.nextCursor;
			} while (cursor && this.ferramentas.length < 500);
			this.estado = 'ligado';
		} catch (e) { this.caiu(e.message); this.p?.para(); }
		return this;
	}
	caiu(motivo) {
		if (this.estado !== 'parado') { this.estado = 'erro'; this.erro = motivo; }
		for (const { nao } of this.espera.values()) { nao(new Error(`${this.nome}: ${motivo}`)); }
		this.espera.clear();
	}
	chegou(m) {
		if (m.id !== undefined && m.method) { // o servidor pergunta: so respondemos ping
			this.manda({ jsonrpc: '2.0', id: m.id, ...(m.method === 'ping' ? { result: {} } : { error: { code: -32601, message: 'not supported' } }) });
			return;
		}
		const e = this.espera.get(m.id);
		if (!e) { return; }
		this.espera.delete(m.id);
		if (m.error) { e.nao(new Error(`${this.nome}: ${m.error.message}`)); } else { e.ok(m.result ?? {}); }
	}
	async manda(m, sinal) {
		if (!this.cfg.url) { this.p.envia(m); return; }
		const r = await fetch(this.cfg.url, { method: 'POST', signal: sinal, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18', ...(this.sessao ? { 'mcp-session-id': this.sessao } : {}), ...(this.cfg.headers ?? {}) }, body: JSON.stringify(m) });
		this.sessao = r.headers.get('mcp-session-id') ?? this.sessao;
		if (r.status === 401) { this.pedeEntrar = true; throw new Error('pede login'); }
		if (!r.ok) { throw new Error(`o servidor respondeu ${r.status}`); }
		if ((r.headers.get('content-type') ?? '').includes('event-stream')) { for await (const e of eventos(r.body)) { this.chegou(JSON.parse(e.dados)); if (!this.espera.has(m.id)) { break; } } }
		else { const t = await r.text(); if (t) { const j = JSON.parse(t); (Array.isArray(j) ? j : [j]).forEach(x => this.chegou(x)); } }
	}
	avisa(method, params = {}) { return this.manda({ jsonrpc: '2.0', method, params }); }
	pede(method, params, limite = 120000, sinal) {
		const id = ++this.id;
		return new Promise((ok, nao) => {
			const fim = f => v => { clearTimeout(t); sinal?.removeEventListener('abort', para); f(v); };
			const o = fim(ok), n = fim(nao);
			const t = setTimeout(() => { this.espera.delete(id); n(new Error(`${this.nome}: passou do tempo`)); }, limite);
			const para = () => { this.espera.delete(id); n(new Error('parado')); };
			sinal?.addEventListener('abort', para, { once: true });
			this.espera.set(id, { ok: o, nao: n });
			this.manda({ jsonrpc: '2.0', id, method, params }, sinal).catch(e => { this.espera.delete(id); n(new Error(`${this.nome}: ${e.message}`)); });
		});
	}
	para() { this.estado = 'parado'; this.p?.para(); }

	/** As ferramentas do servidor, no formato das nossas. */
	comoFerramentas() {
		const limpa = x => x.replace(/[^a-zA-Z0-9_-]/g, '_');
		return this.ferramentas.map(f => ({
			name: `mcp_${limpa(this.nome)}_${limpa(f.name)}`.slice(0, 64), rotulo: `${this.nome}: ${f.title ?? f.name}`, mcp: true,
			description: `[MCP server ${this.nome}] ${f.description ?? ''}`.slice(0, 4000), input_schema: f.inputSchema ?? { type: 'object', properties: {} },
			acao: () => ({ tipo: 'mcp', alvo: `${this.nome}/${f.name}` }), resumo: e => JSON.stringify(e).slice(0, 200),
			faz: async (e, _h, ctx) => {
				const r = await this.pede('tools/call', { name: f.name, arguments: e }, 300000, ctx.sinal);
				const t = (r.content ?? []).map(c => c.type === 'text' ? c.text : c.type === 'resource' ? c.resource?.text ?? c.resource?.uri : `[${c.type}]`).join('\n').slice(0, 60000);
				if (r.isError) { throw new Error(t || 'a ferramenta falhou'); }
				return t;
			},
		}));
	}
}

/** Aceita o nosso formato e o "mcpServers" usado por outros editores. */
function leConfig(j) {
	const fonte = j?.servidores ?? j?.mcpServers ?? j?.servers ?? {};
	return Object.entries(fonte).filter(([, c]) => c && !c.desligado && !c.disabled).map(([nome, c]) => ({
		nome, cfg: c.url ? { url: String(c.url), headers: c.cabecalhos ?? c.headers } : { comando: String(c.comando ?? c.command ?? ''), args: (c.args ?? []).map(String), env: c.env ?? {} },
	})).filter(x => x.cfg.url || x.cfg.comando);
}
module.exports = { ServidorMcp, leConfig };
