'use strict';
const vscode = require('vscode');
const { cfg } = require('./maestro');
const { eSegredo } = require('./nucleo/politica');

/** Tira a cerca de codigo que alguns modelos poem mesmo quando se pede so o codigo. */
function soCodigo(t) {
	const m = /^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/.exec(t);
	return m ? m[1] : t.replace(/^<code>\n?|\n?<\/code>\s*$/g, '');
}
const volta = (doc, r, n) => ({
	antes: doc.getText(new vscode.Range(doc.positionAt(Math.max(0, doc.offsetAt(r.start) - n)), r.start)),
	depois: doc.getText(new vscode.Range(r.end, doc.positionAt(doc.offsetAt(r.end) + n))),
});

/** Ctrl/Cmd+I: pede uma mudanca no trecho, mostra no lugar e espera Manter ou Desfazer. */
class EdicaoEmLinha {
	constructor(maestro) {
		this.maestro = maestro; this.sessoes = [];
		this.novo = vscode.window.createTextEditorDecorationType({ isWholeLine: true, backgroundColor: new vscode.ThemeColor('diffEditor.insertedLineBackground'), overviewRulerColor: new vscode.ThemeColor('editorOverviewRuler.addedForeground'), overviewRulerLane: vscode.OverviewRulerLane.Left });
		this.fazendo = vscode.window.createTextEditorDecorationType({ isWholeLine: true, backgroundColor: new vscode.ThemeColor('editor.selectionHighlightBackground') });
		this.mudouLentes = new vscode.EventEmitter(); this.onDidChangeCodeLenses = this.mudouLentes.event;
	}
	liga(ctx) {
		ctx.subscriptions.push(this.novo, this.fazendo, this.mudouLentes,
			vscode.languages.registerCodeLensProvider({ pattern: '**' }, this),
			vscode.workspace.onDidChangeTextDocument(e => this.acompanha(e)),
			vscode.workspace.onDidCloseTextDocument(d => { this.sessoes = this.sessoes.filter(s => s.uri !== d.uri.toString()); this.contexto(); }),
			vscode.window.onDidChangeVisibleTextEditors(() => this.pinta()), vscode.window.onDidChangeActiveTextEditor(() => this.contexto()),
			vscode.commands.registerCommand('batuta.linha.manter', id => this.mantem(id)), vscode.commands.registerCommand('batuta.linha.desfazer', id => this.desfaz(id)),
			vscode.commands.registerCommand('batuta.linha.ajustar', id => this.ajusta(id)));
	}
	async abre(texto) {
		const ed = vscode.window.activeTextEditor;
		if (!ed) { vscode.window.showInformationMessage('Abra um arquivo para editar com a IA.'); return; }
		const doc = ed.document;
		if (eSegredo(vscode.workspace.asRelativePath(doc.uri, false))) { vscode.window.showWarningMessage('Este arquivo costuma guardar senhas. A Batuta não envia o conteúdo dele por aqui.'); return; }
		// Selecao vira linhas inteiras: o modelo acerta melhor o recuo.
		let r = ed.selection.isEmpty ? new vscode.Range(ed.selection.active, ed.selection.active) : new vscode.Range(ed.selection.start.line, 0, ed.selection.end.character === 0 && ed.selection.end.line > ed.selection.start.line ? ed.selection.end.line - 1 : ed.selection.end.line, Number.MAX_SAFE_INTEGER);
		r = doc.validateRange(r);
		const pedido = texto ?? await vscode.window.showInputBox({ title: r.isEmpty ? `Escrever na linha ${r.start.line + 1}` : `Mudar as linhas ${r.start.line + 1} a ${r.end.line + 1}`, placeHolder: r.isEmpty ? 'O que devo escrever aqui?' : 'O que devo mudar neste trecho?', ignoreFocusOut: true });
		if (!pedido?.trim()) { return; }
		return this.pede(ed, r, pedido);
	}
	async pede(ed, r, pedido, antigo) {
		const doc = ed.document, versao = doc.version, trecho = doc.getText(r), v = volta(doc, r, 24000);
		const probl = vscode.languages.getDiagnostics(doc.uri).filter(d => d.range.intersection(r) && d.severity <= 1).slice(0, 10).map(d => `line ${d.range.start.line + 1}: ${d.message}`).join('\n');
		ed.setDecorations(this.fazendo, [r]);
		try {
			const novo = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Batuta: escrevendo', cancellable: true }, async (p, tk) => {
				const c = new AbortController(); tk.onCancellationRequested(() => c.abort());
				let n = 0;
				return soCodigo(await this.maestro.pedeSo({
					modelo: cfg().get('edicao.modelo'), sinal: c.signal, aoReceber: x => { if (x.tipo === 'texto') { n += x.texto.length; p.report({ message: `${n} caracteres` }); } },
					sistema: 'You edit code inside an editor. You receive a file with a marked region and an instruction. Answer with ONLY the text that replaces the region: no explanation, no code fences, no repetition of what is outside it. Keep indentation, style and line endings. If the region is empty, answer with what must be inserted at that point.',
					texto: `File: ${vscode.workspace.asRelativePath(doc.uri, false)} (${doc.languageId})\n<before>\n${v.antes}</before>\n<region>${trecho}</region>\n<after>${v.depois}\n</after>${probl ? `\n<problems>\n${probl}\n</problems>` : ''}\n\nInstruction: ${pedido}`,
				}));
			});
			if (!novo && !trecho) { vscode.window.showInformationMessage('O modelo não devolveu nada para escrever.'); return; }
			if (doc.version !== versao) { vscode.window.showWarningMessage('O arquivo mudou enquanto a IA escrevia. Nada foi aplicado: peça de novo.'); return; }
			const texto = doc.eol === vscode.EndOfLine.CRLF ? novo.replace(/\r?\n/g, '\r\n') : novo.replace(/\r\n/g, '\n');
			if (texto === trecho) { vscode.window.showInformationMessage('A IA não viu nada para mudar neste trecho.'); return; }
			const e = new vscode.WorkspaceEdit(); e.replace(doc.uri, r, texto);
			this.aplicando = true;
			const foi = await vscode.workspace.applyEdit(e).then(x => x, () => false); this.aplicando = false;
			if (!foi) { return; }
			ed.selection = new vscode.Selection(r.start, r.start);
			this.sessoes.push({ id: String(this.n = (this.n ?? 0) + 1), uri: doc.uri.toString(), ini: doc.offsetAt(r.start), novo: texto, antigo: antigo ?? trecho, pedido });
			this.pinta(); this.contexto();
		} catch (e) { if (e.name !== 'AbortError' && e.message !== 'parado') { vscode.window.showErrorMessage(`Batuta: ${e.message}`); } } finally { ed.setDecorations(this.fazendo, []); }
	}
	acompanha(e) {
		if (this.aplicando || !e.contentChanges.length) { return; }
		const u = e.document.uri.toString(), antes = this.sessoes.length;
		this.sessoes = this.sessoes.filter(s => {
			if (s.uri !== u) { return true; }
			for (const c of e.contentChanges) {
				if (c.rangeOffset + c.rangeLength <= s.ini && !(c.rangeOffset === s.ini)) { s.ini += c.text.length - c.rangeLength; }
				else if (c.rangeOffset < s.ini + s.novo.length) { return false; } // a pessoa mexeu no trecho: vale o que ela fez
			}
			return true;
		});
		if (antes || this.sessoes.length) { this.pinta(); this.contexto(); }
	}
	faixa(s, doc) { return new vscode.Range(doc.positionAt(s.ini), doc.positionAt(s.ini + s.novo.length)); }
	pinta() { for (const ed of vscode.window.visibleTextEditors) { ed.setDecorations(this.novo, this.sessoes.filter(s => s.uri === ed.document.uri.toString() && s.novo).map(s => this.faixa(s, ed.document))); } this.mudouLentes.fire(); }
	contexto() { const u = vscode.window.activeTextEditor?.document.uri.toString(); vscode.commands.executeCommand('setContext', 'batuta.edicaoAberta', this.sessoes.some(s => s.uri === u)); this.mudouLentes.fire(); }
	provideCodeLenses(doc) {
		return this.sessoes.filter(s => s.uri === doc.uri.toString()).flatMap(s => { const r = new vscode.Range(doc.positionAt(s.ini), doc.positionAt(s.ini)); return [['$(check) Manter', 'manter'], ['$(discard) Desfazer', 'desfazer'], ['$(edit) Ajustar o pedido', 'ajustar']].map(([title, c]) => new vscode.CodeLens(r, { title, command: `batuta.linha.${c}`, arguments: [s.id] })); });
	}
	acha(id) { const u = vscode.window.activeTextEditor?.document.uri.toString(); return id ? this.sessoes.find(s => s.id === id) : this.sessoes.find(s => s.uri === u); }
	mantem(id) { const s = this.acha(id); this.sessoes = this.sessoes.filter(x => x !== s); this.pinta(); this.contexto(); }
	async desfaz(id) {
		const s = this.acha(id); if (!s) { return; }
		const doc = await vscode.workspace.openTextDocument(vscode.Uri.parse(s.uri)), r = this.faixa(s, doc);
		this.sessoes = this.sessoes.filter(x => x !== s);
		if (doc.getText(r) === s.novo) { const e = new vscode.WorkspaceEdit(); e.replace(doc.uri, r, s.antigo); await vscode.workspace.applyEdit(e); }
		this.pinta(); this.contexto();
		return new vscode.Range(r.start, doc.positionAt(s.ini + s.antigo.length));
	}
	async ajusta(id) {
		const s = this.acha(id); if (!s) { return; }
		const novo = await vscode.window.showInputBox({ title: 'Ajustar o pedido', value: s.pedido, ignoreFocusOut: true }); if (!novo?.trim()) { return; }
		const r = await this.desfaz(s.id), ed = vscode.window.visibleTextEditors.find(e => e.document.uri.toString() === s.uri);
		if (ed && r) { await this.pede(ed, r, novo); }
	}
}

/** Completar enquanto se digita. Vem desligado: cada parada do teclado e um pedido pago. */
class Completar {
	constructor(maestro, log) { this.maestro = maestro; this.log = log; this.ultimo = null; }
	async provideInlineCompletionItems(doc, pos, ctx, tk) {
		const c = cfg();
		if (!c.get('completar.ligado') && ctx.triggerKind !== vscode.InlineCompletionTriggerKind.Invoke) { return; }
		if ((c.get('completar.linguagensDesligadas') ?? []).includes(doc.languageId) || eSegredo(doc.uri.path) || doc.uri.scheme === 'output') { return; }
		const r = new vscode.Range(pos, pos), v = volta(doc, r, 6000), chave = `${doc.uri}|${doc.offsetAt(pos)}|${v.antes.slice(-300)}`;
		if (this.ultimo?.chave === chave) { return this.ultimo.item(r); }
		// Continuou digitando o que a sugestao ja dizia: aproveita, sem pedir de novo.
		if (this.ultimo && this.ultimo.uri === String(doc.uri) && v.antes.startsWith(this.ultimo.antes) && this.ultimo.texto.startsWith(v.antes.slice(this.ultimo.antes.length)) && v.antes.length > this.ultimo.antes.length) { const t = this.ultimo.texto.slice(v.antes.length - this.ultimo.antes.length); return t ? [new vscode.InlineCompletionItem(t, r)] : undefined; }
		await new Promise(ok => setTimeout(ok, c.get('completar.espera') ?? 400));
		if (tk.isCancellationRequested) { return; }
		const a = new AbortController(); tk.onCancellationRequested(() => a.abort());
		try {
			const t = soCodigo(await this.maestro.pedeSo({ modelo: c.get('completar.modelo'), sinal: a.signal, maximo: 4000, sistema: 'You complete code at the cursor. Answer with ONLY the text to insert at <cursor/>: usually the rest of the line or a short block. No explanation, no code fences, never repeat text that is already before or after the cursor. If nothing useful fits, answer with nothing.', texto: `${vscode.workspace.asRelativePath(doc.uri, false)} (${doc.languageId})\n${v.antes}<cursor/>${v.depois}` })).replace(/\s+$/, '');
			if (tk.isCancellationRequested || !t.trim()) { return; }
			this.ultimo = { chave, uri: String(doc.uri), antes: v.antes, texto: t, item: x => [new vscode.InlineCompletionItem(t, x)] };
			return this.ultimo.item(r);
		} catch (e) { if (!tk.isCancellationRequested) { this.log.warn(`Completar: ${e.message}`); } }
	}
}
module.exports = { EdicaoEmLinha, Completar, soCodigo };
