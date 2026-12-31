// A fala gravada passa pelo Whisper de verdade, pelo mesmo caminho do Jarvis. Uso: node provas/whisper.mjs <whisper-cli> <modelo.bin>
import assert from 'node:assert/strict'; import fs from 'node:fs'; import Module, { createRequire } from 'node:module';
const antes = Module._load; Module._load = function (n, ...a) { return n === 'vscode' ? { EventEmitter: class { }, workspace: { getConfiguration: () => ({ get: () => undefined }) }, env: { language: 'pt-br' } } : antes.call(this, n, ...a); };
const { Jarvis } = createRequire(import.meta.url)('../extensoes/batuta-agentes/jarvis.js'), [cli, peso] = process.argv.slice(2);
const t = await Jarvis.prototype.peloWhisper.call({ whisper: () => cli, pesos: { fsPath: peso } }, fs.readFileSync(new URL('fala.wav', import.meta.url)), 'pt');
console.log('OUVIU:', t); assert.match(t, /soma/i); console.log('WHISPER OK');
