'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');

const url64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const PRONTA = '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Batuta</title><body style="font:16px system-ui;background:#101435;color:#fff;display:grid;place-items:center;height:100vh;margin:0"><p>Conta conectada. Pode fechar esta aba e voltar para a Batuta.</p></body></html>';

/** Entra no OpenRouter pela conta da pessoa (OAuth com PKCE) e devolve a chave que ele cria. So no computador: precisa de um endereco local para a volta. */
async function entraOpenRouter(sinal) {
	if (!maquina.existe) { throw new Error('Na web, cole a chave do OpenRouter. Entrar com a conta funciona no aplicativo do computador.'); }
	const segredo = url64(crypto.getRandomValues(new Uint8Array(48))), estado = url64(crypto.getRandomValues(new Uint8Array(18)));
	const resumo = url64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(segredo)));
	const s = require('http').createServer(); let ok, nao;
	const volta = new Promise((o, n) => { ok = o; nao = n; });
	s.on('request', (q, r) => {
		const u = new URL(q.url, 'http://localhost');
		if (u.pathname !== `/${estado}`) { r.writeHead(404); r.end(); return; }
		r.writeHead(200, { 'content-type': 'text/html; charset=utf-8', connection: 'close' }); r.end(PRONTA);
		const c = u.searchParams.get('code'); if (c) { ok(c); } else { nao(new Error('O OpenRouter não devolveu o acesso.')); }
	});
	await new Promise((o, n) => { s.on('error', n); s.listen(0, '127.0.0.1', o); });
	const relogio = setTimeout(() => nao(new Error('O login demorou demais. Tente de novo.')), 5 * 60000), para = () => nao(new Error('parado')); sinal?.addEventListener('abort', para, { once: true });
	try {
		const u = new URL('https://openrouter.ai/auth');
		u.searchParams.set('callback_url', `http://localhost:${s.address().port}/${estado}`); u.searchParams.set('code_challenge', resumo); u.searchParams.set('code_challenge_method', 'S256');
		await vscode.env.openExternal(vscode.Uri.parse(u.toString(), true));
		const code = await volta;
		const r = await fetch('https://openrouter.ai/api/v1/auth/keys', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, code_verifier: segredo, code_challenge_method: 'S256' }), signal: AbortSignal.timeout(20000) });
		const j = await r.json().catch(() => ({})); if (!j.key) { throw new Error(`O OpenRouter não devolveu a chave (${r.status}).`); }
		return j.key;
	} finally { clearTimeout(relogio); sinal?.removeEventListener('abort', para); s.close(); s.closeAllConnections?.(); }
}
module.exports = { entraOpenRouter };
