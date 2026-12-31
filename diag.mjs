import http from 'node:http'; import { createRequire } from 'node:module'; import os from 'node:os'; import fs from 'node:fs';
const { Navegador } = createRequire(import.meta.url)('./extensoes/batuta-agentes/nucleo/navegador.js');
const s = http.createServer((q, r) => { console.log('pedido', q.url); r.writeHead(200, { 'content-type': 'text/html' }); r.end('<h1>Loja</h1><button>x</button>'); }); await new Promise(o => s.listen(0, o)); const u = `http://localhost:${s.address().port}/`;
for (const escondido of [true, false]) for (let k = 0; k < 2; k++) {
	const t = Date.now(), d = (...a) => console.log(((Date.now() - t) / 1000).toFixed(2), ...a), n = new Navegador({ pasta: fs.mkdtempSync(os.tmpdir() + '/n-'), escondido }); console.log('== escondido', escondido, n.programa);
	const c = n.chegou.bind(n), pd = n.pede.bind(n); n.chegou = m => { d('<', JSON.stringify(m).slice(0, 170)); c(m); }; n.pede = (m, ...a) => { d('>', m); return pd(m, ...a); };
	const ab = n.abre.bind(n); n.abre = () => { const r = ab(); setTimeout(() => n.p?.stderr.on('data', x => d('E', String(x).slice(0, 200))), 5); return r; };
	await Promise.race([n.vai(u).then(x => d('OK', x.slice(0, 80)), e => d('ERRO', e.message)), new Promise(o => setTimeout(o, 30000))]); d('fim'); n.fecha();
}
process.exit(0);
