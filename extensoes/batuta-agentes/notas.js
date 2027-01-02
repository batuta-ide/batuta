'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const limpa = t => String(t).replace(/[\x00-\x08\x0b-\x1f]/g, '').slice(0, 4000);

/** Notas presas as linhas, na revisao ou no arquivo. Ficam guardadas ate a pessoa mandar todas juntas para um agente. */
class Notas {
	constructor(ctx, trabalhos) {
		Object.assign(this, { ctx, trabalhos, l: new Map() }); const S = ctx.subscriptions, k = this.k = vscode.comments.createCommentController('batuta.notas', 'Notas para o agente'); k.options = { prompt: 'O que o agente deve fazer aqui?', placeHolder: 'Escreva a nota. Ela fica guardada até você mandar.' };
		k.commentingRangeProvider = { provideCommentingRanges: d => !/^(output|comment|vscode-terminal|walkThrough|vscode-settings|vscode-interactive.*|batuta-agente)$/.test(d.uri.scheme) && d.lineCount ? [new vscode.Range(0, 0, d.lineCount - 1, 0)] : [] };
		const b = this.barra = vscode.window.createStatusBarItem('batuta.notas', vscode.StatusBarAlignment.Left, -40); b.name = 'Notas para o agente'; b.command = 'batuta.notasMandar'; S.push(k, b);
		for (const x of ctx.workspaceState.get('notas', [])) { try { this.poe(vscode.Uri.parse(x.u), new vscode.Range(x.a, 0, x.b, 0), x.t); } catch { /* nota antiga */ } } this.pinta();
	}
	poe(uri, faixa, texto) { const t = this.k.createCommentThread(uri, faixa, []); this.enche(t, texto); return t; }
	enche(t, texto) { t.comments = [{ body: new vscode.MarkdownString().appendText(limpa(texto)), mode: vscode.CommentMode.Preview, author: { name: 'Você' }, contextValue: 'nota' }]; t.contextValue = 'guardada'; t.label = 'Nota para o agente'; t.canReply = false; t.collapsibleState = vscode.CommentThreadCollapsibleState.Expanded; this.l.set(t, limpa(texto)); }
	guarda() { void this.ctx.workspaceState.update('notas', [...this.l].map(([t, x]) => ({ u: t.uri.toString(), a: t.range.start.line, b: t.range.end.line, t: x }))); this.pinta(); }
	pinta() { const n = this.l.size; this.barra.text = `$(comment-draft) ${n} ${n > 1 ? 'notas' : 'nota'}`; this.barra.tooltip = 'Mandar as notas para um agente'; n ? this.barra.show() : this.barra.hide(); void vscode.commands.executeCommand('setContext', 'batuta.notas', n); }
	tira(t) { t.dispose(); this.l.delete(t); this.guarda(); }
	/** Cada nota com o arquivo, a linha e o codigo que ela aponta. */
	async texto() {
		const o = []; for (const [t, x] of [...this.l].sort(([a], [b]) => a.uri.path.localeCompare(b.uri.path) || a.range.start.line - b.range.start.line)) {
			const d = await vscode.workspace.openTextDocument(t.uri).then(y => y, () => null), a = t.range.start.line, b = t.range.end.line, antes = ['git', 'batuta-antes', 'batuta-ponto'].includes(t.uri.scheme); let c = vscode.workspace.asRelativePath(t.uri, false); if (t.uri.scheme === 'batuta-antes' || t.uri.scheme === 'batuta-ponto') { c = t.uri.path.slice(1); }
			const tr = this.trabalhos.lista.find(y => t.uri.fsPath.startsWith(y.pasta)); if (tr && /^([\\/]|[a-z]:)/i.test(c)) { c = t.uri.fsPath.slice(tr.pasta.length + 1); }
			o.push(`${o.length + 1}. ${c}, ${a === b ? `linha ${a + 1}` : `linhas ${a + 1} a ${b + 1}`}${antes ? ' (na versão anterior)' : ''}: ${x}${d && a < d.lineCount ? `\n\`\`\`\n${d.getText(new vscode.Range(a, 0, Math.min(b, a + 30, d.lineCount - 1), 9999)).slice(0, 2500)}\n\`\`\`` : ''}`);
		} return o.join('\n\n');
	}
	comandos(comando) {
		comando('notaGuardar', r => { if (!r?.text?.trim()) { return; } this.enche(r.thread, r.text.trim()); this.guarda(); }); comando('notaApagar', x => this.tira(x?.thread ?? x));
		comando('notaEditar', async t => { const x = await vscode.window.showInputBox({ title: 'Nota para o agente', value: this.l.get(t) }); if (x?.trim()) { this.enche(t, x.trim()); this.guarda(); } });
		comando('notaNova', () => vscode.commands.executeCommand('workbench.action.addComment')); comando('notasLimpar', async () => { if (this.l.size && await vscode.window.showWarningMessage(`Apagar ${this.l.size > 1 ? `as ${this.l.size} notas` : 'a nota'}?`, { modal: true }, 'Apagar') === 'Apagar') { for (const t of [...this.l.keys()]) { this.tira(t); } } });
		comando('notasMandar', async () => {
			if (!this.l.size) { vscode.window.showInformationMessage('Nenhuma nota guardada. Clique no + ao lado do número da linha para escrever uma.'); return; } const n = this.l.size, T = this.trabalhos, donos = new Set([...this.l.keys()].map(t => T.lista.filter(y => t.uri.fsPath.startsWith(y.pasta)).sort((a, b) => b.pasta.length - a.pasta.length)[0]));
			const t = donos.size === 1 ? [...donos][0] : undefined, d = maquina.existe ? await T.destino(`Mandar ${n} ${n > 1 ? 'notas' : 'nota'} para quem?`, t) : { nova: true }; if (!d) { return; }
			if (await T.entrega(d, `Notas da minha revisão. Trate uma por uma, no lugar que cada uma aponta, e diga no fim o que fez em cada.\n\n${await this.texto()}`, { t, titulo: `${n} ${n > 1 ? 'notas' : 'nota'} de revisão` })) { for (const x of [...this.l.keys()]) { this.tira(x); } }
		});
	}
}
module.exports = { Notas };
