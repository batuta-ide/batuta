'use strict';
const path = require('path');
const maquina = require('./nucleo/maquina');
const acp = require('./nucleo/acp');
const { novoId, executa } = require('./nucleo/agente');
const { Ponte, LEVA, nossa } = require('./nucleo/ponte');
const { encurta } = require('./nucleo/texto');
const ICONE = { read: 'read_file', search: 'search', edit: 'edit_file', delete: 'delete_file', move: 'edit_file', execute: 'run_command', fetch: 'fetch_url', think: 'update_plan' };
const LE = /plan|ask|read/i, SOLTO = /bypass|yolo|full|dont|never|auto/i;
/** Quem decide o que pode e a politica da Batuta. Por isso o programa precisa estar no modo que pergunta, mesmo se a pessoa o deixa solto no terminal dele. */
function modoQuePergunta(l, atual) {
	const pergunta = l.find(m => /^(default|manual|normal|agent)$/i.test(m.id)); if (pergunta) { return pergunta.id; }
	if (atual && !LE.test(atual) && !/bypass|yolo|full|dont|never/i.test(atual)) { return undefined; } return l.find(m => !LE.test(m.id) && !SOLTO.test(m.id))?.id ?? l.find(m => !LE.test(m.id) && !/bypass|yolo|full|dont|never/i.test(m.id))?.id;
}
/** O Claude avisa de uma integracao que demorou no meio da resposta. Isso e do registro, nao da conversa: a falha ja aparece em Integracoes. */
const AVISO = /^[ \t]*>?[ \t]*MCP servers? [^\n]*(?:failed to start|failed to connect|need(?:s)? authentication|unavailable in this session)[^\n]*(?:\n+|$)/gm;
const semAvisos = (t, diz) => t.includes('MCP server') ? t.replace(AVISO, m => { diz(m.replace(/^[>\s]+/, '').trim().slice(0, 300)); return ''; }) : t;
const texto = b => b?.type === 'text' ? b.text : b?.type === 'resource' ? b.resource?.text ?? '' : '';

/** Programas abertos, um por conversa. Fecham sozinhos depois de um tempo sem uso. */
class Externos {
	constructor(contas, log) { Object.assign(this, { contas, log, abertos: new Map(), ponte: new Ponte() }); }
	async pega(chave, conta, raiz, h) {
		const a = this.abertos.get(chave);
		if (a && a.e.vivo && a.conta === conta.id && a.raiz === raiz) { clearTimeout(a.relogio); Object.assign(a.e.h, h); return a; }
		a?.e.para();
		const e = await this.contas.abre(conta, raiz, h), n = { e, conta: conta.id, raiz };
		e.aoCair = m => { this.log.info(`${conta.nome} fechou: ${m}`); if (this.abertos.get(chave) === n) { this.abertos.delete(chave); } };
		this.abertos.set(chave, n); return n;
	}
	solta(chave, ja) { const a = this.abertos.get(chave); if (!a) { return; } clearTimeout(a.relogio); if (ja) { a.e.para(); this.abertos.delete(chave); this.ponte.solta(chave); return; } a.relogio = setTimeout(() => this.solta(chave, true), 15 * 60000); a.relogio.unref?.(); }
	fecha() { for (const a of this.abertos.values()) { a.e.para(); } this.abertos.clear(); this.ponte.fecha(); }

	/**
	 * Uma volta com um programa de fora. "d" e o mesmo pacote de dependencias dos nossos agentes.
	 * s: {id, sessaoExterna, contexto} guarda a conversa do programa para retomar depois.
	 */
	async roda(s, partes, d) {
		const { host, sinal } = d, raiz = host.raiz || d.semPasta; if (!raiz) { throw new Error(`${d.conta.nome} trabalha numa pasta deste computador. Abra uma pasta primeiro.`); }
		const cartoes = new Map(), atual = {}; let resposta = '', ouvindo = true, plano = false, sala;
		const rel = c => { const r = path.relative(raiz, path.resolve(raiz, c)); return r.startsWith('..') || path.isAbsolute(r) ? c : r.split(path.sep).join('/'); };
		const fecha = () => { for (const k of Object.keys(atual)) { d.fecha(atual[k]); delete atual[k]; } };
		const fala = (tipo, t) => { if (!t) { return; } if (!atual[tipo]) { fecha(); atual[tipo] = { id: novoId('i'), tipo, texto: '' }; d.item(atual[tipo]); } atual[tipo].texto += t; d.delta(atual[tipo], t); if (tipo === 'texto') { resposta += t; } };
		const cartao = t => {
			let c = cartoes.get(t.toolCallId); const novo = !c;
			if (novo) { fecha(); c = { id: novoId('i'), tipo: 'ferramenta', nome: 'mcp', rotulo: '', resumo: '', estado: 'rodando' }; cartoes.set(t.toolCallId, c); }
			c.cru = { ...c.cru, ...Object.fromEntries(Object.entries(t).filter(([, v]) => v !== undefined && v !== null)) };
			const k = c.cru.kind ?? 'other'; c.nome = ICONE[k] ?? 'mcp'; c.rotulo = { read: 'Ler', search: 'Buscar', edit: 'Editar', delete: 'Apagar', move: 'Mover', execute: 'Rodar comando', fetch: 'Abrir página', think: 'Pensar' }[k] ?? 'Ação';
			const l = c.cru.locations?.[0], cmd = c.cru.rawInput?.command;
			c.resumo = String((k === 'execute' && cmd ? (Array.isArray(cmd) ? cmd.join(' ') : cmd) : l && k !== 'other' ? rel(l.path) : c.cru.title) ?? '').replace(/^`|`$/g, '').slice(0, 2000);
			if (k === 'edit' && l && !path.isAbsolute(rel(l.path))) { c.caminho = rel(l.path); }
			const dif = (c.cru.content ?? []).find(x => x.type === 'diff'); if (dif) { c.dif = { antes: dif.oldText ?? '', depois: dif.newText }; const { conta } = require('./nucleo/texto'); c.nota = { ...conta(dif.oldText ?? '', dif.newText), caminho: rel(dif.path), linha: l?.line ?? 1, novo: dif.oldText === null || dif.oldText === undefined }; }
			const sai = (c.cru.content ?? []).filter(x => x.type === 'content').map(x => texto(x.content)).join('\n'); if (sai && !dif) { c.saida = encurta(sai.replace(/^```\w*\n([\s\S]*?)\n?```$/, '$1'), 20000); }
			if (c.estado !== 'esperando' && c.estado !== 'negado') { c.estado = { completed: 'feito', failed: 'erro' }[c.cru.status] ?? 'rodando'; }
			const limpo = { ...c }; delete limpo.cru; delete limpo.dif;
			if (novo) { c.visto = limpo; d.item(limpo); } else { Object.assign(c.visto, limpo); delete c.visto.visto; d.muda(c.visto); }
			return c;
		};
		const pelaPonte = new Set(), daPonte = t => { if (!sala) { return false; } if (pelaPonte.has(t.toolCallId)) { return true; } if (!nossa(t)) { return false; } pelaPonte.add(t.toolCallId); fecha(); return true; };
		const h = {
			ler: c => host.ler(c),
			escrever: async (c, t) => { const v = acp.decide({ tipo: 'editar', alvo: c }, d.politica(), d.modo()); if (v.d === 'nao') { throw new Error(v.por); } await d.grava(c, await host.ler(c), t); },
			atualiza: (_id, u) => {
				if (!ouvindo) { return; }
				switch (u.sessionUpdate) {
					case 'agent_message_chunk': return fala('texto', semAvisos(texto(u.content), a => this.log.warn(`${d.conta.nome}: ${a}`)));
					case 'agent_thought_chunk': return fala('pensando', texto(u.content));
					case 'tool_call': case 'tool_call_update': if (daPonte(u)) { return; } cartao(u); return;
					case 'plan': plano = true; return d.plano(u.entries.map(e => ({ text: e.content, status: { pending: 'todo', in_progress: 'doing', completed: 'done' }[e.status] ?? 'todo' })));
					case 'usage_update': return d.medida?.(u);
				}
			},
			permite: async (_id, p) => {
				// As ferramentas da Batuta passam pela politica dela logo adiante, no proprio cartao: perguntar aqui seria perguntar duas vezes.
				if (daPonte(p.toolCall)) { const o = acp.escolhaDe(p.options, true, false); return o ? { outcome: { outcome: 'selected', optionId: o.optionId } } : { outcome: { outcome: 'cancelled' } }; }
				const c = cartao(p.toolCall), acao = acp.acaoDe(c.cru, rel);
				// Varios arquivos num pedido so: vale a resposta mais dura entre eles. Fora do projeto sempre pergunta.
				const alvos = ['ler', 'editar'].includes(acao.tipo) && acao.alvo ? c.cru.locations.map(l => rel(l.path)) : [acao.alvo];
				const v = alvos.map(alvo => path.isAbsolute(alvo) ? { d: d.modo() === 'agente' || acao.tipo === 'ler' ? 'perguntar' : 'nao', por: 'fica fora do projeto', sempre: true } : acp.decide({ ...acao, alvo }, d.politica(), d.modo())).sort((x, y) => 'nao perguntar sim'.indexOf(x.d) - 'nao perguntar sim'.indexOf(y.d))[0];
				const diz = (sim, sempre) => { const o = acp.escolhaDe(p.options, sim, sempre); return o ? { outcome: { outcome: 'selected', optionId: o.optionId } } : { outcome: { outcome: 'cancelled' } }; };
				const pinta = estado => { c.estado = estado; Object.assign(c.visto, { estado }); d.muda(c.visto); };
				if (v.d === 'sim') { return diz(true); }
				if (v.d === 'nao') { pinta('negado'); return diz(false); }
				Object.assign(c.visto, { por: v.por, porVoz: !v.por, lembrar: !v.sempre && !v.por && acao.tipo === 'comando', previa: c.dif, entrada: acao.tipo === 'mcp' && c.cru.rawInput ? JSON.stringify(c.cru.rawInput, null, 2).slice(0, 4000) : undefined }); pinta('esperando');
				const r = await d.aprova(c.visto, acao); delete c.visto.previa;
				if (sinal.aborted) { pinta('cancelado'); return { outcome: { outcome: 'cancelled' } }; }
				pinta(r.sim ? 'rodando' : 'negado'); return diz(!!r.sim);
			},
		};
		d.estado(`Abrindo ${d.conta.nome}`);
		const antes = d.soTexto || !host.raiz ? null : await maquina.retrato(raiz, () => host.listar('**/*', 4000)).catch(e => { this.log.warn(`retrato: ${e.message}`); return null; });
		const a = await this.pega(s.id, d.conta, raiz, h); let novo = false;
		try {
			const leva = d.soTexto || !a.e.pode.mcpCapabilities?.http ? [] : (d.ferramentas ?? []).filter(f => !f.mcp && LEVA.has(f.name));
			if (leva.length) {
				sala = await this.ponte.sala(s.id).catch(e => { this.log.warn(`ponte: ${e.message}`); return undefined; });
				if (sala) { const nomes = new Map(leva.map(f => [f.name, f])); sala.ferramentas = leva; sala.chama = async (nome, entrada) => { fecha(); const f = nomes.get(nome), c = { id: novoId('i'), tipo: 'ferramenta', nome, rotulo: f?.rotulo ?? nome, resumo: '', estado: 'rodando' }; d.item(c); return executa({ id: c.id, name: nome, input: entrada }, c, f, s, d); }; }
			}
			if (!a.sessao || a.sessao !== s.sessaoExterna) {
				ouvindo = false; // a retomada repete a conversa inteira, que a tela ja mostra
				const n = await a.e.sessao({ anterior: s.contaExterna === d.conta.id ? s.sessaoExterna : undefined, mcp: [...(d.mcp ?? []), ...(sala ? [this.ponte.comoServidor(sala)] : [])] });
				ouvindo = true; Object.assign(a, { sessao: n.sessionId, modos: n.modes, opcoes: n.configOptions });
				novo = !n.retomada;
				s.sessaoExterna = n.sessionId; s.contaExterna = d.conta.id;
				const l = this.contas.modelosDe(n); if (l.length && JSON.stringify(l) !== JSON.stringify(d.conta.modelos)) { d.conta.modelos = l; void this.contas.guarda(d.conta); }
			}
			partes = [...await d.contexto(novo), ...partes];
			const om = a.opcoes?.find(o => o.category === 'model'), quer = d.modelo || d.conta.padrao;
			if (quer && om && om.currentValue !== quer) { const r = await a.e.ajusta(a.sessao, om.id, quer); a.opcoes = r.configOptions ?? a.opcoes.map(o => o.id === om.id ? { ...o, currentValue: quer } : o); }
			// Planejar e perguntar usam o modo de leitura do programa, quando ele tem um.
			const l = a.modos?.availableModes ?? [], alvo = d.modo() === 'agente' ? modoQuePergunta(l, a.modos?.currentModeId) : l.find(m => LE.test(m.id))?.id;
			if (alvo && alvo !== a.modos.currentModeId) { await a.e.modo(a.sessao, alvo).then(() => { a.modos.currentModeId = alvo; }, e => { if (d.modo() === 'agente' && SOLTO.test(a.modos.currentModeId)) { throw new Error(`${d.conta.nome} não aceitou pedir licença antes de agir (${e.message}).`); } }); }
			d.estado('Pensando');
			const img = a.e.pode.promptCapabilities?.image, prompt = partes.map(b => b.type === 'text' ? { type: 'text', text: b.text } : b.type === 'image' ? img ? { type: 'image', data: b.source.data, mimeType: b.source.media_type } : { type: 'text', text: '[imagem não enviada: este programa não aceita imagens]' } : null).filter(Boolean);
			const r = await Promise.race([a.e.manda(a.sessao, prompt, sinal), new Promise((_o, nao) => sinal.addEventListener('abort', () => setTimeout(() => { a.e.para(); nao(new Error('parado')); }, 8000), { once: true }))]);
			fecha();
			if (r.stopReason === 'refusal') { d.item({ id: novoId('i'), tipo: 'aviso', texto: 'O modelo recusou este pedido.' }); }
			else if (/^max_/.test(r.stopReason)) { d.item({ id: novoId('i'), tipo: 'aviso', texto: 'O programa parou no limite dele. Mande "continue".' }); }
			return { fim: r.stopReason === 'cancelled' || sinal.aborted ? 'parado' : 'fim', texto: resposta, plano };
		} catch (e) { fecha(); if (sinal.aborted) { return { fim: 'parado', texto: resposta }; } if (e.codigo === acp.PRECISA_ENTRAR) { e.entrar = d.conta.id; e.message = `${d.conta.nome} pede que você entre de novo na conta.`; } throw e; }
		finally {
			ouvindo = false; if (sala) { sala.chama = undefined; }
			for (const c of cartoes.values()) { if (['rodando', 'esperando'].includes(c.visto.estado)) { c.visto.estado = sinal.aborted ? 'cancelado' : 'feito'; d.muda(c.visto); } }
			if (antes) { for (const m of await antes.mudou().catch(() => [])) { d.registra(m.caminho, m.antes, m.depois); } }
			this.solta(s.id, !!d.umaVez);
		}
	}
}
module.exports = { semAvisos, Externos, modoQuePergunta };
