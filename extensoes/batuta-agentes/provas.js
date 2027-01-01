'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const P = require('./nucleo/provas');
const { leJson } = require('./nucleo/texto');
const ARQ = '.batuta/provas.json', MODELO = `{
	// Cada prova faz um pedido e confere a resposta. Rode antes e depois de mudar um agente, uma skill ou o modelo.
	// "pedido" vai para um agente da Batuta, que aqui só responde: não mexe em arquivos. "comando" roda o seu próprio programa.
	"modelos": [],
	"repeticoes": 1,
	"provas": [
		{
			"nome": "explica sem inventar",
			"agente": "Explorador",
			"pedido": "O que este projeto faz? Responda em uma frase.",
			"contexto": ["README.md"],
			"espera": { "juiz": "A frase descreve o projeto sem afirmar nada que o README não diga.", "segundos": 60 }
		}
	]
}
`;

/** Roda o provas.json do projeto: no agente, no programa da pessoa, em um ou em varios modelos. */
class Provas {
	constructor(ctx, maestro, log) {
		Object.assign(this, { ctx, maestro, log, rodando: false }); this.problemas = vscode.languages.createDiagnosticCollection('batuta-provas'); this.relatorios = new Map(); this.trocou = new vscode.EventEmitter();
		const S = ctx.subscriptions, filtro = { pattern: '**/.batuta/provas.json' };
		S.push(this.problemas, this.trocou, vscode.workspace.registerTextDocumentContentProvider('batuta-provas', { onDidChange: this.trocou.event, provideTextDocumentContent: u => this.relatorios.get(u.path) ?? '' }), vscode.languages.registerCodeLensProvider(filtro, { provideCodeLenses: d => this.lentes(d) }));
	}
	get host() { return this.maestro.host; }
	linha(t, nome) { const i = t.indexOf(JSON.stringify(nome)); return i < 0 ? 0 : t.slice(0, i).split('\n').length - 1; }
	lentes(d) {
		let v; try { v = P.valida(leJson(d.getText())); } catch { return []; } const t = d.getText(), em = n => new vscode.Range(n, 0, n, 0);
		return [new vscode.CodeLens(em(0), { title: '$(play) Rodar todas as provas', command: 'batuta.provas', arguments: ['rodar'] }), ...v.provas.map(p => new vscode.CodeLens(em(this.linha(t, p.nome)), { title: '$(play) Rodar esta', command: 'batuta.provas', arguments: ['rodar', p.nome] }))];
	}
	async abre() { if (!this.host.pasta) { throw new Error('Abra uma pasta primeiro: as provas ficam no projeto.'); } if (await this.host.ler(ARQ) === null) { await this.host.escrever(ARQ, MODELO); } await vscode.window.showTextDocument(this.host.uri(ARQ)); }
	/** O comando vem do projeto: a pessoa ve cada um antes, e de novo se mudarem. */
	async aceita(provas) {
		const c = [...new Set(provas.filter(p => p.comando).map(p => p.comando))]; if (!c.length) { return true; }
		if (!this.host.podeRodar) { throw new Error('As provas com "comando" precisam de uma pasta de confiança neste computador.'); }
		const marca = `provas:${this.host.pasta.uri}:${JSON.stringify(c)}`, l = this.ctx.globalState.get('provasAceitas', []); if (l.includes(marca)) { return true; }
		if (await vscode.window.showWarningMessage('As provas deste projeto rodam programas no seu computador.', { modal: true, detail: c.join('\n') }, 'Rodar') !== 'Rodar') { return false; }
		await this.ctx.globalState.update('provasAceitas', [...l, marca].slice(-50)); return true;
	}
	/** Um modelo local, sem chave, serve tambem ao programa da pessoa. Chave de provedor nunca e passada. */
	async ambiente(nome) { let m = await this.maestro.acha(nome); if (!m?.provedor?.local || m.provedor.tipo !== 'openai') { return {}; } m = await this.maestro.prepara(m); return { MODELO_URL: m.provedor.url, MODELO_NOME: m.modelo, ...(m.provedor.interno && m.chave && { MODELO_CHAVE: m.chave }) }; }
	async uma(p, modelo, agentes, v, sinal) {
		const a = Date.now(); let texto = '', codigo;
		if (p.comando) { const r = await maquina.comando(this.host.raiz, p.comando, { limite: Math.min(600, Math.max(30, (p.espera.segundos ?? 120) * 2)) * 1000, sinal, entrada: p.entrada, env: await this.ambiente(modelo) }); texto = r.saida; codigo = r.estourou ? undefined : r.codigo; if (r.estourou) { return { texto, ms: Date.now() - a, falhas: ['passou do tempo'] }; } }
		else {
			const g = agentes.find(x => x.nome.toLowerCase() === p.agente.toLowerCase()); if (!g) { return { texto: '', ms: 0, falhas: [`não existe o agente ${p.agente}`] }; }
			const x = []; for (const c of p.contexto) { const t = await this.host.ler(c).catch(() => null); if (t === null) { return { texto: '', ms: 0, falhas: [`não achei ${c}`] }; } x.push(`<file path="${c}">\n${t.slice(0, 60000)}\n</file>`); }
			texto = await this.maestro.pedeSo({ modelo, sinal, sistema: `You are ${g.nome}, a software agent. This is a test: you have no tools, so answer with what is here. Reply in the language of the request.${g.instrucoes ? `\n\nYour role:\n${g.instrucoes}` : ''}`, texto: [...x, p.pedido].join('\n\n') });
		}
		const ms = Date.now() - a, falhas = P.confere(p.espera, { texto, ms, codigo });
		if (p.espera.juiz && !falhas.length) { const e = P.leJuiz(await this.maestro.pedeSo({ modelo: v.juiz || modelo, sinal, sistema: P.JUIZ, texto: P.paraOJuiz(p, texto), maximo: 2000 })); if (e) { falhas.push(e); } }
		return { texto, ms, falhas };
	}
	async mostra(nome, texto) {
		const u = vscode.Uri.from({ scheme: 'batuta-provas', path: `/${nome}.md` }); this.relatorios.set(u.path, texto); this.trocou.fire(u);
		await vscode.commands.executeCommand('markdown.showPreview', u).then(undefined, async () => vscode.window.showTextDocument(await vscode.workspace.openTextDocument(u)));
	}
	async roda(so) {
		if (this.rodando) { throw new Error('As provas já estão rodando.'); }
		await vscode.workspace.saveAll(false); const bruto = this.host.pasta ? await this.host.ler(ARQ) : null; if (bruto === null) { return this.abre(); }
		let j; try { j = leJson(bruto); } catch (e) { throw new Error(`${ARQ} não é um JSON válido: ${e.message}`); }
		const v = P.valida(j), provas = so ? v.provas.filter(p => p.nome === so) : v.provas; if (v.erros.length) { vscode.window.showWarningMessage(`Provas: ${v.erros.slice(0, 3).join(' ')}`); } if (!provas.length || !await this.aceita(provas)) { return; }
		const atual = (await this.maestro.acha())?.nome, modelos = v.modelos.length ? v.modelos : [atual ?? '']; if (!atual && !v.modelos.length && provas.some(p => p.pedido || p.espera.juiz)) { return vscode.commands.executeCommand('batuta.central', 'contas'); }
		this.rodando = true; const feitos = [], agentes = await this.maestro.agentes(), fila = modelos.flatMap(m => provas.flatMap(p => Array.from({ length: v.repeticoes }, () => ({ m, p }))));
		try {
			await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Provas dos agentes', cancellable: true }, async (barra, cancela) => {
				const controle = new AbortController(); cancela.onCancellationRequested(() => controle.abort(new Error('parado')));
				for (const { m, p } of fila) {
					if (controle.signal.aborted) { break; } barra.report({ message: `${p.nome} (${feitos.length + 1} de ${fila.length})` });
					const r = await this.uma(p, m, agentes, v, controle.signal).catch(e => ({ texto: '', ms: 0, falhas: [`erro: ${e.message}`] })); if (controle.signal.aborted) { break; }
					feitos.push({ prova: p.nome, modelo: this.maestro.nomeDoModelo(m) || 'programa', ...r }); barra.report({ increment: 100 / fila.length });
				}
			});
		} finally { this.rodando = false; }
		if (!feitos.length) { return; }
		const chave = `provas:${this.host.pasta.uri}`, r = P.relatorio(feitos, { antes: so ? undefined : this.ctx.workspaceState.get(chave) }); if (!so && feitos.length === fila.length) { await this.ctx.workspaceState.update(chave, r.total); }
		const d = vscode.DiagnosticSeverity.Warning, ruins = new Map(feitos.filter(x => x.falhas.length).map(x => [x.prova, `${x.modelo}: ${x.falhas.join('; ')}`]));
		this.problemas.set(this.host.uri(ARQ), [...ruins].map(([n, m]) => { const l = this.linha(bruto, n), x = new vscode.Diagnostic(new vscode.Range(l, 0, l, 200), `${n}. ${m}`, d); x.source = 'Provas'; return x; }));
		await this.mostra('Provas dos agentes', r.texto);
		return { feitos, total: r.total };
	}
}
module.exports = { Provas, ARQ };
