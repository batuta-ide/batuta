'use strict';
/** O que so existe no computador: processos. Na versao web este arquivo vira um vazio. */
const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const { eSegredo } = require('./politica');
const win = process.platform === 'win32';

function mata(p) {
	if (p.exitCode !== null || !p.pid) { return; }
	if (win) { cp.spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }).on('error', () => { }); return; }
	try { process.kill(-p.pid, 'SIGTERM'); } catch { p.kill('SIGTERM'); }
	setTimeout(() => { if (p.exitCode === null) { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* ja saiu */ } } }, 3000).unref();
}

const fundos = new Set();
const semCor = t => t.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07/g, '');

function comando(raiz, texto, { limite = 180000, fundo = false, sinal, aoSair } = {}) {
	return new Promise((ok, nao) => {
		const casca = win ? undefined : (process.env.SHELL && /\/(zsh|bash)$/.test(process.env.SHELL) ? process.env.SHELL : '/bin/sh');
		const env = { ...process.env, CI: '1', NO_COLOR: '1', FORCE_COLOR: '0', GIT_TERMINAL_PROMPT: '0', PAGER: 'cat', GIT_PAGER: 'cat' };
		delete env.ELECTRON_RUN_AS_NODE;
		for (const k of Object.keys(env)) { if (k.startsWith('VSCODE_')) { delete env[k]; } }
		const p = win
			? cp.spawn(`chcp 65001>nul & ${texto}`, { cwd: raiz, shell: true, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] })
			: cp.spawn(casca, [/sh$/.test(casca) && !casca.endsWith('/sh') ? '-lc' : '-c', texto], { cwd: raiz, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
		let saida = '', estourou = false, solto = false;
		const cabe = d => {
			const t = semCor(d);
			if (saida.length < 2e6) { saida += t; } else { saida = saida.slice(0, 1e6) + '\n[...]\n' + saida.slice(-5e5) + t; }
			if (!solto) { aoSair?.(t); }
		};
		p.stdout.setEncoding('utf8').on('data', cabe);
		p.stderr.setEncoding('utf8').on('data', cabe);
		const para = () => mata(p);
		const relogio = setTimeout(() => {
			if (fundo) { solto = true; fundos.add(p); limpa(); ok({ saida, fundo: true, pid: p.pid }); }
			else { estourou = true; para(); }
		}, fundo ? Math.min(limite, 8000) : limite);
		const limpa = () => { clearTimeout(relogio); sinal?.removeEventListener('abort', para); };
		sinal?.addEventListener('abort', para, { once: true });
		if (sinal?.aborted) { para(); }
		p.on('error', e => { limpa(); if (!solto) { nao(e); } });
		p.on('close', (codigo, s) => { limpa(); fundos.delete(p); if (!solto) { ok({ saida, codigo: codigo ?? (s ? 1 : 0), estourou }); } });
	});
}

function git(raiz, args) {
	return new Promise((ok, nao) => cp.execFile('git', ['-c', 'core.quotepath=false', '-c', 'core.fsmonitor=false', '-c', 'diff.external=', ...args], { cwd: raiz, maxBuffer: 2e7, windowsHide: true, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_PAGER: 'cat' } }, (e, o, x) => e && !o ? nao(new Error((x || e.message).trim())) : ok(o)));
}
async function gitDiff(raiz, alvo, preparado) {
	const c = alvo ? ['--', alvo] : [];
	const s = await git(raiz, ['status', '--short', ...c]);
	const d = await git(raiz, ['diff', '--no-ext-diff', '--no-textconv', ...(preparado ? ['--cached'] : []), ...c]);
	return `${s || '(clean)'}\n${d}`.trim();
}

/** Segue os atalhos: um link dentro do projeto que aponta para fora conta como fora. */
function foraDaRaiz(raiz, alvo) {
	try {
		const r = fs.realpathSync(raiz);
		let p = path.join(raiz, alvo);
		while (!fs.existsSync(p)) { const a = path.dirname(p); if (a === p) { return true; } p = a; }
		const x = path.relative(r, fs.realpathSync(p));
		return x.startsWith('..') || path.isAbsolute(x);
	} catch { return true; }
}

/** Busca com o ripgrep que vem no editor. */
function rg(programa, raiz, { query, regex, glob, case_sensitive }) {
	return new Promise((ok, nao) => {
		const a = ['--line-number', '--no-heading', '--color=never', '--max-columns=400', '--max-count=60', '--hidden', '--sort=path'];
		if (!regex) { a.push('--fixed-strings'); }
		a.push(case_sensitive ? '--case-sensitive' : '--ignore-case');
		// A ultima regra vence: o filtro pedido vem antes das exclusoes, que assim sempre valem.
		if (glob) { a.push(`--glob=${glob}`); }
		a.push('--glob=!.git', '--glob=!node_modules');
		const p = cp.execFile(programa, [...a, '--', query, '.'], { cwd: raiz, maxBuffer: 3e7, windowsHide: true, timeout: 60000 }, (e, o, x) => {
			if (e && e.code !== 1 && !o) { nao(new Error((x || e.message).trim().slice(0, 500))); return; }
			const l = o.split('\n').filter(Boolean).map(s => s.replace(/^\.[\\/]/, '').replace(/\\/g, (m, i, t) => i < t.indexOf(':') ? '/' : m)).filter(s => !eSegredo(s.slice(0, s.indexOf(':'))));
			ok(l.length > 400 ? [...l.slice(0, 400), `[${l.length - 400} more matches: narrow the search]`] : l);
		});
		p.stdin?.end();
	});
}
/** O lugar do ripgrep mudou entre versoes do editor: procura nos que existem. */
function achaRg(raizDoEditor) {
	const exe = win ? 'rg.exe' : 'rg', alvo = `${process.platform}-${process.arch}`;
	for (const m of ['node_modules', 'node_modules.asar.unpacked']) {
		for (const p of ['@vscode/ripgrep-universal', '@vscode/ripgrep']) {
			for (const c of [path.join(alvo, exe), exe]) {
				const x = path.join(raizDoEditor, m, p, 'bin', c);
				if (fs.existsSync(x)) { return x; }
			}
		}
	}
	return '';
}

function processoMcp(raiz, { comando: c, args = [], env = {} }, { aoLer, aoFim }) {
	const p = cp.spawn(c, args, { cwd: raiz, env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, shell: win && !/\.exe$/i.test(c), detached: !win });
	let sobra = '', erro = '';
	p.stdout.setEncoding('utf8').on('data', d => {
		sobra += d;
		let i;
		while ((i = sobra.indexOf('\n')) >= 0) { const l = sobra.slice(0, i).trim(); sobra = sobra.slice(i + 1); if (l) { try { aoLer(JSON.parse(l)); } catch { /* linha que nao e do protocolo */ } } }
	});
	p.stderr.setEncoding('utf8').on('data', d => { erro = (erro + d).slice(-2000); });
	p.stdin.on('error', () => { });
	p.on('error', e => aoFim(e.message));
	p.on('exit', k => aoFim(`o programa saiu com o código ${k}. ${erro.trim()}`));
	return { envia: m => p.stdin.write(JSON.stringify(m) + '\n'), para: () => mata(p) };
}
const encerra = () => { for (const p of fundos) { mata(p); } };
module.exports = { existe: true, comando, git, gitDiff, foraDaRaiz, rg, achaRg, processoMcp, encerra };
