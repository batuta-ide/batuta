'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const J = vscode.Uri.joinPath;

/** A linguagem Aft vem dentro da Batuta: abre o pacote na primeira vez e deixa o comando pronto no terminal e nos agentes. */
class Aft {
	constructor(ctx, log) { Object.assign(this, { ctx, log, programa: '', versao: '' }); }
	get existe() { return !!maquina.existe && !!this.programa; }
	async liga() {
		if (!maquina.existe) { return; }
		const fs = require('fs'), path = require('path'), { abre } = require('./nucleo/baixa'), exe = process.platform === 'win32' ? 'aft.exe' : 'aft';
		const base = path.join(maquina.casa(), '.batuta', 'aft'), dentro = J(this.ctx.extensionUri, 'motor').fsPath;
		let info = null; try { info = JSON.parse(fs.readFileSync(path.join(dentro, 'aft.json'), 'utf8')); } catch { /* este sistema nao tem pacote pronto */ }
		if (info) {
			const pasta = path.join(base, info.versao), p = path.join(pasta, 'aft', exe);
			if (!fs.existsSync(p)) {
				await abre(path.join(dentro, info.arquivo), `${pasta}.novo`); await fs.promises.rm(pasta, { recursive: true, force: true }); await fs.promises.rename(`${pasta}.novo`, pasta);
				for (const n of await fs.promises.readdir(base)) { if (n !== info.versao && /^\d/.test(n)) { await fs.promises.rm(path.join(base, n), { recursive: true, force: true }).catch(() => { }); } }
			}
			if (fs.existsSync(p)) { this.programa = p; this.versao = info.versao; this.propria = true; }
		}
		// Uma Aft instalada pela pessoa vale mais que a nossa, se for mais nova.
		const dela = maquina.qual(exe.replace('.exe', '')) || [path.join(maquina.casa(), '.aft', 'bin', exe), path.join(maquina.casa(), '.aft', 'Scripts', exe)].find(x => fs.existsSync(x));
		if (dela && dela !== this.programa) { const v = await this.pergunta(dela); if (v && (!this.versao || maior(v, this.versao))) { Object.assign(this, { programa: dela, versao: v, propria: false }); } }
		if (!this.programa) { return; }
		// A extensao da linguagem le este nome; o terminal e os comandos dos agentes recebem a pasta no PATH.
		process.env.BATUTA_AFT = this.programa;
		const d = path.dirname(this.programa); this.ctx.environmentVariableCollection.description = 'Deixa o comando aft disponível'; if (this.propria) { this.ctx.environmentVariableCollection.prepend('PATH', d + path.delimiter, { applyAtProcessCreation: true, applyAtShellIntegration: true }); } else { this.ctx.environmentVariableCollection.append('PATH', path.delimiter + d); }
		const k = Object.keys(process.env).find(x => x.toUpperCase() === 'PATH') ?? 'PATH'; if (!(process.env[k] ?? '').split(path.delimiter).includes(d)) { process.env[k] = this.propria ? `${d}${path.delimiter}${process.env[k] ?? ''}` : `${process.env[k] ?? ''}${path.delimiter}${d}`; }
	}
	pergunta(p) { return this.roda(['--version'], { programa: p, limite: 8000 }).then(r => /v(\d+\.\d+\.\d+)/.exec(r.saida)?.[1] ?? '', () => ''); }
	roda(args, { raiz, programa = this.programa, limite = 120000, sinal } = {}) {
		if (!programa) { return Promise.reject(new Error('A Aft não está instalada neste computador. Veja aft-lang.com.br/baixar.')); }
		return new Promise(ok => { const f = require('child_process').execFile(programa, args, { cwd: raiz || maquina.casa(), timeout: limite, signal: sinal, maxBuffer: 2e7, windowsHide: true, env: maquina.limpaEnv({ NO_COLOR: '1', PYTHONIOENCODING: 'utf-8' }) }, (e, o, x) => ok({ codigo: e ? typeof e.code === 'number' ? e.code : 1 : 0, saida: `${o}${x}` || e?.message || '' })); f.stdin?.end(); }); // entrada fechada: nenhum comando fica esperando resposta
	}
	/** A ferramenta "aft" dos agentes. */
	async usa(acao, alvo, raiz, sinal) {
		const { dentro } = require('./nucleo/politica');
		if (acao === 'guide') { return this.roda(['guia', ...(alvo ? [alvo] : [])], { raiz, sinal }); }
		if (acao === 'explain') { return this.roda(['explain', alvo], { raiz, sinal }); }
		const p = dentro(alvo || '.'); if (p === null) { throw new Error('O caminho precisa ficar dentro do projeto.'); }
		if (acao === 'run' && !p) { throw new Error('Falta o arquivo em "target".'); }
		if (acao === 'new') { return this.roda(['init', p || 'meu-app'], { raiz, sinal }); }
		return this.roda([acao, p || '.', ...(acao === 'check' && p.endsWith('.aft') ? ['--json'] : [])], { raiz, sinal, limite: 180000 });
	}
}
function maior(a, b) { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if (x[i] !== y[i]) { return x[i] > y[i]; } } return false; }
module.exports = { Aft };
