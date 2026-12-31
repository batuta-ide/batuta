'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const { esperaVolta, resumoDe, sorte } = require('./nucleo/oauth');

/** Entra no OpenRouter pela conta da pessoa (OAuth com PKCE) e devolve a chave que ele cria. So no computador: precisa de um endereco local para a volta. */
async function entraOpenRouter(sinal) {
	if (!maquina.existe) { throw new Error('Na web, cole a chave do OpenRouter. Entrar com a conta funciona no aplicativo do computador.'); }
	const segredo = sorte(48), caminho = `/${sorte(18)}`, v = await esperaVolta({ caminho, sinal, le: p => { if (!p.get('code')) { throw new Error('O OpenRouter não devolveu o acesso.'); } return p.get('code'); } });
	try {
		const u = new URL('https://openrouter.ai/auth');
		u.searchParams.set('callback_url', `http://localhost:${v.porta}${caminho}`); u.searchParams.set('code_challenge', await resumoDe(segredo)); u.searchParams.set('code_challenge_method', 'S256');
		await vscode.env.openExternal(vscode.Uri.parse(u.toString(), true));
		const code = await v.codigo;
		const r = await fetch('https://openrouter.ai/api/v1/auth/keys', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ code, code_verifier: segredo, code_challenge_method: 'S256' }), signal: AbortSignal.timeout(20000) });
		const j = await r.json().catch(() => ({})); if (!j.key) { throw new Error(`O OpenRouter não devolveu a chave (${r.status}).`); }
		return j.key;
	} finally { v.fecha(); }
}
module.exports = { entraOpenRouter };
