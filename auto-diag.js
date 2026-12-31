'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const A = require('./nucleo/automacoes');
const { leJson } = require('./nucleo/texto');
const { perigo } = require('./nucleo/politica');
const { semChaves } = require('./nucleo/vigia');
const ARQ = '.batuta/automacoes.json', cfg = () => vscode.workspace.getConfiguration('batuta');

/** Para onde um aviso pode ir. O segredo de cada um fica no cofre. */
const CANAIS = {
	telegram: { nome: 'Telegram', campos: [['token', 'O token do bot, criado no @BotFather', true], ['conversa', 'O número da conversa (chat id)', false]], envia: (c, t) => posta(`https://api.telegram.org/bot${c.token}/sendMessage`, { chat_id: c.conversa, text: t.slice(0, 4000) }), confere: c => /^\d{6,}:[\w-]{30,}$/.test(c.token) && /^-?\d+$|^@\w+$/.test(c.conversa) },
	discord: { nome: 'Discord', campos: [['url', 'O endereço do webhook do canal', true]], envia: (c, t) => posta(c.url, { content: t.slice(0, 1900), allowed_mentions: { parse: [] } }), confere: c => /^https:\/\/(\w+\.)?discord(app)?\.com\/api\/webhooks\//.test(c.url) },
	slack: { nome: 'Slack', campos: [['url', 'O endereço do Incoming Webhook', true]], envia: (c, t) => posta(c.url, { text: t.slice(0, 3000) }), confere: c => /^https:\/\/hooks\.slack\.com\//.test(c.url) },
	webhook: { nome: 'Outro endereço', campos: [['url', 'Um endereço https que recebe { "texto": "..." }', true]], envia: (c, t) => posta(c.url, { texto: t }), confere: c => /^https:\/\//.test(c.url) },
};
async function posta(u, corpo) { const r = await fetch(u, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo), redirect: 'error', signal: AbortSignal.timeout(20000) }); if (!r.ok) { throw new Error(`O destino respondeu ${r.status}.`); } return r; }

/** O que roda aparece inteiro. Um pedido longo aparece cortado, mas dizendo que foi. */
const mostra = (t, x) => t !== 'pedir' && t !== 'avisar' || x.length <= 600 ? x : `${x.slice(0, 600)}... (mais ${x.length - 600} letras: leia em ${ARQ})`;

const DL = (...a) => { try { require('fs').appendFileSync('/tmp/auto.log', new Date().toISOString().slice(14, 23) + ' ' + a.join(' ') + '\n'); } catch { } };
class Automacoes {
	constructor(ctx, maestro, terminais, log) { Object.assign(this, { ctx, maestro, terminais, log, lista: [], erros: [], rodando: new Map(), esperas: new Map(), ritmo: new Map() }); this.mudou = new vscode.EventEmitter(); }
	get host() { return this.maestro.host; }
	get estado() { return this.ctx.workspaceState.get('automacoes', {}); }
	async anota(nome, x) { const e = { ...this.estado }; e[nome] = { ...e[nome], ...x }; await this.ctx.workspaceState.update('automacoes', e); this.mudou.fire(); }
	/** Ligada quer dizer: a pessoa leu e aceitou exatamente estes passos. Mudou um passo, desliga. */
	marca(a) { return `${this.host.pasta?.uri}:${JSON.stringify(a)}`; }
	ligada(a) { return this.ctx.globalState.get('automacoesAceitas', []).includes(this.marca(a)); }
	async liga(nome, sim) {
		const a = this.acha(nome), m = this.marca(a), l = this.ctx.globalState.get('automacoesAceitas', []).filter(x => x !== m);
		if (sim) {
			if (await vscode.window.showWarningMessage(`Ligar "${nome}"?`, { modal: true, detail: `${this.quando(a)}.\n\n${this.emPassos(a)}\n\nDepois de ligada, ela roda sozinha enquanto este projeto estiver aberto. Se alguém mudar os passos, ela desliga e pede de novo.` }, 'Ligar') !== 'Ligar') { DL('recusou'); return false; }
			l.push(m); await this.anota(nome, { ultima: Date.now(), parou: '' });
		}
		const ve = q => DL('ve', q, JSON.stringify(this.ctx.globalState.get('automacoesAceitas'))?.length, this.ligada(a), 'marca', this.marca(a) === m, Object.keys(Object.fromEntries(this.ctx.globalState.keys().map(k => [k, 1]))).join()); for (const q of [0, 1, 5, 20, 100, 500, 2000]) { setTimeout(() => ve(q), q); } const pr = this.ctx.globalState.update('automacoesAceitas', l.slice(-300)); ve('ja'); await pr; ve('gravou'); this.mudou.fire(); return true;
	}
	acha(nome) { const a = this.lista.find(x => x.nome === nome); if (!a) { throw new Error(`Não existe a automação ${nome}.`); } return a; }
	quando(a) { const q = a.quando; return `${A.GATILHOS[q.tipo]}${q.tipo === 'horario' ? `: ${[q.hora].flat().join(', ')}` : q.tipo === 'intervalo' ? `: a cada ${q.cada}` : q.arquivos ? `: ${q.arquivos}` : ''}`; }
	emPassos(a) { return a.passos.map((p, i) => { const t = Object.keys(A.PASSOS).find(k => k in p), r = t === 'comando' && perigo(p.comando); return `${i + 1}. ${A.PASSOS[t]}${p.agente ? ` (${p.agente})` : ''}${p.canal ? ` (${CANAIS[p.canal]?.nome ?? p.canal})` : ''}${p.se && p.se !== 'passou' ? `, ${{ falhou: 'só se falhou', sempre: 'sempre' }[p.se]}` : ''}: ${mostra(t, String(p[t]))}${r ? `\n   Atenção: ${r}.` : ''}`; }).join('\n'); }

	async carrega() {
		const t = await this.maestro.leDoProjeto(ARQ); this.lista = []; this.erros = [];
		if (t) { try { const { bons, erros } = A.leTudo(leJson(t)); this.lista = bons; this.erros = erros; } catch (e) { this.erros = [`${ARQ} não é um JSON válido: ${e.message}`]; } } this.mudou.fire();
	}
	inicia() {
		if (!maquina.existe) { return; } const S = this.ctx.subscriptions, doTipo = (tipo, v, f = () => true) => { for (const a of this.lista) { if (a.quando.tipo === tipo && this.ligada(a) && f(a)) { this.logo(a, v); } } };
		const relogio = setInterval(() => this.bate(), 20000); S.push({ dispose: () => clearInterval(relogio) }, this.mudou);
		const casa = (a, u) => vscode.languages.match({ pattern: new vscode.RelativePattern(this.host.pasta, a.quando.arquivos || '**/*'), scheme: 'file' }, { uri: u, languageId: '', isUntitled: false, fileName: u.fsPath }) > 0, nossa = u => { const c = vscode.workspace.asRelativePath(u, false); return vscode.workspace.getWorkspaceFolder(u) === this.host.pasta && !/^\.(batuta|git)\/|(^|\/)node_modules\//.test(c) ? c : ''; };
		// O que um agente grava nao dispara nada: senao uma automacao acordaria a outra para sempre.
		const quieto = () => !this.rodando.size && !this.maestro.conversas.some(c => c.trabalhando);
		S.push(vscode.workspace.onDidSaveTextDocument(d => { DL('salvou', d.uri.path, 'rodando', this.rodando.size, 'trab', this.maestro.conversas.filter(c => c.trabalhando).length, 'lista', this.lista.length, 'ligadas', this.lista.filter(a => this.ligada(a)).length, 'nossa', nossa(d.uri)); if (vscode.workspace.asRelativePath(d.uri, false) === ARQ) { void this.carrega(); return; } const c = nossa(d.uri); if (c && quieto()) { doTipo('salvar', { arquivo: c }, a => casa(a, d.uri)); } }),
			vscode.workspace.onDidCreateFiles(e => { for (const u of e.files) { const c = nossa(u); if (c && quieto()) { doTipo('criar', { arquivo: c }, a => casa(a, u)); } } }),
			this.terminais.aoFalhar(r => { doTipo('falha', { comando: r.comando, codigo: String(r.codigo), saida: r.saida.slice(-8000) }); }));
		let tinha = 0, t; S.push(vscode.languages.onDidChangeDiagnostics(() => { clearTimeout(t); t = setTimeout(() => { const l = vscode.languages.getDiagnostics().filter(([u]) => nossa(u)).flatMap(([u, x]) => x.filter(d => d.severity === 0).map(d => `${vscode.workspace.asRelativePath(u, false)}:${d.range.start.line + 1}: ${d.message}`)); if (l.length && !tinha && quieto()) { doTipo('problemas', { saida: l.slice(0, 40).join('\n') }); } tinha = l.length; }, 10000); }));
		void this.git(doTipo).catch(e => this.log.warn(`automações do Git: ${e.message}`));
		void this.carrega().then(() => { setTimeout(() => { doTipo('abrir', {}); for (const a of this.lista) { if (this.ligada(a) && A.perdida(a, this.estado[a.nome]?.ultima)) { void this.roda(a, {}); } } }, 6000); });
	}
	async git(doTipo) {
		const g = vscode.extensions.getExtension('vscode.git'); if (!g) { return; } const api = (g.isActive ? g.exports : await g.activate())?.getAPI(1), segue = r => { if (r.rootUri.fsPath !== this.host.raiz) { return; } let c = r.state.HEAD?.commit, n = r.state.HEAD?.name; this.ctx.subscriptions.push(r.state.onDidChange(() => { const h = r.state.HEAD; if (!h?.commit) { return; } if (n !== undefined && h.name !== n) { doTipo('ramo', { ramo: h.name ?? '' }); } else if (c && h.commit !== c) { doTipo('commit', { ramo: h.name ?? '', commit: h.commit }); } c = h.commit; n = h.name; })); };
		if (api) { api.repositories.forEach(segue); this.ctx.subscriptions.push(api.onDidOpenRepository(segue)); }
	}
	bate() {
		const agora = Date.now();
		for (const a of this.lista) { if (!['horario', 'intervalo'].includes(a.quando.tipo) || !this.ligada(a) || this.rodando.has(a.nome)) { continue; } const u = this.estado[a.nome]?.ultima ?? agora, n = A.proxima(a, a.quando.tipo === 'intervalo' ? u : Math.max(u, agora - 90000), u); if (n && n <= agora) { void this.roda(a, {}); } }
	}
	/** Junta disparos seguidos: salvar cinco arquivos roda uma vez. */
	logo(a, v) { DL('logo', a.nome, a.espera, a.passos.map(p => JSON.stringify(p)).join()); clearTimeout(this.esperas.get(a.nome)); this.esperas.set(a.nome, setTimeout(() => { this.esperas.delete(a.nome); void this.roda(a, v); }, Math.max(1, Math.min(600, a.espera ?? 4)) * 1000)); }

	async roda(a, valores, aMao) { DL('roda', a.nome);
		if (this.rodando.has(a.nome)) { return; } if (!this.host.podeRodar) { throw new Error('Automações rodam numa pasta de confiança neste computador.'); }
		const hora = (this.ritmo.get(a.nome) ?? []).filter(t => Date.now() - t < 36e5); hora.push(Date.now()); this.ritmo.set(a.nome, hora);
		if (!aMao && hora.length > 30) { await this.liga(a.nome, false); await this.anota(a.nome, { parou: 'Rodou mais de 30 vezes em uma hora e foi desligada.' }); vscode.window.showWarningMessage(`A automação "${a.nome}" rodou mais de 30 vezes em uma hora e foi desligada.`); return; }
		const c = new AbortController(), inicio = Date.now(); this.rodando.set(a.nome, { c, passo: 0 }); await this.anota(a.nome, { ultima: inicio }); let r;
		try { r = await A.roda(a, this.passos(a, c.signal), { valores, sinal: c.signal, win: process.platform === 'win32', aoAndar: i => { this.rodando.get(a.nome).passo = i; this.mudou.fire(); } }); }
		catch (e) { r = { fim: 'falhou', log: [{ tipo: '', estado: 'falhou', texto: e.message }] }; } finally { this.rodando.delete(a.nome); }
		DL('fim', JSON.stringify(r)); const h = [{ quando: inicio, durou: Date.now() - inicio, fim: r.fim, log: r.log.map(x => ({ ...x, texto: semChaves(x.texto ?? '').slice(-1500) })) }, ...(this.estado[a.nome]?.vezes ?? [])].slice(0, 15); await this.anota(a.nome, { vezes: h });
		if (r.fim === 'falhou') { this.log.warn(`automação ${a.nome}: ${r.log.at(-1)?.texto}`); if (!a.passos.some(p => p.se === 'falhou')) { vscode.window.showWarningMessage(`A automação "${a.nome}" falhou.`, 'Ver').then(x => { if (x) { void vscode.commands.executeCommand('batuta.central', 'automacoes'); } }); } } return r;
	}
	para(nome) { this.rodando.get(nome)?.c.abort(new Error('parado')); }
	passos(a, sinal) {
		const M = this.maestro, molde = (p, k) => { const m = /^https:\/\/([^/?#]+)/.exec(p[k]) ?? /^(http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?)(?=[/?#]|$)/.exec(p[k]); if (!m || m[1].includes('{{') || m[1].includes('@')) { throw new Error('O endereço precisa começar com https:// e um site fixo.'); } }; let conversa;
		return {
			comando: async t => { const x = (cfg().get('aprovacao.comandosBloqueados') ?? []).find(b => b && t.includes(b)); if (x) { throw new Error(`O comando tem "${x}", que está na sua lista de bloqueados.`); } const r = await (conversa ? M.hostDe(conversa) : this.host).comando(t, { limite: 1800000, sinal }); return { ok: r.codigo === 0, texto: r.saida }; },
			pedir: async (t, p) => {
				const antes = M.atual, c = M.nova(p.agente || a.agente || 'Regente', true); c.titulo = `Automação: ${a.nome}`; c.modo = p.modo || 'agente'; c.modelo = p.modelo || a.modelo; c.automacao = a.nome; if (antes) { M.atual = antes; await M.resumo(true); }
				if (a.copia) { await M.separa(c, a.nome); } conversa = c; const para = () => M.para(c); sinal.addEventListener('abort', para, { once: true });
				try { await M.manda(t, { conversa: c }); } finally { sinal.removeEventListener('abort', para); } c.titulo = `Automação: ${a.nome}`; await M.guarda(); void M.resumo();
				const ruim = c.itens.findLast(i => i.tipo === 'erro' || i.tipo === 'semchave'); return { ok: !ruim && !sinal.aborted, texto: ruim?.texto ?? c.itens.filter(i => i.tipo === 'texto').at(-1)?.texto ?? '' };
			},
			avisar: async (t, p) => { await this.avisa(t, p.canal, a.nome); return { ok: true, texto: t }; },
			abrir: async t => { await vscode.window.showTextDocument(this.host.uri(require('./nucleo/politica').dentro(t) || ''), { preview: false }); return { ok: true, texto: t }; },
			navegar: async (t, p) => { molde(p, 'navegar'); const n = M.navegador(); return { ok: true, texto: await n.vai(t, sinal) }; },
			chamar: async (t, p, v) => { molde(p, 'chamar'); const r = await posta(t, { automacao: a.nome, saida: semChaves(v.saida).slice(-8000), resposta: semChaves(v.resposta), arquivo: v.arquivo }); return { ok: true, texto: (await r.text()).slice(0, 8000) }; },
			esperar: n => new Promise((ok, nao) => { const t = setTimeout(() => ok({ ok: true }), Math.max(0, Math.min(3600, Number(n) || 0)) * 1000); sinal.addEventListener('abort', () => { clearTimeout(t); nao(new Error('parado')); }, { once: true }); }),
		};
	}
	async avisa(t, canal, titulo) {
		t = semChaves(t).trim() || titulo;
		if (!canal || canal === 'tela') { vscode.window.showInformationMessage(`${titulo}: ${t.slice(0, 400)}`, ...(t.length > 400 ? ['Ler tudo'] : [])).then(async x => { if (x) { await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({ language: 'markdown', content: t })); } }); if (!vscode.window.state.focused && maquina.existe) { await require('./nucleo/computador').acoes.avisar(t.slice(0, 200), titulo).catch(() => { }); } return; }
		const d = CANAIS[canal]; if (!d) { throw new Error(`Não conheço o canal ${canal}.`); } const s = await this.ctx.secrets.get(`batuta.canal.${canal}`); if (!s) { throw new Error(`Configure o ${d.nome} na Central, em Automações.`); }
		await d.envia(JSON.parse(s), `${titulo}\n${t}`).catch(e => { throw new Error(`${d.nome}: ${semChaves(e.message)}`); });
	}
	async configuraCanal(k) {
		const d = CANAIS[k]; if (!d) { throw new Error('Canal desconhecido.'); } const v = {}; for (const [n, p, s] of d.campos) { const x = await vscode.window.showInputBox({ title: d.nome, prompt: p, password: s, ignoreFocusOut: true }); if (!x?.trim()) { return false; } v[n] = x.trim(); }
		if (!d.confere(v)) { throw new Error(`Isto não parece uma configuração do ${d.nome}. Confira e tente de novo.`); } await d.envia(v, 'Batuta: os avisos das automações vão chegar aqui.'); await this.ctx.secrets.store(`batuta.canal.${k}`, JSON.stringify(v)); this.mudou.fire(); return true;
	}
	async canais() { return Promise.all(Object.entries(CANAIS).map(async ([id, d]) => ({ id, nome: d.nome, tem: !!await this.ctx.secrets.get(`batuta.canal.${id}`) }))); }
	async tiraCanal(k) { if (k in CANAIS) { await this.ctx.secrets.delete(`batuta.canal.${k}`); this.mudou.fire(); } }

	/** Grava no arquivo do projeto. "grava" vem do agente, para a mudanca entrar no desfazer dele. */
	async muda(f, grava = (c, _a, b) => this.host.escrever(c, b)) {
		const antes = await this.host.ler(ARQ); let j; try { j = antes ? leJson(antes) : { automacoes: [] }; } catch { throw new Error(`${ARQ} não é um JSON válido. Conserte antes.`); }
		const l = Array.isArray(j) ? j : j.automacoes ?? [], n = f(l); await grava(ARQ, antes, JSON.stringify({ automacoes: n }, null, '\t') + '\n'); await this.carrega();
	}
	async guarda(a, grava) { const e = A.confere(a); if (e.length) { throw new Error(`Automação inválida: ${e.join('; ')}.`); } await this.muda(l => [...l.filter(x => x.nome !== a.nome), a], grava); }
	/** A ferramenta dos agentes. Criar nao liga: quem liga e a pessoa. */
	async usa(e, grava) {
		if (e.action === 'list') { return this.lista.map(a => `${a.nome} [${this.ligada(a) ? 'on' : 'off'}]: ${JSON.stringify(a)}`).join('\n') || 'No automations yet.'; }
		if (e.action === 'remove') { this.acha(e.name); await this.muda(l => l.filter(x => x.nome !== e.name), grava); return `Removed ${e.name}.`; }
		if (!e.automation) { throw new Error('Falta "automation".'); } await this.guarda(e.automation, grava);
		const ok = await this.liga(e.automation.nome, true); return ok ? 'Saved, and the user turned it on.' : 'Saved, but the user did not turn it on. It can be turned on in Central, Automações.';
	}
	async paraTela() { return { lista: this.lista.map(a => ({ nome: a.nome, quando: this.quando(a), passos: this.emPassos(a), ligada: this.ligada(a), rodando: this.rodando.has(a.nome), proxima: this.ligada(a) ? A.proxima(a, Date.now(), this.estado[a.nome]?.ultima) : 0, parou: this.estado[a.nome]?.parou ?? '', vezes: this.estado[a.nome]?.vezes ?? [] })), erros: this.erros, canais: await this.canais(), modelos: A.MODELOS.map((m, i) => ({ i, titulo: m.titulo, descricao: m.descricao })) }; }
}
module.exports = { DL, Automacoes, ARQ, MODELOS: A.MODELOS };
