'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const { semChaves } = require('./nucleo/vigia');
const cfg = () => vscode.workspace.getConfiguration('batuta');
const NOME = 'Agente da Batuta', IGNORA = new Set([undefined, 0, 130, 143]);

/**
 * O terminal integrado e dos dois: a pessoa ve e pode responder ao que o agente roda, e o agente le o que a pessoa rodou.
 * Depende da integracao com o shell, que o editor liga sozinho. Sem ela, o comando roda escondido, como antes.
 */
class Terminais {
	constructor(ctx, host, log) {
		Object.assign(this, { host, log, livres: [], historico: [], fundos: new Map(), nossas: new WeakSet(), serie: 0 });
		this.falhou = new vscode.EventEmitter(); this.aoFalhar = this.falhou.event;
		if (!maquina.existe || !vscode.window.onDidStartTerminalShellExecution) { return; }
		const b = this.barra = vscode.window.createStatusBarItem('batuta.falha', vscode.StatusBarAlignment.Left, -50); b.name = 'Falha no terminal'; b.command = 'batuta.explicarFalha'; b.backgroundColor = new vscode.ThemeColor('statusBarItem.errorBackground');
		ctx.subscriptions.push(this.falhou, b, vscode.window.onDidStartTerminalShellExecution(e => this.comecou(e)), vscode.window.onDidEndTerminalShellExecution(e => this.acabou(e)),
			vscode.window.onDidCloseTerminal(t => { this.livres = this.livres.filter(x => x !== t); for (const [k, f] of this.fundos) { if (f.t === t) { this.fundos.delete(k); } } }));
	}
	get liga() { return cfg().get('terminal.usar') !== false && !!this.barra && !this.semIntegracao; }

	async comecou(e) {
		if (this.nossas.has(e.terminal)) { return; }
		const r = { comando: e.execution.commandLine.value.trim(), pasta: e.execution.cwd?.fsPath ?? '', terminal: e.terminal.name, quando: Date.now(), saida: '', codigo: undefined, e: e.execution };
		if (!r.comando) { return; } this.historico.push(r); if (this.historico.length > 40) { this.historico.shift(); } this.barra.hide();
		r.lido = (async () => { for await (const d of e.execution.read()) { r.saida = (r.saida + maquina.semCor(d)).slice(-60000); } })().catch(() => { });
	}
	async acabou(e) {
		const r = this.historico.find(x => x.e === e.execution); if (!r) { return; } r.codigo = e.exitCode; r.fim = Date.now();
		await Promise.race([r.lido, new Promise(o => setTimeout(o, 800))]); r.e = undefined;
		if (IGNORA.has(r.codigo) || !r.saida.trim()) { return; }
		this.falhou.fire(r);
		if (cfg().get('terminal.oferecer') !== false) { this.barra.text = '$(error) Comando falhou: explicar'; this.barra.tooltip = `${r.comando}\nCódigo de saída ${r.codigo}. Clique para o agente explicar e consertar.`; this.barra.show(); clearTimeout(this.t); this.t = setTimeout(() => this.barra.hide(), 60000); }
	}
	ultimaFalha() { return this.historico.findLast(r => !IGNORA.has(r.codigo)); }
	/** O texto que o agente recebe. */
	ler(n = 3, soFalhas = false) {
		return this.historico.filter(r => !soFalhas || !IGNORA.has(r.codigo)).slice(-n).map(r => `$ ${r.comando}\n${r.pasta && r.pasta !== this.host.raiz ? `[in ${r.pasta}]\n` : ''}${r.saida.trimEnd().slice(-15000)}\n[${r.fim ? `exit code ${r.codigo ?? 'unknown'}` : 'still running'}, terminal "${r.terminal}", ${Math.round((Date.now() - r.quando) / 1000)} s ago]`).join('\n\n');
	}

	/** Um terminal nosso, parado na raiz do projeto e com a integracao pronta. */
	async pega(nome) {
		const raiz = this.host.raiz;
		if (!nome) { for (let t; (t = this.livres.pop());) { if (t.exitStatus === undefined && t.shellIntegration && (!t.shellIntegration.cwd || t.shellIntegration.cwd.fsPath === raiz)) { return t; } t.dispose(); } }
		const t = vscode.window.createTerminal({ name: nome ?? NOME, cwd: raiz, isTransient: true, iconPath: new vscode.ThemeIcon('hubot'), color: new vscode.ThemeColor('terminal.ansiMagenta'), env: { CI: '1', PAGER: 'cat', GIT_PAGER: 'cat', GIT_EDITOR: 'true' } });
		this.nossas.add(t);
		if (cfg().get('terminal.mostrar') !== false) { t.show(true); }
		if (!t.shellIntegration) {
			const ok = await new Promise(o => { const d = vscode.window.onDidChangeTerminalShellIntegration(e => { if (e.terminal === t) { fim(true); } }), r = setTimeout(() => fim(!!t.shellIntegration), 6000), fim = v => { clearTimeout(r); d.dispose(); o(v); }; });
			if (!ok) { t.dispose(); this.semIntegracao = true; this.log.warn('O shell não avisou que está pronto: os comandos dos agentes rodam fora do terminal até a próxima abertura.'); return null; }
		}
		return t;
	}
	/** Mesmo contrato de maquina.comando. */
	async roda(comando, o = {}) {
		// Varias linhas, ou uma pasta que nao e a aberta, seguem pelo caminho escondido.
		if (!this.liga || /[\r\n]/.test(comando) || !this.host.podeRodar) { return this.host.comando(comando, o); }
		const { limite = 180000, fundo, sinal, aoSair } = o, t = await this.pega(fundo ? `${NOME}: ${comando.slice(0, 30)}` : undefined);
		if (!t) { return this.host.comando(comando, o); } if (sinal?.aborted) { this.livres.push(t); return { saida: '', codigo: 130 }; }
		let saida = '', estourou = false, solto = false; const pid = ++this.serie;
		return new Promise(ok => {
			const x = t.shellIntegration.executeCommand(comando);
			const lido = (async () => { for await (const d of x.read()) { const y = maquina.semCor(d); saida = saida.length < 2e6 ? saida + y : saida.slice(-1e6) + y; if (solto) { const f = this.fundos.get(pid); if (f) { f.saida = saida.slice(-60000); } } else { aoSair?.(y); } } })().catch(() => { });
			const para = () => { t.sendText('\x03', false); setTimeout(() => { if (!acabou) { t.dispose(); } }, 2500); };
			let acabou = false;
			const fim = codigo => { if (acabou) { return; } acabou = true; clearTimeout(relogio); d.dispose(); f.dispose(); sinal?.removeEventListener('abort', para); if (solto) { const y = this.fundos.get(pid); if (y) { y.codigo = codigo ?? 'desconhecido'; } return; } Promise.race([lido, new Promise(r => setTimeout(r, 700))]).then(() => { if (t.exitStatus === undefined) { this.livres.push(t); } ok({ saida, codigo, estourou }); }); };
			const d = vscode.window.onDidEndTerminalShellExecution(e => { if (e.execution === x) { fim(e.exitCode); } }), f = vscode.window.onDidCloseTerminal(y => { if (y === t) { fim(t.exitStatus?.code ?? 130); } });
			const relogio = setTimeout(() => { if (fundo) { solto = true; sinal?.removeEventListener('abort', para); this.fundos.set(pid, { t, comando, saida, quando: Date.now() }); ok({ saida, fundo: true, pid }); } else { estourou = true; para(); } }, fundo ? Math.min(limite, 8000) : limite);
			sinal?.addEventListener('abort', para, { once: true });
		});
	}
	processos(acao, pid) {
		if (acao === 'list') { return [...this.fundos].map(([k, f]) => `pid ${k}: ${f.comando} [${f.codigo === undefined ? 'running' : `ended, exit code ${f.codigo}`}]`).join('\n'); }
		const f = this.fundos.get(pid); if (!f) { return null; }
		if (acao === 'stop') { this.fundos.delete(pid); f.t.dispose(); return `Stopped ${f.comando}.`; } return `${f.saida.trimEnd()}\n[${f.codigo === undefined ? 'still running' : `ended, exit code ${f.codigo}`}]`;
	}
}

/** Conversar com os agentes sem sair do terminal: um perfil a mais na lista de terminais. */
class Conversa {
	constructor(maestro) { this.maestro = maestro; this.sai = new vscode.EventEmitter(); this.fecha = new vscode.EventEmitter(); this.onDidWrite = this.sai.event; this.onDidClose = this.fecha.event; this.linha = ''; this.antes = []; this.n = 0; this.visto = new Map(); }
	open() {
		this.poe('\x1b[1mBatuta\x1b[0m  Escreva o pedido e aperte Enter. Ctrl+C para o agente, Ctrl+D fecha.\r\n');
		this.d = this.maestro.evento(m => { if (this.c && m.c === this.c.id) { this.recebe(m); } }); void this.maestro.pronto.then(() => this.pronto());
	}
	close() { this.d?.dispose(); if (this.c?.trabalhando) { this.maestro.para(this.c); } }
	poe(t) { this.sai.fire(t); }
	pronto() { this.poe(`\r\n\x1b[35m>\x1b[0m ${this.linha}`); }
	handleInput(t) {
		if (t === '\x04') { this.fecha.fire(); return; }
		if (t === '\x03') { if (this.c?.trabalhando) { this.maestro.para(this.c); } else { this.linha = ''; this.poe('^C'); this.pronto(); } return; }
		if (this.pede) { const i = this.pede; if (/^[sSyY]$/.test(t)) { this.pede = null; this.poe('sim\r\n'); this.maestro.responde(i.id, { sim: true }); } else if (/^[nN]$/.test(t)) { this.pede = null; this.poe('não\r\n'); this.maestro.responde(i.id, { sim: false }); } return; }
		if (t === '\x1b[A' || t === '\x1b[B') { this.n = Math.max(0, Math.min(this.antes.length, this.n + (t === '\x1b[A' ? -1 : 1))); this.troca(this.antes[this.n] ?? ''); return; }
		if (t.startsWith('\x1b')) { return; }
		for (const x of t) { if (x === '\r') { void this.envia(); return; } if (x === '\x7f') { if (this.linha) { this.troca([...this.linha].slice(0, -1).join('')); } } else if (x >= ' ') { this.linha += x; this.poe(x); } }
	}
	troca(t) { this.linha = t; this.poe(`\r\x1b[J\x1b[35m>\x1b[0m ${t}`); }
	async envia() {
		const t = this.linha.trim(); this.linha = ''; if (!t) { this.pronto(); return; } this.antes.push(t); this.n = this.antes.length; this.poe('\r\n');
		if (this.pergunta) { const i = this.pergunta; this.pergunta = null; this.maestro.responde(i.id, { resposta: i.pergunta.opcoes?.[+t - 1] ?? t }); return; }
		if (!this.c || !this.maestro.conversa(this.c.id)) { const a = this.maestro.atual; this.c = this.maestro.nova('Jarvis', true); if (a) { this.maestro.atual = a; void this.maestro.resumo(true); } }
		try { await this.maestro.manda(t, { conversa: this.c }); } catch (e) { this.poe(`\x1b[31m${e.message}\x1b[0m`); } this.pronto();
	}
	recebe(m) {
		if (m.t === 'delta') { const i = this.c.itens.find(x => x.id === m.id); if (i?.tipo === 'texto') { this.poe(semChaves(m.texto).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '').replace(/\n/g, '\r\n')); } return; }
		const i = m.item; if (!i || (m.t !== 'item' && m.t !== 'muda') || i.tipo === 'usuario') { return; }
		if (i.tipo === 'ferramenta') {
			const k = `${i.estado}`; if (this.visto.get(i.id) === k) { return; } this.visto.set(i.id, k);
			if (i.estado === 'esperando' && i.pergunta) { this.pergunta = i; this.poe(`\r\n\x1b[33m${i.pergunta.texto}\x1b[0m\r\n${(i.pergunta.opcoes ?? []).map((o, n) => `  ${n + 1}. ${o}`).join('\r\n')}\r\n> `); }
			else if (i.estado === 'esperando') { this.pede = i; this.poe(`\r\n\x1b[33m${i.rotulo}: ${String(i.resumo).replace(/[\x00-\x1f\x7f]/g, ' ')}\x1b[0m${i.por ? `\r\n(${i.por})` : ''}\r\nPermitir? [s/n] `); }
			else if (i.estado === 'rodando' && i.resumo) { this.poe(`\r\n\x1b[2m${i.rotulo}: ${String(i.resumo).replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, 200)}\x1b[0m\r\n`); } else if (i.estado === 'erro' || i.estado === 'negado') { this.poe(`\x1b[31m${i.estado === 'erro' ? 'falhou' : 'não permitido'}\x1b[0m\r\n`); }
		} else if (m.t === 'item' && ['aviso', 'erro', 'semchave'].includes(i.tipo)) { this.poe(`\r\n\x1b[33m${String(i.texto).replace(/\r?\n/g, '\r\n')}\x1b[0m\r\n`); }
	}
}
module.exports = { Terminais, Conversa, NOME };
