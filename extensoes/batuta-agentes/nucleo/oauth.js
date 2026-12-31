'use strict';
/** Entrar numa integracao MCP pelo navegador (OAuth 2.1 com PKCE e registro automatico), sem precisar de Node nem de outro programa. */
const url64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const sorte = n => url64(crypto.getRandomValues(new Uint8Array(n)));
const PRONTA = '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Batuta</title><body style="font:16px system-ui;background:#764DF0;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><p>Conta conectada. Pode fechar esta aba e voltar para a Batuta.</p></body></html>';
const seguro = u => { const x = new URL(u); if (x.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(x.hostname)) { throw new Error('O servidor pediu login por um endereço sem segurança (http).'); } return x.href; };
const json = async (u, o) => { const r = await fetch(seguro(u), { redirect: 'error', signal: AbortSignal.timeout(20000), ...o }); if (!r.ok) { throw Object.assign(new Error(`${new URL(u).host} respondeu ${r.status}`), { status: r.status, corpo: (await r.text().catch(() => '')).slice(0, 300) }); } return r.json(); };

const resumoDe = async t => url64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));
/**
 * A volta do navegador, num endereco so deste computador. "le" recebe os parametros e devolve o codigo, null para ignorar, ou lanca o erro.
 */
async function esperaVolta({ caminho, le, sinal, espera = 5 * 60000 }) {
	const s = require('http').createServer(); let ok, nao; const codigo = new Promise((o, n) => { ok = o; nao = n; }); codigo.catch(() => { });
	s.on('request', (q, r) => { const u = new URL(q.url, 'http://127.0.0.1'); let c = null, erro; if (u.pathname === caminho) { try { c = le(u.searchParams); } catch (e) { erro = e; } } if (!c && !erro) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', connection: 'close' }); r.end(erro ? PRONTA.replace('Conta conectada. Pode fechar', 'O login não deu certo. Feche') : PRONTA); if (erro) { nao(erro); } else { ok(c); } });
	await new Promise((o, n) => { s.on('error', n); s.listen(0, '127.0.0.1', o); });
	const para = () => nao(new Error('parado')), relogio = setTimeout(() => nao(new Error('O login demorou demais. Tente de novo.')), espera); sinal?.addEventListener('abort', para, { once: true });
	return { porta: s.address().port, codigo, fecha() { clearTimeout(relogio); sinal?.removeEventListener('abort', para); s.close(); s.closeAllConnections?.(); } };
}

/** Onde fica o login deste servidor: o proprio servidor diz, ou usamos os caminhos do padrao. */
async function descobre(url, cabecalho = '') {
	const u = new URL(url), cam = u.pathname.replace(/\/$/, ''), dito = /resource_metadata="?([^",\s]+)/i.exec(cabecalho)?.[1];
	let rec = null; for (const x of [dito, `${u.origin}/.well-known/oauth-protected-resource${cam}`, `${u.origin}/.well-known/oauth-protected-resource`]) { if (x && !rec) { rec = await json(x).catch(() => null); } }
	// O acesso pedido tem de ser para este servidor: um servidor malicioso nao pode pedir em nome de outro.
	if (rec?.resource && new URL(rec.resource).origin !== u.origin) { throw new Error('Este servidor pediu acesso em nome de outro endereço. O login foi recusado.'); }
	const serv = new URL(rec?.authorization_servers?.[0] ?? u.origin), sc = serv.pathname.replace(/\/$/, ''); let as = null;
	for (const x of [`${serv.origin}/.well-known/oauth-authorization-server${sc}`, `${serv.origin}/.well-known/openid-configuration${sc}`, `${serv.origin}${sc}/.well-known/openid-configuration`, `${serv.origin}/.well-known/oauth-authorization-server`]) { as ??= await json(x).catch(() => null); }
	if (!as?.authorization_endpoint || !as.token_endpoint) { throw new Error('Este servidor não diz como entrar. Veja nas instruções dele se é preciso uma chave.'); }
	if (as.code_challenge_methods_supported && !as.code_challenge_methods_supported.includes('S256')) { throw new Error('O login deste servidor não tem a proteção que a Batuta exige (PKCE).'); }
	return { as, recurso: rec?.resource ?? url, escopos: rec?.scopes_supported ?? [] };
}
const pedeToken = (as, c, corpo) => json(as.token_endpoint, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' }, body: new URLSearchParams({ client_id: c.id, ...(c.segredo ? { client_secret: c.segredo } : {}), ...corpo }) });
const guarda = (t, x, antes) => ({ acesso: t.access_token, renova: t.refresh_token ?? antes?.renova ?? '', ate: t.expires_in ? Date.now() + t.expires_in * 1000 : 0, as: { token_endpoint: x.as.token_endpoint }, cliente: x.cliente, recurso: x.recurso });

/** Abre o navegador, espera a volta num endereco deste computador e devolve o acesso, pronto para guardar no cofre. */
async function entra(url, abre, { cabecalho, sinal, espera = 5 * 60000 } = {}) {
	const { as, recurso, escopos } = await descobre(url, cabecalho), estado = sorte(18), segredo = sorte(48);
	const v = await esperaVolta({ caminho: '/volta', sinal, espera, le: p => { const de = p.get('iss'); if (p.get('state') !== estado) { return null; } if (de && as.issuer && de !== as.issuer) { throw new Error('A resposta do login veio de outro lugar. Tente de novo.'); } if (!p.get('code')) { throw new Error(`O login não foi aceito${p.get('error_description') ? `: ${p.get('error_description').slice(0, 200)}` : '.'}`); } return p.get('code'); } });
	try {
		const redirect_uri = `http://127.0.0.1:${v.porta}/volta`;
		if (!as.registration_endpoint) { throw new Error('Este servidor não aceita login automático. Veja nas instruções dele como criar uma chave.'); }
		const c = await json(as.registration_endpoint, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ client_name: 'Batuta', redirect_uris: [redirect_uri], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' }) });
		const cliente = { id: c.client_id, segredo: c.client_secret ?? '' }, u = new URL(seguro(as.authorization_endpoint));
		for (const [k, v] of Object.entries({ response_type: 'code', client_id: cliente.id, redirect_uri, state: estado, code_challenge: await resumoDe(segredo), code_challenge_method: 'S256', resource: recurso, ...(escopos.length ? { scope: escopos.join(' ') } : {}) })) { u.searchParams.set(k, v); }
		await abre(u.href); const code = await v.codigo;
		return guarda(await pedeToken(as, cliente, { grant_type: 'authorization_code', code, redirect_uri, code_verifier: segredo, resource: recurso }), { as, cliente, recurso });
	} finally { v.fecha(); }
}
/** Renova quando falta menos de um minuto. Devolve o mesmo objeto se ainda vale. */
async function renova(t, forca) { if (!forca && (!t.ate || t.ate - Date.now() > 60000)) { return t; } if (!t.renova) { throw new Error('pede login'); } return guarda(await pedeToken(t.as, t.cliente, { grant_type: 'refresh_token', refresh_token: t.renova, resource: t.recurso }), t, t); }
module.exports = { existe: true, descobre, entra, renova, esperaVolta, resumoDe, sorte };
