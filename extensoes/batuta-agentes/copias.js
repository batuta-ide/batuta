'use strict';
const vscode = require('vscode');
const path = require('path');
const { Host } = require('./host');
const maquina = require('./nucleo/maquina');
const { nomeBom } = require('./nucleo/skills');

/** Uma copia separada do projeto (git worktree): varios agentes trabalham ao mesmo tempo sem se atrapalhar. */
class HostCopia extends Host {
	constructor(copia) { super(); this.copia = copia; this.fixa = { uri: vscode.Uri.file(copia.pasta), name: copia.nome, index: 0 }; }
	get pasta() { return this.fixa; }
	async listar(glob, max) {
		const s = { pattern: new vscode.RelativePattern(this.fixa, glob), scheme: 'file' };
		return (await maquina.git(this.raiz, ['ls-files', '-co', '--exclude-standard', '-z'])).split('\0').filter(c => c && vscode.languages.match(s, { uri: vscode.Uri.joinPath(this.fixa.uri, c), languageId: '', isUntitled: false, fileName: c })).slice(0, max).sort();
	}
	async diagnosticos(c) {
		if (!c) { return ['This is a separate copy of the project: the editor only checks files you name. Run the type checker or the tests with run_command.']; }
		return (await super.diagnosticos(c)).map(l => l.replace(/^.*?(:\d+:\d+: )/, `${c}$1`));
	}
}
const curto = t => nomeBom(t).slice(0, 28).replace(/-+$/, '') || 'tarefa';

/** Cria a copia a partir do ultimo commit, com as mudancas nao salvas por cima. */
async function criaCopia(host, titulo) {
	if (!host.podeRodar) { throw new Error('A cópia separada precisa de uma pasta de confiança neste computador.'); }
	const raiz = host.raiz, base = (await maquina.git(raiz, ['rev-parse', '--verify', 'HEAD']).catch(() => { throw new Error('A cópia separada usa o Git. Este projeto ainda não tem nenhum commit.'); })).trim();
	const topo = (await maquina.git(raiz, ['rev-parse', '--show-prefix'])).trim(), id = `${curto(titulo)}-${Date.now().toString(36).slice(-5)}`, ramo = `batuta/${id}`;
	const pasta = path.join(maquina.casa(), '.batuta', 'copias', nomeBom(host.pasta.name) || 'projeto', id);
	const agora = (await maquina.git(raiz, ['stash', 'create'])).trim();
	await maquina.git(raiz, ['worktree', 'add', '--quiet', '-b', ramo, pasta, base]);
	if (agora) { await maquina.git(pasta, ['checkout', agora, '--', '.']).catch(() => { }); await maquina.git(pasta, ['-c', 'user.name=Batuta', '-c', 'user.email=batuta@localhost', 'commit', '--quiet', '--no-verify', '-am', 'Mudanças que ainda não estavam salvas']).catch(() => { }); }
	const ponto = (await maquina.git(pasta, ['rev-parse', 'HEAD'])).trim();
	return { pasta: topo ? path.join(pasta, topo) : pasta, arvore: pasta, ramo, base: ponto, nome: host.pasta.name, origem: raiz };
}
/** Leva o trabalho da copia para o projeto, sem commit. Se nao encaixar, nao mexe em nada. */
async function trazCopia(c) {
	await maquina.git(c.pasta, ['add', '-A', '.']);
	const d = await maquina.git(c.pasta, ['diff', '--cached', '--binary', '--relative', '--no-ext-diff', c.base, '--', '.']);
	if (!d.trim()) { return 0; }
	const pre = (await maquina.git(c.origem, ['rev-parse', '--show-prefix'])).trim(), args = pre ? [`--directory=${pre.replace(/\/$/, '')}`] : [];
	try { await maquina.git(c.origem, ['apply', '--check', '--whitespace=nowarn', ...args, '-'], { entra: d }); }
	catch (e) { throw new Error(`As mudanças da cópia não encaixam no projeto como ele está agora. Abra a cópia em outra janela e junte pelo Git (ramo ${c.ramo}). ${e.message.split('\n')[0]}`); }
	await maquina.git(c.origem, ['apply', '--whitespace=nowarn', ...args, '-'], { entra: d });
	return d.split('\n').filter(l => l.startsWith('diff --git ')).length;
}
async function apagaCopia(c) { await maquina.git(c.origem, ['worktree', 'remove', '--force', c.arvore]).catch(() => { }); await maquina.git(c.origem, ['branch', '-D', c.ramo]).catch(() => { }); }
module.exports = { HostCopia, criaCopia, trazCopia, apagaCopia };
