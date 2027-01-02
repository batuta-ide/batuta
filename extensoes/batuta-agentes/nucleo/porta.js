'use strict';
/** Por onde o comando batuta-ctl fala com esta janela: um soquete so desta pessoa, com uma senha que existe so nos terminais da Batuta. */
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const win = process.platform === 'win32';

class Porta {
	/** atende: async (comando, dados) => resposta */
	constructor(atende) { this.atende = atende; this.senha = crypto.randomBytes(24).toString('hex'); }
	async liga() {
		const id = crypto.randomBytes(6).toString('hex'); if (win) { this.onde = `\\\\.\\pipe\\batuta-${id}`; } else { this.pasta = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'batuta-')); await fs.promises.chmod(this.pasta, 0o700); this.onde = path.join(this.pasta, 's'); }
		const srv = this.srv = http.createServer((q, r) => {
			const fim = (n, x) => { r.writeHead(n, { 'content-type': 'application/json; charset=utf-8' }); r.end(JSON.stringify(x)); }, a = Buffer.from(String(q.headers['x-batuta'] ?? '')), b = Buffer.from(this.senha);
			if (q.method !== 'POST' || a.length !== b.length || !crypto.timingSafeEqual(a, b)) { q.resume(); return fim(403, { erro: 'Este terminal não é da Batuta.' }); }
			let t = ''; q.setEncoding('utf8').on('data', d => { t += d; if (t.length > 200000) { q.destroy(); } }).on('end', async () => { try { const { comando, dados } = JSON.parse(t); fim(200, { ok: await this.atende(String(comando), dados ?? {}) ?? null }); } catch (e) { fim(400, { erro: e.message }); } });
		}); srv.on('clientError', (_e, s) => s.destroy()); await new Promise((ok, nao) => { srv.once('error', nao); srv.listen(this.onde, ok); }); srv.unref(); if (!win) { await fs.promises.chmod(this.onde, 0o600); } return this;
	}
	/** Um programinha que chama o cliente com o proprio editor: nao depende de Node instalado. */
	async instala(bin, cliente, exe = process.execPath) {
		await fs.promises.mkdir(bin, { recursive: true }); if (win) { await fs.promises.writeFile(path.join(bin, 'batuta-ctl.cmd'), `@echo off\r\nsetlocal\r\nset ELECTRON_RUN_AS_NODE=1\r\n"${exe}" "${cliente}" %*\r\n`); }
		const sh = path.join(bin, 'batuta-ctl'), a = t => `'${t.replaceAll('\\', win ? '/' : '\\').replaceAll("'", "'\\''")}'`; await fs.promises.writeFile(sh, `#!/bin/sh\nELECTRON_RUN_AS_NODE=1 exec ${a(exe)} ${a(cliente)} "$@"\n`, { mode: 0o755 }); return bin;
	}
	fecha() { this.srv?.close(); this.srv?.closeAllConnections?.(); if (this.pasta) { fs.rmSync(this.pasta, { recursive: true, force: true }); } }
}
module.exports = { existe: true, Porta };
