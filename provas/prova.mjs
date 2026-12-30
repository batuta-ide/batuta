// Abre o aplicativo pronto e faz os agentes trabalharem com um provedor falso. Uso: PROG=<executável> node provas/prova.mjs
import fs from 'node:fs'; import path from 'node:path'; import { spawn, execSync } from 'node:child_process'; import assert from 'node:assert/strict';
import pw from 'playwright-core';
import { srv, pedidos } from './falso.mjs';
const P = import.meta.dirname, fotos = path.join(P, 'fotos'), W = path.join(P, 'loja-de-exemplo'), U = path.join(P, 'dados');
const PROG = process.env.PROG, TEC = process.platform === 'darwin' ? 'Meta' : 'Control'; fs.mkdirSync(fotos, { recursive: true });
fs.rmSync(W, { recursive: true, force: true }); fs.rmSync(U, { recursive: true, force: true });
const poe = (c, t) => { fs.mkdirSync(path.dirname(path.join(W, c)), { recursive: true }); fs.writeFileSync(path.join(W, c), t); };
poe('src/soma.js', 'export function soma(a, b) {\n\treturn a - b;\n}\n'); poe('teste.mjs', "import { soma } from './src/soma.js';\nif (soma(2, 3) !== 5) { console.error('errado'); process.exit(1); }\nconsole.log('1 teste passou');\n"); poe('README.md', '# Loja de exemplo\n'); poe('package.json', '{"name":"loja","type":"module"}\n'); poe('.env', 'SENHA=nao-pode-sair\n'); poe('AGENTS.md', 'Use tabulação.\n'); poe('.gitignore', '.env\n');
execSync('git init -q && git add . && git -c user.name=a -c user.email=a@a.a commit -qm Primeira', { cwd: W });
await new Promise(o => srv.listen(0, '127.0.0.1', o)); const url = `http://127.0.0.1:${srv.address().port}/v1`;
fs.mkdirSync(path.join(U, 'User'), { recursive: true });
fs.writeFileSync(path.join(U, 'User/settings.json'), JSON.stringify({ 'batuta.provedores': [{ id: 'falso', nome: 'Provedor de prova', url, semChave: true }], 'batuta.modelo': 'falso/modelo-de-prova', 'security.workspace.trust.enabled': false, 'telemetry.telemetryLevel': 'off', 'update.mode': 'none', 'workbench.startupEditor': 'none', 'extensions.autoUpdate': false, 'window.commandCenter': true, ...(process.env.TEMA ? { 'workbench.colorTheme': process.env.TEMA } : {}) }));
const porta = 9333 + Math.floor(Math.random() * 500);
const ide = spawn(PROG, [W, `--user-data-dir=${U}`, `--extensions-dir=${path.join(P, 'ext')}`, `--remote-debugging-port=${porta}`, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--no-sandbox', '--password-store=basic', '--use-inmemory-secretstorage', '--window-size=1440,900', path.join(W, 'src/soma.js')], { stdio: 'pipe', env: { ...process.env, ELECTRON_RUN_AS_NODE: undefined } });
let logs = ''; ide.stderr.on('data', d => logs += d); ide.stdout.on('data', d => logs += d);
const dorme = ms => new Promise(r => setTimeout(r, ms));
let nav; for (let i = 0; i < 60 && !nav; i++) { await dorme(500); nav = await pw.chromium.connectOverCDP(`http://127.0.0.1:${porta}`).catch(() => null); }
const fim = k => { try { ide.kill(); } catch { } srv.closeAllConnections(); srv.close(); setTimeout(() => process.exit(k), 500); };
let pag;
try {
	for (let i = 0; i < 60 && !pag; i++) { pag = nav.contexts()[0].pages().find(p => /workbench/.test(p.url())); await dorme(300); }
	const erros = []; pag.on('console', m => { if (m.type() === 'error') { erros.push(m.text().slice(0, 300)); } });
	const quadro = async () => { for (let i = 0; i < 80; i++) { for (const f of pag.frames()) { if (await f.locator('#txt').count().catch(() => 0)) { return f; } } await dorme(250); } throw new Error('painel nao apareceu'); };
	await dorme(4000); let f;
	try { f = await quadro(); } catch { await pag.keyboard.press('Control+Meta+i'); f = await quadro(); }
	const foto = n => pag.screenshot({ path: path.join(fotos, `${n}.png`) });
	const fala = async t => { await f.locator('#txt').fill(t); await f.locator('#txt').press('Enter'); };
	const espera = (s, x = {}) => f.locator(s).first().waitFor({ timeout: 15000, ...x });
	const parado = async () => { for (let i = 0; i < 100; i++) { await dorme(150); if (!await f.locator('#uso .gira').count()) { return; } } throw new Error('nao terminou'); };
	await espera('.vaz'); await foto('1-vazio');
	// 1. conserto com edicao, comando aprovado e tabela
	await fala('Conserte a soma'); await espera('.ped [data-sim]'); await foto('2-aprova');
	assert.match(fs.readFileSync(path.join(W, 'src/soma.js'), 'utf8'), /a \+ b/);
	await f.locator('[data-sim]').click(); await espera('.tex table'); await parado(); await f.locator('#muda .cl').click(); await foto('3-pronto');
	const r = pedidos.at(-1).messages.at(-1); assert.match(r.content, /1 teste passou/); assert.match(pedidos[0].messages[0].content, /Use tabulação/);
	assert.equal(await f.locator('#muda li').count(), 2); assert.equal(await f.locator('.fer.erro').count(), 0); assert.match(JSON.stringify(pedidos), /teste.mjs:2:/); assert.equal(await f.locator('#plano li').count(), 3);
	// 2. ver a diferenca e desfazer so o arquivo novo
	await f.locator('#muda li a').first().click(); await dorme(1500); await foto('4-diferenca'); assert.ok(await pag.locator('.monaco-diff-editor').count());
	await f.locator('[data-desfaz="src/dobro.js"]').click(); await dorme(800); assert.ok(!fs.existsSync(path.join(W, 'src/dobro.js')));
	await f.locator('#muda [data-aceita=""]').click(); await dorme(400); assert.equal(await f.locator('#muda li').count(), 0);
	// 3. dois agentes ao mesmo tempo
	await fala('Divida a análise'); await espera('.ag.rodando'); await foto('5-equipe'); await parado(); assert.equal(await f.locator('.ag.feito').count(), 2); await f.locator('.ag .fl').first().click(); await foto('6-equipe-aberta');
	// 4. segredo pergunta, e recusar nao envia
	await fala('Leia o segredo'); await espera('.cuid'); await foto('7-segredo'); await f.locator('[data-nao]').last().click(); await parado(); assert.ok(!JSON.stringify(pedidos).includes('nao-pode-sair'));
	// 5. fila e parar
	await fala('Demore bastante'); await dorme(700); await f.locator('#txt').press('Escape'); await parado(); assert.match(await f.locator('.t-aviso').last().innerText(), /Parado/);
	// 6. voltar a um ponto refaz a conversa: confere so que o botao existe, o aviso e do sistema
	assert.ok(await f.locator('[data-volta]').count() >= 4);
	// 7. menus
	await f.locator('#bAgente').click(); await dorme(200); await foto('8-menu'); await f.locator('#menu').press('Escape');
	await f.locator('#txt').pressSequentially('@so'); await espera('#lista .op'); await foto('9-arquivos'); await f.locator('#txt').press('Enter'); assert.match(await f.locator('#txt').inputValue(), /^@src\/soma\.js /); await f.locator('#txt').fill('');
	// 8. edicao em linha
	await pag.keyboard.press(TEC + '+p'); await dorme(500); await pag.keyboard.type('soma.js'); await dorme(900); await pag.keyboard.press('Enter'); await dorme(900); await pag.keyboard.press(TEC + '+a'); await pag.keyboard.press(TEC + '+i'); await dorme(700); await foto('10-pedido'); await pag.keyboard.type('Aceite textos'); await pag.keyboard.press('Enter'); await dorme(2500); await foto('11-linha');
	const l = await pag.locator('.codelens-decoration').allInnerTexts(); assert.ok(l.join(' ').includes('Manter'), 'lentes: ' + l.join('|'));
	await pag.keyboard.press(TEC + '+Enter'); await dorme(500);
	fs.writeFileSync(path.join(P, 'erros.txt'), erros.join('\n'));
	console.log('PROVA OK', pedidos.length, 'pedidos;', erros.length, 'erros no console'); fim(0);
} catch (e) { await pag?.screenshot({ path: path.join(fotos, 'falhou.png') }).catch(() => { }); console.error(e.stack.slice(0, 1500)); console.error(logs.split('\n').filter(l => /batuta|rror/i.test(l)).slice(-15).join('\n')); fim(1); }
