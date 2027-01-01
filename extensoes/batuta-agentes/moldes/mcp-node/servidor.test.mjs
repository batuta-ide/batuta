// Conversa com o servidor de verdade, como um editor faria. Rode com: node --test
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import path from 'node:path';
import readline from 'node:readline';

test('apresenta, lista, chama e devolve erro legível', async () => {
  const p = spawn(process.execPath, [path.join(import.meta.dirname, 'servidor.mjs')], { stdio: ['pipe', 'pipe', 'inherit'] });
  const linhas = readline.createInterface({ input: p.stdout })[Symbol.asyncIterator](); let id = 0;
  const pede = async (method, params) => { p.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params })}\n`); const r = JSON.parse((await linhas.next()).value); assert.equal(r.id, id); return r; };
  try {
    assert.equal((await pede('initialize', { protocolVersion: '2025-06-18' })).result.protocolVersion, '2025-06-18');
    assert.equal((await pede('tools/list')).result.tools.length, 2);
    await pede('tools/call', { name: 'concluir_atividade', arguments: { numero: '1' } });
    assert.doesNotMatch((await pede('tools/call', { name: 'listar_atividades', arguments: { so_abertas: true } })).result.content[0].text, /^1\./);
    assert.equal((await pede('tools/call', { name: 'concluir_atividade', arguments: {} })).result.isError, true);
    assert.equal((await pede('inventado')).error.code, -32601);
    // O jeito novo, sem aperto de mão: a versão vai em cada pedido
    const nova = (v) => ({ _meta: { 'io.modelcontextprotocol/protocolVersion': v, 'io.modelcontextprotocol/clientCapabilities': {} } });
    assert.ok((await pede('server/discover', nova('2026-07-28'))).result.supportedVersions.includes('2026-07-28'));
    assert.equal((await pede('tools/list', nova('2026-07-28'))).result.resultType, 'complete');
    assert.equal((await pede('tools/list', nova('1900-01-01'))).error.code, -32022);
  } finally { p.kill(); }
});
