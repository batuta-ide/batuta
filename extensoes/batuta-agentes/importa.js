'use strict';
const maquina = require('./nucleo/maquina');
const { leConfig } = require('./nucleo/mcp');
const { leJson } = require('./nucleo/texto');

/** Separa uma linha de comando em partes, respeitando aspas. Nada aqui passa por um shell. */
function emPartes(t) { return [...String(t).matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'|(\S+)/g)].map(m => m[1] !== undefined ? m[1].replace(/\\(["\\])/g, '$1') : m[2] ?? m[3]); }
/** NOME=valor ou Nome: valor, um por linha. */
function emLinhas(t) { return Object.fromEntries(String(t ?? '').split(/\r?\n/).map(l => /^\s*([\w-]+)\s*[=:]\s*(.+?)\s*$/.exec(l)).filter(Boolean).map(m => [m[1], m[2]])); }
/** Um endereco que pode entrar num comando sem mudar o sentido dele, ou ''. */
const enderecoSimples = v => { try { const u = new URL(String(v).trim()); return /^https?:$/.test(u.protocol) && /^[\w:/.?=%~+#@,-]+$/.test(u.href) ? u.href : ''; } catch { return ''; } };
/** Servidores MCP que a pessoa ja usa em outros editores deste computador. So le quando ela pede. */
function deOutros() {
	if (!maquina.existe) { return []; } const fs = require('fs'), path = require('path'), casa = maquina.casa(), dados = process.platform === 'darwin' ? path.join(casa, 'Library', 'Application Support') : process.platform === 'win32' ? process.env.APPDATA ?? casa : path.join(casa, '.config');
	const l = [['Cursor', path.join(casa, '.cursor', 'mcp.json')], ['VS Code', path.join(dados, 'Code', 'User', 'mcp.json')], ['Windsurf', path.join(casa, '.codeium', 'windsurf', 'mcp_config.json')], ['Claude no computador', path.join(dados, 'Claude', 'claude_desktop_config.json')], ['Claude Code', path.join(casa, '.claude.json')]], vistos = new Set(), o = [];
	for (const [de, arq] of l) { let j; try { j = leJson(fs.readFileSync(arq, 'utf8')); } catch { continue; } for (const x of leConfig(j)) { const nome = x.nome.replace(/[^\w-]+/g, '-').slice(0, 60); if (nome && !vistos.has(nome) && !/\$\{(input|env):/.test(JSON.stringify(x.cfg))) { vistos.add(nome); o.push({ nome, de, cfg: x.cfg }); } } } return o;
}
module.exports = { emPartes, emLinhas, enderecoSimples, deOutros };
