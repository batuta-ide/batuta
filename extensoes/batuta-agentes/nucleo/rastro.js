'use strict';
/** O rastro de uma conversa: cada passo com a hora, o tempo e o resultado, para entender onde o agente gastou ou errou. */
const tempo = ms => ms === undefined || ms < 0 ? '' : ms < 950 ? `${Math.round(ms)} ms` : ms < 60000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.floor(ms / 60000)} min ${Math.round(ms % 60000 / 1000)} s`;
const limpa = (t, n = 160) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n).replace(/[|`]/g, c => c === '|' ? '\\|' : '\'');
const DIZ = { feito: 'feito', erro: 'falhou', negado: 'você recusou', cancelado: 'cancelado', rodando: 'rodando', esperando: 'esperando você' };

function resumo(c) {
	const f = c.itens.flatMap(i => [i, ...(i.equipe ?? []).flatMap(s => s.itens)]).filter(i => i.tipo === 'ferramenta'), por = new Map();
	for (const i of f) { const x = por.get(i.rotulo) ?? { nome: i.rotulo, vezes: 0, falhas: 0, ms: 0 }; x.vezes++; if (i.estado === 'erro') { x.falhas++; } if (!i.equipe) { x.ms += Math.max(0, (i.ate ?? i.de ?? 0) - (i.de ?? 0)); } por.set(i.rotulo, x); }
	return { ferramentas: [...por.values()].sort((a, b) => b.ms - a.ms || b.vezes - a.vezes), chamadas: f.length, falhas: f.filter(i => i.estado === 'erro').length, recusas: f.filter(i => i.estado === 'negado').length, repetidas: [...Map.groupBy(f.filter(i => i.resumo), i => `${i.rotulo}: ${limpa(i.resumo, 90)}`)].filter(([, l]) => l.length > 2).map(([k, l]) => `${k} (${l.length} vezes)`) };
}
function rastro(c, { modelo = '' } = {}) {
	const r = resumo(c), u = c.uso ?? {}, o = [`# Rastro: ${c.titulo}`, '', `Agente ${c.nomeAgente}${modelo ? `, modelo ${modelo}` : ''}.`, '', '| | |', '|---|---|', `| Ações | ${r.chamadas} |`, `| Falhas | ${r.falhas} |`, `| Recusas suas | ${r.recusas} |`, `| Tokens lidos | ${(u.entrada ?? 0).toLocaleString('pt-BR')} |`, `| Tokens escritos | ${(u.saida ?? 0).toLocaleString('pt-BR')} |`, `| Contexto agora | ${(u.contexto ?? 0).toLocaleString('pt-BR')} |`];
	if (r.ferramentas.length) { o.push('', '## Onde foi o tempo', '', '| Ação | Vezes | Falhas | Tempo |', '|---|---|---|---|', ...r.ferramentas.map(x => `| ${x.nome} | ${x.vezes} | ${x.falhas || ''} | ${x.ms ? tempo(x.ms) : ''} |`)); }
	if (r.repetidas.length) { o.push('', '## Repetiu', '', 'A mesma ação três vezes ou mais costuma ser sinal de que faltou informação no pedido ou na resposta da ferramenta.', '', ...r.repetidas.map(x => `- ${x}`)); }
	o.push('', '## Passo a passo', ''); const t0 = c.itens.find(i => i.de)?.de, quando = i => i.de && t0 ? `\`+${tempo(i.de - t0)}\` ` : '';
	const passo = (i, n) => {
		const s = '  '.repeat(n);
		if (i.tipo === 'usuario') { o.push(`${s}- ${quando(i)}**Você:** ${limpa(i.texto, 300)}`); }
		else if (i.tipo === 'texto') { o.push(`${s}- ${quando(i)}**Resposta:** ${limpa(i.texto, 300)}`); }
		else if (i.tipo === 'pensando') { o.push(`${s}- ${quando(i)}Pensou`); }
		else if (i.tipo === 'ferramenta') {
			o.push(`${s}- ${quando(i)}${i.rotulo}${i.resumo ? `: \`${limpa(i.resumo)}\`` : ''}, ${DIZ[i.estado] ?? i.estado}${i.de && i.ate ? `, ${tempo(i.ate - i.de)}` : ''}${i.estado === 'erro' && i.saida ? `. ${limpa(i.saida.slice(-400), 300)}` : ''}${i.alerta ? '. Veio com texto que parecia uma ordem' : ''}`);
			for (const x of i.equipe ?? []) { o.push(`${s}  - **${x.nome}:** ${limpa(x.tarefa, 200)}`); for (const y of x.itens) { passo(y, n + 2); } }
		} else if (i.texto) { o.push(`${s}- ${quando(i)}${limpa(i.texto, 300)}`); }
	};
	for (const i of c.itens) { passo(i, 0); }
	return `${o.join('\n')}\n`;
}
module.exports = { rastro, resumo, tempo };
