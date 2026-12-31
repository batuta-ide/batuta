// O controle do computador de verdade, numa maquina descartavel: digita, aperta, clica, copia e fotografa. Nao rode no seu computador.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
if (!process.env.GITHUB_ACTIONS) { console.log('Só roda no GitHub Actions: esta prova mexe no teclado e no mouse.'); process.exit(1); }
const N = createRequire(import.meta.url), R = '../extensoes/batuta-agentes/nucleo/', { acoes: c } = N(R + 'computador.js'), { Navegador } = N(R + 'navegador.js'), dorme = ms => new Promise(r => setTimeout(r, ms)), ruim = [];
const prova = async (n, f) => { try { console.log('ok', n, String(await f() ?? '').slice(0, 200)); } catch (e) { ruim.push(n); console.log('RUIM', n, e.message.slice(0, 500)); } };
const s = http.createServer((_q, r) => { r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end('<title>Alvo</title><body style="margin:0"><div id="b" style="height:70vh;background:#764df0" onclick="this.title=(+this.title||0)+1;this.dataset.x=event.screenX;this.dataset.y=event.screenY"></div><textarea id="t" autofocus style="width:90%;height:20vh"></textarea>'); }); await new Promise(o => s.listen(0, o));
const n = new Navegador({ pasta: fs.mkdtempSync(path.join(os.tmpdir(), 'n-')), largura: 900, altura: 600 }), le = x => n.roda(x), texto = () => le('document.querySelector("#t").value');
await n.vai(`http://localhost:${s.address().port}/`); await n.na('Page.bringToFront'); await dorme(1500); await le('document.querySelector("#t").focus()'); fs.mkdirSync('provas/fotos', { recursive: true });
const frase = "Olá, ação (a+b) 100% {x} 'aspas' \"$HOME\"";
await prova('copiar e ler', async () => { const t = Date.now(); await c.copiar(frase); const ms = Date.now() - t; assert.ok(ms < 12000, `copiar demorou ${ms} ms`); assert.equal((await c.copiado()).replace(/\r?\n$/, ''), frase); return `${ms} ms`; });
await prova('aplicativos', async () => { const l = (await c.aplicativos()).split('\n').filter(Boolean); assert.ok(l.length > 2, l.join()); return l.length; });
await prova('janelas', async () => { const l = await c.janelas(); assert.match(l, /chrom|alvo|edge/i); return l.replace(/\n/g, ' | '); });
await prova('foto e clique', async () => {
	const f = await c.foto(), b = Buffer.from(f.dados, 'base64'); fs.writeFileSync(`provas/fotos/tela.${f.formato.split('/')[1]}`, b); assert.ok(b.length > 3000 && f.largura > 300 && Math.max(f.largura, f.altura) <= 1568, `${b.length} ${f.largura}x${f.altura}`);
	const p = await le('({ x: screenX + innerWidth / 3, y: screenY + (outerHeight - innerHeight) + innerHeight / 3, l: screen.width })'), e = f.largura / p.l; await c.clicar(p.x * e, p.y * e); await dorme(700);
	const r = await le('({ n: document.querySelector("#b").title, x: +document.querySelector("#b").dataset.x, y: +document.querySelector("#b").dataset.y })'); assert.equal(r.n, '1', JSON.stringify({ r, p, e })); assert.ok(Math.abs(r.x - p.x) < 4 && Math.abs(r.y - p.y) < 4, JSON.stringify({ r, p })); return `${f.largura}x${f.altura} de ${p.l}`;
});
await prova('digitar', async () => { await le('document.querySelector("#t").focus()'); await c.digitar(frase); await dorme(1500); assert.equal(await texto(), frase); });
await prova('digitar de novo, com emoji', async () => { for (const t of ['çÇ ÁÉÍÓÚ âêô ãõ ñ', 'É hora 😀 já', 'ü']) { await le('document.querySelector("#t").value = ""; document.querySelector("#t").focus()'); await c.digitar(t); await dorme(900); assert.equal(await texto(), t); } assert.equal((await c.copiado()).replace(/\r?\n$/, ''), frase, 'o que estava copiado mudou'); await le('document.querySelector("#t").value = ""'); await c.digitar(frase); await dorme(900); });
await prova('teclas', async () => { await c.tecla('enter'); await dorme(300); await c.digitar('fim'); await dorme(600); assert.equal(await texto(), frase + '\nfim'); await c.tecla(process.platform === 'darwin' ? 'cmd+a' : 'ctrl+a'); await dorme(300); await c.tecla('delete'); await dorme(500); assert.equal(await texto(), ''); });
await prova('avisar', () => c.avisar('Teste da Batuta'));
await prova('abrir endereco estranho e recusado', () => assert.rejects(c.abrir('file:///etc/passwd')));
const { execSync } = await import('node:child_process'), abertos = () => execSync(process.platform === 'win32' ? 'tasklist' : 'ps -A').toString();
const alvos = process.platform === 'darwin' ? [['Calculator', /Calculator/]] : process.platform === 'win32' ? [['Character Map', /charmap/i], ['charmap', /charmap/i], ['notepad', /notepad/i]] : [['xclock', /xclock/], ['openbox', /openbox/]];
for (const [a, r] of alvos) { await prova(`abrir ${a}`, async () => { const t = Date.now(); try { await c.abrir(a); } catch (e) { throw new Error(`${e.message} aberto=${r.test(abertos())}`); } await dorme(1500); assert.match(abertos(), r); return `${Date.now() - t} ms`; }); }
await prova('abrir o que nao existe avisa', () => assert.rejects(c.abrir('programa-que-nao-existe')));
n.fecha(); console.log(ruim.length ? `COMPUTADOR FALHOU: ${ruim.join(', ')}` : 'COMPUTADOR OK'); process.exit(ruim.length ? 1 : 0);
