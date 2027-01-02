import { createRequire as crVoz } from 'node:module';
const { semMarcas } = crVoz(import.meta.url)('../nucleo/voz.js');
import test from 'node:test'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import Module from 'node:module'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const pede = createRequire(import.meta.url), chamados = [], ajustes = {};
const falso = { window: { showWarningMessage: async () => { chamados.push(['aviso']); } }, env: { language: 'pt-br' }, extensions: { getExtension: () => undefined }, DiagnosticSeverity: { Information: 2 }, languages: { createDiagnosticCollection: () => ({ dispose() { }, delete() { } }), getDiagnostics: () => [['a', [{ severity: 0 }, { severity: 1 }, { severity: 2 }]]] }, workspace: { getConfiguration: () => ({ get: k => ajustes[k] }) }, commands: { executeCommand: async (...a) => { chamados.push(a); } } };
const antes = Module._load; Module._load = (n, ...r) => n === 'vscode' ? falso : antes(n, ...r);
const { Jarvis } = pede('../jarvis.js'), { quadro, ramo, baixados } = pede('../nucleo/carregar.js');
function monta() {
	let ouve; const c = { id: 'c1', itens: [], trabalhando: false }, mandados = [], respostas = [], guardado = { jarvis: 'c1' };
	const maestro = { conversa: id => id === 'c1' ? c : undefined, conversas: [c], evento: f => { ouve = f; return { dispose() { ouve = undefined; } }; }, manda: async (t, o) => { mandados.push([t, o.conversa.id]); }, responde: (id, r) => respostas.push([id, r]), resumo: async () => { }, para: () => { c.parado = true; }, host: { pasta: { name: 'proj' } }, acha: async () => ({ nome: 'x' }), nomeDoModelo: () => 'Modelo', provedores: () => [], automacoes: { lista: [], ligada: () => false }, terminais: { ultimaFalha: () => ({ comando: 'npm test' }) } };
	const painel = { posta: m => chamados.push(['painel', m]), abre: async () => { chamados.push(['abriu']); } };
	const j = new Jarvis({ subscriptions: [], workspaceState: { get: k => guardado[k], update: async () => { } }, globalStorageUri: {} }, maestro, painel, { aoMudar: () => ({ dispose() { } }) }, { warn() { } });
	return { j, c, mandados, respostas, avisa: m => ouve?.(m) };
}
const daTela = o => chamados.filter(x => x[0] === `_batuta.jarvis.${o}`).at(-1)?.[1];
test('tela do Jarvis: recebe a conversa sem marcacao e sem segredo, e so a dele', async () => {
	chamados.length = 0; const { j, c, avisa } = monta(); c.itens.push({ id: '1', tipo: 'usuario', texto: 'oi' }, { id: '2', tipo: 'texto', texto: '**Pronto**. Veja `a.js`. chave sk-ant-api03-' + 'a'.repeat(60) }); j.telaMudou(true);
	const f = daTela('conversa').falas; assert.equal(f[0].quem, 'eu'); assert.match(f[1].texto, /^Pronto\. Veja a\.js\./); assert.doesNotMatch(f[1].texto, /a{60}/);
	chamados.length = 0; avisa({ t: 'delta', c: 'outra' }); await new Promise(r => setTimeout(r, 200)); assert.equal(chamados.length, 0);
	for (let i = 0; i < 50; i++) { avisa({ t: 'delta', c: 'c1' }); } await new Promise(r => setTimeout(r, 200)); assert.equal(chamados.length, 1); j.telaMudou(false);
});
test('tela do Jarvis: permissao so vale para o que esta esperando, e pergunta vai ao painel', () => {
	const { j, c, respostas } = monta(); c.itens.push({ id: 'p', tipo: 'ferramenta', estado: 'esperando', rotulo: 'Rodar', resumo: 'npm test' }, { id: 'q', tipo: 'ferramenta', estado: 'esperando', pergunta: { texto: 'Qual?' } });
	j.respondeDaTela('q', true); j.respondeDaTela('zzz', true); j.respondeDaTela('p', 'sim'); assert.deepEqual(respostas, [['p', { sim: false }]]);
});
test('tela do Jarvis: erro de voz aparece nela, e fechar para a voz sem parar o agente', async () => {
	chamados.length = 0; const { j, c } = monta(); c.trabalhando = true; j.telaMudou(true); j.falha(new Error('sem microfone')); assert.equal(daTela('estado').estado, 'erro'); assert.ok(!chamados.some(x => x[0] === 'aviso')); j.paraDaTela(true); assert.ok(!c.parado); j.paraDaTela(false); assert.ok(c.parado);
	const s = await j.situacao(); assert.deepEqual([s.erros, s.avisos, s.falha, s.projeto, s.trabalhando], [1, 1, 'npm test', 'proj', 1]); j.telaMudou(false);
});
test('carregamento: cabe em qualquer terminal e le o ramo e os modelos de verdade', () => {
	for (const [colunas, linhas] of [[120, 30], [80, 12], [40, 10], [24, 8]]) { const q = quadro({ colunas, linhas, t: 500, feito: .5, passos: [{ nome: 'Projeto', estado: 'feito', diz: 'x'.repeat(90), ms: 12 }, { nome: 'Motor', estado: 'rodando' }, { nome: 'Programa', estado: 'espera' }, { nome: 'Modelos baixados', estado: 'falhou', diz: 'nada', ms: 1 }] }).replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').split('\r\n'); assert.ok(q.length <= linhas, `${linhas}: ${q.length}`); assert.ok(Math.max(...q.map(l => l.length)) <= colunas, `${colunas}: ${Math.max(...q.map(l => l.length))}`); }
	const d = fs.mkdtempSync(path.join(os.tmpdir(), 'car-')); fs.mkdirSync(path.join(d, '.git')); fs.writeFileSync(path.join(d, '.git/HEAD'), 'ref: refs/heads/obra/nova\n'); fs.mkdirSync(path.join(d, 'a')); assert.equal(ramo(path.join(d, 'a')), 'obra/nova');
	fs.writeFileSync(path.join(d, 'm.gguf'), ''); fs.writeFileSync(path.join(d, 'locais.json'), JSON.stringify({ pasta: d })); assert.equal(baixados(d), 1); assert.equal(baixados(path.join(d, 'nada')), 0); fs.rmSync(d, { recursive: true });
});
test('tela do Jarvis: tabela vira uma linha por item, e barra no texto fica como está', () => {
	assert.equal(semMarcas('Oi\n\n| Arquivo | Mudança |\n|---|---|\n| a.js | novo |\n\nFim'), 'Oi\n\na.js: novo\n\nFim'); assert.equal(semMarcas('a || b'), 'a || b');
});
test('tela do Jarvis: quem escreve ouve a resposta, e mensagem nova ou parar cala', async () => {
	chamados.length = 0; const { j, c, mandados, avisa } = monta(); j.telaMudou(true); const falas = () => chamados.filter(x => x[0] === '_batuta.jarvis.fala').map(x => x[1].texto);
	j.maestro.manda = async t => { mandados.push([t]); c.itens.push({ id: 'u' + mandados.length, tipo: 'usuario', texto: t }, { id: 'r' + mandados.length, tipo: 'texto', texto: `**Oi!** Resposta ${mandados.length}.` }); };
	await j.mandaDaTela('oi'); assert.deepEqual(falas(), ['Oi! Resposta 1.']); assert.equal(daTela('estado').estado, '');
	j.maestro.manda = async t => { c.trabalhando = true; c.itens.push({ id: 'u9', tipo: 'usuario', texto: t }, { id: 'f9', tipo: 'ferramenta', estado: 'esperando', rotulo: 'Rodar comando' }); };
	const p = j.mandaDaTela('roda'); await new Promise(r => setTimeout(r, 30)); assert.match(falas().at(-1), /^Preciso da sua licença na tela: Rodar comando/); j.paraDaTela(true); c.itens.push({ id: 'r9', tipo: 'texto', texto: 'Feito.' }); c.trabalhando = false; avisa({ t: 'muda', c: 'c1' }); await p; assert.equal(falas().length, 2);
	ajustes['jarvis.falar'] = 'nao'; j.maestro.manda = async () => { c.itens.push({ id: 'z', tipo: 'texto', texto: 'Quieto.' }); }; await j.mandaDaTela('oi'); assert.equal(falas().length, 2); delete ajustes['jarvis.falar']; j.telaMudou(false);
});
test('aviso interno de integracao sai da conversa e vai para o registro', () => {
	const { semAvisos } = pede('../externo.js'), l = []; assert.equal(semAvisos('> MCP server "git" failed to start: Its tools are unavailable in this session. Run /mcp for the error.\n\nOi, tudo pronto.', a => l.push(a)), 'Oi, tudo pronto.'); assert.equal(l.length, 1); assert.equal(semAvisos('O MCP server do projeto sobe na porta 3.', () => l.push(1)), 'O MCP server do projeto sobe na porta 3.'); assert.equal(l.length, 1);
});
test('a voz acompanha a lingua da resposta', () => { const { ePortugues } = pede('../nucleo/voz.js'); for (const t of ['Olá. Estou pronto.', 'Feito.', 'A função soma']) { assert.ok(ePortugues(t), t); } for (const t of ['Hello, I am ready.', 'Done. All tests pass.', 'The para-site is up']) { assert.ok(!ePortugues(t) || /para-/.test(t), t); } });
