'use strict';
/**
 * Entrega as ferramentas da Batuta aos programas de conta (Claude, ChatGPT, Gemini, Grok...), que so conhecem as deles.
 * E um servidor MCP que so atende este computador, com uma senha por conversa. Quem decide o que pode continua sendo a politica da Batuta.
 */
const http = require('http');
const crypto = require('crypto');

/** O nome muda a cada abertura: um projeto que traga um servidor chamado "batuta" nao passa por ser este. */
const NOME = `batuta_${crypto.randomBytes(4).toString('hex')}`;
/** O que os programas de fora nao tem. Ler, editar e rodar comandos eles ja fazem, e passam pela nossa licenca. */
const LEVA = new Set(['editor', 'browser', 'computer', 'read_terminal', 'activity', 'automation', 'diagnostics', 'symbols', 'rename_symbol', 'aft', 'use_skill', 'remember', 'delegate', 'ask_user', 'processes']);
/** O nome da nossa ferramenta quando a chamada veio pela ponte. Cada programa escreve de um jeito. */
function nossa(t) {
	const m = t?._meta?.claudeCode?.toolName; if (m) { return new RegExp(`^mcp__${NOME}__(\\w+)$`).exec(m)?.[1] ?? ''; }
	const s = String(t?.title ?? '').trim(), n = new RegExp(`^(?:Tool: )?(?:mcp__)?${NOME}(?:__|: ?|[./])(\\w+)`).exec(s)?.[1] ?? new RegExp(`^(\\w+) \\(${NOME} MCP Server\\)`).exec(s)?.[1] ?? '';
	return LEVA.has(n) ? n : '';
}
const paraMcp = r => ({ isError: !!r.is_error, content: (Array.isArray(r.content) ? r.content : [{ type: 'text', text: String(r.content ?? '') }]).map(b => b.type === 'image' ? { type: 'image', data: b.source.data, mimeType: b.source.media_type } : { type: 'text', text: b.text ?? '' }) });

class Ponte {
	constructor(versao = '1') { this.versao = versao; this.salas = new Map(); }
	async liga() {
		if (this.porta) { return; }
		this.abrindo ??= new Promise((ok, nao) => { const s = this.s = http.createServer((q, r) => { this.atende(q, r).catch(() => { try { r.writeHead(500).end(); } catch { /* ja respondeu */ } }); }); s.requestTimeout = 0; s.timeout = 0; s.once('error', nao); s.listen(0, '127.0.0.1', () => { this.porta = s.address().port; s.unref(); ok(); }); });
		try { await this.abrindo; } catch (e) { this.abrindo = undefined; throw e; }
	}
	/** Uma sala por conversa. A senha continua a mesma enquanto a sala existir, porque o programa fica aberto entre um pedido e outro. */
	async sala(id) {
		await this.liga(); let s = this.salas.get(id); if (!s) { s = { senha: crypto.randomBytes(24).toString('base64url'), ferramentas: [], chama: undefined }; this.salas.set(id, s); }
		return s;
	}
	comoServidor(s) { return { nome: NOME, cfg: { url: `http://127.0.0.1:${this.porta}/mcp`, headers: { Authorization: `Bearer ${s.senha}` } } }; }
	quem(q) {
		const v = Buffer.from(String(q.headers.authorization ?? '').replace(/^Bearer /, ''));
		for (const s of this.salas.values()) { const c = Buffer.from(s.senha); if (v.length === c.length && crypto.timingSafeEqual(v, c)) { return s; } } return undefined;
	}
	async atende(q, r) {
		// Pagina da web nao fala com a ponte: ela sempre manda "origin", e o nome do servidor precisa ser este computador.
		if (q.headers.origin || !/^127\.0\.0\.1(:\d+)?$/.test(q.headers.host ?? '')) { r.writeHead(403).end(); return; }
		const s = this.quem(q); if (!s) { r.writeHead(401).end(); return; }
		if (q.method === 'DELETE') { r.writeHead(200).end(); return; } if (q.method !== 'POST') { r.writeHead(405, { allow: 'POST' }).end(); return; }
		const p = []; let n = 0; for await (const x of q) { n += x.length; if (n > 2e6) { r.writeHead(413).end(); return; } p.push(x); }
		let m; try { m = JSON.parse(Buffer.concat(p).toString('utf8')); } catch { r.writeHead(400, { 'content-type': 'application/json' }).end('{"jsonrpc":"2.0","id":null,"error":{"code":-32700,"message":"Parse error"}}'); return; }
		const l = (Array.isArray(m) ? m : [m]).filter(x => x?.method && x.id !== undefined); if (!l.length) { r.writeHead(202).end(); return; }
		// A chamada pode esperar a pessoa por minutos: a resposta abre na hora e um sinal de vida segue a cada 15 segundos.
		const corre = l.some(x => x.method === 'tools/call') && /text\/event-stream/.test(q.headers.accept ?? ''); let vida;
		if (corre) { r.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }); r.write(': ok\n\n'); vida = setInterval(() => r.write(': espera\n\n'), 15000); }
		const corta = new AbortController(); r.on('close', () => { clearInterval(vida); corta.abort(); });
		const o = []; for (const x of l) { let y; try { y = { result: await this.responde(s, x, corta.signal) }; } catch (e) { y = { error: { code: e.codigo ?? -32603, message: String(e.message ?? e) } }; } o.push({ jsonrpc: '2.0', id: x.id, ...y }); }
		if (r.destroyed) { return; } if (corre) { for (const x of o) { r.write(`event: message\ndata: ${JSON.stringify(x)}\n\n`); } r.end(); } else { r.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(Array.isArray(m) ? o : o[0])); }
	}
	async responde(s, m, sinal) {
		switch (m.method) {
			case 'initialize': return { protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: NOME, title: 'Batuta', version: this.versao }, instructions: 'Tools of the editor the user is looking at. Use them to act on the editor, the browser, the computer and the terminal of the user.' };
			case 'ping': return {};
			case 'tools/list': return { tools: s.ferramentas.map(f => ({ name: f.name, title: f.rotulo, description: f.description, inputSchema: f.input_schema, annotations: { readOnlyHint: !!f.leitura } })) };
			case 'tools/call': { if (!s.chama) { return { isError: true, content: [{ type: 'text', text: 'No request is running in Batuta now.' }] }; } return paraMcp(await s.chama(String(m.params?.name ?? ''), m.params?.arguments ?? {}, sinal)); }
			default: throw Object.assign(new Error('Method not found'), { codigo: -32601 });
		}
	}
	solta(id) { this.salas.delete(id); }
	fecha() { this.salas.clear(); this.s?.closeAllConnections?.(); this.s?.close(); this.porta = this.abrindo = undefined; }
}
module.exports = { Ponte, LEVA, nossa, NOME };
