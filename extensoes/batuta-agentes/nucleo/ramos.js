'use strict';
/** Cada trabalho em sua pasta, com seu ramo (git worktree). Aqui so Git: nada conhece o editor. */
const fs = require('fs');
const path = require('path');
const { git, casa } = require('./maquina');
const { nomeBom } = require('./skills');

/** Um nome de ramo que o Git aceita e que nao parece uma opcao. */
function ramoBom(t) {
	const s = String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().replace(/\s+/g, '-').replace(/[\x00-\x20~^:?*\[\]\\\x7f"'`$&;|<>(){}!]+/g, '').replace(/\.{2,}/g, '.').replace(/@\{/g, '').replace(/\/{2,}/g, '/');
	return s.split('/').map(p => p.replace(/^[.-]+|\.+$|\.lock$/g, '')).filter(Boolean).join('/').slice(0, 80).replace(/[/.-]+$/, '');
}
const caminho = p => { try { return fs.realpathSync.native(p); } catch { return path.resolve(p); } };

/** Todas as pastas de trabalho do repositorio, a principal primeiro. */
async function lista(raiz) {
	const t = await git(raiz, ['worktree', 'list', '--porcelain', '-z']).catch(async e => { if (/unknown switch|usage/i.test(e.message)) { return (await git(raiz, ['worktree', 'list', '--porcelain'])).replace(/\n/g, '\0'); } throw e; });
	const o = []; let x = null;
	for (const l of t.split('\0')) {
		if (l.startsWith('worktree ')) { x = { pasta: l.slice(9), ramo: '', ponto: '', principal: !o.length }; o.push(x); } else if (!x) { continue; }
		else if (l.startsWith('HEAD ')) { x.ponto = l.slice(5); } else if (l.startsWith('branch ')) { x.ramo = l.slice(7).replace(/^refs\/heads\//, ''); } else if (l === 'bare') { x.nua = true; } else if (l.startsWith('locked')) { x.presa = true; } else if (l.startsWith('prunable')) { x.sumiu = true; }
	}
	return o.filter(y => !y.nua && !y.sumiu);
}
/** O ramo de onde os trabalhos saem: o que o servidor diz, ou main, ou master. */
async function principal(raiz) {
	const r = (await git(raiz, ['symbolic-ref', '--quiet', 'refs/remotes/origin/HEAD']).catch(() => '')).trim().replace('refs/remotes/', ''); if (r) { return r; }
	for (const n of ['main', 'master']) { if ((await git(raiz, ['rev-parse', '--verify', '--quiet', `refs/heads/${n}`]).catch(() => '')).trim()) { return n; } }
	return (await git(raiz, ['rev-parse', '--abbrev-ref', 'HEAD']).catch(() => '')).trim();
}
/** O que mudou numa pasta desde que o ramo saiu do principal, contando o que ainda nao virou commit. */
async function resumo(pasta, base) {
	const o = { arquivos: 0, mais: 0, menos: 0, soltos: 0, frente: 0, atras: 0, falta: 0, temRemoto: false };
	const [st, comum] = await Promise.all([git(pasta, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=normal']).catch(() => ''), base ? git(pasta, ['merge-base', 'HEAD', base]).then(x => x.trim(), () => '') : '']);
	for (const l of st.split('\0')) { const m = /^# branch\.ab \+(\d+) -(\d+)/.exec(l); if (m) { o.temRemoto = true; o.falta = +m[1]; o.atras = +m[2]; } else if (/^[12u] /.test(l)) { o.soltos++; } else if (l.startsWith('? ')) { o.soltos++; o.novos = (o.novos ?? 0) + 1; } }
	const [d, n] = await Promise.all([git(pasta, ['diff', '--numstat', '--no-ext-diff', '--no-textconv', comum || 'HEAD']).catch(() => ''), comum ? git(pasta, ['rev-list', '--count', `${comum}..HEAD`]).catch(() => '0') : '0']);
	for (const l of d.split('\n')) { const m = /^(\d+|-)\t(\d+|-)\t/.exec(l); if (m) { o.arquivos++; o.mais += +m[1] || 0; o.menos += +m[2] || 0; } }
	o.arquivos += o.novos ?? 0; o.frente = +n || 0; return o;
}
/** Uma pasta nova. Com "existe", usa um ramo que ja esta ai ou no servidor; sem ele, cria a partir de "base". */
async function cria(raiz, { ramo, base, existe }) {
	const r = ramoBom(ramo); if (!r) { throw new Error('Dê um nome ao trabalho, com letras ou números.'); }
	const topo = (await git(raiz, ['rev-parse', '--show-toplevel'])).trim(), todas = await lista(raiz), ja = todas.find(x => x.ramo === r); if (ja) { return { ...ja, jaTinha: true }; }
	const casaDele = path.join(casa(), '.batuta', 'trabalhos', nomeBom(path.basename(todas[0]?.pasta ?? topo)) || 'projeto'); await fs.promises.mkdir(casaDele, { recursive: true });
	const nome = r.replace(/\//g, '-'); let pasta = path.join(casaDele, nome); for (let i = 2; fs.existsSync(pasta); i++) { pasta = path.join(casaDele, `${nome}-${i}`); }
	const aqui = !!(await git(raiz, ['rev-parse', '--verify', '--quiet', `refs/heads/${r}`]).catch(() => '')).trim();
	if (aqui) { if (!existe) { throw new Error(`Já existe um ramo chamado ${r}. Escolha outro nome, ou abra o ramo que existe.`); } await git(raiz, ['worktree', 'add', '--quiet', pasta, r]); }
	else if (existe) { await git(raiz, ['worktree', 'add', '--quiet', '--track', '-b', r, pasta, `origin/${r}`]); }
	else {
		const b = base || await principal(raiz); if (!(await git(raiz, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']).catch(() => '')).trim()) { throw new Error('Este projeto ainda não tem nenhum commit. Faça o primeiro para poder separar trabalhos.'); }
		await git(raiz, ['worktree', 'add', '--quiet', '--no-track', '-b', r, pasta, `${b}^{commit}`]);
	}
	return { pasta: caminho(pasta), ramo: r, principal: false };
}
/** O que se perde ao apagar. Vazio quer dizer que nada se perde. */
async function perde(pasta, base) {
	const s = await resumo(pasta, base), o = []; if (s.soltos) { o.push(`${s.soltos} ${s.soltos > 1 ? 'arquivos' : 'arquivo'} sem commit`); }
	const so = +(await git(pasta, ['rev-list', '--count', 'HEAD', '--not', '--remotes', ...(base ? [base] : [])]).catch(() => '0')); if (so) { o.push(`${so} ${so > 1 ? 'commits que só existem' : 'commit que só existe'} neste computador`); }
	return o;
}
async function remove(raiz, x, { forca, ramoTambem } = {}) {
	if (x.principal) { throw new Error('Esta é a pasta principal do projeto: a Batuta não apaga.'); }
	await git(raiz, ['worktree', 'remove', ...(forca ? ['--force'] : []), '--', x.pasta]);
	if (ramoTambem && x.ramo) { await git(raiz, ['branch', forca ? '-D' : '-d', '--', x.ramo]).catch(() => { }); }
}
module.exports = { existe: true, lista, principal, resumo, cria, perde, remove, ramoBom, caminho };
