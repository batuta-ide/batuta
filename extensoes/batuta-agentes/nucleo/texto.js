'use strict';

/** JSON com comentarios e virgula sobrando, como o do editor. */
function leJson(texto) {
	let o = '', i = 0;
	const s = texto.replace(/^\uFEFF/, '');
	while (i < s.length) {
		const c = s[i];
		if (c === '"') {
			const ini = i++;
			while (i < s.length && s[i] !== '"') { i += s[i] === '\\' ? 2 : 1; }
			o += s.slice(ini, ++i);
		} else if (c === '/' && s[i + 1] === '/') { while (i < s.length && s[i] !== '\n') { i++; } }
		else if (c === '/' && s[i + 1] === '*') { const f = s.indexOf('*/', i + 2); i = f < 0 ? s.length : f + 2; }
		else if (c === ',') {
			const resto = s.slice(i + 1).replace(/^(?:\s+|\/\/[^\n]*(?:\n|$)|\/\*[\s\S]*?\*\/)+/, '');
			if (!/^[}\]]/.test(resto)) { o += c; }
			i++;
		} else { o += c; i++; }
	}
	return JSON.parse(o);
}

/** Troca exata de um trecho. Recusa em vez de adivinhar. */
function troca(conteudo, velho, novo, todas) {
	if (velho === '') { return { erro: 'old_text está vazio. Para criar um arquivo use write_file.' }; }
	if (velho === novo) { return { erro: 'old_text e new_text são iguais: nada a mudar.' }; }
	let alvo = velho, por = novo;
	let vezes = conteudo.split(alvo).length - 1;
	if (!vezes && conteudo.includes('\r\n')) {
		alvo = velho.replace(/\r?\n/g, '\r\n');
		por = novo.replace(/\r?\n/g, '\r\n');
		vezes = conteudo.split(alvo).length - 1;
	}
	if (!vezes) {
		const primeira = velho.split('\n').map(l => l.trim()).find(Boolean) ?? '';
		const perto = conteudo.split(/\r?\n/).map((l, i) => [i + 1, l]).filter(([, l]) => primeira && l.trim() === primeira).slice(0, 5).map(([n]) => n);
		return { erro: `O trecho não existe no arquivo, exatamente como escrito.${perto.length ? ` A primeira linha dele aparece na linha ${perto.join(', ')}: confira os espaços.` : ''} Leia o arquivo de novo antes de tentar.` };
	}
	if (vezes > 1 && !todas) { return { erro: `O trecho aparece ${vezes} vezes. Inclua mais linhas em volta, ou use replace_all.` }; }
	const ini = conteudo.indexOf(alvo);
	return { texto: conteudo.split(alvo).join(por), vezes, linha: conteudo.slice(0, ini).split('\n').length };
}

/** Corta o meio, guardando comeco e fim, e avisa quanto tirou. */
function encurta(texto, maximo = 30000) {
	if (texto.length <= maximo) { return texto; }
	const a = Math.floor(maximo * .6), b = maximo - a;
	return `${texto.slice(0, a)}\n\n[... ${texto.length - maximo} caracteres cortados aqui ...]\n\n${texto.slice(-b)}`;
}

/** Quantas linhas entraram e sairam. */
function conta(antes, depois) {
	const a = antes ? antes.split('\n') : [], b = depois ? depois.split('\n') : [];
	let i = 0, fa = a.length, fb = b.length;
	while (i < fa && i < fb && a[i] === b[i]) { i++; }
	while (fa > i && fb > i && a[fa - 1] === b[fb - 1]) { fa--; fb--; }
	const n = fa - i, m = fb - i;
	if (n * m > 4e6) { return { mais: m, menos: n }; }
	let ant = new Uint32Array(m + 1);
	for (let x = 0; x < n; x++) {
		const l = new Uint32Array(m + 1);
		for (let y = 0; y < m; y++) { l[y + 1] = a[i + x] === b[i + y] ? ant[y] + 1 : Math.max(ant[y + 1], l[y]); }
		ant = l;
	}
	return { mais: m - ant[m], menos: n - ant[m] };
}

/** Confere a entrada da ferramenta contra o esquema dela (o basico que usamos). */
function confere(esquema, valor, onde = '') {
	const nome = onde || 'entrada';
	const tipo = Array.isArray(valor) ? 'array' : valor === null ? 'null' : Number.isInteger(valor) && esquema.type === 'integer' ? 'integer' : typeof valor;
	if (esquema.type && esquema.type !== tipo && !(Array.isArray(esquema.type) && esquema.type.includes(tipo))) { return `${nome} deveria ser ${esquema.type}, veio ${tipo}`; }
	if (esquema.enum && !esquema.enum.includes(valor)) { return `${nome} deve ser um destes: ${esquema.enum.join(', ')}`; }
	if (tipo === 'object') {
		for (const k of esquema.required ?? []) { if (valor[k] === undefined) { return `falta ${onde ? onde + '.' : ''}${k}`; } }
		for (const [k, e] of Object.entries(esquema.properties ?? {})) {
			if (valor[k] !== undefined) { const r = confere(e, valor[k], `${onde ? onde + '.' : ''}${k}`); if (r) { return r; } }
		}
	}
	if (tipo === 'array' && esquema.items) { for (let i = 0; i < valor.length; i++) { const r = confere(esquema.items, valor[i], `${nome}[${i}]`); if (r) { return r; } } }
	return '';
}
module.exports = { leJson, troca, encurta, conta, confere };
