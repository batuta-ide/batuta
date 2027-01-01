import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import Module, { createRequire } from 'node:module';
const req = createRequire(import.meta.url), P = req('../nucleo/provas.js'), R = req('../nucleo/rastro.js'), { ServidorMcp } = req('../nucleo/mcp.js'), maquina = req('../nucleo/maquina.js'), K = req('../nucleo/skills.js');
const aqui = path.join(import.meta.dirname, '..'), pasta = t => { const p = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'batuta-c-'))); t.after(() => fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })); return p; };

test('provas: o arquivo torto diz o que esta errado e o resto continua', () => {
	const v = P.valida({ modelos: ['a/b'], repeticoes: 99, provas: [{ nome: 'um', pedido: 'oi', espera: { contem: 'x' } }, { nome: 'um', pedido: 'oi', espera: { contem: 'x' } }, { nome: 'dois', pedido: 'a', comando: 'b', espera: { contem: 'x' } }, { nome: 'tres', pedido: 'a', espera: { contenha: 'x' } }, { nome: 'quatro', pedido: 'a', espera: { regex: '(' } }, { nome: 'cinco', pedido: 'a' }, null, { nome: 'seis', comando: 'c', espera: { codigo: 1 } }] });
	assert.deepEqual(v.provas.map(p => p.nome), ['um', 'seis']); assert.equal(v.erros.length, 6); assert.equal(v.repeticoes, 10); assert.equal(P.valida(null).erros.length, 1); assert.equal(P.valida({}).erros.length, 1);
});
test('provas: confere sem ligar para acento, acha o JSON no meio do texto e aponta o campo', () => {
	assert.deepEqual(P.confere({ contem: ['14 DE MARCO'], naoContem: 'abril' }, { texto: 'Ficou para **14 de março**.' }), []);
	assert.equal(P.confere({ contem: 'maio', naoContem: 'março', regex: '^x', naoRegex: '14' }, { texto: '14 de março' }).length, 4);
	const t = 'Veja {isto não é}:\n```json\n{"assunto":"cobrança","itens":[{"n":1,"x":"}"}]}\n```'; assert.deepEqual(P.confere({ json: { itens: [{ n: 1 }] } }, { texto: t }), []);
	assert.match(P.confere({ json: { itens: [{ n: 2 }] } }, { texto: t })[0], /itens\.0\.n devia ser 2/); assert.match(P.confere({ json: { a: 1 } }, { texto: 'nada' })[0], /JSON/);
	assert.match(P.confere({ segundos: 1 }, { texto: '', ms: 1500 })[0], /1\.5 s/); assert.match(P.confere({ contem: 'a' }, { texto: 'a', codigo: 3 })[0], /código 3/); assert.deepEqual(P.confere({ codigo: 3 }, { codigo: 3 }), []);
});
test('provas: o juiz so passa com nota clara', () => {
	assert.equal(P.leJuiz('{"passou": true}'), ''); assert.match(P.leJuiz('{"passou": false, "motivo": "inventou"}'), /inventou/); assert.match(P.leJuiz('acho que sim'), /nota/); assert.match(P.leJuiz('{"passou": "true"}'), /nota/);
});
test('provas: o relatorio junta repeticoes, modelos e a rodada de antes', () => {
	const f = (prova, modelo, ok) => ({ prova, modelo, ms: 1000, texto: 'resposta | com barra', falhas: ok ? [] : ['não disse "x"'] }), r = P.relatorio([f('a|b', 'M1', true), f('a|b', 'M1', false), f('a|b', 'M2', true)], { antes: { M1: { passou: 2, total: 2 } } });
	assert.match(r.texto, /a\\\|b \| 1 de 2, 1\.0 s \| passou/); assert.match(r.texto, /\*\*1 de 2\*\* \(antes 2\)/); assert.match(r.texto, /### a\|b/); assert.deepEqual(r.total.M2, { passou: 1, total: 1, segundos: 1 });
});
test('provas: o programa da pessoa recebe a entrada e o ambiente', async t => {
	const r = pasta(t); fs.writeFileSync(path.join(r, 'p.mjs'), "let t='';for await(const x of process.stdin)t+=x;console.log(t.trim()+' '+process.env.MODELO_NOME)");
	const x = await maquina.comando(r, 'node p.mjs', { limite: 20000, entrada: 'olá', env: { MODELO_NOME: 'm1' } }); assert.match(x.saida, /olá m1/); assert.equal(x.codigo, 0);
	fs.writeFileSync(path.join(r, 'q.mjs'), 'process.exit(4)'); assert.equal((await maquina.comando(r, 'node q.mjs', { limite: 20000, entrada: 'x'.repeat(1e6) })).codigo, 4, 'quem fecha sem ler nao derruba');
});
test('rastro: tempo, falhas, repeticao e equipe', () => {
	const f = (rotulo, estado, de, ate, resumo) => ({ tipo: 'ferramenta', rotulo, estado, de, ate, resumo, saida: 'deu ruim' }), c = { titulo: 'T', nomeAgente: 'Regente', uso: {}, itens: [{ tipo: 'usuario', texto: 'faça', de: 1000 }, f('Ler', 'feito', 1500, 1600, 'a.js'), f('Ler', 'feito', 1700, 1800, 'a.js'), f('Ler', 'feito', 1900, 2000, 'a.js'), f('Rodar', 'erro', 2000, 63000, 'npm `x` | y'), { tipo: 'ferramenta', rotulo: 'Dividir', estado: 'feito', equipe: [{ nome: 'Artesão', tarefa: 't', itens: [f('Editar', 'negado', 3000, 3100, 'b.js')] }] }, { tipo: 'texto', texto: 'pronto', de: 64000 }] };
	const r = R.resumo(c); assert.equal(r.chamadas, 6); assert.equal(r.falhas, 1); assert.equal(r.recusas, 1); assert.equal(r.ferramentas[0].nome, 'Rodar'); assert.deepEqual(r.repetidas, ['Ler: a.js (3 vezes)']);
	const t = R.rastro(c, { modelo: 'M' }); assert.match(t, /\+500 ms/); assert.match(t, /1 min 1 s/); assert.match(t, /\*\*Artesão:\*\*/); assert.match(t, /você recusou/); assert.match(t, /deu ruim/); assert.match(R.rastro({ titulo: 'V', nomeAgente: 'R', itens: [] }), /# Rastro: V/);
});

const disco = { FileType: { Directory: 2, File: 1 }, Uri: { joinPath: (u, ...p) => ({ path: path.join(u.path, ...p) }) }, workspace: { fs: { createDirectory: async u => { fs.mkdirSync(u.path, { recursive: true }); }, readDirectory: async u => fs.readdirSync(u.path, { withFileTypes: true }).map(x => [x.name, x.isDirectory() ? 2 : 1]), readFile: async u => fs.readFileSync(u.path), writeFile: async (u, b) => { fs.writeFileSync(u.path, b); } } } };
const comVscode = f => { const l = Module._load; Module._load = function (r, ...a) { return r === 'vscode' ? disco : l.call(this, r, ...a); }; try { return f(); } finally { Module._load = l; } };
test('projetos prontos: cada um e criado, roda e passa nos proprios testes, e o MCP conversa com a Batuta', async t => {
	const { MOLDES, cria } = comVscode(() => req('../moldes.js')), r = pasta(t), py = process.platform === 'win32' ? 'python' : 'python3', tem = (await maquina.comando(r, `${py} -c "import sys; sys.exit(sys.version_info < (3, 9))"`, { limite: 20000 })).codigo === 0;
	for (const m of MOLDES) {
		const d = path.join(r, m.pasta), nome = `meu-${m.pasta}`, feitos = await cria({ path: aqui }, m.pasta, { path: d }, nome); assert.ok(feitos.length >= 5, m.pasta); assert.ok(fs.existsSync(path.join(d, '.gitignore')) && fs.existsSync(path.join(d, '.batuta')) && !fs.existsSync(path.join(d, 'batuta')));
		assert.ok(feitos.every(u => !fs.readFileSync(u.path, 'utf8').includes('__NOME__')), 'o nome entrou em todos'); const ePy = m.pasta.endsWith('python'); if (ePy && !tem) { continue; }
		const x = await maquina.comando(d, ePy ? `${py} -B -m unittest` : 'node --test', { limite: 60000 }); assert.equal(x.codigo, 0, `${m.pasta}: ${x.saida}`);
		const j = f => JSON.parse(fs.readFileSync(path.join(d, '.batuta', f), 'utf8').replace(/^\s*\/\/.*$/gm, ''));
		if (fs.existsSync(path.join(d, '.batuta/provas.json'))) { const v = P.valida(j('provas.json')); assert.deepEqual(v.erros, []); assert.ok(v.provas.length); }
		if (m.pasta.startsWith('mcp')) { const s = Object.values(j('mcp.json').servidores)[0], c = await new ServidorMcp(nome, { comando: ePy ? py : s.comando, args: s.args }, d, maquina).liga(); t.after(() => c.para()); assert.equal(c.estado, 'ligado', c.erro); assert.ok(c.ferramentas.length); }
	}
});
test('MCP: servidor que so fala a versao sem sessao', async t => {
	const pedidos = [], IO = 'io.modelcontextprotocol/', srv = http.createServer(async (q, r) => {
		let b = ''; for await (const x of q) { b += x; } const m = JSON.parse(b); pedidos.push({ m, cab: q.headers }); const volta = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, ...o })); };
		if (m.params?._meta?.[`${IO}protocolVersion`] !== '2026-07-28' || q.headers['mcp-method'] !== m.method || q.headers['mcp-protocol-version'] !== '2026-07-28') { return volta(400, { error: { code: -32020, message: 'só 2026-07-28' } }); }
		if (m.method === 'server/discover') { return volta(200, { result: { resultType: 'complete', supportedVersions: ['2026-07-28'], capabilities: { tools: {} }, instructions: 'guia' } }); }
		if (m.method === 'tools/list') { return volta(200, { result: { resultType: 'complete', tools: [{ name: 'ação', inputSchema: { type: 'object' } }, { name: 'pergunta' }] } }); }
		volta(200, { result: m.params.name === 'pergunta' ? { resultType: 'input_required', inputRequests: {} } : { resultType: 'complete', content: [{ type: 'text', text: 'feito' }] } });
	}); await new Promise(o => srv.listen(0, '127.0.0.1', o)); t.after(() => srv.close());
	const s = await new ServidorMcp('n', { url: `http://127.0.0.1:${srv.address().port}` }, '', null).liga(); assert.equal(s.estado, 'ligado', s.erro); const [a, b] = s.comoFerramentas();
	assert.equal(await a.faz({}, null, {}), 'feito'); assert.equal(pedidos.at(-1).cab['mcp-name'], `=?base64?${Buffer.from('ação').toString('base64')}?=`); await assert.rejects(b.faz({}, null, {}), /pede uma informação/);
});
test('MCP: servidor quebrado continua dizendo o erro dele', async t => {
	const srv = http.createServer((q, r) => { q.resume(); r.writeHead(500); r.end('x'); }); await new Promise(o => srv.listen(0, '127.0.0.1', o)); t.after(() => srv.close());
	const s = await new ServidorMcp('n', { url: `http://127.0.0.1:${srv.address().port}` }, '', null).liga(); assert.equal(s.estado, 'erro'); assert.match(s.erro, /500/);
});
test('manual de agentes: abre, cita so arquivos que existem e vai inteiro para o navegador', async () => {
	const d = path.join(aqui, 'skills/agentes-de-ia'), t = fs.readFileSync(path.join(d, 'SKILL.md'), 'utf8'), s = K.leSkill(t, 'agentes-de-ia'); assert.equal(s.nome, 'agentes-de-ia'); assert.ok(s.descricao.length < 1024);
	const ditos = [...t.matchAll(/^\| `([a-z-]+\.md)`/gm)].map(x => x[1]).sort(); assert.deepEqual(ditos, fs.readdirSync(d).filter(x => x !== 'SKILL.md' && !x.startsWith('.')).sort());
	const { texto } = await import('../empacota.mjs'); for (const x of [...ditos, 'servidor.mjs', 'agente.py']) { assert.ok(texto.includes(`["${x}",1]`), x); }
});
