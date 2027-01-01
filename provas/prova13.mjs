// Uso: PROG=<executável> TTYAI=<programa da ttyai> [DEV=<pasta da extensão>] node provas/prova13.mjs. Prova da 1.3: o terminal abre com a ttyai, o shell volta quando ela fecha e a pasta dos modelos fica anotada.
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import assert from 'node:assert/strict'; import pw from 'playwright-core';
const P = import.meta.dirname, fotos = path.join(P, 'fotos'), W = path.join(P, 'loja-13'), U = path.join(P, 'dados-13'), H = path.join(P, 'casa-13'), { PROG, TTYAI, DEV } = process.env;
for (const d of [W, U, H]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); } fs.mkdirSync(fotos, { recursive: true }); fs.writeFileSync(path.join(W, 'a.js'), 'let a = 1;\n');
fs.mkdirSync(path.join(U, 'User'), { recursive: true }); fs.writeFileSync(path.join(U, 'User/settings.json'), JSON.stringify({ 'batuta.ttyai.caminho': TTYAI ?? '', 'security.workspace.trust.enabled': false, 'workbench.startupEditor': 'none', 'terminal.integrated.gpuAcceleration': 'off', 'update.mode': 'none' }));
const porta = 9400 + Math.floor(Math.random() * 400), env = { ...process.env, HOME: H, USERPROFILE: H, XDG_DATA_HOME: path.join(H, 'd'), XDG_STATE_HOME: path.join(H, 's'), XDG_CONFIG_HOME: path.join(H, 'c'), XDG_CACHE_HOME: path.join(H, 'k'), SHELL: process.env.SHELL ?? '/bin/sh' }; delete env.ELECTRON_RUN_AS_NODE;
const ide = spawn(PROG, [W, `--user-data-dir=${U}`, `--extensions-dir=${path.join(P, 'ext')}`, `--remote-debugging-port=${porta}`, '--no-sandbox', '--password-store=basic', '--use-inmemory-secretstorage', '--disable-gpu', '--skip-welcome', '--locale=pt-br', ...DEV ? [`--extensionDevelopmentPath=${DEV}`] : []], { env, stdio: 'ignore' });
const dorme = ms => new Promise(r => setTimeout(r, ms)), fim = k => { try { ide.kill(); } catch { /* ja saiu */ } setTimeout(() => process.exit(k), 800); }; const prazo = setTimeout(() => { console.error('passou do prazo'); fim(1); }, 100000);
let nav, pag, etapa = 'abrir';
try {
	for (let i = 0; i < 80 && !nav; i++) { await dorme(400); nav = await pw.chromium.connectOverCDP(`http://127.0.0.1:${porta}`).catch(() => null); }
	for (let i = 0; i < 60 && !pag; i++) { pag = nav.contexts()[0].pages().find(p => /workbench/.test(p.url())); await dorme(300); }
	await pag.locator('.monaco-workbench').waitFor(); await dorme(6000); const foto = n => pag.screenshot({ path: path.join(fotos, `t-${n}.png`) }), texto = () => pag.locator('.terminal-wrapper.active .xterm-rows, .terminal-wrapper .xterm-rows').last().innerText().catch(() => '');
	const ate = async (re, s) => { for (let i = 0; i < s * 4; i++) { if (re.test(await texto())) { return; } await dorme(250); } throw new Error(`nao apareceu ${re}: ${(await texto()).slice(0, 600)}`); };
	etapa = 'modelos'; assert.match(JSON.parse(fs.readFileSync(path.join(H, '.batuta/locais.json'), 'utf8')).pasta, /locais$/);
	etapa = 'terminal'; await pag.keyboard.press('Control+`'); await dorme(1500); await foto('1-carrega'); await ate(/Peça qualquer coisa|shift\+tab/, 45); await dorme(700); await foto('2-ttyai');
	etapa = 'volta'; await pag.locator('.terminal-wrapper .xterm').last().click(); await pag.keyboard.press('Control+c'); await dorme(400); await pag.keyboard.press('Control+c'); await ate(/continua aqui[\s\S]*[$%#>]\s*$/, 30); await dorme(500); await pag.keyboard.type('echo ola$((40+2))'); await pag.keyboard.press('Enter'); await ate(/ola42/, 10); await foto('3-shell');
	console.log('ok: terminal abre com a ttyai, o shell volta e a pasta dos modelos fica anotada'); clearTimeout(prazo); fim(0);
} catch (e) { console.error(`falhou em ${etapa}: ${e.message}`); await pag?.screenshot({ path: path.join(fotos, 't-erro.png') }).catch(() => { }); fim(1); }
