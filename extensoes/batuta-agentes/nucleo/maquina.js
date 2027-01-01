'use strict';
/** O que so existe no computador: processos. Na versao web este arquivo vira um vazio. */
const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { eSegredo } = require('./politica');
const win = process.platform === 'win32';

function mata(p) {
	if (p.exitCode !== null || !p.pid) { return; }
	if (win) { cp.spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }).on('error', () => { }); return; }
	try { process.kill(-p.pid, 'SIGTERM'); } catch { p.kill('SIGTERM'); }
	setTimeout(() => { if (p.exitCode === null) { try { process.kill(-p.pid, 'SIGKILL'); } catch { /* ja saiu */ } } }, 3000).unref();
}

/** O ambiente de um programa de fora: sem os restos do proprio editor. */
function limpaEnv(mais) {
	const env = { ...process.env, ...mais };
	delete env.ELECTRON_RUN_AS_NODE;
	for (const k of Object.keys(env)) { if (k.startsWith('VSCODE_') || k === 'CLAUDECODE') { delete env[k]; } }
	return env;
}
/** Onde esta um programa: no PATH e nos lugares de sempre, que o editor aberto pelo Finder nao enxerga. */
function qual(nome) {
	if (nome.includes('/') || nome.includes('\\')) { return fs.existsSync(nome) ? nome : ''; }
	const casa = os.homedir(), nvm = path.join(casa, '.nvm', 'versions', 'node');
	const lugares = [...(process.env.PATH ?? '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin', path.join(casa, '.local', 'bin'), path.join(casa, '.cargo', 'bin'), path.join(casa, '.volta', 'bin'), path.join(casa, '.bun', 'bin')];
	try { lugares.push(...fs.readdirSync(nvm).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).map(v => path.join(nvm, v, 'bin'))); } catch { /* sem nvm */ }
	for (const l of lugares) { if (!l) { continue; } for (const e of win ? ['.exe', '.cmd', '.bat'] : ['']) { const p = path.join(l, nome + e); try { if (fs.statSync(p).isFile()) { return p; } } catch { /* nao esta aqui */ } } }
	return '';
}

const fundos = new Set();
const semCor = t => t.replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*\x07/g, '');

function comando(raiz, texto, { limite = 180000, fundo = false, sinal, aoSair, entrada, env: mais } = {}) {
	return new Promise((ok, nao) => {
		const casca = win ? undefined : (process.env.SHELL && /\/(zsh|bash)$/.test(process.env.SHELL) ? process.env.SHELL : '/bin/sh');
		const env = limpaEnv({ CI: '1', NO_COLOR: '1', FORCE_COLOR: '0', GIT_TERMINAL_PROMPT: '0', PAGER: 'cat', GIT_PAGER: 'cat', ...mais }), stdio = [entrada === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'];
		const p = win
			? cp.spawn(`chcp 65001>nul & ${texto}`, { cwd: raiz, shell: true, env, windowsHide: true, stdio })
			: cp.spawn(casca, [/sh$/.test(casca) && !casca.endsWith('/sh') ? '-lc' : '-c', texto], { cwd: raiz, env, detached: true, stdio });
		// O programa pode fechar antes de ler tudo: isso nao e um erro nosso.
		p.stdin?.on('error', () => { }).end(entrada);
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
			if (fundo) { solto = true; Object.assign(p, { texto, agora: () => saida }); fundos.add(p); limpa(); ok({ saida, fundo: true, pid: p.pid }); }
			else { estourou = true; para(); }
		}, fundo ? Math.min(limite, 8000) : limite);
		const limpa = () => { clearTimeout(relogio); sinal?.removeEventListener('abort', para); };
		sinal?.addEventListener('abort', para, { once: true });
		if (sinal?.aborted) { para(); }
		p.on('error', e => { limpa(); if (!solto) { nao(e); } });
		p.on('close', (codigo, s) => { limpa(); if (solto) { p.fim = codigo ?? s; for (const x of [...fundos].filter(y => y.fim !== undefined).slice(0, -10)) { fundos.delete(x); } } if (!solto) { ok({ saida, codigo: codigo ?? (s ? 1 : 0), estourou }); } });
	});
}

function git(raiz, args, { env = {}, entra } = {}) {
	return new Promise((ok, nao) => { const p = cp.execFile('git', ['-c', 'core.quotepath=false', '-c', 'core.fsmonitor=false', '-c', 'diff.external=', ...args], { cwd: raiz, maxBuffer: 2e7, windowsHide: true, env: limpaEnv({ GIT_TERMINAL_PROMPT: '0', GIT_PAGER: 'cat', ...env }) }, (e, o, x) => e && !o ? nao(new Error((x || e.message).trim())) : ok(o)); p.stdin.on('error', () => { }); p.stdin.end(entra ?? ''); });
}
async function gitDiff(raiz, alvo, preparado) {
	const c = alvo ? ['--', alvo] : [];
	const s = await git(raiz, ['status', '--short', ...c]);
	const d = await git(raiz, ['diff', '--no-ext-diff', '--no-textconv', ...(preparado ? ['--cached'] : []), ...c]);
	return `${s || '(clean)'}\n${d}`.trim();
}

/**
 * Um retrato do projeto antes de um programa de fora mexer, para mostrar e desfazer o que ele fez.
 * No Git usa os proprios objetos dele (sem tocar em nada); fora do Git, le os arquivos de texto.
 */
async function retrato(raiz, listar) {
	const le = async c => { try { const f = path.join(raiz, c), s = await fs.promises.stat(f); if (!s.isFile() || s.size > 1.5e6) { return undefined; } const b = await fs.promises.readFile(f); return b.includes(0) ? undefined : b.toString('utf8'); } catch (e) { return e.code === 'ENOENT' ? null : undefined; } };
	const linhas = t => t.split('\0').filter(Boolean);
	let base = '';
	try { await git(raiz, ['rev-parse', '--verify', 'HEAD']); base = (await git(raiz, ['stash', 'create'])).trim() || 'HEAD'; if (base === 'HEAD') { base = (await git(raiz, ['rev-parse', 'HEAD'])).trim(); } } catch { /* sem Git ou sem nenhum commit */ }
	const soltos = new Map();
	const naoGuardados = async () => base ? linhas(await git(raiz, ['ls-files', '-o', '-z', '--exclude-standard'])) : await listar();
	for (const c of (await naoGuardados()).slice(0, 4000)) { if (!eSegredo(c)) { const t = await le(c); if (t !== undefined) { soltos.set(c, t); } } }
	return {
		/** O que mudou desde o retrato: [{caminho, antes, depois}] */
		async mudou() {
			const o = [], vistos = new Set();
			if (base) {
				for (const c of linhas(await git(raiz, ['diff', '--name-only', '-z', '--relative', '--no-renames', base]))) {
					vistos.add(c); if (eSegredo(c)) { continue; }
					const depois = await le(c); if (depois === undefined) { continue; }
					let antes = soltos.has(c) ? soltos.get(c) : await git(raiz, ['cat-file', '--filters', `${base}:./${c}`]).catch(() => null);
					if (antes && depois && antes.includes('\r\n') && !depois.includes('\r\n')) { antes = antes.replace(/\r\n/g, '\n'); } // o Git do Windows troca o fim de linha; o arquivo aqui nao usa
					if (antes !== null && antes.includes('\0')) { continue; }
					if (antes !== depois) { o.push({ caminho: c, antes, depois }); }
				}
			}
			for (const c of new Set([...soltos.keys(), ...(await naoGuardados()).slice(0, 6000)])) {
				if (vistos.has(c) || eSegredo(c)) { continue; }
				const antes = soltos.get(c) ?? null, depois = await le(c);
				if (depois !== undefined && antes !== depois) { o.push({ caminho: c, antes, depois }); }
			}
			return o;
		},
	};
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
	const programa = qual(c) || c, casca = win && !/\.exe$/i.test(programa);
	// Programa achado fora do PATH (nvm, Homebrew) precisa dos vizinhos dele: o npx chama o node.
	const completo = limpaEnv(env); if (programa !== c || path.isAbsolute(programa)) { const k = Object.keys(completo).find(x => x.toUpperCase() === 'PATH') ?? 'PATH'; completo[k] = `${path.dirname(programa)}${path.delimiter}${completo[k] ?? ''}`; }
	const p = cp.spawn(casca && programa.includes(' ') ? `"${programa}"` : programa, args, { cwd: raiz, env: completo, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true, shell: casca, detached: !win });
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
/** O que ficou rodando de fundo: listar, ler a saida e parar. */
function processos(acao, pid) {
	const como = p => p.fim === undefined ? 'still running' : `ended, exit code ${p.fim}`;
	if (acao === 'list') { return [...fundos].map(p => `pid ${p.pid}: ${p.texto} [${como(p)}]`).join('\n'); }
	const p = [...fundos].find(x => x.pid === pid); if (!p) { return null; }
	if (acao === 'stop') { mata(p); fundos.delete(p); return `Stopped ${p.texto}.`; } return `${p.agora().slice(-60000).trimEnd()}\n[${como(p)}]`;
}
const encerra = () => { for (const p of fundos) { mata(p); } };
module.exports = { existe: true, casa: () => os.homedir(), limpaEnv, qual, retrato, comando, semCor, processos, git, gitDiff, foraDaRaiz, rg, achaRg, processoMcp, encerra };
