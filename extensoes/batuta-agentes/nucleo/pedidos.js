'use strict';
/** Pull requests e issues pela API do GitHub. So fala com a API; quem mostra e quem confirma e outro arquivo. */
const { semCor } = require('./maquina');
const repoDe = url => { const m = /^(?:https?:\/\/(?:[^@/]+@)?github\.com\/|(?:ssh:\/\/)?git@github\.com[:/])([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(String(url ?? '').trim()); return m ? `${m[1]}/${m[2]}` : ''; };
const BOM = new Set(['success', 'neutral', 'skipped']);

function verificacao(x) { const fim = x.status === 'completed'; return { nome: x.name, estado: !fim ? 'rodando' : BOM.has(x.conclusion) ? 'certo' : x.conclusion === 'cancelled' ? 'parado' : 'falhou', endereco: x.html_url ?? x.details_url ?? '', id: x.id, doActions: x.app?.slug === 'github-actions', quanto: fim && x.started_at ? Math.max(0, Math.round((Date.parse(x.completed_at) - Date.parse(x.started_at)) / 1000)) : 0 }; }
const deStatus = x => ({ nome: x.context, estado: x.state === 'success' ? 'certo' : x.state === 'pending' ? 'rodando' : 'falhou', endereco: /^https:\/\//.test(x.target_url ?? '') ? x.target_url : '', quanto: 0 });

class Pedidos {
	constructor(gh, repo) { Object.assign(this, { gh, repo }); }
	p(c, o) { return this.gh.pede(`/repos/${this.repo}${c}`, o); }
	resumo(x) { return { numero: x.number, titulo: x.title, corpo: x.body ?? '', estado: x.merged_at ? 'juntado' : x.state === 'closed' ? 'fechado' : x.draft ? 'rascunho' : 'aberto', ramo: x.head?.ref, ponto: x.head?.sha, base: x.base?.ref, endereco: x.html_url, autor: x.user?.login ?? '', deFora: !!x.head?.repo && x.head.repo.full_name !== x.base?.repo?.full_name }; }
	/** O pull request de um ramo: o aberto, ou o ultimo. */
	async doRamo(ramo) { const l = await this.p(`/pulls?state=all&per_page=10&sort=updated&direction=desc&head=${encodeURIComponent(`${this.repo.split('/')[0]}:${ramo}`)}`); const x = l.find(y => y.state === 'open') ?? l[0]; return x ? this.resumo(x) : null; }
	async abertos() { return (await this.p('/pulls?state=open&per_page=50&sort=updated&direction=desc')).map(x => this.resumo(x)); }
	async tarefas() { return (await this.p('/issues?state=open&per_page=50&sort=updated')).filter(x => !x.pull_request).map(x => ({ numero: x.number, titulo: x.title, corpo: x.body ?? '', endereco: x.html_url, autor: x.user?.login ?? '', etiquetas: (x.labels ?? []).map(y => y.name ?? y) })); }
	async verificacoes(ponto) {
		const [a, b] = await Promise.all([this.p(`/commits/${ponto}/check-runs?per_page=100`).then(r => r.check_runs, () => []), this.p(`/commits/${ponto}/status`).then(r => r.statuses, () => [])]);
		return [...a.map(verificacao), ...b.map(deStatus)].sort((x, y) => 'falhou rodando parado certo'.indexOf(x.estado) - 'falhou rodando parado certo'.indexOf(y.estado) || x.nome.localeCompare(y.nome));
	}
	/** Comentarios presos a uma linha, juntos por conversa, mais os gerais. */
	async comentarios(numero) {
		const [l, g, r] = await Promise.all([this.p(`/pulls/${numero}/comments?per_page=100`), this.p(`/issues/${numero}/comments?per_page=100`), this.p(`/pulls/${numero}/reviews?per_page=100`)]), por = new Map(), um = x => ({ id: x.id, autor: x.user?.login ?? '', robo: x.user?.type === 'Bot', texto: x.body ?? '', endereco: x.html_url, quando: x.created_at ?? x.submitted_at });
		for (const x of l) { const k = x.in_reply_to_id ?? x.id; if (!por.has(k)) { por.set(k, { caminho: x.path, linha: x.line ?? x.original_line ?? 0, velho: x.line === null || x.line === undefined, trecho: String(x.diff_hunk ?? '').split('\n').slice(-6).join('\n'), falas: [] }); } por.get(k).falas.push(um(x)); }
		return [...por.values(), ...[...r.filter(x => x.body), ...g].map(x => ({ caminho: '', linha: 0, falas: [um(x)] }))];
	}
	/** O fim do registro de uma verificacao que falhou, sem cores e sem as horas. */
	async registro(id, linhas = 160) { const t = await this.p(`/actions/jobs/${id}/logs`, { cru: true }); return fim(t, linhas); }
	async cria({ titulo, corpo, ramo, base, rascunho }) { return this.resumo(await this.p('/pulls', { metodo: 'POST', corpo: { title: titulo, body: corpo, head: ramo, base, draft: !!rascunho } })); }
	responde(numero, id, texto) { return this.p(`/pulls/${numero}/comments/${id}/replies`, { metodo: 'POST', corpo: { body: texto } }); }
}
function fim(t, linhas) { const l = semCor(String(t ?? '')).split(/\r?\n/).map(x => x.replace(/^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z /, '')); const e = l.findIndex(x => x.startsWith('##[error]')), ate = e >= 0 ? Math.min(l.length, e + 12) : l.length; return l.slice(Math.max(0, ate - linhas), ate).filter(x => !/^##\[(end)?group\]/.test(x)).join('\n').trim().slice(-16000); }
module.exports = { existe: true, Pedidos, repoDe, verificacao, fim };
