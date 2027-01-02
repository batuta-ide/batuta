'use strict';
/**
 * Fala com os programas de IA que ja tem conta propria (Claude, Gemini, Grok, ChatGPT...) pelo Agent Client Protocol.
 * O programa faz o proprio login; a Batuta mostra a conversa, mede as permissoes e guarda o desfazer.
 */
const fs = require('fs');
const path = require('path');
const { baixa, abre, AGENTE } = require('./baixa');
const { limpaEnv, processoMcp, qual } = require('./maquina');

const REGISTRO = 'https://cdn.agentclientprotocol.com/registry/v1/latest/registry.json';
const PRECISA_ENTRAR = -32000;

/** Os mais conhecidos primeiro, com o nome da conta que a pessoa ja tem. */
const CONTAS = {
	'claude-acp': ['Claude', 'Conta Claude (Pro, Max, Team) ou do Console da Anthropic'], 'codex-acp': ['ChatGPT (Codex)', 'Conta do ChatGPT (Plus, Pro, Business) ou da OpenAI'],
	gemini: ['Gemini', 'Conta Google'], 'grok-build': ['Grok', 'Conta da xAI (SuperGrok, X Premium)'], 'github-copilot-cli': ['GitHub Copilot', 'Conta do GitHub com Copilot'],
	cursor: ['Cursor', 'Conta do Cursor'], 'kimi-code': ['Kimi', 'Conta da Moonshot'], 'qwen-code': ['Qwen Code', 'Conta do Qwen'], 'mistral-vibe': ['Mistral Vibe', 'Conta da Mistral'], opencode: ['OpenCode', 'Conta do OpenCode ou as chaves dele'],
};
const plataforma = () => `${{ darwin: 'darwin', linux: 'linux', win32: 'windows' }[process.platform]}-${process.arch === 'arm64' ? 'aarch64' : 'x86_64'}`;

async function registro(sinal) {
	const r = await fetch(REGISTRO, { headers: AGENTE, signal: sinal ?? AbortSignal.timeout(20000) });
	if (!r.ok) { throw new Error(`O registro de agentes respondeu ${r.status}.`); }
	const ordem = Object.keys(CONTAS), p = plataforma();
	return (await r.json()).agents.map(a => ({
		id: a.id, nome: CONTAS[a.id]?.[0] ?? a.name, conta: CONTAS[a.id]?.[1] ?? a.description ?? '', versao: a.version, site: a.website ?? a.repository ?? '', licenca: a.license ?? '', destaque: a.id in CONTAS,
		forma: a.distribution?.binary?.[p] ? { tipo: 'programa', ...a.distribution.binary[p] } : a.distribution?.npx ? { tipo: 'npx', ...a.distribution.npx } : a.distribution?.uvx ? { tipo: 'uvx', ...a.distribution.uvx } : null,
	})).filter(a => a.forma && /^[\w.-]+$/.test(a.id)).sort((a, b) => (ordem.indexOf(a.id) + 1 || 99) - (ordem.indexOf(b.id) + 1 || 99) || a.nome.localeCompare(b.nome));
}

/** Deixa o programa pronto e devolve como abrir: {comando, args, env}. */
async function instala(a, pasta, aoAndar, sinal) {
	const f = a.forma, env = f.env ?? {};
	if (f.tipo !== 'programa') {
		const p = qual(f.tipo);
		if (!p) { throw new Error(f.tipo === 'npx' ? `${a.nome} precisa do Node.js, que não achei neste computador. Instale em nodejs.org e tente de novo.` : `${a.nome} precisa do uv, que não achei neste computador. Instale em docs.astral.sh/uv e tente de novo.`); }
		return { comando: p, args: [...(f.tipo === 'npx' ? ['-y'] : []), f.package, ...(f.args ?? [])], env, versao: a.versao };
	}
	const raiz = path.join(pasta, a.id), destino = path.join(raiz, a.versao.replace(/[^\w.-]/g, '_')), nome = path.basename(new URL(f.archive).pathname);
	const partes = String(f.cmd).replace(/\\/g, '/').replace(/^\.\//, '');
	if (partes.split('/').includes('..') || path.isAbsolute(partes)) { throw new Error('O registro trouxe um caminho inválido.'); }
	const programa = path.join(destino, partes);
	if (!fs.existsSync(programa)) {
		const arq = path.join(raiz, nome);
		await baixa(f.archive, arq, { sha256: f.sha256, sinal, aoAndar });
		if (/\.(zip|tar\.gz|tgz|tar\.bz2|tar\.xz)$/i.test(nome)) { await abre(arq, `${destino}.novo`); }
		else { await fs.promises.mkdir(`${destino}.novo`, { recursive: true }); await fs.promises.rename(arq, path.join(`${destino}.novo`, partes)); }
		await fs.promises.rm(destino, { recursive: true, force: true }); await fs.promises.rename(`${destino}.novo`, destino); await fs.promises.rm(arq, { force: true });
		if (!fs.existsSync(programa)) { throw new Error(`O pacote de ${a.nome} veio sem o programa.`); }
		if (process.platform !== 'win32') { await fs.promises.chmod(programa, 0o755); }
		for (const n of await fs.promises.readdir(raiz)) { if (path.join(raiz, n) !== destino) { await fs.promises.rm(path.join(raiz, n), { recursive: true, force: true }).catch(() => { }); } }
	}
	return { comando: programa, args: f.args ?? [], env, versao: a.versao };
}

class ErroAcp extends Error { constructor(m, codigo) { super(m); this.codigo = codigo; } }

class Externo {
	/** h: {atualiza(sessao, update), permite(sessao, pedido), ler(caminho), escrever(caminho, texto), comando} */
	constructor(nome, programa, raiz, h, versao = '1') { Object.assign(this, { nome, programa, raiz, h, versao, id: 0, espera: new Map(), vivo: false }); }

	async liga() {
		// Na primeira vez o npx e o uvx ainda baixam a integracao: 30 segundos, o limite do Claude, nao bastam.
		this.p = processoMcp(this.raiz, { ...this.programa, env: { MCP_TIMEOUT: process.env.MCP_TIMEOUT || '120000', ...this.programa.env }, limpo: true }, { aoLer: m => this.chegou(m), aoFim: x => this.caiu(x) });
		this.vivo = true;
		const r = await this.pede('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: !!this.h.ler, writeTextFile: !!this.h.escrever }, terminal: false, auth: { terminal: true } }, clientInfo: { name: 'batuta', title: 'Batuta', version: this.versao } }, 240000);
		this.pode = r.agentCapabilities ?? {}; this.entradas = r.authMethods ?? [];
		return this;
	}
	caiu(motivo) {
		this.vivo = false;
		for (const { nao } of this.espera.values()) { nao(new ErroAcp(`${this.nome}: ${motivo}`)); }
		this.espera.clear(); this.aoCair?.(motivo);
	}
	async chegou(m) {
		if (m.method && m.id !== undefined) {
			let r;
			try { r = { result: await this.atende(m.method, m.params ?? {}) }; } catch (e) { r = { error: { code: e.codigo ?? -32603, message: String(e.message ?? e) } }; }
			if (this.vivo) { this.p.envia({ jsonrpc: '2.0', id: m.id, ...r }); }
			return;
		}
		if (m.method) { if (m.method === 'session/update') { try { this.h.atualiza?.(m.params.sessionId, m.params.update); } catch { /* uma novidade ruim nao derruba a conversa */ } } return; }
		const e = this.espera.get(m.id); if (!e) { return; }
		this.espera.delete(m.id);
		if (m.error) { const d = m.error.data; const x = typeof d === 'string' ? d : d?.details ?? d?.message ?? ''; e.nao(new ErroAcp(`${this.nome}: ${m.error.message}${x && x !== m.error.message ? ` (${String(x).slice(0, 400)})` : ''}`, m.error.code)); } else { e.ok(m.result ?? {}); }
	}
	async atende(metodo, p) {
		switch (metodo) {
			case 'session/request_permission': return this.h.permite(p.sessionId, p);
			case 'fs/read_text_file': {
				let t = await this.h.ler(this.dentro(p.path)); if (t === null) { throw new ErroAcp('Arquivo não encontrado', -32002); }
				if (p.line || p.limit) { const l = t.split('\n'), a = Math.max(1, p.line || 1) - 1; t = l.slice(a, p.limit ? a + p.limit : undefined).join('\n'); }
				return { content: t };
			}
			case 'fs/write_text_file': await this.h.escrever(this.dentro(p.path), p.content, p.sessionId); return {};
			default: throw new ErroAcp('Método não disponível', -32601);
		}
	}
	dentro(c) { const r = path.relative(this.raiz, path.resolve(this.raiz, c)); if (!r || r.startsWith('..') || path.isAbsolute(r)) { throw new ErroAcp('Fora do projeto: a Batuta só deixa mexer na pasta aberta.', -32602); } return r.split(path.sep).join('/'); }
	pede(method, params, limite) {
		if (!this.vivo) { return Promise.reject(new ErroAcp(`${this.nome} não está aberto.`)); }
		const id = ++this.id;
		return new Promise((ok, nao) => {
			const t = limite && setTimeout(() => { this.espera.delete(id); nao(new ErroAcp(`${this.nome} demorou demais para responder.`)); }, limite);
			this.espera.set(id, { ok: v => { clearTimeout(t); ok(v); }, nao: e => { clearTimeout(t); nao(e); } });
			this.p.envia({ jsonrpc: '2.0', id, method, params });
		});
	}
	/** Abre uma conversa, ou retoma a anterior quando o programa sabe retomar. */
	async sessao({ anterior, mcp = [] } = {}) {
		const mcpServers = mcp.filter(s => !s.cfg.url || this.pode.mcpCapabilities?.http).map(s => s.cfg.url ? { type: 'http', name: s.nome, url: s.cfg.url, headers: Object.entries(s.cfg.headers ?? {}).map(([name, value]) => ({ name, value: String(value) })) } : { name: s.nome, command: qual(s.cfg.comando) || s.cfg.comando, args: s.cfg.args ?? [], env: Object.entries(s.cfg.env ?? {}).map(([name, value]) => ({ name, value: String(value) })) });
		const base = { cwd: this.raiz, mcpServers };
		if (anterior && this.pode.loadSession) { try { return { ...await this.pede('session/load', { ...base, sessionId: anterior }, 120000), sessionId: anterior, retomada: true }; } catch (e) { if (e.codigo === PRECISA_ENTRAR) { throw e; } } }
		return this.pede('session/new', base, 240000);
	}
	entra(metodo) { return this.pede('authenticate', { methodId: metodo }, 600000); }
	manda(sessionId, prompt, sinal) {
		const para = () => { if (this.vivo) { this.p.envia({ jsonrpc: '2.0', method: 'session/cancel', params: { sessionId } }); } };
		sinal?.addEventListener('abort', para, { once: true });
		return this.pede('session/prompt', { sessionId, prompt }).finally(() => sinal?.removeEventListener('abort', para));
	}
	modo(sessionId, modeId) { return this.pede('session/set_mode', { sessionId, modeId }, 30000); }
	ajusta(sessionId, configId, value) { return this.pede('session/set_config_option', { sessionId, configId, value }, 30000); }
	para() { this.vivo = false; this.p?.para(); }
}

/** Junta as opcoes soltas e as agrupadas de um ajuste (modelo, esforco). */
const opcoesDe = o => (o?.options ?? []).flatMap(x => x.options ? x.options : [x]);

const { decide } = require('./politica');
/** O que o programa quer fazer, na nossa lingua, para passar pela mesma politica dos nossos agentes. */
function acaoDe(t, relativo) {
	const alvo = t.locations?.[0]?.path ? relativo(t.locations[0].path) : '', cru = t.rawInput ?? {};
	switch (t.kind) {
		case 'read': return { tipo: 'ler', alvo };
		case 'search': case 'think': return { tipo: 'ler', alvo: '' };
		case 'edit': case 'delete': case 'move': return { tipo: 'editar', alvo: alvo || '?' };
		case 'execute': return { tipo: 'comando', alvo: String(Array.isArray(cru.command) ? cru.command.join(' ') : cru.command ?? t.title ?? '') };
		case 'fetch': return { tipo: 'rede', alvo: String(cru.url ?? '') || 'https://desconhecido.invalid' };
		default: return { tipo: 'mcp', alvo: String(t.title ?? '') };
	}
}
const escolhaDe = (opcoes, sim, sempre) => (sempre && opcoes.find(o => o.kind === 'allow_always')) || opcoes.find(o => o.kind === (sim ? 'allow_once' : 'reject_once')) || opcoes.find(o => o.kind.startsWith(sim ? 'allow' : 'reject'));
module.exports = { existe: true, registro, instala, Externo, ErroAcp, PRECISA_ENTRAR, CONTAS, opcoesDe, acaoDe, escolhaDe, decide, plataforma, limpaEnv };
