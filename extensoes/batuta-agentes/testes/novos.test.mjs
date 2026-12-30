import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import http from 'node:http'; import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process'; import Module, { createRequire } from 'node:module';
const req = createRequire(import.meta.url);
const maquina = req('../nucleo/maquina.js'), acp = req('../nucleo/acp.js'), K = req('../nucleo/skills.js'), { versoes, cabe } = req('../nucleo/locais.js'), { baixa } = req('../nucleo/baixa.js'), { semSegredos, GitHub } = req('../nucleo/github.js'), { receita } = req('../nucleo/registro.js');
const pasta = t => { const p = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'batuta-n-'))); t.after(() => fs.rmSync(p, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })); return p; };
const poe = (r, c, t) => { fs.mkdirSync(path.dirname(path.join(r, c)), { recursive: true }); fs.writeFileSync(path.join(r, c), t); };
const git = (r, ...a) => execFileSync('git', ['-c', 'user.name=a', '-c', 'user.email=a@a.a', ...a], { cwd: r, encoding: 'utf8' });

test('retrato: ve o que um programa de fora mudou, com e sem Git', async t => {
	for (const com of [true, false]) {
		const r = pasta(t); poe(r, 'a.txt', 'um\n'); poe(r, 'b.txt', 'dois\n'); poe(r, '.env', 'S=1\n'); poe(r, 'c.txt', 'c\n');
		if (com) { git(r, 'init', '-q'); git(r, 'add', 'a.txt', 'b.txt', 'c.txt'); git(r, 'commit', '-qm', 'x'); }
		poe(r, 'a.txt', 'um sujo\n'); poe(r, 'solto.txt', 's\n');
		const listar = async () => fs.readdirSync(r).filter(x => x !== '.git'), x = await maquina.retrato(r, listar);
		poe(r, 'a.txt', 'um do agente\n'); fs.rmSync(path.join(r, 'b.txt')); poe(r, 'novo.txt', 'n\n'); poe(r, '.env', 'S=2\n'); poe(r, 'solto.txt', 's2\n');
		const m = Object.fromEntries((await x.mudou()).map(y => [y.caminho, [y.antes, y.depois]]));
		assert.deepEqual(m, { 'a.txt': ['um sujo\n', 'um do agente\n'], 'b.txt': [com && process.platform === 'win32' ? 'dois\r\n' : 'dois\n', null], 'novo.txt': [null, 'n\n'], 'solto.txt': ['s\n', 's2\n'] }, com ? 'com Git' : 'sem Git');
		if (com) { assert.equal(git(r, 'stash', 'list'), '', 'nao deixa stash'); }
	}
});

const AGENTE = `const r=require('readline').createInterface({input:process.stdin});const fs=require('fs');let n=100;const e=new Map();
const diz=m=>process.stdout.write(JSON.stringify({jsonrpc:'2.0',...m})+'\\n');const pede=(method,params)=>new Promise(ok=>{e.set(++n,ok);diz({id:n,method,params})});
const up=(update)=>diz({method:'session/update',params:{sessionId:'s1',update}});let entrou=!process.env.PEDE;let parou=false;
r.on('line',async l=>{const m=JSON.parse(l);if(!m.method){e.get(m.id)?.(m);return}const ok=result=>diz({id:m.id,result});
if(m.method==='initialize')ok({protocolVersion:1,agentCapabilities:{loadSession:true,promptCapabilities:{image:true}},authMethods:[{id:'conta',name:'Entrar'}]});
else if(m.method==='authenticate'){entrou=true;ok({})}
else if(m.method==='session/new')entrou?ok({sessionId:'s1',configOptions:[{id:'model',name:'Modelo',category:'model',type:'select',currentValue:'a',options:[{group:'g',name:'G',options:[{value:'a',name:'A'},{value:'b',name:'B'}]}]}],modes:{currentModeId:'default',availableModes:[{id:'default',name:'D'},{id:'plan',name:'P'}]}}):diz({id:m.id,error:{code:-32000,message:'Authentication required'}});
else if(m.method==='session/load'){up({sessionUpdate:'agent_message_chunk',content:{type:'text',text:'REPETIDO'}});ok({modes:{currentModeId:'default',availableModes:[{id:'default',name:'D'},{id:'plan',name:'P'}]}})}
else if(m.method==='session/set_config_option'||m.method==='session/set_mode'){fs.appendFileSync('chamadas.log',JSON.stringify(m.params)+'\\n');ok({})}
else if(m.method==='session/cancel')parou=true;
else if(m.method==='session/prompt'){const t=m.params.prompt.map(b=>b.text||'').join('\\n');fs.appendFileSync('chamadas.log',JSON.stringify(t)+'\\n');
 if(/espere/.test(t)){const i=setInterval(()=>{if(parou){clearInterval(i);parou=false;ok({stopReason:'cancelled'})}},20);return}
 up({sessionUpdate:'agent_message_chunk',content:{type:'text',text:'Oi '}});
 const p=require('path').resolve('soma.js');up({sessionUpdate:'tool_call',toolCallId:'t1',title:'Editar',kind:'edit',status:'pending',locations:[{path:p}],content:[{type:'diff',path:p,oldText:'a-b',newText:'a+b'}]});
 let x=await pede('session/request_permission',{sessionId:'s1',toolCall:{toolCallId:'t1'},options:[{optionId:'s',name:'S',kind:'allow_once'},{optionId:'n',name:'N',kind:'reject_once'}]});
 if(x.result.outcome.optionId==='s'){await pede('fs/write_text_file',{sessionId:'s1',path:p,content:'a+b'})}
 up({sessionUpdate:'tool_call_update',toolCallId:'t1',status:'completed'});
 up({sessionUpdate:'tool_call',toolCallId:'t2',title:'rm -rf /',kind:'execute',status:'pending',rawInput:{command:'rm -rf build'}});
 x=await pede('session/request_permission',{sessionId:'s1',toolCall:{toolCallId:'t2'},options:[{optionId:'s',name:'S',kind:'allow_once'},{optionId:'n',name:'N',kind:'reject_once'}]});
 up({sessionUpdate:'tool_call_update',toolCallId:'t2',status:x.result.outcome.optionId==='s'?'completed':'failed'});
 const f=await pede('fs/read_text_file',{sessionId:'s1',path:'/etc/hosts'});up({sessionUpdate:'agent_message_chunk',content:{type:'text',text:f.error?'fora negado':'VAZOU'}});
 fs.writeFileSync('direto.txt','sem avisar');ok({stopReason:'end_turn'})}
});`;
async function monta(t, env = {}) {
	let E; t.after(() => E?.fecha()); // antes de apagar a pasta: no Windows ela fica presa enquanto o programa vive
	const r = pasta(t); poe(r, 'agente.cjs', AGENTE); poe(r, 'soma.js', 'a-b');
	const antes = Module._load; Module._load = function (n, ...x) { return n === 'vscode' ? {} : antes.call(this, n, ...x); }; const { Externos } = req('../externo.js'); Module._load = antes;
	const contas = { abre: (c, raiz, h) => new acp.Externo(c.nome, c.programa, raiz, h).liga(), modelosDe: () => [], guarda() { } }; E = new Externos(contas, { info() { }, warn(x) { assert.fail(x); } });
	const host = { raiz: r, ler: async c => fs.existsSync(path.join(r, c)) ? fs.readFileSync(path.join(r, c), 'utf8') : null, escrever: async (c, x) => poe(r, c, x), listar: async () => fs.readdirSync(r) };
	const itens = [], reg = [], pediu = [], grav = [], corta = new AbortController();
	const d = { host, conta: { id: 'x', nome: 'Falso', programa: { comando: process.execPath, args: [path.join(r, 'agente.cjs')], env } }, modelo: 'b', sinal: corta.signal, item: i => itens.push(i), delta() { }, muda() { }, fecha() { }, estado() { }, plano() { }, politica: () => ({ modo: 'editar', permitidos: [] }), modo: () => 'agente', contexto: n => n ? [{ type: 'text', text: 'REGRAS' }] : [], grava: async (c, a, b) => { grav.push([c, a, b]); await host.escrever(c, b); }, registra: (...x) => reg.push(x), aprova: async (i, a) => { pediu.push(a); return { sim: false }; }, mcp: [] };
	return { E, d, r, itens, reg, pediu, grav, corta, log: () => fs.readFileSync(path.join(r, 'chamadas.log'), 'utf8') };
}
test('conta externa: conversa, permissao, gravacao pela Batuta, o que muda por fora e retomada', async t => {
	const m = await monta(t), s = { id: 'c1' };
	const r = await m.E.roda(s, [{ type: 'text', text: 'faça' }], m.d);
	assert.equal(r.fim, 'fim'); assert.equal(r.texto, 'Oi fora negado');
	assert.deepEqual(m.grav, [['soma.js', 'a-b', 'a+b']]);
	assert.deepEqual(m.pediu, [{ tipo: 'comando', alvo: 'rm -rf build' }], 'edicao passa sozinha, comando perigoso pergunta');
	assert.ok(m.reg.some(x => x[0] === 'direto.txt' && x[1] === null)); assert.match(m.log(), /REGRAS/); assert.match(m.log(), /"value":"b"/);
	assert.deepEqual(m.itens.filter(i => i.tipo === 'ferramenta').map(i => [i.nome, i.estado]), [['edit_file', 'feito'], ['run_command', 'negado']]);
	m.E.solta('c1', true); m.itens.length = 0; await m.E.roda(s, [{ type: 'text', text: 'de novo' }], m.d);
	assert.ok(!m.itens.some(i => /REPETIDO/.test(i.texto ?? '')), 'a retomada nao repete a conversa na tela'); assert.equal(m.log().match(/REGRAS/g).length, 1);
	m.d.modo = () => 'planejar'; m.grav.length = 0; await m.E.roda(s, [{ type: 'text', text: 'planeje' }], m.d); assert.equal(m.grav.length, 0); assert.match(m.log(), /"modeId":"plan"/);
	setTimeout(() => m.corta.abort(new Error('parado')), 200); assert.equal((await m.E.roda(s, [{ type: 'text', text: 'espere' }], m.d)).fim, 'parado');
});
test('conta externa: avisa quando precisa entrar', async t => {
	const m = await monta(t, { PEDE: '1' });
	await assert.rejects(m.E.roda({ id: 'c' }, [{ type: 'text', text: 'x' }], m.d), e => e.entrar === 'x' && /entre de novo/.test(e.message));
});
test('permissao externa: fora do projeto e segredo sempre perguntam', async t => {
	const m = await monta(t); let h; m.E.pega = async (_c, _x, _r, y) => { h = y; throw new Error('basta'); };
	await m.E.roda({ id: 'c' }, [], m.d).catch(() => { });
	const op = [{ optionId: 's', kind: 'allow_once' }, { optionId: 'n', kind: 'reject_once' }], pede = (kind, ...l) => h.permite('s', { toolCall: { toolCallId: String(Math.random()), kind, title: 'x', locations: l.map(p => ({ path: path.join(m.r, p) })) }, options: op });
	assert.equal((await pede('edit', 'a.js')).outcome.optionId, 's'); assert.equal(m.pediu.length, 0);
	await pede('edit', 'a.js', '.env'); await pede('edit', '../fora.js'); await pede('read', '.env'); assert.equal(m.pediu.length, 3);
});

test('skills, comandos e agentes de outros editores', () => {
	const s = K.leSkill('---\nname: PDF Bom\ndescription: >-\n  Lê PDF\n  e resume\n---\n# x\nfaça', 'p'); assert.equal(s.nome, 'pdf-bom'); assert.equal(s.descricao, 'Lê PDF e resume');
	assert.equal(K.leSkill('---\nname: x\n---\n', 'p'), null);
	assert.equal(K.usaComando(K.leComando('Revise $1 e $ARGUMENTS', 'rev.md'), 'a $& b'), 'Revise a e a $& b'); assert.equal(K.usaComando({ corpo: 'Teste' }, 'já'), 'Teste\n\njá');
	const a = K.leAgente('---\nname: olho\ntools: Read, Bash(git *), Edit\nmodel: opus\n---\nveja', 'x.md', ['read_file', 'run_command']); assert.deepEqual(a.ferramentas, ['read_file', 'list_files', 'run_command', 'edit_file']); assert.equal(a.modelo, undefined);
	assert.deepEqual(K.endereco('https://github.com/a/b/tree/main/skills/pdf'), { repo: 'a/b', ref: 'main', pasta: 'skills/pdf' }); assert.equal(K.endereco('nada'), null);
});
test('modelos locais: versoes, partes e o que cabe', () => {
	const f = (p, g) => ({ path: p, lfs: { size: g * 1e9, oid: 'x' } });
	const v = versoes([f('M-Q4_K_M.gguf', 5), f('M-Q8_0.gguf', 9), f('G/M-F16-00001-of-00002.gguf', 9), f('G/M-F16-00002-of-00002.gguf', 9), f('Q2/M-Q2_K-00001-of-00003.gguf', 2), f('mmproj-F16.gguf', 1), f('imatrix.gguf', 1), { path: 'README.md' }], 16e9);
	assert.deepEqual(v.versoes.map(x => [x.nome, x.arquivos.length, !!x.indicada]), [['Q4_K_M', 1, true], ['Q8_0', 1, false], ['F16', 2, false]]); assert.equal(v.visao.caminho, 'mmproj-F16.gguf');
	assert.equal(cabe(5e9, 16e9), 'sim'); assert.equal(cabe(30e9, 16e9), 'nao');
});
test('baixar: retoma, confere a assinatura e apaga o que veio errado', async t => {
	const dados = crypto.randomBytes(300000), sha = crypto.createHash('sha256').update(dados).digest('hex'); let n = 0; const faixas = [];
	const s = http.createServer((q, r) => { n++; const i = Number(/bytes=(\d+)/.exec(q.headers.range ?? '')?.[1] ?? 0); faixas.push(i); r.writeHead(i ? 206 : 200, { 'content-length': dados.length - i }); if (n === 1) { r.write(dados.subarray(0, 100000)); setTimeout(() => r.destroy(), 50); } else { r.end(dados.subarray(i)); } });
	await new Promise(o => s.listen(0, '127.0.0.1', o)); t.after(() => { s.closeAllConnections(); s.close(); }); const u = `http://127.0.0.1:${s.address().port}/x`, p = path.join(pasta(t), 'x.bin');
	await baixa(u, p, { sha256: `sha256:${sha}`, tamanho: dados.length, pausa: 10 }); assert.ok(fs.readFileSync(p).equals(dados)); assert.ok(faixas[1] > 0, 'retomou');
	await assert.rejects(baixa(u, p + '2', { sha256: 'f'.repeat(64), tamanho: dados.length, pausa: 10 }), /não confere/); assert.ok(!fs.existsSync(p + '2') && !fs.existsSync(p + '2.parte'));
	await assert.rejects(baixa('http://exemplo.com/x', p), /https/);
});
test('copia de seguranca nunca leva segredo', () => {
	const x = semSegredos({ 'a.apiKey': 'x', 'b.token': 'y', 'editor.tokenColorCustomizations': { a: 1 }, 'batuta.mcp': { servidores: { s: { env: { K: '1' }, headers: { Authorization: 'z' }, url: 'https://u:p@h/x', comando: 'npx', args: ['ghp_abcdefghijklmnopqrstuvwxyz', '-y'] } } }, 'x.lista': ['sk-ant-abcdefghijklmnopqrst', 'bom'], n: 1 });
	assert.deepEqual(x, { 'editor.tokenColorCustomizations': { a: 1 }, 'batuta.mcp': { servidores: { s: { comando: 'npx', args: ['-y'] } } }, 'x.lista': ['bom'], n: 1 });
	const e = new GitHub('segredo').ambiente(); assert.ok(!JSON.stringify(e).includes('segredo')); assert.equal(e.GIT_CONFIG_COUNT, '1');
});
test('registro MCP: receita segura', () => {
	assert.deepEqual(receita({ name: 'a/b', packages: [{ registryType: 'npm', identifier: '@x/y', version: '1.0.0', environmentVariables: [{ name: 'K', isRequired: true, isSecret: true }] }] }), { nome: 'b', cfg: { comando: 'npx', args: ['-y', '@x/y@1.0.0'] }, falta: [{ nome: 'K', descricao: '', segredo: true, onde: 'env' }] });
	assert.equal(receita({ name: 'a/b', packages: [{ registryType: 'npm', identifier: 'x; rm -rf', version: '1' }] }), null);
	assert.equal(receita({ name: 'a/b', remotes: [{ type: 'streamable-http', url: 'https://{t}.x/mcp' }] }), null);
});
test('GitHub: a primeira copia cria o ramo, a segunda igual nao faz commit, e a volta traz o mesmo texto', async t => {
	const { createServer } = await import('node:http'), arv = new Map(), com = new Map(); let ramo = null, n = 0;
	const s = createServer((q, r) => { let c = ''; q.on('data', d => c += d).on('end', () => {
		const b = c ? JSON.parse(c) : null, u = q.url, j = (x, st = 200) => { r.writeHead(st, { 'content-type': 'application/json' }); r.end(JSON.stringify(x)); };
		const novaArvore = o => { const k = 'a' + JSON.stringify(Object.entries(o).sort()); arv.set(k, o); return k; };
		if (q.headers.authorization !== 'Bearer chave') { return j({ message: 'Bad credentials' }, 401); }
		if (u.endsWith('/git/ref/heads/main')) { return ramo ? j({ object: { sha: ramo } }) : j({ message: 'Git Repository is empty.' }, 409); }
		if (q.method === 'PUT') { ramo = `c${++n}`; com.set(ramo, novaArvore({ 'LEIA-ME.md': Buffer.from(b.content, 'base64').toString() })); return j({ commit: { sha: ramo } }, 201); }
		if (/\/git\/commits\/c\d+$/.test(u)) { return j({ tree: { sha: com.get(u.split('/').at(-1)) } }); }
		if (u.endsWith('/git/trees') && q.method === 'POST') { return j({ sha: novaArvore({ ...arv.get(b.base_tree), ...Object.fromEntries(b.tree.map(x => [x.path, x.content])) }) }, 201); }
		if (u.endsWith('/git/commits')) { const k = `c${++n}`; assert.deepEqual(b.parents, [ramo]); com.set(k, b.tree); return j({ sha: k }, 201); }
		if (q.method === 'PATCH') { ramo = b.sha; return j({}); }
		if (u.includes('/contents/')) { const x = arv.get(com.get(ramo))[decodeURIComponent(u.split('/contents/')[1])]; if (x === undefined) { return j({ message: 'Not Found' }, 404); } r.writeHead(200); return r.end(x); }
		if (u.includes('?recursive=1')) { return j({ tree: Object.keys(arv.get(com.get(ramo))).map(path => ({ path, type: 'blob' })) }); }
		j({ message: 'Not Found' }, 404);
	}); });
	await new Promise(o => s.listen(0, '127.0.0.1', o)); t.after(() => { s.closeAllConnections(); s.close(); });
	const g = new GitHub('chave'), pede = g.pede.bind(g); g.pede = (c, o) => pede(c.startsWith('http') ? c : `http://127.0.0.1:${s.address().port}${c}`, o);
	// `pede` so aceita https por fora: aqui o endereco local entra pelo fetch.
	const f = globalThis.fetch; globalThis.fetch = (u, o) => f(String(u).replace(/^https:\/\/api\.github\.com(?=http)/, ''), o); t.after(() => { globalThis.fetch = f; });
	const x = { 'settings.json': '{"a": "ção"}\n', 'snippets/js.json': '{}' };
	assert.ok(await g.grava('eu/copia', x, 'um')); assert.equal(await g.grava('eu/copia', x, 'dois'), null);
	assert.equal(await g.le('eu/copia', 'settings.json'), x['settings.json']); assert.equal(await g.le('eu/copia', 'nada'), null);
	assert.deepEqual((await g.arvore('eu/copia')).map(y => y.caminho).sort(), ['LEIA-ME.md', 'settings.json', 'snippets/js.json']);
	await assert.rejects(Object.assign(new GitHub('x'), { pede: g.pede }).pede('/user'), /404|401|Entre de novo/);
});
