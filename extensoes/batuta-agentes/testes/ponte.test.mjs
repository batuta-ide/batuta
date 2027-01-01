import test from 'node:test'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import Module from 'node:module';
const pede = createRequire(import.meta.url), feitos = [], ajustes = {};
const falso = {
	extensions: { all: [{ packageJSON: { contributes: { themes: [{ label: 'Noite Azul' }, { id: 'Claro' }], commands: [{ command: 'x.formata', title: 'Formatar tudo' }] } } }] },
	commands: { executeCommand: async (...a) => { feitos.push(a); }, getCommands: async () => ['x.formata', 'workbench.trust.manage', 'batuta.abrir'] }, ConfigurationTarget: { Global: 1 }, Range: class { constructor(...a) { this.a = a; } },
	workspace: { getConfiguration: () => ({ get: k => ajustes[k], inspect: k => k === 'nao.existe' ? { key: k } : { defaultValue: k === 'editor.fontSize' ? 12 : 'x', globalValue: ajustes[k] }, update: async (k, v) => { ajustes[k] = v; } }), openTextDocument: async u => { if (u === 'falta.js') { throw new Error('nada'); } return u; }, asRelativePath: u => u },
	window: { showTextDocument: async (...a) => { feitos.push(['abre', ...a]); }, tabGroups: { all: [] }, terminals: [] },
};
const antes = Module._load; Module._load = (n, ...r) => n === 'vscode' ? falso : antes(n, ...r);
const { Ponte, nossa, NOME, LEVA } = pede('../nucleo/ponte.js'), ed = pede('../editor.js'), { decide } = pede('../nucleo/politica.js'), { simOuNao, opcao } = pede('../nucleo/voz.js'), { emPartes, amostraBoa } = pede('../nucleo/fish.js'), { FERRAMENTAS } = pede('../nucleo/ferramentas.js');

test('ponte: so atende com a senha da conversa, nunca uma pagina, e cada conversa ve so a sua', async () => {
	const p = new Ponte('9'), a = await p.sala('a'), b = await p.sala('b'), { cfg } = p.comoServidor(a), chama = (corpo, h = {}) => fetch(cfg.url, { method: 'POST', headers: { ...cfg.headers, 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...h }, body: JSON.stringify(corpo) });
	try {
		const ordem = []; a.ferramentas = [{ name: 'editor', rotulo: 'Batuta', description: 'd', input_schema: { type: 'object' } }]; a.chama = async (n, e) => { ordem.push([n, e]); return { content: [{ type: 'text', text: 'ok' }, { type: 'image', source: { data: 'AA', media_type: 'image/png' } }] }; };
		assert.equal((await chama({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { authorization: 'Bearer errada' })).status, 401); assert.equal((await chama({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, { origin: 'https://site.com' })).status, 403);
		assert.equal((await chama({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202); assert.equal((await chama({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } }).then(r => r.json())).result.protocolVersion, '2025-03-26');
		assert.deepEqual((await chama({ jsonrpc: '2.0', id: 2, method: 'tools/list' }).then(r => r.json())).result.tools.map(t => t.name), ['editor']); assert.deepEqual((await chama({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, p.comoServidor(b).cfg.headers).then(r => r.json())).result.tools, []);
		const t = await chama({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'editor', arguments: { action: 'status' } } }).then(r => r.text()), m = JSON.parse(/^data: (.*)$/m.exec(t)[1]); assert.deepEqual(ordem, [['editor', { action: 'status' }]]); assert.equal(m.result.content[1].mimeType, 'image/png');
		a.chama = undefined; assert.match(await chama({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'editor' } }).then(r => r.text()), /"isError":true/); assert.equal((await chama({ jsonrpc: '2.0', id: 5, method: 'x' }).then(r => r.json())).error.code, -32601);
		p.solta('a'); assert.equal((await chama({ jsonrpc: '2.0', id: 6, method: 'ping' })).status, 401);
	} finally { p.fecha(); }
});
test('ponte: um servidor do projeto chamado "batuta" nao passa por ser o nosso', () => {
	assert.equal(nossa({ _meta: { claudeCode: { toolName: `mcp__${NOME}__editor` } }, title: 'x' }), 'editor'); assert.equal(nossa({ title: `${NOME}: browser` }), 'browser'); assert.equal(nossa({ title: `editor (${NOME} MCP Server)` }), 'editor');
	for (const t of [{ _meta: { claudeCode: { toolName: 'mcp__batuta__editor' } } }, { title: 'batuta: editor' }, { title: `${NOME}: run_command` }, { _meta: { claudeCode: { toolName: 'Bash' } }, title: `${NOME}: editor` }, {}]) { assert.equal(nossa(t), ''); }
	for (const n of LEVA) { assert.ok(FERRAMENTAS.some(f => f.name === n), n); }
});
test('editor: mostrar e livre, mudar o resto pergunta, e o que da poder so a pessoa muda', async () => {
	const P = { modo: 'perguntar', permitir: [], negar: [] }, d = e => decide(ed.acao(e), P, 'agente').d;
	assert.equal(d({ action: 'show', place: 'terminal' }), 'sim'); assert.equal(d({ action: 'setting', key: 'editor.fontSize', value: 16 }), 'sim'); assert.equal(d({ action: 'setting', key: 'editor.rulers', value: [80] }), 'perguntar'); assert.equal(d({ action: 'command', id: 'x.formata' }), 'perguntar');
	for (const k of ['batuta.aprovacao.modo', 'batuta.computador.ligado', 'security.workspace.trust.enabled', 'terminal.integrated.profiles.osx', 'git.path', 'python.defaultInterpreterPath', 'http.proxy', 'typescript.tsdk.path']) { assert.throws(() => ed.acao({ action: 'setting', key: k, value: 1 }), /só a pessoa/, k); }
	for (const id of ['workbench.trust.manage', '_x', 'workbench.extensions.installExtension', 'batuta.jarvisResponde', 'workbench.action.terminal.sendSequence']) { assert.throws(() => ed.acao({ action: 'command', id }), /só a pessoa/, id); }
	assert.throws(() => ed.acao({ action: 'open' }), /path/);
	const host = { uri: c => c }; assert.match(await ed.usa({ action: 'open', path: 'a.js', line: 3 }, host), /line 3/); assert.deepEqual(feitos.at(-1)[2].selection.a, [2, 0, 2, 0]); await assert.rejects(ed.usa({ action: 'open', path: 'falta.js' }, host), /Não abri/);
	assert.match(await ed.usa({ action: 'setting', key: 'workbench.colorTheme', value: 'noite' }, host), /Noite Azul/); assert.equal(ajustes['workbench.colorTheme'], 'Noite Azul'); await assert.rejects(ed.usa({ action: 'setting', key: 'workbench.colorTheme', value: 'zzz' }, host), /Não há tema/);
	assert.match(await ed.usa({ action: 'setting', key: 'editor.fontSize', value: '18' }, host), /18/); assert.equal(ajustes['editor.fontSize'], 18); await assert.rejects(ed.usa({ action: 'setting', key: 'editor.fontSize', value: 'grande' }, host), /espera number/); await assert.rejects(ed.usa({ action: 'setting', key: 'nao.existe', value: 1 }, host), /não existe/);
	assert.match(await ed.usa({ action: 'find_command', query: 'formatar' }, host), /x\.formata/); assert.equal(await ed.usa({ action: 'find_command', query: 'trust' }, host), 'No command found.'); await assert.rejects(ed.usa({ action: 'command', id: 'y.nada' }, host), /não existe/);
});
test('voz: sim e nao so quando esta claro, e a opcao pelo numero ou pelo nome', () => {
	for (const t of ['Pode.', 'Sim, pode rodar', 'Ok', 'Claro!', 'Jarvis, pode', 'Faz', 'Autorizo']) { assert.equal(simOuNao(t), true, t); } for (const t of ['Não', 'Não pode', 'Cancela', 'Pode não', 'Espera', 'Sim... não, para']) { assert.equal(simOuNao(t), false, t); } for (const t of ['', 'o que é isso?', 'legal', 'acho que sim talvez quem sabe depois a gente vê isso com mais calma amanhã']) { assert.equal(simOuNao(t), undefined, t); }
	const l = ['Noite Azul', 'Claro', 'Floresta']; assert.equal(opcao('a segunda', l), 'Claro'); assert.equal(opcao('Quero o Floresta', l), 'Floresta'); assert.equal(opcao('número três', l), 'Floresta'); assert.equal(opcao('outro tema qualquer', l), undefined); assert.equal(opcao('x', []), undefined);
});
test('Fish Audio: a fala sai em partes sem perder nada, e a amostra so vem de la', () => {
	const t = 'Pronto, abri o terminal. Rodei os testes e dois falharam! O primeiro é no login, por causa da senha vazia. Quer que eu conserte agora?', p = emPartes(t); assert.equal(p.join(' '), t); assert.ok(p.length > 1 && p[0].length <= 90, JSON.stringify(p)); assert.deepEqual(emPartes('oi'), ['oi']);
	assert.ok(amostraBoa('https://platform.r2.fish.audio/a.mp3')); for (const u of ['http://platform.fish.audio/a', 'https://fish.audio.mau.com/a', 'https://maufish.audio/a', 'file:///etc/passwd', '']) { assert.equal(amostraBoa(u), ''); }
});
test('conta: o programa sempre fica no modo que pede licenca a Batuta', () => {
	const { modoQuePergunta } = pede('../externo.js'), m = (...l) => l.map(id => ({ id }));
	for (const atual of ['auto', 'bypassPermissions', 'plan', 'acceptEdits']) { assert.equal(modoQuePergunta(m('default', 'acceptEdits', 'plan', 'auto', 'bypassPermissions'), atual), 'default'); }
	assert.equal(modoQuePergunta(m('read-only', 'auto', 'full-access'), 'full-access'), 'auto'); assert.equal(modoQuePergunta(m('read-only', 'auto', 'full-access'), 'read-only'), 'auto'); assert.equal(modoQuePergunta(m('read-only', 'auto', 'full-access'), 'auto'), undefined); assert.equal(modoQuePergunta([], undefined), undefined);
});
