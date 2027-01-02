/* A tela dos agentes. Nada aqui decide: tudo vira mensagem para a extensao. */
(function () {
	'use strict';
	const api = acquireVsCodeApi();
	const manda = (t, x) => api.postMessage({ t, ...x });
	const $ = (s, r = document) => r.querySelector(s);
	const I = {
		central: 'M2.500 2.500h4.500V7H2.500zM9 2.500h4.500V7H9zM2.500 9H7v4.500H2.500zM9 9h4.500v4.500H9z', skill: 'M3 2.500h8.500L13 4v9.500H3zM5.500 6h5M5.500 8.500h5M5.500 11h3', copia: 'M5.500 5.500h8v8h-8zM10.500 5.500v-3h-8v8h3',
		mais: 'M8 3v10M3 8h10', enviar: 'M8 13V3M4 7l4-4 4 4', para: 'M4.5 4.500h7v7h-7z', relogio: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 5v3.300l2 1.200', seta: 'M4 6l4 4 4-4', lado: 'M6 4l4 4-4 4', certo: 'M3 8.500l3.200 3L13 4.500', x: 'M4 4l8 8M12 4l-8 8',
		arquivo: 'M4 2h5l3 3v9H4zM9 2v3h3', ler: 'M2 3.500h5c.6 0 1 .4 1 1V13c0-.6-.4-1-1-1H2zM14 3.500H9c-.6 0-1 .4-1 1V13c0-.6.4-1 1-1h5z', busca: 'M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM10.700 10.700L14 14', lapis: 'M3 13l.7-2.800L11 3l2 2-7.200 7.300z', term: 'M2 3h12v10H2zM4.500 6l2 2-2 2M8.500 10H11', rede: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM2 8h12M8 2c2 2 2 10 0 12M8 2C6 4 6 12 8 14', equipe: 'M8 2v4M8 6L4 10M8 6l4 4M8 6v4M2.500 10h3v3h-3zM6.500 10h3v3h-3zM10.500 10h3v3h-3z', clipe: 'M11 5.500L6.500 10a1.500 1.500 0 0 1-2-2l5-5a2.500 2.500 0 0 1 3.500 3.500l-5.500 5.500', plug: 'M5 2v3M11 2v3M3.500 5h9v2.500a4.500 4.500 0 0 1-9 0zM8 12v2', volta: 'M5 4L2 7l3 3M2 7h8a4 4 0 0 1 0 8', lista: 'M6 4h8M6 8h8M6 12h8M2 4l.8.8L4.300 3.200M2 8l.8.8 1.500-1.600M2 12l.8.8 1.500-1.600', chave: 'M10 9a3.500 3.500 0 1 0-3.300-2.300L2 11.300V14h2.700v-1.700h1.700V10.600H8L8.700 9.300M11 5h.01', lixo: 'M3 4h10M6 4V2.500h4V4M4.500 4l.5 9.500h6l.5-9.500', repete: 'M13 3v4H9M12.700 7A5 5 0 1 0 13 9.500', cerebro: 'M8 2a4 4 0 0 0-2 7.500V12h4V9.500A4 4 0 0 0 8 2zM6.500 14h3', mic: 'M8 2a2 2 0 0 1 2 2v4a2 2 0 0 1-4 0V4a2 2 0 0 1 2-2zM4 7.500V8a4 4 0 0 0 8 0v-.5M8 12v2', voz: 'M2.500 7v2M5.250 5v6M8 2.500v11M10.750 5v6M13.500 7v2', raio: 'M9 2L4 9h3.500L7 14l5-7H8.500z', tela: 'M2 3h12v8H2zM6 14h4M8 11v3', escudo: 'M8 2l5 2v4c0 3-2 5-5 6-3-1-5-3-5-6V4z', alvo: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 10.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
	};
	const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 16 16" aria-hidden="true"><path d="${I[n]}"/></svg>`;
	const icDe = { read_file: 'ler', list_files: 'arquivo', search: 'busca', edit_file: 'lapis', write_file: 'lapis', delete_file: 'lixo', run_command: 'term', fetch_url: 'rede', delegate: 'equipe', update_plan: 'lista', diagnostics: 'certo', git_diff: 'ler', ask_user: 'mais', use_skill: 'skill', remember: 'cerebro', aft: 'term', multi_edit: 'lapis', rename_symbol: 'lapis', symbols: 'busca', read_terminal: 'term', processes: 'term', browser: 'rede', computer: 'tela', activity: 'relogio', automation: 'raio' };
	const mil = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' mi' : n >= 1000 ? Math.round(n / 1000) + ' mil' : String(n || 0);
	const quando = t => { const d = (Date.now() - t) / 6e4; return d < 1 ? 'agora' : d < 60 ? `${Math.floor(d)} min` : d < 1440 ? `${Math.floor(d / 60)} h` : new Date(t).toLocaleDateString('pt-BR'); };

	let E = null, itens = [], anexos = [], lista = null, fim = true;
	const nos = new Map(), abertos = new Set();

	$('#app').innerHTML = `
<header><button id="eu" class="bt" hidden></button><button id="hist" class="titulo" aria-haspopup="true" title="Conversas"><span></span>${ic('seta')}</button>
<button id="cen" class="bt" title="Central: contas, modelos, skills, MCP e GitHub" aria-label="Abrir a Central">${ic('central')}</button><button id="nova" class="bt" title="Nova conversa" aria-label="Nova conversa">${ic('mais')}</button></header>
<div id="faixa"></div>
<main id="msgs" tabindex="-1" aria-live="polite"></main>
<button id="desce" title="Ir para o fim" aria-label="Ir para o fim">${ic('seta')}</button>
<div id="plano"></div><div id="muda"></div>
<form id="caixa"><div id="anx"></div><textarea id="txt" rows="1" aria-label="Mensagem para o agente"></textarea>
<div id="voz" hidden></div>
<div class="pe"><button type="button" id="bAgente" class="sel" title="Agente"></button><button type="button" id="bModo" class="sel" title="Modo"></button><button type="button" id="bModelo" class="sel cresce" title="Modelo"></button>
<button type="button" id="bEsf" class="sel" title="Esforço do modelo"></button><button type="button" id="bArq" class="bt" title="Anexar arquivo do projeto" aria-label="Anexar arquivo do projeto">${ic('clipe')}</button><button type="button" id="bMic" class="bt" title="Ditar" aria-label="Ditar">${ic('mic')}</button><button type="button" id="bVoz" class="bt" title="Conversar por voz com o Jarvis" aria-label="Conversar por voz com o Jarvis">${ic('voz')}</button>
<button id="env" class="env" title="Enviar" aria-label="Enviar">${ic('enviar')}</button></div></form><div id="uso"></div><div id="menu" role="menu"></div>`;
	const msgs = $('#msgs'), txt = $('#txt'), menu = $('#menu');

	/* ---------- menus ---------- */
	let dono = null;
	function abreMenu(perto, opcoes, acima) {
		// O segundo clique no mesmo botao fecha.
		if (dono === perto) { fechaMenu(); return; } fechaMenu(); dono = perto; perto.setAttribute('aria-expanded', 'true');
		menu.innerHTML = (opcoes.length > 9 ? '<input id="filtro" type="search" placeholder="Procurar" aria-label="Procurar no menu">' : '') + opcoes.map((o, i) => o.html ? o.html : o.risco ? '<hr>' : `<div class="op ${o.marcado ? 'on' : ''}" role="menuitem" title="${esc(o.sub ?? '')}" tabindex="-1" data-i="${i}"><span class="ot">${o.cor ? `<i class="cor" data-cor="${esc(o.cor)}"></i>` : ''}${esc(o.texto)}${o.lado ? `<em>${esc(o.lado)}</em>` : ''}</span>${o.sub ? `<small>${esc(o.sub)}</small>` : ''}${o.apaga ? `<button class="bt ap" data-ap="${i}" title="Apagar conversa" aria-label="Apagar conversa">${ic('lixo')}</button>` : ''}</div>`).join('');
		pinta(menu);
		menu.className = 'on';
		const r = perto.getBoundingClientRect(), w = Math.min(300, innerWidth - 16);
		menu.style.width = w + 'px';
		menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
		menu.style.top = acima ? 'auto' : r.bottom + 4 + 'px'; menu.style.bottom = acima ? innerHeight - r.top + 4 + 'px' : 'auto';
		menu.style.maxHeight = Math.min(340, innerHeight * .6, (acima ? r.top : innerHeight - r.bottom) - 16) + 'px';
		const filtro = $('#filtro'); if (filtro) { filtro.oninput = () => { const q = semAcento(filtro.value); menu.querySelectorAll('.op').forEach(x => { x.hidden = !semAcento(x.textContent).includes(q); }); }; }
		menu.onclick = e => {
			const a = e.target.closest('[data-ap]'); if (a) { e.stopPropagation(); opcoes[a.dataset.ap].apaga(); fechaMenu(); return; }
			const o = e.target.closest('.op'); if (o) { fechaMenu(); opcoes[o.dataset.i].faz(); }
		};
		menu.onkeydown = e => {
			const l = [...menu.querySelectorAll('.op:not([hidden])')], n = l.indexOf(document.activeElement);
			if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); l[n < 0 ? (e.key === 'ArrowDown' ? 0 : l.length - 1) : (n + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length]?.focus(); }
			else if (e.key === 'Enter') { e.preventDefault(); (n < 0 ? l[0] : l[n])?.click(); } else if (e.key === 'Escape') { e.stopPropagation(); const d = dono; fechaMenu(); d?.focus(); }
		};
		menu.querySelector('.op.on')?.scrollIntoView({ block: 'nearest' }); setTimeout(() => (filtro ?? menu.querySelector('.op.on') ?? menu.querySelector('.op'))?.focus());
	}
	const fechaMenu = () => { menu.className = ''; dono?.removeAttribute('aria-expanded'); dono = null; }, semAcento = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
	addEventListener('blur', fechaMenu); addEventListener('resize', fechaMenu);
	addEventListener('mousedown', e => { if (!menu.contains(e.target) && !dono?.contains(e.target)) { fechaMenu(); } if (!e.target.closest('#lista')) { fechaLista(); } });
	/** A politica de seguranca da pagina nao aceita style="" no HTML: a cor entra por aqui. */
	const pinta = r => r.querySelectorAll('[data-cor]').forEach(x => { x.style.setProperty('--c', x.dataset.cor); });

	/* ---------- mensagens ---------- */
	const estados = { escrevendo: 'escrevendo', rodando: 'rodando', esperando: 'espera você', feito: '', erro: 'falhou', negado: 'recusado', cancelado: 'parado', fila: 'na fila' };
	function nota(n) {
		if (!n) { return ''; }
		if (n.caminho) { return `<span class="n">${n.novo ? 'novo ' : n.apagado ? 'apagado ' : ''}<b class="mais">+${n.mais}</b> <b class="menos">-${n.menos}</b></span>`; }
		return n.codigo ? `<span class="n">código ${esc(String(n.codigo))}</span>` : '';
	}
	function ferramenta(i) {
		const roda = i.estado === 'rodando' || i.estado === 'escrevendo';
		const tem = i.saida && i.nome !== 'update_plan';
		const aberto = abertos.has(i.id) || (i.nome === 'run_command' && roda);
		let h = `<div class="fer ${i.estado ?? ''}"><div class="fl" ${tem ? `data-abre="${i.id}" tabindex="0" role="button" aria-expanded="${aberto}"` : ''}>${roda ? '<span class="gira"></span>' : ic(i.estado === 'erro' || i.estado === 'negado' ? 'x' : icDe[i.nome] ?? 'plug')}<b>${esc(i.rotulo ?? i.nome)}</b><span class="re" title="${esc(i.resumo ?? '')}">${i.caminho ? `<a href="#" data-arq="${esc(i.caminho)}" data-linha="${i.nota?.linha ?? ''}">${esc(i.resumo)}</a>` : esc(i.resumo ?? '')}</span>${nota(i.nota)}${estados[i.estado] ? `<span class="es">${estados[i.estado]}</span>` : ''}${tem ? ic('lado', 'vira') : ''}</div>`;
		if (i.motivo && i.estado !== 'feito') { h += `<p class="mot">${esc(i.motivo)}</p>`; }
		if (i.alerta) { h += `<p class="cuid">O texto lido tenta dar ordens ao agente. Ele foi avisado para não obedecer: "${esc(i.alerta)}"</p>`; }
		if (i.imagem) { h += `<img class="foto" src="${esc(i.imagem)}" alt="Imagem de ${esc(i.rotulo)}">`; }
		if (tem && aberto) { h += `<pre class="sai">${esc(i.saida)}</pre>`; }
		if (i.equipe) {
			h += `<div class="eq">${i.equipe.map((s, n) => { const k = `${i.id}-${n}`; const u = s.itens.at(-1); const esp = s.itens.filter(x => x.estado === 'esperando');
				return `<div class="ag ${s.estado}"><div class="fl" data-abre="${k}" tabindex="0" role="button">${s.estado === 'rodando' ? '<span class="gira"></span>' : `<i class="cor" data-cor="${esc(s.cor)}"></i>`}<b>${esc(s.nome)}</b><span class="re">${esc(s.tarefa.split('\n')[0])}</span><span class="es">${s.estado === 'feito' ? ic('certo') : estados[s.estado] ?? ''}</span>${ic('lado', 'vira')}</div>${esp.map(ferramenta).join('')}${abertos.has(k) ? `<div class="den"><p class="mot">${esc(s.tarefa)}</p>${s.erro ? `<p class="erro">${esc(s.erro)}</p>` : ''}${s.itens.filter(x => !esp.includes(x)).map(corpo).join('')}</div>` : s.estado === 'rodando' && u ? `<p class="ult">${esc((u.rotulo ? `${u.rotulo} ${u.resumo ?? ''}` : u.texto ?? '').slice(-90))}</p>` : ''}</div>`; }).join('')}</div>`;
		}
		if (i.pergunta) { h += `<div class="ped"><div class="perg">${md(i.pergunta.texto)}</div>${i.pergunta.resposta ? `<p class="resp">${esc(i.pergunta.resposta)}</p>` : i.estado === 'esperando' ? `<div class="ops">${i.pergunta.opcoes.map(o => `<button class="b2" data-resp="${esc(o)}" data-id="${i.id}">${esc(o)}</button>`).join('')}</div><div class="lin"><input data-livre="${i.id}" placeholder="Ou escreva a resposta"><button class="b1" data-envia="${i.id}">Responder</button></div>` : ''}</div>`; }
		else if (i.estado === 'esperando') {
			h += `<div class="ped">${i.por ? `<p class="cuid">Atenção: ${esc(i.por)}.</p>` : ''}${i.nome === 'run_command' ? `<pre class="cmd">${esc(i.resumo)}</pre>` : ''}${i.entrada ? `<pre class="sai">${esc(i.entrada)}</pre>` : ''}${i.previa ? `<pre class="dif">${i.previa.antes ? i.previa.antes.split('\n').slice(0, 60).map(l => `<span class="menos">- ${esc(l)}</span>`).join('') : ''}${i.previa.depois ? i.previa.depois.split('\n').slice(0, 120).map(l => `<span class="mais">+ ${esc(l)}</span>`).join('') : ''}</pre>` : ''}<div class="ops"><button class="b1" data-sim="${i.id}">Permitir</button>${i.lembrar ? `<button class="b2" data-sempre="${i.id}" data-valor="${esc(i.nome === 'run_command' ? prefixo(i.resumo) : 'sim')}" title="Guarda nas suas configurações">${i.nome === 'run_command' ? `Sempre permitir <code>${esc(prefixo(i.resumo))}</code>` : 'Sempre permitir'}</button>` : ''}<button class="b2" data-nao="${i.id}">Recusar</button></div></div>`;
		}
		return h + '</div>';
	}
	/** "npm run test -- x" vira "npm run test"; "git log -3" vira "git log". */
	function prefixo(c) { const p = c.trim().split(/\s+/); const n = /^(npm|pnpm|yarn|bun)$/.test(p[0]) && p[1] === 'run' ? 3 : /^(npx|node|python3?|uv|deno|ruby|php|sh|bash|zsh)$/.test(p[0]) ? p.length : p[1] && /^[a-z][\w:-]*$/i.test(p[1]) ? 2 : 1; return p.slice(0, n).join(' '); }
	function corpo(i) {
		switch (i.tipo) {
			case 'usuario': return `<div class="usu ${i.naFila ? 'fila' : ''}"><button class="bt vol" data-volta="${i.id}" title="Voltar a este ponto e desfazer o que veio depois" aria-label="Voltar a este ponto">${ic('volta')}</button><div>${esc(i.texto).replace(/(^|\s)(@[^\s@]+)/g, '$1<b>$2</b>').replace(/\n/g, '<br>')}</div>${i.anexos?.length ? `<p class="axs">${i.anexos.map(a => `<span>${esc(a)}</span>`).join('')}</p>` : ''}${i.naFila ? '<p class="es">na fila: entra no próximo passo</p>' : ''}</div>`;
			case 'texto': return `<div class="tex">${md(i.texto)}</div>`;
			case 'pensando': return `<div class="pen"><div class="fl" data-abre="${i.id}" tabindex="0" role="button" aria-expanded="${abertos.has(i.id)}">${i.fechado || !fazendo() ? ic('cerebro') : '<span class="gira"></span>'}<span>${i.fechado || !fazendo() ? 'Raciocínio' : 'Pensando'}</span>${i.texto ? ic('lado', 'vira') : ''}</div>${abertos.has(i.id) && i.texto ? `<div class="den">${md(i.texto)}</div>` : ''}</div>`;
			case 'ferramenta': return ferramenta(i);
			case 'erro': return `<div class="avi erro"><p>${esc(i.texto)}</p>${i.entrar ? '<button class="b1" data-cmd="batuta.contas">Entrar de novo</button> ' : ''}${i.repetir ? `<button class="b2" data-repete="1">${ic('repete')}Tentar de novo</button>` : ''}</div>`;
			case 'semchave': return `<div class="avi"><p>${esc(i.texto)}</p><button class="b1" data-cmd="batuta.contas">Conectar uma IA</button></div>`;
			case 'resumo': return `<div class="avi res"><div class="fl" data-abre="${i.id}" tabindex="0" role="button">${ic('lista')}<span>Conversa resumida para caber no modelo</span>${ic('lado', 'vira')}</div>${abertos.has(i.id) ? `<div class="den">${md(i.texto)}</div>` : ''}</div>`;
			default: return `<div class="avi"><p>${esc(i.texto ?? '')}</p></div>`;
		}
	}
	const fazendo = () => E?.conversa?.trabalhando;
	function poe(i) {
		let n = nos.get(i.id);
		if (!n) { n = document.createElement('div'); n.className = 'it t-' + i.tipo; nos.set(i.id, n); msgs.appendChild(n); }
		const foco = n.contains(document.activeElement) && document.activeElement.dataset.livre ? document.activeElement.value : null;
		n.innerHTML = corpo(i); pinta(n);
		if (foco !== null) { const c = n.querySelector('[data-livre]'); if (c) { c.value = foco; c.focus(); } }
		const p = n.querySelector('.fer.rodando .sai'); if (p) { p.scrollTop = p.scrollHeight; }
	}
	function tudo() {
		nos.clear(); msgs.innerHTML = '';
		if (!itens.length) { vazio(); } else { itens.forEach(poe); }
		fim = true; rola();
	}
	const SUG = [['Entender o projeto', 'Explique como este projeto está organizado e por onde começar.', 'ler'], ['Consertar um defeito', 'Procure defeitos reais neste projeto, comece pelo mais grave, conserte e prove com um teste.', 'busca'], ['Dividir entre agentes', 'Peça ao Explorador e ao Revisor, ao mesmo tempo, um retrato do código e dos riscos. Depois junte tudo em um plano.', 'equipe'], ['Testar no navegador', 'Ligue o servidor deste projeto, abra no navegador, confira a tela em 1440 e em 375 pixels e diga o que está errado.', 'rede'], ['Procurar falhas de segurança', 'Peça ao Guardião uma revisão de segurança deste projeto e traga só o que ele confirmou no código.', 'escudo']];
	function vazio() {
		const ult = E ? E.conversas.filter(c => !c.vazia && c.id !== E.atual).slice(0, 3) : [], n = E?.mcp.filter(m => m.estado === 'ligado').length;
		msgs.innerHTML = `<div class="vaz"><svg class="logo" viewBox="0 0 256 256" aria-hidden="true"><path fill-rule="evenodd" d="M58 22a11 11 0 0 1 21.500-4.200L104.300 95A76 76 0 1 1 64 162ZM140 126a14 14 0 0 0-14 14v44a14 14 0 0 0 28 0v-44a14 14 0 0 0-14-14Z"/><rect x="126" y="126" width="28" height="72" rx="14"/></svg>
<h2>O que vamos fazer?</h2><p>${E?.pasta ? `Os agentes trabalham em <b>${esc(E.pasta)}</b>.` : 'Abra uma pasta para os agentes lerem e mudarem arquivos.'} <b>@</b> cita um arquivo, o terminal ou o Git. <b>/</b> abre os comandos.</p>
${E && !E.temChave ? `<div class="ops"><button class="b1" data-cmd="batuta.contas">${ic('chave')}Conectar uma IA</button><button class="b2" data-cmd="batuta.modelos">Ver modelos</button></div>` : ''}<div class="sug">${(E?.pasta ? SUG.slice(0, E.podeCopiar ? 5 : 3) : []).map(([a, b, c]) => `<button data-sug="${esc(b)}">${ic(c)}<span>${esc(a)}</span></button>`).join('')}</div>
${ult.length ? `<h3>Continuar</h3><div class="sug">${ult.map(c => `<button data-troca="${c.id}">${ic('relogio')}<span>${esc(c.titulo)}</span><em>${quando(c.quando)}</em></button>`).join('')}</div>` : ''}
${E ? `<h3>Mais</h3><div class="sug">${[['batuta.integracoes', 'plug', 'Integrações', n ? `${n} ${n > 1 ? 'ligadas' : 'ligada'}` : ''], ...(E.podeCopiar ? [['batuta.automacoes', 'raio', 'Automações', '']] : []), ['batuta.paleta', 'busca', 'Todas as ações', '']].map(([c, i, t, l]) => `<button data-cmd="${c}">${ic(i)}<span>${t}</span><em>${l}</em></button>`).join('')}</div>` : ''}</div>`;
	}
	const rola = () => { if (fim) { msgs.scrollTop = msgs.scrollHeight; } };
	msgs.addEventListener('scroll', () => { fim = msgs.scrollHeight - msgs.scrollTop - msgs.clientHeight < 60; $('#desce').className = fim ? '' : 'on'; });
	$('#desce').onclick = () => { fim = true; rola(); }; new ResizeObserver(rola).observe(msgs);

	/* ---------- estado ---------- */
	const ag = () => E.agentes.find(a => a.nome === E.conversa?.agente) ?? E.agentes[0];
	const esf = { padrao: 'Padrão', low: 'Baixo', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo' };
	function topo() {
		const c = E.conversa; if (!c) { return; }
		$('#hist span').textContent = c.titulo;
		$('#hist').classList.toggle('chama', E.conversas.some(x => x.id !== c.id && x.espera));
		const a = ag();
		$('#bAgente').innerHTML = `<i class="cor" data-cor="${esc(a.cor)}"></i><span>${esc(a.nome)}</span>`; pinta($('#bAgente')); $('#bAgente').disabled = c.trabalhando;
		$('#bModo').title = `Modo: ${E.modos[c.modo] ?? c.modo}`; $('#bModo').innerHTML = `${ic({ planejar: 'lista', perguntar: 'ler' }[c.modo] ?? 'raio')}<span>${esc(E.modos[c.modo] ?? c.modo)}</span>`;
		$('#bModelo').innerHTML = `<span>${E.modelo ? esc(E.modeloNome) : 'Escolher modelo'}</span>`; $('#bModelo').title = E.modelo || 'Escolher modelo';
		$('#bEsf').innerHTML = `<span>${esf[E.esforco] ?? 'Padrão'}</span>`; $('#bEsf').hidden = E.externo || !/claude/.test(E.modelo); $('#bMic').hidden = $('#bVoz').hidden = !E.podeCopiar;
		const eu = $('#eu'); eu.hidden = !E.eu; if (E.eu && eu.dataset.l !== E.eu.login) { eu.dataset.l = E.eu.login; eu.title = `GitHub: ${E.eu.login}`; eu.setAttribute('aria-label', eu.title); eu.innerHTML = E.eu.foto ? `<img src="${esc(E.eu.foto)}" alt="">` : esc(E.eu.login[0].toUpperCase()); }
		const tem = txt.value.trim() || anexos.length;
		$('#env').innerHTML = ic(c.trabalhando && !tem ? 'para' : 'enviar'); $('#env').title = c.trabalhando && !tem ? 'Parar (Esc)' : c.trabalhando ? 'Mandar para a fila' : 'Enviar (Enter)'; $('#env').setAttribute('aria-label', $('#env').title); $('#env').classList.toggle('pare', !!c.trabalhando && !tem);
		txt.placeholder = c.trabalhando ? 'Escreva: entra no próximo passo' : c.modo === 'agente' ? 'Peça uma mudança. @ cita um arquivo, / abre comandos' : c.modo === 'planejar' ? 'Peça um plano. Nada será mudado' : 'Pergunte sobre o código. Nada será mudado';
		const f = [];
		if (!E.confia) { f.push(`<p>Pasta no modo restrito: sem comandos, sem MCP e sem os agentes do projeto. <a href="#" data-confia="1">Confiar na pasta</a></p>`); }
		if (E.erroAgentes) { f.push(`<p class="erro">${esc(E.erroAgentes)}</p>`); }
		if (c.copia?.fica) { f.push(`<p>Trabalha no ramo <b>${esc(c.copia.ramo)}</b>, em pasta própria. <a href="#" data-cmd="batuta.abrirCopia">Abrir a pasta</a></p>`); } else if (c.copia) { f.push(`<p>Trabalha numa cópia separada. <a href="#" data-cmd="batuta.trazer">Trazer para o projeto</a> <a href="#" data-cmd="batuta.abrirCopia">Abrir a cópia</a></p>`); }
		if (c.meta) { f.push(`<p>${ic('alvo')} Só termina quando <code>${esc(c.meta)}</code> passar. <a href="#" data-meta="1">Tirar</a></p>`); }
		if (E.mcpEspera) { f.push(`<p>O projeto tem servidores MCP desligados. <a href="#" data-cmd="batuta.mcp">Ver e ligar</a></p>`); }
		for (const m of E.mcp.filter(x => x.estado === 'erro')) { f.push(`<p class="erro">MCP ${esc(m.nome)}: ${esc(m.erro.slice(0, 160))}</p>`); }
		$('#faixa').innerHTML = f.join('');
		plano(c.plano); mudancas(c.mudancas); uso(c.uso);
	}
	const APR = { perguntar: ['Pergunta tudo', 'Pergunta antes de editar e de rodar comandos'], editar: ['Edita sozinho', 'Edita arquivos e pergunta antes de rodar comandos'], tudo: ['Edita e roda sozinho', 'O que é perigoso continua pedindo a sua aprovação'] };
	function uso(u) {
		const c = E.conversa, p = Math.min(100, Math.round((u.contexto || 0) / (u.tamanho || E.limite || 150000) * 100));
		$('#uso').innerHTML = `${c.trabalhando ? `<span class="ps"><span class="gira"></span>${esc(c.passo || 'Trabalhando')}</span>` : `<button id="bApr" class="ps" title="O que os agentes fazem sem perguntar" aria-haspopup="true">${ic('escudo')}<span>${esc(APR[E.aprovacao]?.[0] ?? '')}</span></button>`}${u.entrada || u.contexto ? `<span title="Tokens que entraram e saíram nesta conversa, e quanto da memória do modelo ela ocupa">${u.entrada ? `${mil(u.entrada)} / ${mil(u.saida)} · ` : ''}${p}%</span>` : ''}`;
	}
	function plano(p) {
		if (!p?.length) { $('#plano').innerHTML = ''; return; }
		const f = p.filter(x => x.status === 'done').length, a = abertos.has('plano');
		$('#plano').innerHTML = `<div class="fl" data-abre="plano" tabindex="0" role="button" aria-expanded="${a}">${ic('lista')}<b>Plano</b><span class="re">${esc((p.find(x => x.status === 'doing') ?? {}).text ?? '')}</span><span class="n">${f} de ${p.length}</span>${ic('lado', 'vira')}</div>${a ? `<ul>${p.map(x => `<li class="${x.status}">${x.status === 'done' ? ic('certo') : x.status === 'doing' ? '<span class="gira"></span>' : '<i></i>'}<span>${esc(x.text)}</span></li>`).join('')}</ul>` : ''}`;
	}
	function mudancas(l) {
		E.conversa.mudancas = l;
		if (!l?.length) { $('#muda').innerHTML = ''; return; }
		const a = abertos.has('muda'), t = E.conversa.trabalhando ? 'disabled' : '';
		$('#muda').innerHTML = `<div class="fl"><span class="cl" data-abre="muda" tabindex="0" role="button" aria-expanded="${a}">${ic('lado', 'vira')}<b>${l.length} ${l.length > 1 ? 'arquivos' : 'arquivo'}</b><span class="n"><b class="mais">+${l.reduce((s, x) => s + x.mais, 0)}</b> <b class="menos">-${l.reduce((s, x) => s + x.menos, 0)}</b></span></span><button class="b2" data-desfaz="" ${t}>Desfazer</button><button class="b1" data-aceita="" ${t}>Manter</button></div>${a ? `<ul>${l.map(x => `<li><a href="#" data-ver="${esc(x.caminho)}" title="Ver a diferença">${esc(x.caminho)}</a><span class="n">${x.novo ? 'novo ' : x.apagado ? 'apagado ' : ''}<b class="mais">+${x.mais}</b> <b class="menos">-${x.menos}</b></span><button class="bt" data-desfaz="${esc(x.caminho)}" title="Desfazer" aria-label="Desfazer ${esc(x.caminho)}" ${t}>${ic('volta')}</button><button class="bt" data-aceita="${esc(x.caminho)}" title="Manter" aria-label="Manter ${esc(x.caminho)}" ${t}>${ic('certo')}</button></li>`).join('')}</ul>` : ''}`;
	}

	/* ---------- caixa de escrever ---------- */
	const cresce = () => { txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight, innerHeight * .4) + 'px'; };
	function verAnexos() {
		$('#anx').innerHTML = anexos.map((a, i) => `<span class="ax">${a.tipo === 'imagem' ? `<img src="data:${esc(a.formato)};base64,${esc(a.dados)}" alt="">` : ic('arquivo')}<span title="${esc(a.nome)}">${esc(a.nome.split('/').pop())}</span><button type="button" data-tira="${i}" title="Tirar" aria-label="Tirar ${esc(a.nome)}">${ic('x')}</button></span>`).join('');
		if (E) { topo(); }
	}
	function envia() {
		const t = txt.value.trim();
		if (!t && !anexos.length) { if (fazendo()) { manda('para'); } return; }
		const so = { '/nova': ['nova'], '/compactar': ['comando', { nome: 'batuta.compactar' }], '/comparar': ['comando', { nome: 'batuta.comparar' }], '/separar': ['separa'], '/trazer': ['traz'], '/exportar': ['comando', { nome: 'batuta.exportar' }], '/modelo': ['comando', { nome: 'batuta.modelo' }], '/central': ['comando', { nome: 'batuta.central' }], '/automacoes': ['comando', { nome: 'batuta.automacoes' }], '/voz': ['voz'] }[t];
		if (so) { txt.value = ''; cresce(); guarda(); fechaLista(); manda(...so); return; }
		manda('manda', { texto: t, anexos, c: E.conversa.id });
		txt.value = ''; anexos = []; verAnexos(); cresce(); fechaLista(); fim = true; guarda();
	}
	$('#caixa').onsubmit = e => { e.preventDefault(); envia(); };
	const guarda = () => api.setState({ texto: txt.value });
	txt.value = api.getState()?.texto ?? '';
	txt.oninput = () => { cresce(); procura(); if (E) { topo(); } guarda(); };
	txt.onkeydown = e => {
		if (lista) {
			if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); lista.n = (lista.n + (e.key === 'ArrowDown' ? 1 : -1) + lista.l.length) % lista.l.length; verLista(); return; }
			if ((e.key === 'Enter' || e.key === 'Tab') && lista.l.length) { e.preventDefault(); escolheItem(lista.n); return; }
			if (e.key === 'Escape') { e.stopPropagation(); fechaLista(); return; }
		}
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); envia(); }
		else if (e.key === 'Escape' && fazendo()) { manda('para'); }
	};
	const COMANDOS = [['/nova', 'Começar outra conversa'], ['/compactar', 'Resumir a conversa para liberar espaço'], ['/meta', 'Só terminar quando um comando passar: /meta npm test'], ['/automacoes', 'Trabalho que roda sozinho'], ['/voz', 'Conversar por voz com o Jarvis'], ['/revisar', 'Revisar as mudanças do Git'], ['/testes', 'Escrever testes para o arquivo aberto'], ['/explicar', 'Explicar o arquivo aberto'], ['/documentar', 'Documentar o arquivo aberto'], ['/comparar', 'A mesma tarefa em vários modelos'], ['/separar', 'Trabalhar numa cópia separada do projeto'], ['/trazer', 'Trazer a cópia para o projeto'], ['/exportar', 'Abrir a conversa em Markdown'], ['/modelo', 'Trocar o modelo'], ['/central', 'Contas, modelos, skills, MCP e GitHub']];
	const TEXTOS = { '/revisar': 'Revise as mudanças ainda não commitadas no Git. Procure defeitos reais e diga como provar cada um. Não edite nada.', '/testes': 'Escreva testes para o arquivo que está aberto no editor, com a ferramenta de testes que o projeto já usa, e rode.', '/explicar': 'Explique o arquivo que está aberto no editor: o que faz, quem usa e o que merece cuidado.', '/documentar': 'Documente o arquivo que está aberto no editor, no estilo do projeto, sem mudar o comportamento.' };
	function procura() {
		const antes = txt.value.slice(0, txt.selectionStart);
		const a = /(?:^|\s)@([^\s@]*)$/.exec(antes), b = /^\/([\w:.-]*)$/.exec(antes);
		if (a) { lista = { tipo: '@', ini: antes.length - a[1].length - 1, q: a[1], l: [], n: 0 }; manda('procura', { texto: a[1] }); }
		else if (b) { lista = { tipo: '/', ini: 0, l: [...COMANDOS, ...(E?.atalhos ?? []).filter(x => !COMANDOS.some(c => c[0] === x[0]))].filter(c => c[0].startsWith(antes)), n: 0 }; verLista(); }
		else { fechaLista(); }
	}
	function verLista() {
		if (!lista?.l.length) { fechaLista(true); return; }
		let n = $('#lista'); if (!n) { n = document.createElement('div'); n.id = 'lista'; $('#caixa').appendChild(n); }
		n.innerHTML = lista.l.map((x, i) => `<div class="op ${i === lista.n ? 'on' : ''}" data-n="${i}">${x.nome ? `<span class="ot">@${esc(x.nome)}<em>${esc(x.sub)}</em></span>` : lista.tipo === '@' && x.endsWith('/') ? `<span class="ot">${esc(x)}<em>pasta</em></span>` : lista.tipo === '@' ? `<span class="ot">${esc(x.split('/').pop())}<em>${esc(x.split('/').slice(0, -1).join('/'))}</em></span>` : `<span class="ot">${esc(x[0])}<em>${esc(x[1])}</em></span>`}</div>`).join('');
		n.onmousedown = e => { const o = e.target.closest('.op'); if (o) { e.preventDefault(); escolheItem(+o.dataset.n); } };
	}
	function escolheItem(i) {
		const x = lista.l[i], fimSel = txt.selectionStart;
		const novo = lista.tipo === '@' ? `@${x.nome ?? x} ` : TEXTOS[x[0]] ?? (COMANDOS.some(c => c[0] === x[0]) && x[0] !== '/meta' ? x[0] : x[0] + ' ');
		txt.value = txt.value.slice(0, lista.ini) + novo + txt.value.slice(fimSel);
		txt.selectionStart = txt.selectionEnd = lista.ini + novo.length; fechaLista(); cresce(); topo(); txt.focus(); guarda();
		if (lista === null && COMANDOS.some(c => c[0] === x[0]) && !TEXTOS[x[0]] && x[0] !== '/meta') { envia(); }
	}
	function fechaLista(so) { $('#lista')?.remove(); if (!so) { lista = null; } }
	txt.onpaste = e => { for (const f of e.clipboardData.files) { if (/^image\/(png|jpeg|gif|webp)$/.test(f.type)) { e.preventDefault(); imagem(f); } } };
	function imagem(f) {
		if (f.size > 5e6) { manda('copia', { texto: '' }); return; }
		const r = new FileReader(); r.onload = () => { anexos.push({ tipo: 'imagem', nome: f.name || 'imagem', formato: f.type, dados: String(r.result).split(',')[1] }); verAnexos(); }; r.readAsDataURL(f);
	}
	addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('solta'); });
	addEventListener('dragleave', e => { if (!e.relatedTarget) { document.body.classList.remove('solta'); } });
	addEventListener('drop', e => {
		e.preventDefault(); document.body.classList.remove('solta');
		const u = (e.dataTransfer.getData('application/vnd.code.uri-list') || e.dataTransfer.getData('text/uri-list')).split(/\r?\n/).filter(x => x && x[0] !== '#');
		if (u.length) { manda('solta', { uris: u }); }
		for (const f of e.dataTransfer.files) { if (/^image\/(png|jpeg|gif|webp)$/.test(f.type)) { imagem(f); } }
	});

	/* ---------- voz ---------- */
	const DIZ = { ouvindo: 'Ouvindo', transcrevendo: 'Escrevendo o que você disse', pensando: 'Pensando', falando: 'Falando' };
	function voz(m) {
		const v = $('#voz'); v.hidden = !m.estado; v.className = m.estado; $('#bMic').classList.toggle('on', m.estado === 'ouvindo' && !m.ligado); $('#bVoz').classList.toggle('on', !!m.ligado);
		$('#bMic').title = m.estado === 'ouvindo' ? 'Terminar de falar' : 'Ditar'; v.innerHTML = m.estado ? `<i class="orbe"><b></b><b></b><b></b></i><div><strong>${m.ligado ? esc(m.nome) + ': ' : ''}${DIZ[m.estado] ?? ''}</strong>${m.texto ? `<small>${esc(m.texto.slice(0, 140))}</small>` : ''}</div><button type="button" class="b2" data-voz="${m.ligado ? 'voz' : 'dita'}">${m.ligado ? 'Encerrar' : 'Pronto'}</button>` : '';
	}
	$('#voz').onclick = e => { const b = e.target.closest('[data-voz]'); if (b) { manda(b.dataset.voz); } };
	let som, contexto;
	const cala = () => { speechSynthesis.cancel(); const s = som; som = undefined; if (s) { s.onended = null; try { s.stop(); } catch { /* ja parou */ } } };
	/** O som feito fora toca aqui sem endereco nenhum: os dados chegam prontos. */
	async function toca(m) {
		cala(); const s = som = (contexto ??= new AudioContext()).createBufferSource();
		try { await contexto.resume(); s.buffer = await contexto.decodeAudioData(Uint8Array.from(atob(m.som), x => x.charCodeAt(0)).buffer); if (som !== s) { return; } s.connect(contexto.destination); s.onended = () => { if (som === s) { som = undefined; manda('falou'); } }; s.start(); } catch { if (som === s) { som = undefined; manda('falou'); } }
	}
	function fala(m) {
		if (m.som) { void toca(m); return; }
		const u = new SpeechSynthesisUtterance(m.texto), l = (m.lingua || 'pt-BR').slice(0, 2).toLowerCase(), vs = speechSynthesis.getVoices().filter(x => x.lang.toLowerCase().startsWith(l)); u.lang = l === 'pt' ? 'pt-BR' : m.lingua; u.rate = m.ritmo;
		u.voice = vs.find(x => m.voz && x.name.toLowerCase().includes(m.voz.toLowerCase())) ?? vs.find(x => /premium|enhanced|natural|aprimorad/i.test(x.name)) ?? vs.find(x => /luciana|francisca|google/i.test(x.name) && x.lang.replace('_', '-') === u.lang) ?? vs.find(x => x.lang.replace('_', '-') === u.lang) ?? vs[0] ?? null;
		u.onend = u.onerror = () => manda('falou'); speechSynthesis.cancel(); speechSynthesis.speak(u);
	}
	speechSynthesis?.getVoices();

	/* ---------- botoes ---------- */
	$('#nova').onclick = () => { manda('nova'); txt.focus(); };
	$('#cen').onclick = () => manda('comando', { nome: 'batuta.central' }); $('#eu').onclick = () => manda('comando', { nome: 'batuta.github' });
	$('#hist').onclick = e => abreMenu(e.currentTarget, E.conversas.filter(c => !c.vazia || c.id === E.atual).map(c => ({ texto: c.titulo, sub: `${c.agente}, ${c.espera ? 'espera você' : c.trabalhando ? 'trabalhando' : quando(c.quando)}${c.copia ? ', cópia separada' : ''}`, marcado: c.id === E.atual, faz: () => manda('troca', { id: c.id }), apaga: () => manda('apaga', { id: c.id }) })));
	$('#bAgente').onclick = e => abreMenu(e.currentTarget, [...E.agentes.map(a => ({ texto: a.nome, cor: a.cor, sub: a.descricao, marcado: a.nome === E.conversa.agente, faz: () => manda('agente', { nome: a.nome }) })), { risco: 1 }, { texto: 'Criar ou editar agentes', faz: () => manda('comando', { nome: 'batuta.agentes' }) }, ...(E.podeCopiar ? [{ texto: 'Comparar modelos na mesma tarefa', faz: () => manda('comando', { nome: 'batuta.comparar' }) }] : [])], true);
	$('#bModo').onclick = e => abreMenu(e.currentTarget, [['agente', 'Lê, muda arquivos e roda comandos'], ['planejar', 'Só lê, e entrega um plano'], ['perguntar', 'Só lê, e responde']].map(([m, s]) => ({ texto: E.modos[m], sub: s, marcado: m === E.conversa.modo, faz: () => manda('modo', { modo: m }) })), true);
	$('#bEsf').onclick = e => abreMenu(e.currentTarget, Object.entries(esf).map(([k, v]) => ({ texto: v, sub: { padrao: 'O que o modelo já usa', low: 'Mais rápido e barato', max: 'Pensa o máximo, gasta mais' }[k], marcado: k === E.esforco, faz: () => manda('esforco', { valor: k }) })), true);
	$('#bModelo').onclick = () => manda('comando', { nome: 'batuta.modelo' });
	$('#bMic').onclick = () => manda('dita'); $('#bVoz').onclick = () => manda('voz');
	$('#bArq').onclick = () => manda('comando', { nome: 'batuta.anexarArquivo' });
	const acha = id => { for (const i of itens) { if (i.id === id) { return i; } for (const s of i.equipe ?? []) { const x = s.itens.find(y => y.id === id); if (x) { return x; } } } };
	document.addEventListener('click', e => {
		const t = e.target.closest('[data-arq],[data-url],[data-abre],[data-sim],[data-nao],[data-sempre],[data-resp],[data-envia],[data-cmd],[data-sug],[data-volta],[data-cod],[data-ver],[data-desfaz],[data-aceita],[data-tira],[data-repete],[data-confia],[data-meta],[data-troca],#bApr,.foto');
		if (!t || t.disabled) { return; }
		if (t.tagName === 'A') { e.preventDefault(); }
		const d = t.dataset;
		if (t.id === 'bApr') { abreMenu(t, Object.entries(APR).map(([k, [a, b]]) => ({ texto: a, sub: b, marcado: k === E.aprovacao, faz: () => manda('aprovacao', { valor: k }) })), true); return; }
		if (t.className === 'foto' || t.classList.contains('grande')) { t.classList.toggle('grande'); return; }
		if (d.troca) { manda('troca', { id: d.troca }); return; }
		if (d.meta) { manda('meta', { c: E.conversa.id }); return; }
		if (d.arq !== undefined) { manda('abreArquivo', { caminho: d.arq, linha: +d.linha || undefined }); }
		else if (d.url) { manda('link', { url: d.url }); }
		else if (d.abre) { abertos.has(d.abre) ? abertos.delete(d.abre) : abertos.add(d.abre); if (d.abre === 'plano') { plano(E.conversa.plano); } else if (d.abre === 'muda') { mudancas(E.conversa.mudancas); } else { const i = itens.find(x => x.id === d.abre || d.abre.startsWith(x.id + '-') || x.equipe?.some(s => s.itens.some(y => y.id === d.abre))); if (i) { poe(i); } } }
		else if (d.sim) { manda('responde', { id: d.sim, r: { sim: true } }); }
		else if (d.nao) { manda('responde', { id: d.nao, r: { sim: false } }); }
		else if (d.sempre) { manda('responde', { id: d.sempre, r: { sim: true, lembrar: d.valor } }); }
		else if (d.resp) { manda('responde', { id: d.id, r: { resposta: d.resp } }); }
		else if (d.envia) { const v = $(`[data-livre="${d.envia}"]`).value.trim(); if (v) { manda('responde', { id: d.envia, r: { resposta: v } }); } }
		else if (d.cmd) { manda('comando', { nome: d.cmd }); }
		else if (d.sug) { txt.value = d.sug; cresce(); topo(); txt.focus(); }
		else if (d.volta) { manda('volta', { item: d.volta, c: E.conversa.id }); }
		else if (d.cod) { const c = t.closest('.cod').querySelector('code').textContent; manda(d.cod, { texto: c, lingua: d.lingua }); if (d.cod === 'copia') { t.textContent = 'Copiado'; setTimeout(() => { t.textContent = 'Copiar'; }, 1200); } }
		else if (d.ver) { manda('ver', { caminho: d.ver, c: E.conversa.id }); }
		else if (d.desfaz !== undefined) { manda('desfaz', { caminhos: d.desfaz ? [d.desfaz] : undefined, c: E.conversa.id }); }
		else if (d.aceita !== undefined) { manda('aceita', { caminhos: d.aceita ? [d.aceita] : undefined, c: E.conversa.id }); }
		else if (d.tira) { anexos.splice(+d.tira, 1); verAnexos(); }
		else if (d.repete) { manda('repete', { c: E.conversa.id }); }
		else if (d.confia) { manda('confia'); }
	});
	document.addEventListener('keydown', e => {
		if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('[role="button"],code.arq')) { e.preventDefault(); e.target.click(); }
		if (e.key === 'Enter' && e.target.dataset?.livre) { e.preventDefault(); $(`[data-envia="${e.target.dataset.livre}"]`).click(); }
	});

	/* ---------- o que chega ---------- */
	const pendentes = new Set(); let quadro = 0;
	const logo = i => { pendentes.add(i); quadro ||= requestAnimationFrame(() => { quadro = 0; for (const x of pendentes) { poe(x); } pendentes.clear(); rola(); }); };
	addEventListener('message', ({ data: m }) => {
		if (m.t === 'estado') {
			const outra = E?.atual !== m.atual, foi = E?.conversa?.trabalhando;
			E = m; if (m.conversa?.itens) { itens = m.conversa.itens; }
			if (outra) { abertos.clear(); }
			document.body.classList.toggle('vazia', !itens.length); window.dispatchEvent(new Event('estado')); topo(); if (m.cheio) { tudo(); } else if (!itens.length) { vazio(); }
			if (foi && !m.conversa?.trabalhando) { itens.filter(i => i.tipo === 'pensando').forEach(poe); }
			return;
		}
		if (m.t === 'anexos') { for (const a of m.lista) { if (!anexos.some(x => x.caminho && x.caminho === a.caminho && String(x.linhas) === String(a.linhas))) { anexos.push(a); } } if (m.texto) { txt.value = m.texto; cresce(); } verAnexos(); txt.focus(); return; }
		if (m.t === 'achados') { if (lista?.tipo === '@' && lista.q === m.texto) { lista.l = m.lista; lista.n = 0; verLista(); } return; }
		if (m.t === 'foco') { txt.focus(); return; }
		if (m.t === 'voz') { voz(m); return; } if (m.t === 'ditado') { txt.value = `${txt.value.trimEnd()}${txt.value.trim() ? ' ' : ''}${m.texto}`; cresce(); guarda(); if (E) { topo(); } txt.focus(); return; }
		if (m.t === 'fala') { fala(m); return; } if (m.t === 'cala') { cala(); return; }
		if (!E || m.c !== E.atual) { return; }
		if (m.t === 'item') { if (!itens.length) { msgs.innerHTML = ''; document.body.classList.remove('vazia'); } itens.push(m.item); poe(m.item); rola(); }
		else if (m.t === 'delta') { const i = itens.find(x => x.id === m.id); if (i) { i.texto += m.texto; logo(i); } }
		else if (m.t === 'fecha') { const i = itens.find(x => x.id === m.id); if (i) { i.fechado = true; logo(i); } }
		else if (m.t === 'muda') { const n = itens.findIndex(x => x.id === m.item.id); if (n >= 0) { itens[n] = m.item; logo(m.item); } }
		else if (m.t === 'passo') { E.conversa.passo = m.passo; uso(E.conversa.uso); }
		else if (m.t === 'uso') { E.conversa.uso = m.uso; uso(m.uso); }
		else if (m.t === 'plano') { E.conversa.plano = m.plano; if (m.plano.length && !abertos.has('planovisto')) { abertos.add('planovisto').add('plano'); } plano(m.plano); }
		else if (m.t === 'mudancas') { mudancas(m.mudancas); }
	});
	if (document.body.classList.contains('janela')) { window.painelDosAgentes = { manda, abreMenu, ic, esc, quando, estado: () => E, escreve: x => { txt.value = x; cresce(); if (E) { topo(); } txt.focus(); } }; }
	cresce(); manda('pronto');
})();
