'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const acp = require('./nucleo/acp');

/** As contas de IA que a pessoa ja tem. Cada programa oficial faz o proprio login; aqui so guardamos como abrir. */
class Contas {
	constructor(ctx, log) { Object.assign(this, { ctx, log, pasta: maquina.existe ? ctx.globalStorageUri.fsPath : '' }); }
	get existe() { return !!acp.existe && !!this.pasta; }
	lista() { return this.existe ? Object.values(this.ctx.globalState.get('contas', {})) : []; }
	acha(id) { return this.lista().find(c => c.id === id); }
	async guarda(c) { await this.ctx.globalState.update('contas', { ...this.ctx.globalState.get('contas', {}), [c.id]: c }); }
	async tira(id) { const t = { ...this.ctx.globalState.get('contas', {}) }; delete t[id]; await this.ctx.globalState.update('contas', t); if (/^[\w.-]+$/.test(id) && !id.startsWith('.')) { await vscode.workspace.fs.delete(vscode.Uri.joinPath(this.ctx.globalStorageUri, 'agentes', id), { recursive: true }).then(undefined, () => { }); } }
	async registro() { if (this.reg && Date.now() - this.regEm < 36e5) { return this.reg; } this.reg = await acp.registro(); this.regEm = Date.now(); return this.reg; }

	/** Instala, abre, entra e so guarda a conta depois de conseguir comecar uma conversa de verdade. */
	async conecta(id, raiz) {
		const a = (await this.registro()).find(x => x.id === id); if (!a) { throw new Error('Este agente não está no registro.'); }
		const f = a.forma, de = f.tipo === 'programa' ? new URL(f.archive).host + new URL(f.archive).pathname : `${f.tipo === 'npx' ? 'npm' : 'PyPI'}: ${f.package}`;
		if (!this.acha(id) || this.acha(id).versao !== a.versao) {
			const s = await vscode.window.showInformationMessage(`Conectar ${a.nome}?`, { modal: true, detail: `A Batuta baixa o programa oficial do registro de agentes e abre neste computador. Quem pede o login é ele: a Batuta não vê a sua senha.\n\n${a.conta}\nVersão ${a.versao}\nOrigem: ${de}${f.tipo === 'programa' && !f.sha256 ? '\n\nEste fabricante não publica a assinatura do arquivo no registro, então não dá para conferir.' : ''}` }, 'Conectar');
			if (s !== 'Conectar') { return null; }
		}
		return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Conectando ${a.nome}`, cancellable: true }, async (p, cancela) => {
			const corta = new AbortController(); cancela.onCancellationRequested(() => corta.abort());
			p.report({ message: 'preparando o programa' });
			let antes = 0;
			const programa = await acp.instala(a, vscode.Uri.joinPath(this.ctx.globalStorageUri, 'agentes').fsPath, x => { if (x.total) { const n = Math.floor(x.feito / x.total * 100); if (n > antes) { p.report({ message: `baixando ${n}%`, increment: n - antes }); antes = n; } } }, corta.signal);
			const pasta = raiz || maquina.casa(), conta = { id: a.id, nome: a.nome, conta: a.conta, versao: a.versao, programa: { comando: programa.comando, args: programa.args, env: programa.env }, quando: Date.now(), modelos: [] };
			p.report({ message: f.tipo === 'programa' ? 'abrindo' : 'abrindo (na primeira vez o programa ainda é baixado)' });
			let e = await this.abre(conta, pasta); const fecha = () => e.para(); corta.signal.addEventListener('abort', fecha);
			try {
				let s;
				for (let i = 0; !s; i++) {
					try { s = await e.sessao(); }
					catch (x) {
						if (corta.signal.aborted) { return null; }
						if (x.codigo !== acp.PRECISA_ENTRAR || i > 3) { throw x; }
						p.report({ message: 'espera você entrar' });
						const m = await this.escolheEntrada(a.nome, e.entradas); if (!m) { return null; }
						if (m.type === 'terminal') { e.para(); if (!await this.entraNoTerminal(conta, m, pasta)) { throw new Error(`O login de ${a.nome} não terminou.`); } e = await this.abre(conta, pasta); }
						else { p.report({ message: 'termine o login na página que abriu' }); await e.entra(m.id); }
					}
				}
				conta.modelos = this.modelosDe(s); conta.padrao = s.configOptions?.find(o => o.category === 'model')?.currentValue;
				await this.guarda(conta); return conta;
			} catch (x) { if (corta.signal.aborted) { return null; } throw x; } finally { e.para(); }
		});
	}
	abre(conta, raiz, h = { permite: async () => ({ outcome: { outcome: 'cancelled' } }) }) { const e = new acp.Externo(conta.nome, conta.programa, raiz, h, this.ctx.extension.packageJSON.version); return e.liga().catch(x => { e.para(); throw x; }); }
	modelosDe(s) { return acp.opcoesDe(s.configOptions?.find(o => o.category === 'model')).slice(0, 100).map(o => ({ id: String(o.value), nome: o.name, descricao: o.description ?? '' })); }
	async escolheEntrada(nome, l) {
		if (!l.length) { throw new Error(`${nome} pede login, mas não disse como. Entre pelo programa dele num terminal e tente de novo.`); }
		if (l.length === 1) { return l[0]; }
		return (await vscode.window.showQuickPick(l.map(m => ({ label: m.name, detail: m.description ?? undefined, m })), { title: `Como entrar em ${nome}?`, ignoreFocusOut: true }))?.m;
	}
	entraNoTerminal(conta, m, pasta) {
		return new Promise(ok => {
			const t = vscode.window.createTerminal({ name: `Entrar: ${conta.nome}`, shellPath: conta.programa.comando, shellArgs: [...conta.programa.args, ...(m.args ?? [])], env: { ...conta.programa.env, ...(m.env ?? {}) }, cwd: pasta });
			t.show(); const d = vscode.window.onDidCloseTerminal(x => { if (x === t) { d.dispose(); ok(x.exitStatus?.code === 0); } });
		});
	}
}
module.exports = { Contas };
