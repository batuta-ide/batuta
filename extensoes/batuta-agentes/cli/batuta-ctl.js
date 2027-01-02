'use strict';
// O comando batuta-ctl, para a pessoa e para os agentes que rodam nos terminais da Batuta.
const http = require('http');
const AJUDA = `batuta-ctl: comanda a janela da Batuta a partir do terminal.

  batuta-ctl trabalhos                          lista os trabalhos, os ramos e quem está neles
  batuta-ctl novo <nome> [--agente <id>] [--pedido "<texto>"] [--base <ramo>]
                                                cria um ramo em pasta própria e, se quiser, abre um agente nele
  batuta-ctl agentes                            lista os agentes de terminal instalados e os abertos
  batuta-ctl diz <número> "<texto>"             manda um texto a um agente aberto
  batuta-ctl abrir <arquivo>[:linha]            abre no editor
  batuta-ctl nota <arquivo>:<linha> "<texto>"   deixa uma nota presa à linha
  batuta-ctl avisa "<texto>"                    mostra um aviso na tela
  batuta-ctl pr                                 mostra o pull request do ramo atual e as verificações

Com --json a resposta sai em JSON. Criar trabalho com agente e falar com outro agente pedem o sim da pessoa.`;
function le(a) { const o = { _: [] }; for (let i = 0; i < a.length; i++) { const m = /^--(agente|pedido|base)$/.exec(a[i]); if (m) { if (a[i + 1] === undefined) { throw new Error(`Falta o valor de --${m[1]}.`); } o[m[1]] = a[++i]; } else if (a[i] === '--json') { o.json = true; } else if (a[i] === '-h' || a[i] === '--help' || a[i] === '--ajuda') { o.ajuda = true; } else if (a[i].startsWith('--')) { throw new Error(`Não conheço ${a[i]}.`); } else { o._.push(a[i]); } } return o; }
const pede = (comando, dados) => new Promise((ok, nao) => {
	const { BATUTA_PORTA: onde, BATUTA_SENHA: senha } = process.env; if (!onde || !senha) { nao(new Error('Rode dentro de um terminal da Batuta.')); return; }
	const q = http.request({ socketPath: onde, path: '/', method: 'POST', headers: { 'x-batuta': senha, 'content-type': 'application/json' } }, r => { let t = ''; r.setEncoding('utf8').on('data', d => t += d).on('end', () => { try { const j = JSON.parse(t); j.erro ? nao(new Error(j.erro)) : ok(j.ok); } catch { nao(new Error('A Batuta respondeu algo que não entendi.')); } }); });
	q.on('error', () => nao(new Error('A janela da Batuta deste terminal já fechou.'))); q.end(JSON.stringify({ comando, dados }));
});
(async () => {
	const o = le(process.argv.slice(2)), [c, ...r] = o._; if (!c || o.ajuda) { console.log(AJUDA); return; } const d = { cwd: process.cwd() };
	if (c === 'novo') { if (!r[0]) { throw new Error('Diga o nome: batuta-ctl novo minha-tarefa'); } Object.assign(d, { nome: r.join(' '), agente: o.agente, pedido: o.pedido, base: o.base }); } else if (c === 'diz') { Object.assign(d, { n: Number(r[0]), texto: r.slice(1).join(' ') }); } else if (c === 'avisa') { d.texto = r.join(' '); } else if (c === 'abrir' || c === 'nota') { const m = /^(.*?)(?::(\d+))?$/.exec(r[0] ?? ''); Object.assign(d, { arquivo: m[1], linha: Number(m[2] ?? 0), texto: r.slice(1).join(' ') }); } else if (!['trabalhos', 'agentes', 'pr'].includes(c)) { throw new Error(`Não conheço "${c}". Veja batuta-ctl --ajuda.`); }
	const x = await pede(c, d); console.log(o.json ? JSON.stringify(x, null, 2) : texto(c, x));
})().catch(e => { console.error(e.message); process.exitCode = 1; });
function texto(c, x) {
	if (c === 'trabalhos') { return x.map(t => `${t.aqui ? '*' : ' '} ${t.ramo || '(solto)'}  +${t.mais} -${t.menos}${t.soltos ? `, ${t.soltos} sem commit` : ''}${t.quem.length ? `, ${t.quem.join(', ')}` : ''}\n    ${t.pasta}`).join('\n') || 'Nenhum trabalho.'; }
	if (c === 'agentes') { return `Abertos:\n${x.abertos.map(a => `  ${a.n}. ${a.nome}, ${a.estado}${a.ramo ? `, em ${a.ramo}` : ''}`).join('\n') || '  nenhum'}\nInstalados:\n${x.instalados.map(a => `  ${a.id}  ${a.nome}`).join('\n') || '  nenhum'}`; }
	if (c === 'pr') { return !x ? 'Este ramo ainda não tem pull request.' : `#${x.numero} ${x.titulo} (${x.estado})\n${x.endereco}\n${x.verificacoes.map(v => `  ${v.estado.padEnd(8)} ${v.nome}`).join('\n')}`; } return typeof x === 'string' ? x : 'Feito.';
}
