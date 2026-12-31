'use strict';
/**
 * O motor das automacoes: quando disparam, o que fazem em cada passo e quando param. Nao conhece o editor.
 * Uma automacao: { nome, quando, passos: [...], ligada, agente, modelo, copia, espera }
 */
const DIAS = { dom: 0, seg: 1, ter: 2, qua: 3, qui: 4, sex: 5, sab: 6 };
const GATILHOS = { horario: 'Em um horário', intervalo: 'De tempos em tempos', salvar: 'Ao salvar um arquivo', criar: 'Ao criar um arquivo', commit: 'Depois de um commit', ramo: 'Ao trocar de ramo', falha: 'Quando um comando falha no terminal', problemas: 'Quando aparecem erros no código', abrir: 'Ao abrir o projeto', manual: 'Só quando eu mandar' };
const PASSOS = { comando: 'Rodar um comando', pedir: 'Pedir a um agente', avisar: 'Avisar', abrir: 'Abrir um arquivo', navegar: 'Abrir uma página e ler', chamar: 'Chamar um endereço (POST)', esperar: 'Esperar' };
const SE = ['sempre', 'passou', 'falhou'];
const sem = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** "09:30", "seg a sex 18:00", "seg, qua 7:15": devolve {dias:[...], h, m} ou null. */
function leHorario(t) {
	const m = /^(?:(.+?)\s+)?(\d{1,2})[:h](\d{2})$/.exec(sem(t)); if (!m || +m[2] > 23 || +m[3] > 59) { return null; }
	const d = m[1]?.replace(/\bas\b/g, '').trim(); let dias = [0, 1, 2, 3, 4, 5, 6];
	if (d && !/^(todo dia|todos os dias|diario)$/.test(d)) {
		dias = [];
		for (const p of d.split(/[,\s]+e\s+|,\s*/)) { const f = /^(\w{3})\w*\s+a\s+(\w{3})\w*$/.exec(p.trim()), x = DIAS[p.trim().slice(0, 3)]; if (f && f[1] in DIAS && f[2] in DIAS) { for (let i = DIAS[f[1]]; ; i = (i + 1) % 7) { dias.push(i); if (i === DIAS[f[2]]) { break; } } } else if (x !== undefined) { dias.push(x); } else { return null; } }
	}
	return { dias: [...new Set(dias)], h: +m[2], m: +m[3] };
}
/** "15 min", "2 horas": minutos, ou 0 se nao entender. */
function leIntervalo(t) { const m = /^(\d+)\s*(min|minutos?|h|horas?|dias?)?$/.exec(sem(t)); if (!m) { return 0; } const n = +m[1] * (/^h/.test(m[2] ?? '') ? 60 : /^d/.test(m[2] ?? '') ? 1440 : 1); return n >= 1 && n <= 44640 ? n : 0; }

/** O proximo momento, sempre depois de "de". Usa o relogio do computador, entao o horario de verao se resolve sozinho. */
function proxima(a, de = Date.now(), ultima = 0) {
	const q = a.quando ?? {};
	if (q.tipo === 'intervalo') { const n = leIntervalo(q.cada) * 60000; return n ? Math.max(de + 1000, (ultima || de) + n) : 0; }
	if (q.tipo !== 'horario') { return 0; }
	const l = [q.hora].flat().map(leHorario).filter(Boolean); let melhor = 0;
	for (const h of l) { for (let i = 0; i < 8; i++) { const d = new Date(de); d.setDate(d.getDate() + i); d.setHours(h.h, h.m, 0, 0); if (d.getTime() > de && h.dias.includes(d.getDay())) { if (!melhor || d.getTime() < melhor) { melhor = d.getTime(); } break; } } }
	return melhor;
}
/** Perdeu a hora porque o editor estava fechado? So conta a mais recente, das ultimas 24 horas. */
function perdida(a, ultima, agora = Date.now()) { if (a.quando?.tipo !== 'horario' || !a.quando.seAtrasar) { return false; } const n = proxima(a, Math.max(ultima || 0, agora - 864e5)); return n > 0 && n <= agora && !!ultima; }

function confere(a) {
	const e = [], q = a?.quando ?? {}, p = a?.passos;
	if (!a || typeof a !== 'object') { return ['não é um objeto']; }
	if (typeof a.nome !== 'string' || !a.nome.trim()) { e.push('falta o nome'); }
	if (!(q.tipo in GATILHOS)) { e.push(`"quando.tipo" precisa ser um destes: ${Object.keys(GATILHOS).join(', ')}`); }
	if (q.tipo === 'horario' && (![q.hora].flat().length || [q.hora].flat().some(h => !leHorario(h)))) { e.push('"quando.hora" precisa ser como "09:00" ou "seg a sex 18:30"'); }
	if (q.tipo === 'intervalo' && !leIntervalo(q.cada)) { e.push('"quando.cada" precisa ser como "15 min" ou "2 horas"'); }
	if (['salvar', 'criar'].includes(q.tipo) && q.arquivos !== undefined && typeof q.arquivos !== 'string') { e.push('"quando.arquivos" precisa ser um texto como "**/*.ts"'); }
	if (!Array.isArray(p) || !p.length) { e.push('falta pelo menos um passo'); }
	else if (p.length > 20) { e.push('são no máximo 20 passos'); }
	else { p.forEach((x, i) => { const t = Object.keys(PASSOS).filter(k => k in (x ?? {})); if (t.length !== 1) { e.push(`o passo ${i + 1} precisa ter um destes: ${Object.keys(PASSOS).join(', ')}`); } else if (typeof x[t[0]] !== 'string' && t[0] !== 'esperar') { e.push(`o passo ${i + 1} precisa ser um texto`); } else if (t[0] !== 'esperar' && x[t[0]].length > (t[0] === 'pedir' || t[0] === 'avisar' ? 20000 : 1500)) { e.push(`o passo ${i + 1} é longo demais: ponha o comando num arquivo do projeto`); } else if (t[0] === 'comando' && semLugar(x.comando)) { e.push(`o passo ${i + 1} põe um valor {{...}} dentro de sh -c, eval, $( ) ou <<, onde ele viraria comando`); } if (x?.se !== undefined && !SE.includes(x.se)) { e.push(`"se" do passo ${i + 1} precisa ser ${SE.join(', ')}`); } }); }
	return e;
}
function leTudo(j) { const l = Array.isArray(j) ? j : j?.automacoes ?? [], bons = [], erros = [], nomes = new Set(); if (!Array.isArray(l)) { return { bons, erros: ['"automacoes" precisa ser uma lista.'] }; } l.forEach((a, i) => { const e = confere(a); if (!e.length && nomes.has(a.nome)) { e.push('já existe outra com esse nome'); } if (e.length) { erros.push(`${a?.nome || `Automação ${i + 1}`}: ${e.join('; ')}.`); } else { nomes.add(a.nome); bons.push(a); } }); return { bons, erros }; }

/** Troca {{nome}}. Num comando, o valor entra como um argumento so, sem poder virar outro comando. */
const VALOR = /\{\{\s*([\wçã]+)\s*\}\}/gi;
function preenche(t, v) { return String(t).replace(VALOR, (m, k) => { const n = sem(k); return n in v ? String(v[n] ?? '') : m; }); }
const aspasDe = win => win ? x => `"${x.replace(/["%!\r\n^&|<>]/g, ' ')}"` : x => `'${x.replaceAll('\'', '\'\\\'\'')}'`;
/** Lugares em que nenhuma aspa protege, porque o texto seria lido como programa uma segunda vez. */
const SEGUNDA = /`|\$\(|\$\{|\$'|<<|(^|\s)#|\b(eval|ssh|iex)\b|\b(ba|z|da|fi|k)?sh\S*\s+(-\w+\s+)*-\w*c\b|\b(python|node|perl|ruby|php|deno|bun|osascript|pwsh|powershell)\S*\s+(\S+\s+)*-{1,2}(\w*c|e|r|eval|command)\b/i;
const semLugar = t => new RegExp(VALOR.source, 'i').test(t) && SEGUNDA.test(t);
/** O comando pronto. Se a pessoa ja pos aspas em volta do valor, fecha as dela antes e abre de novo depois. */
function montaComando(t, v, win) {
	if (semLugar(t)) { throw new Error('Um valor como {{saida}} não pode entrar num comando que roda outro texto (sh -c, eval, $( ), <<). Use o valor num passo separado.'); }
	const q = aspasDe(win); let o = '', dentro = '';
	for (let i = 0; i < t.length; i++) {
		const m = /^\{\{\s*([\wçã]+)\s*\}\}/i.exec(t.slice(i, i + 40)), n = m && sem(m[1]);
		if (m && n in v) { const x = q(String(v[n] ?? '').replaceAll('\0', '')); o += win ? dentro ? x.slice(1, -1) : x : dentro + x + dentro; i += m[0].length - 1; continue; }
		const c = t[i]; if (!win && c === '\\' && dentro !== '\'') { o += c + (t[++i] ?? ''); continue; }
		if (c === '"' || !win && c === '\'') { dentro = !dentro ? c : dentro === c ? '' : dentro; } o += c;
	}
	return o;
}

/**
 * Roda os passos em ordem. "se": passou (padrao, so segue se o anterior deu certo), falhou ou sempre.
 * faz: { comando, pedir, avisar, abrir, navegar, chamar, esperar } devolvem { ok, texto }.
 */
async function roda(a, faz, { valores = {}, sinal, win = false, aoAndar } = {}) {
	const v = { data: new Date().toLocaleDateString('pt-BR'), hora: new Date().toLocaleTimeString('pt-BR').slice(0, 5), saida: '', erro: '', resposta: '', ...valores }, log = []; let ok = true, tratado = true;
	for (const [i, p] of a.passos.entries()) {
		if (sinal?.aborted) { return { fim: 'parada', log }; }
		const tipo = Object.keys(PASSOS).find(k => k in p), se = p.se ?? 'passou';
		if (se === 'passou' && !ok || se === 'falhou' && ok) { log.push({ tipo, estado: 'pulado' }); continue; }
		aoAndar?.(i, tipo); let r;
		try { r = await faz[tipo](tipo === 'esperar' ? p[tipo] : tipo === 'comando' ? montaComando(p[tipo], v, win) : preenche(p[tipo], v), p, v); } catch (e) { r = { ok: false, texto: e.message }; }
		if (!r.ok) { tratado = a.passos.slice(i + 1).some(x => x.se === 'falhou'); }
		// Um aviso que deu certo depois de uma falha nao apaga a falha.
		if (['comando', 'pedir', 'navegar', 'chamar'].includes(tipo) || !r.ok) { ok = r.ok; }
		const t = String(r.texto ?? '').slice(-20000); v.saida = t; if (!r.ok) { v.erro = t; } if (tipo === 'pedir') { v.resposta = t; }
		log.push({ tipo, estado: r.ok ? 'feito' : 'falhou', texto: t.slice(-2000) });
	}
	return { fim: log.some(x => x.estado === 'falhou') && (!ok || !tratado) ? 'falhou' : 'feita', log };
}

/** Pontos de partida que a pessoa escolhe na Central. */
const MODELOS = [
	{ titulo: 'Testes a cada mudança', descricao: 'Ao salvar o código, roda os testes. Se falharem, um agente conserta numa cópia separada.', a: { nome: 'Testes a cada mudança', quando: { tipo: 'salvar', arquivos: '**/*.{js,ts,jsx,tsx,py,aft}' }, espera: 20, passos: [{ comando: 'npm test' }, { pedir: 'Os testes falharam depois de salvar {{arquivo}}. Ache a causa e conserte. Saída:\n{{saida}}', se: 'falhou' }], copia: true } },
	{ titulo: 'Resumo da manhã', descricao: 'Nos dias úteis às 9h, lê os commits de ontem e o que está pela metade e conta em cinco linhas.', a: { nome: 'Resumo da manhã', quando: { tipo: 'horario', hora: 'seg a sex 09:00', seAtrasar: true }, passos: [{ comando: 'git log --since=yesterday --oneline --stat && git status --short' }, { pedir: 'Resuma em até cinco linhas o que mudou ontem neste projeto, o que está pela metade e por onde eu devo começar hoje.\n{{saida}}', agente: 'Jarvis', modo: 'perguntar' }, { avisar: '{{resposta}}' }] } },
	{ titulo: 'Revisão depois do commit', descricao: 'A cada commit, o Revisor procura defeitos reais no que entrou.', a: { nome: 'Revisão depois do commit', quando: { tipo: 'commit' }, passos: [{ pedir: 'Revise o último commit deste projeto (git show HEAD). Diga só defeitos reais, com arquivo, linha e como provar. Se não houver nenhum, responda "Nada a corrigir".', agente: 'Revisor', modo: 'perguntar' }] } },
	{ titulo: 'Explicar falhas do terminal', descricao: 'Quando um comando seu falha, o Jarvis explica a causa em poucas linhas.', a: { nome: 'Explicar falhas do terminal', quando: { tipo: 'falha' }, passos: [{ pedir: 'Rodei "{{comando}}" no terminal e falhou com o código {{codigo}}. Explique a causa em poucas linhas e diga o comando ou a mudança que resolve.\n{{saida}}', agente: 'Jarvis', modo: 'perguntar' }] } },
	{ titulo: 'Site no ar', descricao: 'De 30 em 30 minutos abre o seu site e avisa se não responder.', a: { nome: 'Site no ar', quando: { tipo: 'intervalo', cada: '30 min' }, passos: [{ comando: 'curl -fsS -o /dev/null -m 20 https://example.com' }, { avisar: 'O site não respondeu às {{hora}}. {{saida}}', se: 'falhou' }] } },
	{ titulo: 'Segurança da semana', descricao: 'Toda segunda procura senhas soltas e dependências com falha conhecida.', a: { nome: 'Segurança da semana', quando: { tipo: 'horario', hora: 'seg 10:00', seAtrasar: true }, passos: [{ pedir: 'Procure falhas de segurança neste projeto: senhas ou chaves no código, entradas sem validação, permissões abertas e dependências com falha conhecida. Entregue uma lista curta, da mais grave para a menos grave, com arquivo e linha.', agente: 'Guardião', modo: 'perguntar' }] } },
	{ titulo: 'Documentação em dia', descricao: 'Sexta à tarde confere se o README ainda diz a verdade.', a: { nome: 'Documentação em dia', quando: { tipo: 'horario', hora: 'sex 16:00' }, copia: true, passos: [{ pedir: 'Compare o README e os guias com o código atual. Corrija o que ficou errado e não invente nada.', agente: 'Documentador' }] } },
];
module.exports = { GATILHOS, PASSOS, MODELOS, leHorario, leIntervalo, proxima, perdida, confere, leTudo, preenche, montaComando, roda };
