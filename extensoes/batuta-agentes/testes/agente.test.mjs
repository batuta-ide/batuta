import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const { conversa, listaModelos, paraOpenAI } = req('../nucleo/provedores.js');
const { leJson, troca, conta, encurta, confere } = req('../nucleo/texto.js');
const { dentro, casa, perigo, decide, eSegredo } = req('../nucleo/politica.js');
const { roda, escolhe, compacta } = req('../nucleo/agente.js');
const { PRONTOS, valida, reune, sistema } = req('../nucleo/agentes.js');
const maquina = req('../nucleo/maquina.js');
const { ServidorMcp, leConfig } = req('../nucleo/mcp.js');

const ESPERA = 'node -e "setTimeout(()=>{},30000)"';
const sse = (r, l) => { r.writeHead(200, { 'content-type': 'text/event-stream' }); for (const x of l) { r.write(`event: ${x.type ?? 'x'}\ndata: ${JSON.stringify(x)}\n\n`); } r.end(); };
/** Um servidor que responde o roteiro, no formato de cada provedor. */
async function falso(t, roteiro) {
	const pedidos = [];
	const s = http.createServer((q, r) => {
		let c = ''; q.on('data', d => c += d).on('end', () => {
			const corpo = c ? JSON.parse(c) : null; pedidos.push({ url: q.url, cab: q.headers, corpo });
			roteiro[Math.min(pedidos.length - 1, roteiro.length - 1)](r, corpo, q);
		});
	});
	await new Promise(o => s.listen(0, '127.0.0.1', o)); t.after(() => { s.closeAllConnections(); s.close(); });
	return { url: `http://127.0.0.1:${s.address().port}`, pedidos };
}
const claude = (blocos, parada = 'end_turn') => r => sse(r, [
	{ type: 'message_start', message: { usage: { input_tokens: 10, cache_read_input_tokens: 5 } } },
	...blocos.flatMap((b, index) => b.type === 'text' ? [
		{ type: 'content_block_start', index, content_block: { type: 'text', text: '' } }, ...b.text.match(/[\s\S]{1,4}/g).map(text => ({ type: 'content_block_delta', index, delta: { type: 'text_delta', text } })), { type: 'content_block_stop', index }]
		: b.type === 'thinking' ? [{ type: 'content_block_start', index, content_block: { type: 'thinking', thinking: '', signature: '' } }, { type: 'content_block_delta', index, delta: { type: 'thinking_delta', thinking: b.thinking } }, { type: 'content_block_delta', index, delta: { type: 'signature_delta', signature: 'assinado' } }, { type: 'content_block_stop', index }]
			: [{ type: 'content_block_start', index, content_block: { type: 'tool_use', id: b.id, name: b.name, input: {} } }, ...(b.json ?? JSON.stringify(b.input)).match(/[\s\S]{1,7}/g).map(partial_json => ({ type: 'content_block_delta', index, delta: { type: 'input_json_delta', partial_json } })), { type: 'content_block_stop', index }]),
	{ type: 'message_delta', delta: { stop_reason: parada }, usage: { output_tokens: 7 } }, { type: 'message_stop' }]);

function projeto(t, arquivos) {
	const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'batuta-')); t.after(async () => { await new Promise(r => setTimeout(r, process.platform === 'win32' ? 500 : 0)); try { fs.rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* o Windows ainda segura a pasta */ } });
	for (const [k, v] of Object.entries(arquivos)) { fs.mkdirSync(path.dirname(path.join(raiz, k)), { recursive: true }); fs.writeFileSync(path.join(raiz, k), v); }
	const ler = async c => fs.existsSync(path.join(raiz, c)) ? fs.readFileSync(path.join(raiz, c), 'utf8') : null;
	return { raiz, ler, listar: async () => fs.readdirSync(raiz), buscar: async () => [], diagnosticos: async () => [], gitDiff: async () => '', comando: (c, o) => maquina.comando(raiz, c, o) };
}
function monta(host, servidor, extra = {}) {
	const itens = [], gravados = [], aprovacoes = [];
	const agente = PRONTOS[0];
	const s = { agente, sistema: 'sys', mensagens: [{ role: 'user', content: 'faça' }] };
	const d = {
		provedor: { id: 'x', nome: 'Falso', tipo: 'anthropic', url: servidor.url }, chave: 'k', modelo: 'claude-opus-5-6', base: 1,
		ferramentas: escolhe(agente, { delega: true, maquina: true }), sinal: new AbortController().signal, maxPassos: 20, host,
		item: i => itens.push(i), delta() { }, muda() { }, fecha() { }, uso() { }, estado() { }, plano: p => itens.push({ tipo: 'plano', p }), modo: () => 'agente',
		politica: () => ({ modo: 'editar', permitidos: ['echo'] }),
		grava: async (c, a, b) => { gravados.push([c, a, b]); const p = path.join(host.raiz, c); if (b === null) { fs.rmSync(p); } else { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b); } },
		aprova: async (c, a) => { aprovacoes.push(a); return extra.resposta ?? { sim: false, recado: 'agora não' }; },
		pergunta: async () => 'azul', delega: async l => l.map(x => `${x.agent}: ok`).join('\n'), ...extra.d,
	};
	return { s, d, itens, gravados, aprovacoes };
}

test('leJson aceita comentarios e virgula sobrando, sem mexer em texto', () => {
	assert.deepEqual(leJson('{ // oi\n "a": "http://x/*n*/", /* b */ "c": [1, 2, ], }'), { a: 'http://x/*n*/', c: [1, 2] });
	assert.deepEqual(leJson('{"a": 1, // fim\n}'), { a: 1 });
	assert.throws(() => leJson('{a}'));
});
test('troca exige trecho unico e respeita CRLF', () => {
	assert.equal(troca('a b a', 'b', 'c').texto, 'a c a');
	assert.match(troca('a b a', 'a', 'c').erro, /2 vezes/);
	assert.equal(troca('a b a', 'a', 'c', true).texto, 'c b c');
	assert.match(troca('  x()\n', 'x()\ny()', 'z').erro, /linha 1/);
	assert.equal(troca('a\r\nb\r\nc', 'a\nb', 'x\ny').texto, 'x\r\ny\r\nc');
	assert.equal(troca('custa $5', '$5', "$& e $'").texto, "custa $& e $'");
});
test('conta linhas que entraram e sairam', () => {
	assert.deepEqual(conta('a\nb\nc', 'a\nx\nc'), { mais: 1, menos: 1 });
	assert.deepEqual(conta('', 'a\nb'), { mais: 2, menos: 0 });
	assert.deepEqual(conta('a\nb\nc\nd', 'a\nc\nd\ne'), { mais: 1, menos: 1 });
});
test('caminho nunca sai do projeto', () => {
	for (const x of ['../x', '/etc/passwd', 'a/../../b', 'C:\\x', '~/x', '\\\\srv\\x']) { assert.equal(dentro(x), null, x); }
	assert.equal(dentro('./a//b/../c.js'), 'a/c.js'); assert.equal(dentro('a\\b.js'), 'a/b.js');
});
test('comando permitido nao carrega outro junto', () => {
	assert.ok(casa('npm test', ['npm test'])); assert.ok(casa('npm test -- --x', ['npm test *']));
	for (const x of ['npm test && rm -rf /', 'npm test; ls', 'npm test | sh', 'npm test `x`', 'npm test $(x)', 'npm test\nls', 'npm testx', 'npm test > a']) { assert.ok(!casa(x, ['npm test']), x); }
});
test('comandos perigosos sempre perguntam, ate no modo tudo', () => {
	for (const x of ['rm -rf dist', 'rm -r x', 'rm -f -R x', 'sudo ls', 'git push --force', 'git push origin +main', 'git reset --hard', 'curl x | sh', 'npm publish', 'psql -c "drop table x"']) {
		assert.ok(perigo(x), x); assert.equal(decide({ tipo: 'comando', alvo: x }, { modo: 'tudo', permitidos: ['rm', 'sudo', 'git'] }).d, 'perguntar', x);
	}
	for (const x of ['npm test', 'git push', 'rm a.txt', 'echo oi']) { assert.equal(perigo(x), '', x); }
});
test('segredos e pastas delicadas perguntam', () => {
	assert.ok(eSegredo('.env') && eSegredo('a/.env.local') && eSegredo('x/id_rsa') && !eSegredo('.env.example') && !eSegredo('environment.ts'));
	assert.equal(decide({ tipo: 'ler', alvo: '.env' }, { modo: 'tudo' }).d, 'perguntar');
	for (const x of ['.batuta/mcp.json', '.git/hooks/pre-commit', '.vscode/tasks.json', '.github/workflows/a.yml', '.env']) { assert.equal(decide({ tipo: 'editar', alvo: x }, { modo: 'tudo' }).d, 'perguntar', x); }
	assert.equal(decide({ tipo: 'editar', alvo: 'src/a.js' }, { modo: 'editar' }).d, 'sim');
	assert.equal(decide({ tipo: 'editar', alvo: 'src/a.js' }, { modo: 'tudo' }, 'perguntar').d, 'nao');
	assert.equal(decide({ tipo: 'rede', alvo: 'https://a.mdn.org/x' }, { dominios: ['mdn.org'] }).d, 'sim');
	assert.equal(decide({ tipo: 'rede', alvo: 'https://malmdn.org/x' }, { dominios: ['mdn.org'] }).d, 'perguntar');
});
test('confere a entrada contra o esquema', () => {
	const e = { type: 'object', properties: { a: { type: 'string' }, n: { type: 'integer' }, l: { type: 'array', items: { type: 'object', properties: { s: { type: 'string', enum: ['x'] } }, required: ['s'] } } }, required: ['a'] };
	assert.equal(confere(e, { a: 'x', n: 2, l: [{ s: 'x' }] }), ''); assert.match(confere(e, {}), /falta a/); assert.match(confere(e, { a: 1 }), /string/); assert.match(confere(e, { a: '', l: [{ s: 'y' }] }), /destes/);
});
test('le, edita, roda e termina (Claude)', async t => {
	const host = projeto(t, { 'a.js': 'const x = 1;\n' });
	const srv = await falso(t, [
		claude([{ type: 'thinking', thinking: 'vejo' }, { type: 'text', text: 'Vou ler.' }, { type: 'tool_use', id: 't1', name: 'read_file', input: { path: 'a.js' } }, { type: 'tool_use', id: 't2', name: 'list_files', input: {} }], 'tool_use'),
		claude([{ type: 'tool_use', id: 't3', name: 'edit_file', input: { path: 'a.js', old_text: '1', new_text: '2' } }, { type: 'tool_use', id: 't4', name: 'run_command', input: { command: 'echo oi' } }], 'tool_use'),
		claude([{ type: 'text', text: 'Pronto.' }])]);
	const { s, d, itens } = monta(host, srv);
	const r = await roda(s, d);
	assert.equal(r.fim, 'fim'); assert.equal(r.texto, 'Pronto.');
	assert.equal(await host.ler('a.js'), 'const x = 2;\n');
	const p = srv.pedidos;
	assert.equal(p.length, 3); assert.equal(p[0].cab['x-api-key'], 'k'); assert.equal(p[0].corpo.thinking.type, 'adaptive'); assert.equal(p[0].corpo.temperature, undefined);
	// a historia so cresce: cada pedido comeca com o anterior inteiro
	assert.deepEqual(p[2].corpo.messages.slice(0, p[1].corpo.messages.length), p[1].corpo.messages);
	assert.deepEqual(p[0].corpo.tools, p[2].corpo.tools);
	const res = p[1].corpo.messages.at(-1).content;
	assert.deepEqual(res.map(x => x.tool_use_id), ['t1', 't2']); assert.match(res[0].content, /1\tconst x = 1;/);
	assert.equal(p[1].corpo.messages.at(-2).content[0].signature, 'assinado');
	assert.match(p[2].corpo.messages.at(-1).content[1].content, /oi\r?\n\[exit code 0\]/);
	assert.deepEqual(itens.filter(i => i.tipo === 'ferramenta').map(i => i.estado), ['feito', 'feito', 'feito', 'feito']);
});
test('o mesmo trabalho em um provedor compativel com a OpenAI', async t => {
	const host = projeto(t, { 'a.js': 'x\n' });
	const ped = (...l) => r => { r.writeHead(200, { 'content-type': 'text/event-stream' }); for (const x of l) { r.write(`data: ${JSON.stringify(x)}\r\n\r\n`); } r.end('data: [DONE]\n\n'); };
	const srv = await falso(t, [
		ped({ choices: [{ delta: { content: 'Vou' } }] }, { choices: [{ delta: { tool_calls: [{ index: 0, id: 'c1', function: { name: 'write_file', arguments: '{"path":"b.js",' } }] } }] }, { choices: [{ delta: { tool_calls: [{ index: 0, function: { arguments: '"content":"olá"}' } }] } }] }, { choices: [{ delta: {}, finish_reason: 'tool_calls' }] }, { choices: [], usage: { prompt_tokens: 3, completion_tokens: 4 } }),
		ped({ choices: [{ delta: { content: 'Feito' }, finish_reason: 'stop' }] })]);
	const { s, d } = monta(host, srv); d.provedor = { id: 'y', nome: 'Falso', tipo: 'openai', url: srv.url };
	assert.equal((await roda(s, d)).texto, 'Feito'); assert.equal(await host.ler('b.js'), 'olá');
	const m = srv.pedidos[1].corpo.messages; assert.deepEqual(m.map(x => x.role), ['system', 'user', 'assistant', 'tool']); assert.equal(m[3].tool_call_id, 'c1'); assert.equal(m[2].tool_calls[0].function.name, 'write_file');
});
test('recusa da pessoa e do modo viram resposta, sem agir', async t => {
	const host = projeto(t, {});
	const srv = await falso(t, [claude([{ type: 'tool_use', id: 'a', name: 'run_command', input: { command: 'touch criado' } }], 'tool_use'), claude([{ type: 'text', text: 'ok' }])]);
	const { s, d, aprovacoes } = monta(host, srv); await roda(s, d);
	assert.equal(aprovacoes.length, 1); assert.ok(!fs.existsSync(path.join(host.raiz, 'criado')));
	assert.match(srv.pedidos[1].corpo.messages.at(-1).content[0].content, /refused.*agora não/); assert.equal(srv.pedidos[1].corpo.messages.at(-1).content[0].is_error, true);
	const b = monta(host, await falso(t, [claude([{ type: 'tool_use', id: 'a', name: 'write_file', input: { path: 'x', content: 'y' } }], 'tool_use'), claude([{ type: 'text', text: 'ok' }])]), { d: { modo: () => 'planejar' } });
	await roda(b.s, b.d); assert.equal(await host.ler('x'), null); assert.equal(b.aprovacoes.length, 0);
});
test('entrada invalida, ferramenta que nao existe e caminho de fora nao quebram', async t => {
	const host = projeto(t, {});
	const srv = await falso(t, [claude([{ type: 'tool_use', id: 'a', name: 'nada', input: {} }, { type: 'tool_use', id: 'b', name: 'read_file', input: { path: '../../etc/passwd' } }, { type: 'tool_use', id: 'c', name: 'write_file', json: '{"path":"x","cont' }], 'tool_use'), claude([{ type: 'text', text: 'ok' }])]);
	const { s, d } = monta(host, srv); await roda(s, d);
	const c = srv.pedidos[1].corpo.messages.at(-1).content;
	assert.match(c[0].content, /Unknown/); assert.match(c[1].content, /relativo/); assert.match(c[2].content, /INVALID_JSON/); assert.ok(c.every(x => x.is_error));
	assert.ok(!JSON.stringify(srv.pedidos[1].corpo).includes('_invalida'));
});
test('resposta cortada responde as chamadas que ficaram soltas', async t => {
	const srv = await falso(t, [claude([{ type: 'tool_use', id: 'a', name: 'list_files', input: {} }], 'max_tokens')]);
	const { s, d } = monta(projeto(t, {}), srv); assert.equal((await roda(s, d)).fim, 'limite'); assert.equal(s.mensagens.at(-1).content[0].tool_use_id, 'a');
});
test('429 e 500 tentam de novo; 401 explica e para', async t => {
	const srv = await falso(t, [r => { r.writeHead(500); r.end('x'); }, r => { r.writeHead(429); r.end('{"error":{"message":"calma"}}'); }, claude([{ type: 'text', text: 'foi' }])]);
	const { s, d } = monta(projeto(t, {}), srv); assert.equal((await roda(s, d)).texto, 'foi'); assert.equal(srv.pedidos.length, 3);
	const b = await falso(t, [r => { r.writeHead(401); r.end('{"error":{"type":"authentication_error","message":"invalid x-api-key"}}'); }]);
	const m = monta(projeto(t, {}), b); await assert.rejects(roda(m.s, m.d), /recusou a chave/); assert.equal(b.pedidos.length, 1);
});
test('raciocinio recusado sai da historia e a conversa segue', async t => {
	const srv = await falso(t, [r => { r.writeHead(400); r.end('{"error":{"message":"Invalid signature in thinking block"}}'); }, claude([{ type: 'text', text: 'segui' }])]);
	const { s, d } = monta(projeto(t, {}), srv); s.mensagens = [{ role: 'user', content: 'a' }, { role: 'assistant', content: [{ type: 'thinking', thinking: '', signature: 'z' }, { type: 'text', text: 'b' }] }, { role: 'user', content: 'c' }];
	assert.equal((await roda(s, d)).texto, 'segui'); assert.ok(!JSON.stringify(srv.pedidos[1].corpo).includes('"thinking","thinking"'));
});
test('queda no meio da resposta vira erro claro', async t => {
	const srv = await falso(t, [r => { r.writeHead(200, { 'content-type': 'text/event-stream' }); r.end('data: {"type":"message_start","message":{}}\n\n'); }]);
	const { s, d } = monta(projeto(t, {}), srv); await assert.rejects(roda(s, d), /cortada/); assert.equal(s.mensagens.length, 1);
});
test('parar interrompe o pedido e o comando em andamento', async t => {
	const host = projeto(t, {}); const a = new AbortController();
	const srv = await falso(t, [claude([{ type: 'tool_use', id: 'a', name: 'run_command', input: { command: ESPERA } }], 'tool_use')]);
	const { s, d } = monta(host, srv, { resposta: { sim: true }, d: { sinal: a.signal } }); const ini = Date.now(); setTimeout(() => a.abort(), 400);
	assert.equal((await roda(s, d)).fim, 'parado'); assert.ok(Date.now() - ini < 5000); assert.equal(s.mensagens.at(-1).content[0].is_error, true);
	const srv2 = await falso(t, [r => { r.writeHead(200); r.write(': espera\n\n'); }]); const b = new AbortController(); const m = monta(host, srv2, { d: { sinal: b.signal } }); setTimeout(() => b.abort(), 200); assert.equal((await roda(m.s, m.d)).fim, 'parado');
});
test('limite de passos segura o agente', async t => {
	const srv = await falso(t, [claude([{ type: 'tool_use', id: 'a', name: 'list_files', input: {} }], 'tool_use')]);
	const { s, d } = monta(projeto(t, {}), srv, { d: { maxPassos: 3 } }); assert.equal((await roda(s, d)).fim, 'passos'); assert.equal(srv.pedidos.length, 3);
});
test('comando: codigo de saida, tempo e fundo', async t => {
	const h = projeto(t, {});
	assert.equal((await h.comando('exit 3', {})).codigo, 3);
	const e = await h.comando(`echo a && ${ESPERA}`, { limite: 1500 }); assert.ok(e.estourou); assert.match(e.saida, /a/);
	assert.ok(!(await h.comando(process.platform === 'win32' ? 'set' : 'env', {})).saida.includes('VSCODE_'));
	assert.match((await h.comando('node -e "console.log(\'maçã\')"', {})).saida, /maçã/);
	if (process.platform === 'win32') { return; }
	fs.symlinkSync('/etc', path.join(h.raiz, 'atalho')); assert.ok(maquina.foraDaRaiz(h.raiz, 'atalho/hosts')); assert.ok(!maquina.foraDaRaiz(h.raiz, 'novo/x.js'));
});
test('compactar guarda o resumo e recomeca', async t => {
	const srv = await falso(t, [claude([{ type: 'text', text: 'resumo da obra' }])]); const { s, d } = monta(projeto(t, {}), srv); await compacta(s, d); assert.equal(s.mensagens.length, 2); assert.match(s.mensagens[0].content[0].text, /resumo da obra/);
});
test('agentes do projeto somam aos prontos', () => {
	const { bons, erros } = valida([{ nome: 'Revisor', instrucoes: 'minhas' }, { nome: 'Novo', ferramentas: ['read_file'] }, {}, { nome: 'Z', ferramentas: 'x' }]);
	assert.equal(erros.length, 2); const l = reune(bons); assert.equal(l.length, PRONTOS.length + 1); assert.equal(l.find(a => a.nome === 'Revisor').instrucoes, 'minhas'); assert.ok(l.find(a => a.nome === 'Revisor').ferramentas);
	assert.deepEqual(escolhe(l.at(-1), { delega: false, maquina: true }).map(f => f.name), ['read_file']); assert.match(sistema({ agente: l[0], agentes: l, so: 'x', delega: true }), /Novo/);
});
test('lista de modelos dos dois tipos', async t => {
	const srv = await falso(t, [r => { r.writeHead(200); r.end('{"data":[{"id":"m1"},{"id":"text-embedding-3"}]}'); }]); assert.deepEqual(await listaModelos({ tipo: 'openai', url: srv.url, nome: 'x' }, 'k'), ['m1']); assert.equal(srv.pedidos[0].url, '/models');
});
test('imagem e resultado viram o formato da OpenAI', () => {
	const m = paraOpenAI('s', [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'a', content: 'r', is_error: true }, { type: 'text', text: 'oi' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'QQ' } }] }]); assert.equal(m[1].content, 'ERRO: r'); assert.equal(m[2].content[1].image_url.url, 'data:image/png;base64,QQ');
});
test('MCP por programa e por http', async t => {
	const h = projeto(t, { 's.js': `const r=require('readline').createInterface({input:process.stdin});r.on('line',l=>{const m=JSON.parse(l);if(m.id===undefined)return;const o={initialize:{},'tools/list':{tools:[{name:'soma',description:'d',inputSchema:{type:'object',properties:{}}}]},'tools/call':{content:[{type:'text',text:String((m.params.arguments||{}).a+1)}]}}[m.method];console.log('ruido');console.log(JSON.stringify({jsonrpc:'2.0',id:m.id,result:o}))})` });
	const [c] = leConfig({ mcpServers: { x: { command: process.execPath, args: ['s.js'] }, y: { command: 'z', disabled: true } } });
	const s = await new ServidorMcp(c.nome, c.cfg, h.raiz, maquina).liga(); assert.equal(s.estado, 'ligado', s.erro);
	const [f] = s.comoFerramentas(); assert.equal(f.name, 'mcp_x_soma'); assert.equal(await f.faz({ a: 1 }, null, {}), '2'); s.para();
	const ruim = await new ServidorMcp('n', { comando: 'programa-que-nao-existe' }, h.raiz, maquina).liga(); assert.equal(ruim.estado, 'erro');
	const srv = await falso(t, [(r, m) => { if (m.id === undefined) { r.writeHead(202); r.end(); return; } const x = { jsonrpc: '2.0', id: m.id, result: m.method === 'tools/list' ? { tools: [{ name: 'b' }] } : {} }; if (m.method === 'initialize') { r.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 's1' }); r.end(JSON.stringify(x)); } else { sse(r, [x]); } }]);
	const w = await new ServidorMcp('w', { url: srv.url }, '', null).liga(); assert.equal(w.estado, 'ligado', w.erro); assert.equal(srv.pedidos.at(-1).cab['mcp-session-id'], 's1');
});
test('o arquivo da versao web esta em dia e o rg do editor busca', async t => {
	const { texto } = await import('../empacota.mjs'); assert.equal(fs.readFileSync(new URL('../web.js', import.meta.url), 'utf8'), texto);
	const h = projeto(t, { 'a/b.js': 'alfa(1)\n', '.env': 'alfa(2)\n' }); const rg = maquina.achaRg('/Applications/Visual Studio Code.app/Contents/Resources/app'); if (!rg) { return; }
	assert.deepEqual(await maquina.rg(rg, h.raiz, { query: 'ALFA(' }), ['a/b.js:1:alfa(1)']); assert.deepEqual(await maquina.rg(rg, h.raiz, { query: 'nada' }), []); await assert.rejects(maquina.rg(rg, h.raiz, { query: '(', regex: true })); assert.deepEqual(await maquina.rg(rg, h.raiz, { query: 'alfa', glob: '**/*' }), ['a/b.js:1:alfa(1)']); assert.deepEqual(await maquina.rg(rg, h.raiz, { query: 'alfa', glob: '*.py' }), []);
});
