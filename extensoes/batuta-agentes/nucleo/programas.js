'use strict';
/** Os agentes de terminal que a Batuta conhece, e a leitura do que eles fazem pelo que escrevem na tela. */
const P = (id, nome, comando, mais = {}) => ({ id, nome, comando, ...mais });
// "pedido" diz como entregar o primeiro texto na linha de comando. Sem ele, o texto e colado depois que o programa abre.
const PROGRAMAS = [
	P('claude', 'Claude Code', 'claude', { pedido: t => [t], instala: 'npm install -g @anthropic-ai/claude-code' }),
	P('codex', 'Codex', 'codex', { pedido: t => [t], instala: 'npm install -g @openai/codex' }),
	P('ttyai', 'ttyai', 'ttyai', { pedido: t => ['--prompt', t] }),
	P('gemini', 'Gemini', 'gemini', { pedido: t => ['-i', t], instala: 'npm install -g @google/gemini-cli' }),
	P('grok', 'Grok', 'grok'), P('copilot', 'GitHub Copilot', 'copilot', { instala: 'npm install -g @github/copilot' }), P('cursor', 'Cursor', 'cursor-agent', { pedido: t => [t] }),
	P('opencode', 'OpenCode', 'opencode', { pedido: t => ['--prompt', t], instala: 'npm install -g opencode-ai' }), P('qwen', 'Qwen Code', 'qwen', { pedido: t => ['-i', t], instala: 'npm install -g @qwen-code/qwen-code' }),
	P('aider', 'Aider', 'aider'), P('goose', 'Goose', 'goose', { args: ['session'] }), P('amp', 'Amp', 'amp'), P('crush', 'Crush', 'crush'), P('droid', 'Droid', 'droid', { pedido: t => [t] }), P('auggie', 'Auggie', 'auggie', { pedido: t => [t] }),
	P('cline', 'Cline', 'cline'), P('kilo', 'Kilo Code', 'kilo'), P('kimi', 'Kimi', 'kimi'), P('kiro', 'Kiro', 'kiro-cli'), P('vibe', 'Mistral Vibe', 'vibe'), P('continue', 'Continue', 'cn'), P('hermes', 'Hermes', 'hermes'), P('pi', 'Pi', 'pi'), P('plandex', 'Plandex', 'plandex'),
];
/** Os que estao instalados, com o caminho de cada um. "outros" vem da configuracao: {nome, comando}. */
function instalados(qual, outros = []) {
	const meus = (Array.isArray(outros) ? outros : []).filter(x => x && typeof x.nome === 'string' && typeof x.comando === 'string' && x.comando.trim()).map(x => ({ id: `meu:${x.nome}`, nome: x.nome.slice(0, 40), linha: x.comando.trim(), meu: true }));
	return [...PROGRAMAS.map(p => ({ ...p, caminho: qual(p.comando) })).filter(p => p.caminho), ...meus];
}
/** Qual programa uma linha de comando abriu. */
function reconhece(linha, todos = PROGRAMAS) {
	const t = String(linha ?? '').trim().replace(/^&\s+/, '').replace(/^(?:\w+=(?:"[^"]*"|'[^']*'|\S*)\s+)+/, ''), p = /^(?:"([^"]+)"|'([^']+)'|(\S+))/.exec(t); if (!p) { return null; }
	const meu = todos.find(x => x.linha && (t === x.linha || t.startsWith(x.linha + ' '))); if (meu) { return meu; }
	let n = (p[1] ?? p[2] ?? p[3]).split(/[\\/]/).pop().replace(/\.(exe|cmd|bat|ps1)$/i, ''); if (n === 'npx' || n === 'bunx') { n = (/^\S+\s+(?:-\S+\s+)*(\S+)/.exec(t)?.[1] ?? '').replace(/^@[^/]+\//, '').replace(/@.*$/, '').replace(/^claude-code$/, 'claude').replace(/^gemini-cli$/, 'gemini'); }
	return todos.find(x => x.comando === n) ?? null;
}
const aspas = (t, win) => /^[\w@%+=:,./-]+$/.test(t) ? t : win ? `"${t.replace(/[\r\n]+/g, ' ').replace(/["`$]/g, "'").replace(/%/g, '%%')}"` : `'${t.replaceAll("'", "'\\''")}'`;
/** A linha que abre o programa, com o pedido junto quando ele aceita. "cola" e o que sobra para colar depois. */
function linhaDe(p, pedido, win = process.platform === 'win32') {
	if (p.linha) { return { linha: p.linha, cola: pedido || '' }; }
	const t = String(pedido ?? '').trim(), junto = t && p.pedido && !(win && /[\r\n"%]/.test(t)) && !t.startsWith('-'), args = [...(p.args ?? []), ...(junto ? p.pedido(t) : [])];
	return { linha: [p.comando, ...args].map(x => aspas(x, win)).join(' '), cola: junto ? '' : t };
}
/** No PowerShell, um programa entre aspas e so um texto: precisa do & na frente para abrir. */
const noShell = (linha, shell) => /^["']/.test(linha) && /(?:^|[\\/])(?:pwsh|powershell)(?:-preview)?(?:\.exe)?$/i.test(shell ?? '') ? `& ${linha}` : linha;
/** Tira tudo que o terminal trataria como ordem e embrulha como texto colado: nada e executado no meio do caminho. */
const colado = t => `\x1b[200~${String(t).replace(/\r\n?/g, '\n').replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')}\x1b[201~`;

const QUIETO = 2600, CONTINUO = 900;
/** Um agente num terminal. Quem escreve sem parar esta trabalhando; quem trabalhou e calou espera a pessoa. */
class Ouvido {
	constructor(agora = Date.now()) { Object.assign(this, { estado: 'abrindo', titulo: '', desde: agora, ultimo: 0, inicio: 0, resto: '', trabalhou: false }); }
	poe(e, agora) { if (this.estado === e) { return false; } this.estado = e; this.desde = agora; return true; }
	/** Chegou texto do programa. Devolve true quando algo que se mostra mudou. */
	chega(d, agora = Date.now()) {
		let t = this.resto + d, mudou = false, chama = false; this.resto = '';
		const corta = t.lastIndexOf('\x1b]'); if (corta >= 0 && !/\x07|\x1b\\/.test(t.slice(corta + 2)) && t.length - corta < 4096) { this.resto = t.slice(corta); t = t.slice(0, corta); }
		t = t.replace(/\x1b\](\d+);([^\x07\x1b]*)(?:\x07|\x1b\\)/g, (_m, n, v) => { if (n === '0' || n === '2') { const x = limpo(v); if (x && x !== this.titulo) { this.titulo = x; mudou = true; } } else if (n === '9' && !/^4;/.test(v)) { chama = true; } else if (n === '777' || n === '99') { chama = true; } return ''; });
		if (t.includes('\x07')) { chama = true; t = t.replace(/\x07/g, ''); }
		if (chama) { this.ultimo = agora; this.inicio = 0; this.pediu = true; return this.poe('esperando', agora) || mudou; }
		if (!t) { return mudou; } if (agora - this.ultimo > QUIETO) { this.inicio = agora; } this.ultimo = agora;
		if (this.inicio && agora - this.inicio >= CONTINUO && this.estado !== 'trabalhando') { this.trabalhou = true; this.pediu = false; return this.poe('trabalhando', agora) || mudou; }
		return mudou;
	}
	/** Passou o tempo. Devolve true quando o estado mudou. */
	olha(agora = Date.now()) { if (agora - this.ultimo < QUIETO) { return false; } this.inicio = 0; if (this.estado === 'trabalhando') { return this.poe('esperando', agora); } if (this.estado === 'abrindo' && this.ultimo) { return this.poe('pronto', agora); } return false; }
	fim(codigo, agora = Date.now()) { this.codigo = codigo; return this.poe('fechado', agora); }
}
const limpo = t => String(t).replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/^[^\p{L}\p{N}~/.]+/u, '').trim().slice(0, 80);
module.exports = { existe: true, PROGRAMAS, instalados, reconhece, linhaDe, noShell, colado, Ouvido, limpo };
