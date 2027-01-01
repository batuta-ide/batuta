'use strict';
/**
 * A tela de carregamento do terminal: mostra o que esta ficando pronto enquanto o motor da ttyai liga.
 * Cada linha e uma tarefa de verdade, com o tempo que levou. Roda como programa separado, antes da ttyai, e fica na tela ate ela desenhar.
 */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const LETRAS = { t: ['  ▄  ', '▄▄█▄▄', '  █  ', '  █  ', '  ▀▄▄', '     '], y: ['     ', '▄   ▄', '█   █', '█   █', ' ▀▀▀█', ' ▄▄▄▀'], a: ['     ', ' ▄▄▄ ', '    █', '▄▀▀▀█', '▀▄▄▄█', '     '], i: ['▄', '▄', '█', '█', '█', ' '] };
const NOME = Array.from({ length: 6 }, (_, l) => [...'ttyai'].map(x => LETRAS[x][l]).join(' '));
const LARGO = NOME[0].length, GIRA = [...'⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'];
const cor = (r, g, b) => `\x1b[38;2;${r | 0};${g | 0};${b | 0}m`, FIM = '\x1b[0m', FRACO = '\x1b[2m';
const mistura = (a, b, k) => a.map((x, i) => x + (b[i] - x) * Math.max(0, Math.min(1, k)));
const CORAL = [255, 106, 74], AREIA = [255, 184, 138], CLARO = [255, 246, 238], AMBAR = [255, 197, 61];
const tempo = ms => ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
const limpa = t => String(t).replace(/[\x00-\x1f\x7f-\x9f]/g, '');

const roda = (exe, args, limite = 20000) => new Promise(ok => { let s = ''; const p = cp.spawn(exe, args, { stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: Object.fromEntries(Object.entries(process.env).filter(([k]) => k !== 'ELECTRON_RUN_AS_NODE')) }), r = setTimeout(() => p.kill(), limite), d = x => { s += x; }; p.stdout.on('data', d); p.stderr.on('data', d); p.on('error', () => { clearTimeout(r); ok({ codigo: 1, saida: '' }); }); p.on('close', c => { clearTimeout(r); ok({ codigo: c, saida: s.trim() }); }); });
function ramo(pasta) {
	for (let p = pasta; ; p = path.dirname(p)) {
		try { const g = path.join(p, '.git'), d = fs.statSync(g).isFile() ? path.resolve(p, fs.readFileSync(g, 'utf8').replace(/^gitdir:\s*/, '').trim()) : g, h = fs.readFileSync(path.join(d, 'HEAD'), 'utf8').trim(); return h.startsWith('ref:') ? h.replace(/^ref: refs\/heads\//, '') : h.slice(0, 8); } catch { /* sobe uma pasta */ }
		if (path.dirname(p) === p) { return ''; }
	}
}
function baixados(casa = path.join(os.homedir(), '.batuta')) {
	try { const { pasta } = JSON.parse(fs.readFileSync(path.join(casa, 'locais.json'), 'utf8')); let n = 0; const anda = (d, f) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.isDirectory() && f < 3) { anda(path.join(d, e.name), f + 1); } else if (/\.gguf$/i.test(e.name)) { n++; } } }; anda(pasta, 0); return n; } catch { return 0; }
}
/** As tarefas, na ordem em que aparecem. Cada uma devolve o que contar na linha. */
const tarefas = (exe, pasta) => [
	['Programa', async () => { const r = await roda(exe, ['--version'], 8000); if (r.codigo !== 0) { throw new Error('não respondeu'); } return limpa(r.saida.split('\n').at(-1)).replace(/^ttyai\s+v?/i, 'versão ').slice(0, 30); }],
	['Motor', async () => { const r = await roda(exe, ['service', 'start']); if (r.codigo !== 0) { throw new Error('liga junto com a tela'); } return 'ligado'; }],
	['Modelos baixados', async () => { const n = baixados(); return n ? `${n} neste computador` : 'nenhum ainda'; }],
	['Projeto', async () => { const r = ramo(pasta); return limpa(path.basename(pasta) || pasta).slice(0, 40) + (r ? `, ramo ${limpa(r).slice(0, 30)}` : ''); }],
];

/** Um quadro inteiro, ja com as cores. Puro: recebe o momento e devolve o texto. */
function quadro({ colunas: C, linhas: L, t, passos, feito }) {
	const s = ['\x1b[H'], grande = C >= LARGO + 4 && L >= 17, bloco = (grande ? 8 : 2) + passos.length + 3, topo = Math.max(0, Math.floor((L - bloco) / 2)), largura = Math.min(52, C - 4), m = ' '.repeat(Math.max(0, Math.floor((C - largura) / 2)));
	const linha = x => s.push(x, '\x1b[K\r\n');
	for (let i = 0; i < topo; i++) { linha(''); }
	if (grande) {
		const e = ' '.repeat(Math.floor((C - LARGO) / 2)), luz = (t / 1100 % 1.6) * (LARGO + 12) - 6;
		NOME.forEach((n, l) => { let o = e; [...n].forEach((c, x) => { if (c === ' ') { o += ' '; return; } const base = mistura(CORAL, AREIA, x / LARGO), brilho = 1 - Math.abs(x + l * 1.2 - luz) / 6; o += cor(...mistura(base, CLARO, brilho)) + c; }); linha(o + FIM); });
		linha(''); linha('');
	} else if (L > 9) { linha(`${m}${cor(...AREIA)}\x1b[1mttyai${FIM}`); linha(''); }
	for (const p of passos) {
		const sinal = p.estado === 'feito' ? `${cor(...AREIA)}✓${FIM}` : p.estado === 'falhou' ? `${cor(...AMBAR)}!${FIM}` : p.estado === 'rodando' ? `${cor(...CORAL)}${GIRA[Math.floor(t / 80) % GIRA.length]}${FIM}` : `${FRACO}·${FIM}`;
		const q = p.ms === undefined ? '' : tempo(p.ms), cabe = Math.max(4, largura - 22 - q.length - 1), d = (p.diz ?? '').length > cabe ? `${p.diz.slice(0, cabe - 1)}…` : p.diz ?? '';
		if (largura < 40) { linha(`${m}${sinal} ${p.nome.slice(0, largura - 2)}`); continue; }
		linha(`${m}${sinal} ${p.estado === 'espera' ? FRACO : ''}${p.nome.padEnd(19)}${FIM} ${d.padEnd(cabe)}${FRACO}${q}${FIM}`);
	}
	linha('');
	const cheio = Math.round(largura * 8 * feito), inteiros = cheio >> 3, resto = cheio % 8; let barra = '';
	for (let i = 0; i < largura; i++) { barra += i < inteiros || (i === inteiros && resto) ? cor(...mistura(CORAL, AREIA, i / largura)) + (i < inteiros ? '━' : '╸') : `${cor(66, 58, 62)}━`; }
	linha(m + barra + FIM);
	s.push(`${m}${FRACO}${(feito >= 1 ? 'Abrindo a ttyai' : 'Qualquer tecla pula esta tela').slice(0, largura)}${FIM}\x1b[K\x1b[J`);
	return s.join('');
}

async function principal(exe) {
	const o = process.stdout; if (!o.isTTY || process.env.NO_COLOR || process.env.BATUTA_SEM_CARREGAR) { return; }
	const inicio = Date.now(), passos = tarefas(exe, process.cwd()).map(([nome, faz]) => ({ nome, faz, estado: 'espera' })); let pulou = false, mostra = 0, antes = inicio;
	o.write('\x1b[?1049h\x1b[?25l\x1b[2J');
	if (process.stdin.isTTY) { process.stdin.setRawMode(true); process.stdin.resume(); process.stdin.on('data', d => { if (!/^\x1b[[\]P_].*/s.test(String(d))) { pulou = true; } }); }
	const tudo = Promise.all(passos.map(async (p, i) => { await new Promise(r => setTimeout(r, i * 70)); p.estado = 'rodando'; const t = Date.now(); try { p.diz = await p.faz(); p.estado = 'feito'; } catch (e) { p.diz = e.message; p.estado = 'falhou'; } p.ms = Date.now() - t; })).then(() => true);
	let pronto = false; void tudo.then(() => { pronto = true; });
	while (!pulou) {
		const agora = Date.now(), alvo = passos.filter(p => p.ms !== undefined).length / passos.length; mostra = Math.min(alvo, mostra + (agora - antes) / 420); antes = agora;
		o.write(quadro({ colunas: o.columns || 80, linhas: o.rows || 24, t: agora - inicio, passos, feito: mostra }));
		if (pronto && mostra >= 1 && agora - inicio > 900) { break; }
		await new Promise(r => setTimeout(r, 33));
	}
	if (process.stdin.isTTY) { process.stdin.setRawMode(false); }
}
module.exports = { quadro, ramo, baixados, tarefas };
if (require.main === module) { const sai = () => process.exit(0); process.on('SIGINT', sai); principal(process.argv[2]).then(sai, sai); }
