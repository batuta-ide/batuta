'use strict';
/** Skills, comandos e agentes escritos em Markdown. Le o formato da Batuta e o dos outros editores, sem converter nada. */

/** O cabecalho entre "---": o pedaco de YAML que estes arquivos usam (texto, lista e texto dobrado). */
function cabecalho(t) {
	t = String(t).replace(/^\uFEFF/, '');
	const m = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(t);
	if (!m) { return { dados: {}, corpo: t.trim() }; }
	const dados = {}, l = m[1].split(/\r?\n/), tira = v => /^(['"]).*\1$/.test(v) ? v.slice(1, -1).replace(/''/g, '\'').replace(/\\"/g, '"') : v;
	for (let i = 0; i < l.length; i++) {
		const x = /^([\w-]+):\s*(.*)$/.exec(l[i]); if (!x) { continue; }
		let v = x[2].trim(); const dentro = [];
		while (i + 1 < l.length && (/^\s+\S/.test(l[i + 1]) || (/^\s*$/.test(l[i + 1]) && /^[|>]/.test(v)) || /^- /.test(l[i + 1]))) { dentro.push(l[++i]); }
		if (/^[|>][+-]?$/.test(v)) { v = dentro.map(y => y.trim()).join(v[0] === '|' ? '\n' : ' ').trim(); }
		else if (!v && dentro.length && dentro.every(y => /^\s*- /.test(y))) { v = dentro.map(y => tira(y.replace(/^\s*- /, '').trim())); }
		else if (/^\[.*\]$/.test(v)) { v = v.slice(1, -1).split(',').map(y => tira(y.trim())).filter(Boolean); }
		else { v = tira([v, ...dentro.map(y => y.trim())].join(' ').trim()); }
		dados[x[1].toLowerCase()] = v;
	}
	return { dados, corpo: t.slice(m[0].length).trim() };
}
const nomeBom = n => String(n ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);

function leSkill(texto, pasta) {
	const { dados, corpo } = cabecalho(texto), nome = nomeBom(dados.name || dados.nome || pasta);
	if (!nome || !corpo) { return null; }
	return { nome, descricao: String(dados.description ?? dados.descricao ?? corpo.split('\n').find(x => x.trim() && !x.startsWith('#')) ?? '').slice(0, 1200), corpo, soAPessoa: String(dados['disable-model-invocation']) === 'true' };
}
/** Um comando e um texto pronto: $ARGUMENTS vira o que a pessoa escreveu depois do nome. */
function leComando(texto, arquivo) {
	const { dados, corpo } = cabecalho(texto), nome = nomeBom(arquivo.replace(/\.md$/i, ''));
	return nome && corpo ? { nome, descricao: String(dados.description ?? dados.descricao ?? corpo.split('\n')[0].replace(/^#+\s*/, '')).slice(0, 200), corpo } : null;
}
const usaComando = (c, resto) => /\$ARGUMENTS|\$\d/.test(c.corpo) ? c.corpo.replace(/\$ARGUMENTS/g, () => resto).replace(/\$(\d)/g, (_m, n) => resto.split(/\s+/)[n - 1] ?? '') : c.corpo + (resto ? `\n\n${resto}` : '');

/** Nomes de ferramenta de outros editores, na nossa lingua. */
const DE_FORA = { read: ['read_file', 'list_files'], glob: ['list_files'], ls: ['list_files'], grep: ['search'], edit: ['edit_file'], multiedit: ['edit_file'], write: ['write_file'], bash: ['run_command'], webfetch: ['fetch_url'], websearch: ['fetch_url'], task: ['delegate'], agent: ['delegate'], todowrite: ['update_plan'], skill: ['use_skill'] };
function leAgente(texto, arquivo, conhecidas) {
	const { dados, corpo } = cabecalho(texto), nome = String(dados.nome ?? dados.name ?? arquivo.replace(/\.md$/i, '')).trim();
	if (!nome || !corpo) { return null; }
	let f = dados.ferramentas ?? dados.tools; if (typeof f === 'string') { f = f.split(',').map(x => x.trim()).filter(Boolean); }
	const so = f?.length ? [...new Set(f.flatMap(x => { const k = x.toLowerCase().replace(/\(.*$/, ''); return conhecidas.includes(x) ? [x] : DE_FORA[k] ?? (k.startsWith('mcp') ? ['mcp'] : []); }))] : undefined;
	const m = String(dados.modelo ?? dados.model ?? '');
	return { nome, descricao: String(dados.descricao ?? dados.description ?? '').slice(0, 1200), instrucoes: corpo, ferramentas: so?.length ? so : String(dados.readonly) === 'true' ? ['list_files', 'read_file', 'search', 'diagnostics', 'git_diff', 'fetch_url'] : undefined, modelo: m.includes('/') ? m : undefined, esforco: dados.esforco ?? dados.effort, cor: /^#[0-9a-f]{6}$/i.test(dados.cor ?? dados.color ?? '') ? dados.cor ?? dados.color : undefined };
}

/** Lista curta para o prompt: o texto inteiro so entra quando o agente chama a skill. */
function paraOPrompt(l) {
	const o = []; let n = 0;
	for (const s of l.filter(x => !x.soAPessoa)) { const x = `- ${s.nome}: ${s.descricao.replace(/\s+/g, ' ').slice(0, 300)}`; if ((n += x.length) > 14000) { break; } o.push(x); }
	return o.join('\n');
}
/** Endereco de skill no GitHub: dono/repo, dono/repo/pasta ou o link da pagina. */
function endereco(t) {
	const x = String(t).trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
	const m = /^([\w.-]+)\/([\w.-]+)(?:\/(?:(?:tree|blob)\/([^/]+)\/?)?(.*))?$/.exec(x);
	return m ? { repo: `${m[1]}/${m[2]}`, ref: m[3] || 'HEAD', pasta: (m[4] ?? '').replace(/\/?SKILL\.md$/i, '') } : null;
}
module.exports = { cabecalho, nomeBom, leSkill, leComando, usaComando, leAgente, paraOPrompt, endereco };
