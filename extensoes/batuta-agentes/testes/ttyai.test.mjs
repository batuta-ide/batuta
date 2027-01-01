import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawnSync } from 'node:child_process'; import { createRequire } from 'node:module';
const req = createRequire(import.meta.url), T = req('../nucleo/ttyai.js'), win = process.platform === 'win32';
const casa = t => { const p = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "batuta 'tt "))), a = { h: process.env.HOME, u: process.env.USERPROFILE }; process.env.HOME = p; process.env.USERPROFILE = p; t.after(() => { process.env.HOME = a.h; if (a.u) { process.env.USERPROFILE = a.u; } else { delete process.env.USERPROFILE; } fs.rmSync(p, { recursive: true, force: true }); }); return p; };
const falso = (p, corpo) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, `#!/bin/sh\n${corpo}\n`, { mode: 0o755 }); return p; };

test('anota a pasta dos modelos uma vez so, e de novo quando muda', t => {
	const h = casa(t); assert.equal(T.anota('/um'), true); assert.equal(T.anota('/um'), false); assert.equal(T.anota('/dois'), true);
	assert.deepEqual(JSON.parse(fs.readFileSync(path.join(h, '.batuta', 'locais.json'), 'utf8')), { pasta: '/dois' }); assert.deepEqual(fs.readdirSync(path.join(h, '.batuta')), ['locais.json']);
});
test('acha o programa do instalador e respeita o escolhido', { skip: win }, t => {
	casa(t); const a = falso(T.padrao(), 'true'); assert.equal(T.acha(''), a); assert.equal(T.acha('/nao/existe'), a); const b = falso(path.join(os.homedir(), 'meu', 'ttyai'), 'true'); assert.equal(T.acha(b), b);
});
test('terminal: abre a ttyai e, quando ela fecha, o shell continua', { skip: win }, t => {
	casa(t); falso(T.padrao(), 'echo ENTROU'); const x = T.abre(T.padrao(), falso(path.join(os.homedir(), 'casca'), 'echo SHELL "$1"'));
	const r = spawnSync(x.shellPath, x.shellArgs, { encoding: 'utf8', env: process.env }); assert.match(r.stdout, /ENTROU[\s\S]*continua aqui[\s\S]*SHELL -l/); assert.equal(r.status, 0);
});
test('terminal: sem a ttyai, pergunta; "n" guarda a escolha e nao baixa nada', { skip: win }, t => {
	const h = casa(t), casca = falso(path.join(h, 'casca'), 'echo SHELL'), x = T.abre('', casca), roda = input => spawnSync(x.shellPath, x.shellArgs, { encoding: 'utf8', input, env: process.env });
	let r = roda('s\n'); assert.match(r.stdout, /instalar agora[\s\S]*SHELL/); assert.equal(T.comum(), false); assert.doesNotMatch(r.stdout, /fechou/);
	r = roda(''); assert.match(r.stdout, /SHELL/, 'entrada fechada cai no shell, sem instalar'); r = roda('n\n'); assert.equal(T.comum(), true); T.voltaAttyai(); assert.equal(T.comum(), false);
});
test('terminal: caminho com aspas e cifrao nao vira comando', { skip: win }, t => {
	const h = casa(t), m = path.join(h, 'a"; touch furo; "$(touch furo2)'), exe = falso(m, 'echo OK'), x = T.abre(exe, falso(path.join(h, 'casca'), 'true'));
	const r = spawnSync(x.shellPath, x.shellArgs, { encoding: 'utf8', cwd: h, env: process.env }); assert.match(r.stdout, /OK/); assert.equal(fs.existsSync(path.join(h, 'furo')) || fs.existsSync(path.join(h, 'furo2')), false);
	assert.match(T.PS("C:\\d'x\\t.exe", 'c'), /\$t='C:\\d''x\\t\.exe'/);
});
test('chaves vao pela entrada, com o nome que a ttyai usa, e nunca nos argumentos', { skip: win }, async t => {
	const h = casa(t), log = path.join(h, 'log'), exe = falso(path.join(h, 't'), `echo "$@" >> '${log.replace(/'/g, "'\\''")}'; if [ "$2" = import ]; then cat > '${h.replace(/'/g, "'\\''")}/veio'; fi`);
	assert.equal(await T.leva(exe, [{ id: 'moonshot', chave: 'segredo-x' }, { id: 'openai', chave: 'segredo-y' }]), 2); assert.doesNotMatch(fs.readFileSync(log, 'utf8'), /segredo/);
	const v = JSON.parse(fs.readFileSync(path.join(h, 'veio'), 'utf8')); assert.deepEqual(v.map(x => [x.integrationID, x.value.key]), [['moonshotai', 'segredo-x'], ['openai', 'segredo-y']]);
	await assert.rejects(T.leva(falso(path.join(h, 'ruim'), 'exit 1'), [{ id: 'openai', chave: 'z' }]), /upgrade/);
});
test('trecho: arquivo salvo vai por referencia, o resto colado, e nada aperta Enter nem injeta controle', () => {
	assert.equal(T.trecho({ caminho: 'src/a b.js', codigo: 'x', de: 3, ate: 9 }), '@src/a b.js linhas 3 a 9 '); assert.equal(T.trecho({ caminho: 'a.js', codigo: 'x', de: 1, ate: 1, inteiro: true }), '@a.js ');
	const t = T.trecho({ caminho: '', codigo: 'um\r\ndois\x1b[201~\rrm -rf x\x03', de: 1, ate: 2 }); assert.equal(t, '\x1b[200~um\ndois[201~rm -rf x\n\x1b[201~'); assert.doesNotMatch(T.trecho({ caminho: 'a\nb', codigo: '', de: 1, ate: 1 }), /[\r\n]/);
});
