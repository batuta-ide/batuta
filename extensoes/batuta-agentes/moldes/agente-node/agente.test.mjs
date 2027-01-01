// Testes sem modelo e sem internet: um modelo de mentira devolve o que mandarmos. Rode com: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

process.env.TRILHA = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'agente-')), 'trilha.jsonl');
const { responde } = await import('./agente.mjs');
const { executa } = await import('./ferramentas.mjs');

const pede = (nome, dados = {}) => ({ tool_calls: [{ id: `c-${nome}`, type: 'function', function: { name: nome, arguments: JSON.stringify(dados) } }] });
/** Um modelo que segue um roteiro e guarda o que recebeu. */
function roteiro(...falas) {
  const vistas = [];
  const modelo = async (mensagens) => { vistas.push([...mensagens]); return [falas.length > 1 ? falas.shift() : falas[0], {}]; };
  return Object.assign(modelo, { vistas });
}

test('usa a ferramenta e responde', async () => {
  const m = roteiro(pede('contar_palavras', { arquivo: 'exemplo.md' }), { content: 'Está em exemplo.md.' });
  assert.equal(await responde('quantas palavras?', m), 'Está em exemplo.md.');
  assert.match(m.vistas[1].at(-1).content, /^\d+$/);
});
test('o erro volta para o modelo', async () => {
  const m = roteiro(pede('ler', { arquivo: 'nao-existe.md' }), { content: 'Não achei.' });
  await responde('leia', m);
  assert.match(m.vistas[1].at(-1).content, /^ERRO/);
});
test('para sozinho', async () => assert.match(await responde('ande em círculos', roteiro(pede('listar'))), /Parei depois de/));
test('a ferramenta não sai da pasta e confere os campos', async () => {
  assert.match(await executa('ler', '{"arquivo":"../agente.mjs"}'), /dentro de notas/);
  assert.match(await executa('ler', '{}'), /Faltam/);
  assert.match(await executa('listar', '{"x":1}'), /Não existem/);
  assert.match(await executa('ler', 'isto não é json'), /^ERRO/);
});
