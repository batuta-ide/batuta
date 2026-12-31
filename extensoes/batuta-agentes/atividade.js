'use strict';
const vscode = require('vscode');
const { eSegredo } = require('./nucleo/politica');

/** O que a pessoa andou fazendo no editor, para o agente entender "isto aqui". Fica so na memoria e nunca guarda arquivos de senha. */
class Atividade {
	constructor(ctx, host, maestro, terminais) {
		Object.assign(this, { host, maestro, terminais, l: [], erros: new Map() }); this.mudou = new vscode.EventEmitter(); this.aoMudar = this.mudou.event;
		ctx.subscriptions.push(this.mudou, vscode.window.onDidChangeActiveTextEditor(e => { const c = e && this.nome(e.document); if (c) { this.poe({ tipo: 'abriu', c }); } }),
			vscode.workspace.onDidChangeTextDocument(e => {
				const c = e.contentChanges.length && !maestro.conversas.some(x => x.trabalhando) && this.nome(e.document); if (!c) { return; }
				const n = e.contentChanges.map(x => x.range.start.line), a = Math.min(...n), b = Math.max(...e.contentChanges.map(x => x.range.start.line + x.text.split('\n').length - 1)), u = this.l.findLast(x => x.tipo === 'editou' && x.c === c);
				if (u && Date.now() - u.t < 3 * 60000) { u.a = Math.min(u.a, a); u.b = Math.max(u.b, b); u.t = Date.now(); u.n += 1; } else { this.poe({ tipo: 'editou', c, a, b, n: 1 }); } this.mudou.fire(c);
			}),
			vscode.languages.onDidChangeDiagnostics(e => { for (const u of e.uris) { const c = this.nomeUri(u); if (!c) { continue; } const n = vscode.languages.getDiagnostics(u).filter(d => d.severity === 0), antes = this.erros.get(c) ?? 0; this.erros.set(c, n.length); if (n.length > antes) { this.poe({ tipo: 'erro', c, texto: `${n[0].range.start.line + 1}: ${n[0].message.replace(/\s+/g, ' ').slice(0, 300)}` }); } } }));
	}
	nomeUri(u) { if (vscode.workspace.getWorkspaceFolder(u) !== this.host.pasta || !this.host.pasta) { return ''; } const c = vscode.workspace.asRelativePath(u, false); return eSegredo(c) || /(^|\/)(node_modules|\.git)\//.test(c) ? '' : c; }
	nome(d) { return this.nomeUri(d.uri); }
	poe(x) { const u = this.l.at(-1); if (u && u.tipo === x.tipo && u.c === x.c && x.tipo !== 'editou') { Object.assign(u, x, { t: Date.now() }); return; } this.l.push({ ...x, t: Date.now() }); if (this.l.length > 120) { this.l.shift(); } }
	/** Os trechos mexidos, com duas linhas em volta. */
	async trechos(desde, max = 6) {
		const o = []; for (const x of this.l.filter(y => y.tipo === 'editou' && y.t >= desde).slice(-max)) { const t = await this.host.ler(x.c).catch(() => null); if (t === null || t.includes('\0')) { continue; } const l = t.split(/\r?\n/), a = Math.max(0, x.a - 2), b = Math.min(l.length, x.b + 3, a + 80); o.push(`<edited path="${x.c}" lines="${a + 1}-${b}">\n${l.slice(a, b).map((y, i) => `${a + i + 1}\t${y.slice(0, 400)}`).join('\n')}\n</edited>`); } return o.join('\n');
	}
	async texto(minutos = 15) {
		const desde = Date.now() - Math.max(1, Math.min(240, minutos)) * 60000, ha = t => `${Math.max(1, Math.round((Date.now() - t) / 60000))} min ago`, l = this.l.filter(x => x.t >= desde).slice(-40).map(x => `- ${ha(x.t)}: ${{ abriu: `opened ${x.c}`, editou: `edited ${x.c}, lines ${x.a + 1} to ${x.b + 1}`, erro: `error in ${x.c}:${x.texto}` }[x.tipo]}`), f = this.terminais.ultimaFalha();
		return [l.join('\n'), await this.trechos(desde), f && f.quando >= desde ? `Last failed command:\n$ ${f.comando}\n${f.saida.slice(-4000)}\n[exit code ${f.codigo}]` : ''].filter(Boolean).join('\n\n');
	}
}
module.exports = { Atividade };
