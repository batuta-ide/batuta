'use strict';
/** Conversa com o GitHub: entrar sem senha, foto, repositorios, copia de seguranca. Funciona no computador e na web. */
const CLIENTE = 'Ov23liSebvrJX7ekvrhj'; // identificador publico do aplicativo "Batuta"
const PERMISSOES = 'repo gist read:user';
const API = 'https://api.github.com';
const dorme = (ms, s) => new Promise((ok, nao) => { const t = setTimeout(ok, ms); s?.addEventListener('abort', () => { clearTimeout(t); nao(new Error('parado')); }, { once: true }); });
const para64 = t => { const b = new TextEncoder().encode(t); let s = ''; for (let i = 0; i < b.length; i += 8192) { s += String.fromCharCode(...b.subarray(i, i + 8192)); } return btoa(s); };
const de64 = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '')), c => c.charCodeAt(0)));

/** Passo 1: o codigo curto que a pessoa digita na pagina do GitHub. */
async function pedeCodigo() {
	const r = await fetch('https://github.com/login/device/code', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify({ client_id: CLIENTE, scope: PERMISSOES }), signal: AbortSignal.timeout(20000) });
	const j = await r.json(); if (!j.user_code) { throw new Error(j.error_description ?? `O GitHub respondeu ${r.status}.`); }
	return j;
}
/** Passo 2: espera a pessoa autorizar e recebe a chave. */
async function esperaChave(d, sinal) {
	let passo = (d.interval || 5) * 1000; const fim = Date.now() + d.expires_in * 1000;
	while (Date.now() < fim) {
		await dorme(passo, sinal);
		const j = await fetch('https://github.com/login/oauth/access_token', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify({ client_id: CLIENTE, device_code: d.device_code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }), signal: sinal }).then(r => r.json(), e => { if (sinal?.aborted) { throw e; } return { error: 'authorization_pending' }; });
		if (j.access_token) { return j.access_token; }
		if (j.error === 'slow_down') { passo += 5000; } else if (j.error !== 'authorization_pending') { throw new Error(j.error === 'access_denied' ? 'Você recusou o acesso na página do GitHub.' : j.error === 'expired_token' ? 'O código venceu. Peça outro.' : j.error_description ?? j.error); }
	}
	throw new Error('O código venceu. Peça outro.');
}

class GitHub {
	constructor(chave) { this.chave = chave; }
	async pede(caminho, { metodo = 'GET', corpo, sinal, cru } = {}) {
		const r = await fetch(caminho.startsWith('https://') ? caminho : API + caminho, { method: metodo, headers: { accept: cru ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', ...(this.chave ? { authorization: `Bearer ${this.chave}` } : {}), ...(corpo ? { 'content-type': 'application/json' } : {}) }, body: corpo && JSON.stringify(corpo), signal: sinal ?? AbortSignal.timeout(30000) });
		if (!r.ok) {
			const j = await r.json().catch(() => ({})), e = new Error(r.status === 401 ? 'O GitHub não aceita mais esta conta. Entre de novo.' : r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0' ? 'O GitHub pediu para esperar: muitos pedidos em pouco tempo.' : `GitHub (${r.status}): ${j.errors?.[0]?.message ?? j.message ?? 'erro'}`); e.status = r.status; throw e;
		}
		this.cabeca = r.headers; return r.status === 204 ? null : cru ? r.text() : r.json();
	}
	async eu() { const u = await this.pede('/user'); return { login: u.login, nome: u.name || u.login, foto: await this.foto(u.avatar_url), pagina: u.html_url, publicos: u.public_repos, privados: u.total_private_repos ?? 0 }; }
	/** A foto entra como dado, para aparecer tambem sem internet e sem abrir a politica de seguranca das telas. */
	async foto(url) { try { const r = await fetch(url + (url.includes('?') ? '&' : '?') + 's=96', { signal: AbortSignal.timeout(15000) }), b = new Uint8Array(await r.arrayBuffer()); let s = ''; for (const x of b) { s += String.fromCharCode(x); } const t = r.headers.get('content-type') ?? ''; return b.length < 400000 && /^image\/(png|jpeg|gif|webp)$/.test(t) ? `data:${t};base64,${btoa(s)}` : ''; } catch { return ''; } }
	/** Todos os repositorios que a conta enxerga, pagina por pagina. */
	async repositorios(aoAndar) {
		const o = [];
		for (let p = 1; p < 60; p++) {
			const l = await this.pede(`/user/repos?per_page=100&sort=pushed&page=${p}`);
			o.push(...l.map(r => ({ nome: r.full_name, descricao: r.description ?? '', privado: r.private, copia: r.fork, arquivado: r.archived, lingua: r.language ?? '', quando: r.pushed_at, tamanho: r.size, url: r.clone_url, pagina: r.html_url, estrelas: r.stargazers_count })));
			aoAndar?.(o.length); if (l.length < 100) { break; }
		}
		return o;
	}
	cria(nome, { privado = true, descricao = '' } = {}) { return this.pede('/user/repos', { metodo: 'POST', corpo: { name: nome, private: privado, description: descricao } }); }
	async existe(repo) { try { return await this.pede(`/repos/${repo}`); } catch (e) { if (e.status === 404) { return null; } throw e; } }
	async le(repo, caminho) { try { return await this.pede(`/repos/${repo}/contents/${caminho.split('/').map(encodeURIComponent).join('/')}`, { cru: true }); } catch (e) { if (e.status === 404) { return null; } throw e; } }
	/** Grava varios arquivos num commit so. */
	async grava(repo, arquivos, mensagem, ramo = 'main') {
		let pai;
		try { pai = (await this.pede(`/repos/${repo}/git/ref/heads/${ramo}`)).object.sha; }
		catch (e) {
			if (e.status !== 404 && e.status !== 409) { throw e; }
			// Repositorio vazio: o primeiro arquivo cria o ramo.
			pai = (await this.pede(`/repos/${repo}/contents/LEIA-ME.md`, { metodo: 'PUT', corpo: { message: 'Primeira cópia', content: para64('# Cópia da Batuta\n\nConfigurações, agentes e skills guardados pela Batuta. Sem senhas e sem chaves.\n'), branch: ramo } })).commit.sha;
		}
		const base = (await this.pede(`/repos/${repo}/git/commits/${pai}`)).tree.sha;
		const tree = Object.entries(arquivos).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content }));
		const t = (await this.pede(`/repos/${repo}/git/trees`, { metodo: 'POST', corpo: { tree, base_tree: base } })).sha;
		if (t === base) { return null; }
		const c = (await this.pede(`/repos/${repo}/git/commits`, { metodo: 'POST', corpo: { message: mensagem, tree: t, parents: [pai] } })).sha;
		await this.pede(`/repos/${repo}/git/refs/heads/${ramo}`, { metodo: 'PATCH', corpo: { sha: c } }); return c;
	}
	async arvore(repo, ref = 'HEAD') { return (await this.pede(`/repos/${repo}/git/trees/${ref}?recursive=1`)).tree.filter(x => x.type === 'blob').map(x => ({ caminho: x.path, tamanho: x.size ?? 0 })); }
	/** Ambiente para o Git usar esta conta neste comando so: nada fica escrito no projeto nem na lista de processos. */
	ambiente() { return { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.https://github.com/.extraheader', GIT_CONFIG_VALUE_0: `Authorization: Basic ${para64(`x-access-token:${this.chave}`)}` }; }
}

/** Tira das configuracoes tudo que parece segredo antes de sair do computador. */
const SENHA = /(senha|secret|token|passwd|password|pwd|api[-_ ]?key|credentials?|authorization|chave|headers|cabecalhos|^env)s?$/i;
function semSegredos(v, chave = '') {
	if (SENHA.test(chave.split('.').pop())) { return undefined; }
	if (typeof v === 'string' && /\b(sk-[\w-]{16,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|xox[abp]-[\w-]{10,}|AIza[\w-]{30,}|nvapi-[\w-]{20,}|eyJ[\w-]{10,}\.[\w-]{10,}\.|Bearer\s+\S{12,})|\/\/[^/\s:@]+:[^@\s/]+@/.test(v)) { return undefined; }
	if (Array.isArray(v)) { return v.map(x => semSegredos(x)).filter(x => x !== undefined); }
	if (v && typeof v === 'object') { return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, semSegredos(x, k)]).filter(([, x]) => x !== undefined)); }
	return v;
}
module.exports = { GitHub, pedeCodigo, esperaChave, semSegredos, para64, de64, CLIENTE };
