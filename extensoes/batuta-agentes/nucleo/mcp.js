'use strict';
const { eventos } = require('./sse');

const VERSAO = require('../package.json').version;
/** A versao de 2026-07-28 tirou a sessao e o initialize. Falamos as duas. */
const NOVA = '2026-07-28', IO = 'io.modelcontextprotocol/';
const cabeca = v => /^[\x21-\x7e]([\x20-\x7e]*[\x21-\x7e])?$/.test(v) && !/^=\?base64\?/i.test(v) ? v : `=?base64?${btoa(String.fromCharCode(...new TextEncoder().encode(v)))}?=`;

/** Cliente MCP: programas locais (stdio) e enderecos http. */
class ServidorMcp {
	/** acesso(forca) devolve o token de quem entrou pelo navegador, ja renovado, ou ''. */
	constructor(nome, cfg, raiz, maquina, { acesso, aoMudar } = {}) { Object.assign(this, { nome, cfg, raiz, maquina, acesso, aoMudar, id: 0, espera: new Map(), ferramentas: [], pedidos: [], estado: 'parado', erro: '' }); }

	async liga() {
		this.estado = 'ligando'; this.erro = ''; this.pedeEntrar = false; this.sessao = undefined;
		try {
			if (!this.cfg.url) {
				if (!this.maquina?.processoMcp) { throw new Error(require('./maquina').existe ? 'esta pasta ainda não é de confiança. Confie nela para ligar programas deste computador' : 'a versão do navegador não roda programas locais'); }
				this.p = this.maquina.processoMcp(this.raiz, this.cfg, { aoLer: m => this.chegou(m), aoFim: x => this.caiu(x) });
			}
			// Na primeira vez o npx e o uvx ainda baixam o programa.
			let oi; this.moderno = '';
			try { oi = await this.pede('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'batuta', version: VERSAO } }, /mcp-remote/.test(String(this.cfg.args)) ? 300000 : /(npx|uvx|bunx|docker)(\.cmd|\.exe)?$/.test(this.cfg.comando ?? '') ? 240000 : 60000);
			await this.avisa('notifications/initialized'); }
			// Quem so fala a versao nova recusa o aperto de mao: nela cada pedido ja diz quem somos.
			catch (e) { if (this.pedeEntrar || this.estado !== 'ligando') { throw e; } this.moderno = NOVA; oi = await this.pede('server/discover', {}, 30000).catch(() => { throw e; }); const v = (oi.supportedVersions ?? []).filter(x => x >= NOVA).sort().at(-1); if (!v) { throw e; } if (!oi.supportedVersions.includes(NOVA)) { this.moderno = v; } }
			this.pode = oi.capabilities ?? {}; this.titulo = (oi.serverInfo ?? oi._meta?.[`${IO}serverInfo`])?.title ?? '';
			await this.relista();
			this.estado = 'ligado';
		} catch (e) { this.caiu(e.message); this.p?.para(); }
		return this;
	}
	async tudo(metodo, campo) {
		const o = []; let cursor;
		do { const r = await this.pede(metodo, cursor ? { cursor } : {}, 30000); o.push(...(r[campo] ?? [])); cursor = r.nextCursor; } while (cursor && o.length < 500);
		return o;
	}
	async relista() {
		// Alguns servidores nao declaram nada: nesse caso pergunta mesmo assim.
		this.ferramentas = this.pode.tools || !Object.keys(this.pode).length ? await this.tudo('tools/list', 'tools') : [];
		this.pedidos = this.pode.prompts ? await this.tudo('prompts/list', 'prompts').catch(() => []) : [];
	}
	/** Um pedido pronto do servidor, chamado com "/" na conversa. */
	async pedido(nome, resto) {
		const p = this.pedidos.find(x => x.name === nome), a = p?.arguments ?? [], partes = a.length > 1 ? resto.split(/\s+/) : [resto];
		const r = await this.pede('prompts/get', { name: nome, arguments: Object.fromEntries(a.map((x, i) => [x.name, (i === a.length - 1 ? partes.slice(i).join(' ') : partes[i]) ?? '']).filter(([, v]) => v)) }, 60000);
		return (r.messages ?? []).map(m => [m.content].flat().map(c => c.text ?? c.resource?.text ?? '').join('\n')).filter(Boolean).join('\n\n');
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
		if (m.method) {
			if (/^notifications\/(tools|prompts)\/list_changed$/.test(m.method) && this.estado === 'ligado') { clearTimeout(this.t); this.t = setTimeout(() => this.relista().then(() => this.aoMudar?.(), () => { }), 300); }
			return;
		}
		const e = this.espera.get(m.id);
		if (!e) { return; }
		this.espera.delete(m.id);
		if (m.error) { e.nao(new Error(`${this.nome}: ${m.error.message}`)); } else { e.ok(m.result ?? {}); }
	}
	async manda(m, sinal) {
		if (!this.cfg.url) { this.p.envia(m); return; }
		const vai = async token => fetch(this.cfg.url, { method: 'POST', signal: sinal, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': this.moderno || '2025-06-18', ...(this.moderno ? { 'mcp-method': m.method, ...(m.params?.name ? { 'mcp-name': cabeca(m.params.name) } : {}) } : {}), ...(this.sessao ? { 'mcp-session-id': this.sessao } : {}), ...(this.cfg.headers ?? {}), ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(m) });
		const token = await this.acesso?.().catch(() => '');
		let r = await vai(token);
		if (r.status === 401 && token) { const novo = await this.acesso(true).catch(() => ''); if (novo && novo !== token) { r = await vai(novo); } }
		this.sessao = r.headers.get('mcp-session-id') ?? this.sessao;
		if (r.status === 401) { this.pedeEntrar = true; this.desafio = r.headers.get('www-authenticate') ?? ''; throw new Error('pede login'); }
		if (r.status === 404 && this.sessao && m.method !== 'initialize') { this.caiu('a sessão venceu'); throw new Error('a sessão venceu'); }
		if (!r.ok) { const e = await r.json().then(j => j?.error?.message, () => ''); throw new Error(`o servidor respondeu ${r.status}${e ? `: ${String(e).slice(0, 300)}` : ''}`); }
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
			if (this.moderno) { params = { ...params, _meta: { [`${IO}protocolVersion`]: this.moderno, [`${IO}clientInfo`]: { name: 'batuta', version: VERSAO }, [`${IO}clientCapabilities`]: {} } }; }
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
				if (this.estado === 'erro') { await this.liga(); if (this.estado !== 'ligado') { throw new Error(`${this.nome} não voltou: ${this.erro}`); } }
				const r = await this.pede('tools/call', { name: f.name, arguments: e }, 300000, ctx.sinal);
				if (r.resultType === 'input_required') { throw new Error('esta ferramenta pede uma informação que a Batuta ainda não sabe perguntar'); }
				const t = (r.content ?? []).map(c => c.type === 'text' ? c.text : c.type === 'resource' ? c.resource?.text ?? c.resource?.uri : c.type === 'resource_link' ? c.uri : `[${c.type}]`).join('\n').slice(0, 60000);
				if (r.isError) { throw new Error(t || 'a ferramenta falhou'); }
				const imagens = (r.content ?? []).filter(c => c.type === 'image' && /^image\/(png|jpeg|gif|webp)$/.test(c.mimeType) && c.data?.length < 5e6).slice(0, 4).map(c => ({ formato: c.mimeType, dados: c.data }));
				return imagens.length ? { texto: t, imagens } : t || (r.structuredContent ? JSON.stringify(r.structuredContent).slice(0, 60000) : '');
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
/** Qual segredo do cofre um servidor pode receber. A conta do GitHub so vai para o GitHub, e a chave de um servidor nunca vai para outro. */
function chaveDoCofre(pedida, nome, cfg, nomes) {
	if (pedida === 'github') { return /^https:\/\/api\.githubcopilot\.com\//.test(cfg.url ?? '') ? 'batuta.github' : ''; }
	const dono = nomes.find(n => pedida.startsWith(`${n}.`)); return dono && dono !== nome && !pedida.startsWith(`${nome}.`) ? '' : `batuta.mcp.${pedida}`;
}
module.exports = { ServidorMcp, leConfig, chaveDoCofre };
