/* A Central: contas, modelos, agentes, skills, MCP, GitHub, Aft e uso. A tela so pede; quem faz e a extensao. */
(function () {
	'use strict';
	const api = acquireVsCodeApi(), $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
	const esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' })[c]);
	const espera = new Map(); let seq = 0;
	const pede = (q, a) => new Promise((ok, nao) => { const n = ++seq; espera.set(n, { ok, nao }); api.postMessage({ q, a, n }); });
	const gb = n => n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(n / 1e6))} MB`;
	const mil = n => n >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + ' mi' : n >= 1000 ? Math.round(n / 1000) + ' mil' : String(n || 0);
	const reais = n => n === 0 ? 'grátis' : `US$ ${n < 1 ? n.toFixed(2) : n.toFixed(n < 10 ? 1 : 0)}`.replace('.', ',');
	const limpa = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
	const quando = t => { const d = Math.floor((Date.now() - new Date(t)) / 864e5); return d < 1 ? 'hoje' : d < 2 ? 'ontem' : d < 60 ? `há ${d} dias` : new Date(t).toLocaleDateString('pt-BR'); };
	const ABAS = [['inicio', 'Início'], ['contas', 'Contas'], ['modelos', 'Modelos'], ['agentes', 'Agentes'], ['skills', 'Skills e comandos'], ['mcp', 'MCP'], ['github', 'GitHub'], ['aft', 'Aft'], ['uso', 'Uso']];
	const V = { aba: api.getState()?.aba ?? 'inicio', sub: 'baixados', busca: {}, marcados: new Set(), abertos: new Set(), ...{} };
	let E = null; const D = {}; // D: o que ja foi buscado

	$('#app').innerHTML = `<nav role="tablist" aria-label="Seções"></nav><main tabindex="-1"><div id="tela"></div></main><div id="avisa" role="status"></div>`;
	const tela = $('#tela');
	const bt = (q, texto, a = {}, c = 'b2', x = '') => `<button class="${c}" data-q="${q}" data-a="${esc(JSON.stringify(a))}" ${x}>${texto}</button>`;
	const liga = (sim, q, a, nome) => `<button class="liga" role="switch" aria-checked="${!!sim}" aria-label="${esc(nome)}" data-q="${q}" data-a="${esc(JSON.stringify({ ...a, sim: !sim }))}"></button>`;
	const topo = (t, p = '', lado = '') => `<div class="cab"><div><h1>${t}</h1>${p ? `<p>${p}</p>` : ''}</div><div class="lado">${lado}</div></div>`;
	const busca = (id, dica) => `<input class="busca" type="search" data-busca="${id}" placeholder="${dica}" aria-label="${dica}" value="${esc(V.busca[id] ?? '')}">`;
	const vazio = t => `<p class="vazio">${t}</p>`;
	const carrega = (k, q, a) => { if (D[k] === undefined) { D[k] = null; pede(q, a).then(r => { D[k] = r ?? []; }, e => { D[k] = { erro: e.message }; }).finally(pinta); } return D[k]; };
	const lista = (l, f, nada = 'Nada aqui.', max = 200) => l === null ? '<p class="vazio"><span class="gira"></span> Buscando</p>' : l.erro ? `<p class="erro">${esc(l.erro)} <button class="lk" data-de="1">Tentar de novo</button></p>` : l.length ? `<ul class="li">${l.slice(0, max).map(f).join('')}</ul>${l.length > max ? `<p class="vazio">Mostrando ${max} de ${l.length}. Escreva na busca para achar os outros.</p>` : ''}` : vazio(nada);
	const linha = (t, s, lado = '', x = '') => `<li ${x}><div class="tx"><b>${t}</b>${s ? `<small>${s}</small>` : ''}</div><div class="lado">${lado}</div></li>`;
	const filtra = (l, id, f) => { const q = limpa(V.busca[id]).split(/\s+/).filter(Boolean); return q.length && Array.isArray(l) ? l.filter(x => { const t = limpa(f(x)); return q.every(y => t.includes(y)); }) : l; };

	const T = {
		inicio() {
			const p = [
				[!!E.modelo, E.modelo ? `IA: ${esc(E.modeloNome)}` : 'Escolha de onde vem a IA', E.modelo ? 'É o modelo que os agentes usam quando você não escolhe outro.' : E.web ? 'Cole a chave de um dos provedores. No aplicativo do computador também dá para entrar com a conta ou usar modelos locais.' : 'Entre com a conta que você já tem, cole uma chave ou baixe um modelo para este computador.', E.modelo ? bt('comando', 'Trocar', { nome: 'batuta.modelo' }) : ir('contas', 'Conectar', 'b1')],
				[!!E.pasta, E.pasta ? `Projeto: ${esc(E.pasta)}` : 'Abra um projeto', E.pasta ? (E.confia ? 'Os agentes podem ler, editar e rodar comandos, com a sua aprovação.' : 'A pasta está no modo restrito: os agentes só leem e editam com aprovação.') : 'Os agentes trabalham dentro da pasta aberta.', E.pasta ? E.confia ? bt('comando', 'Conversar', { nome: 'batuta.abrir' }) : bt('comando', 'Confiar na pasta', { nome: 'workbench.trust.manage' }) : bt('comando', 'Abrir pasta', { nome: 'workbench.action.files.openFolder' })],
				[!!E.eu, E.eu ? `GitHub: ${esc(E.eu.login)}` : 'Conecte o GitHub', E.eu ? E.copia ? `Última cópia das configurações ${quando(E.copia.quando)}.` : 'As configurações ainda não têm cópia de segurança.' : 'Para baixar os seus repositórios, salvar projetos e guardar as configurações.', ir('github', E.eu ? 'Abrir' : 'Conectar')],
				...(E.web ? [] : [[E.aft.existe, E.aft.existe ? `Aft ${esc(E.aft.versao)}` : 'Aft não encontrada', E.aft.existe ? `${E.aft.propria ? 'Veio com a Batuta' : 'Já estava neste computador'} e funciona no terminal e nos agentes.` : 'Este sistema não tem pacote pronto. Dá para instalar pelo site.', ir('aft', 'Ver')]]),
			];
			const n = E.mcp.filter(m => m.estado === 'ligado').length;
			return topo('Central da Batuta', 'Tudo que os agentes usam, num lugar só.') + `<ul class="li passos">${p.map(([ok, t, s, b]) => `<li><i class="pt ${ok ? 'ok' : ''}" aria-label="${ok ? 'pronto' : 'falta'}"></i><div class="tx"><b>${t}</b><small>${s}</small></div><div class="lado">${b}</div></li>`).join('')}</ul>
<h2>Em uso</h2><dl class="num">${[['contas', E.contas.length + E.provedores.filter(x => x.tem).length, 'contas e chaves'], ['modelos', E.locais ? E.locais.modelos.length : 0, 'modelos neste computador'], ['agentes', E.agentes.length, 'agentes'], ['skills', E.skills.filter(s => s.ligada).length, 'skills ligadas'], ['mcp', n, 'servidores MCP ligados']].map(([a, v, t]) => `<button data-ir="${a}"><dt>${t}</dt><dd>${v}</dd></button>`).join('')}</dl>`;
		},
		contas() {
			const reg = E.podeContas ? carrega('registro', 'registro') : [], tem = new Set(E.contas.map(c => c.id)), mais = V.abertos.has('contas');
			const l = Array.isArray(reg) ? reg.filter(a => !tem.has(a.id) && (mais || a.destaque)) : reg;
			const prov = [...E.provedores].sort((a, b) => b.tem - a.tem);
			return topo('Contas', 'De onde vem a inteligência dos agentes. Dá para conectar várias e trocar a qualquer hora.', bt('atualiza', 'Atualizar modelos')) +
				(E.podeContas ? `<h2>Entrar com a conta que você já tem</h2><p class="sob">A Batuta abre o programa oficial de cada empresa, que faz o login e usa a sua assinatura. Ela não vê a sua senha.</p>
${E.contas.length ? lista(E.contas, c => linha(`${esc(c.nome)} ${selo(E.modelo.startsWith(`conta/${c.id}`))}`, `${c.modelos.length ? `${c.modelos.length} modelos` : esc(c.conta)}, versão ${esc(c.versao)}`, `${c.modelos.length ? `<select data-conta="${esc(c.id)}" aria-label="Modelo de ${esc(c.nome)}"><option value="">Modelo padrão</option>${c.modelos.map(m => `<option value="${esc(m.id)}" ${E.modelo === `conta/${c.id}/${m.id}` ? 'selected' : ''}>${esc(m.nome)}</option>`).join('')}</select>` : ''}${E.modelo.startsWith(`conta/${c.id}`) ? '' : bt('usa', 'Usar', { modelo: `conta/${c.id}` }, 'b1')}${bt('desconecta', 'Desconectar', { id: c.id })}`)) : ''}
${lista(l, a => linha(esc(a.nome), esc(a.conta), bt('conecta', 'Conectar', { id: a.id })), 'Todos os agentes do registro já estão conectados.')}
${Array.isArray(reg) && !mais ? `<p><button class="lk" data-abre="contas">Ver os outros ${reg.filter(a => !a.destaque && !tem.has(a.id)).length} agentes do registro</button></p>` : ''}` : `<p class="nota">Entrar com a conta (Claude, ChatGPT, Gemini, Grok e outras) funciona no aplicativo do computador. No navegador, use uma chave.</p>`) +
				`<h2>Usar uma chave</h2><p class="sob">Fica no cofre do sistema, nunca em arquivo, e só vai para o provedor dela.</p>${busca('prov', 'Procurar provedor')}` +
				lista(filtra(prov, 'prov', p => p.nome + p.site), p => linha(`${esc(p.nome)} ${selo(E.modelo.startsWith(p.id + '/'))}`, p.semChave ? p.modelos.length ? `${p.modelos.length} modelos` : `Não respondeu em ${esc(p.site)}. Abra o programa e atualize.` : p.tem ? `Chave guardada, ${p.modelos.length} modelos` : esc(p.resumo || p.site),
					p.tem || (p.semChave && p.modelos.length) ? `${bt('comando', 'Escolher modelo', { nome: 'batuta.modelo' })}${p.tem ? bt('chave', 'Trocar chave', { id: p.id }) + bt('tiraChave', 'Apagar', { id: p.id }) : ''}` : p.semChave ? '' : `${p.painel ? `<button class="lk" data-link="${esc(p.painel)}">Criar chave</button>` : ''}${p.conta ? bt('entra', 'Entrar com a conta', { id: p.id }, 'b1') : ''}${bt('chave', 'Colar chave', { id: p.id })}`)) +
				`<p class="nota">Falta algum? Qualquer endereço no formato da OpenAI ou da Anthropic entra em <button class="lk" data-q="comando" data-a='{"nome":"batuta.ajustes"}'>Configurações</button>, no campo Provedores.</p>`;
		},
		modelos() {
			const s = [...(E.locais ? [['baixados', 'Neste computador'], ['procurar', 'Procurar para baixar']] : []), ['nuvem', 'Na nuvem']]; if (!s.some(x => x[0] === V.sub)) { V.sub = s[0][0]; }
			return topo('Modelos', '', '') + `<div class="subs" role="tablist">${s.map(([k, t]) => `<button role="tab" aria-selected="${V.sub === k}" data-sub="${k}">${t}</button>`).join('')}</div>` + this[V.sub]();
		},
		baixados() {
			const L = E.locais, m = L.maquina, vivos = L.downloads.filter(d => d.estado !== 'pronto'), ol = carrega('ollama', 'ollama'), lm = E.provedores.find(p => p.id === 'lmstudio');
			return `<p class="sob">${gb(m.memoria)} de memória, ${m.nucleos} núcleos, ${L.disco === null || L.disco === Infinity ? '' : `${gb(L.disco)} livres no disco`}. Os modelos rodam aqui, sem internet e sem custo.</p>
${E.instalando ? barra('Motor llama.cpp', E.instalando.feito, E.instalando.total, 'baixando', 'motor') : `<ul class="li">${linha('Motor llama.cpp', L.motor ? `Versão ${esc(L.motor.versao)}, ${L.ligado ? 'ligado' : 'liga sozinho quando um agente usar'}` : L.temMotor ? 'É o programa que roda os modelos. Baixado da página oficial e conferido.' : 'Não há versão pronta para este computador. Use o Ollama.', L.motor ? `${L.ligado ? bt('desligaMotor', 'Desligar') : ''}${bt('motor', 'Atualizar')}` : L.temMotor ? bt('motor', 'Instalar', {}, 'b1') : '')}</ul>`}
${vivos.map(d => barra(d.id, d.feito, d.total, d.estado, d.id, d)).join('')}
${lista(L.modelos, x => linha(`${esc(x.id)} ${selo(E.modelo === `local/${x.id}`)}`, `${gb(x.tamanho)}${x.visao ? ', lê imagens' : ''}${x.cabe === 'nao' ? '. Não cabe na memória deste computador' : x.cabe === 'aperta' ? '. Cabe apertado: feche outros programas' : ''}`, `${E.modelo === `local/${x.id}` ? '' : bt('usa', 'Usar', { modelo: `local/${x.id}` }, 'b1')}${bt('apaga', 'Apagar', { id: x.id })}`), vivos.length ? ' ' : 'Nenhum modelo baixado. Procure um na aba ao lado.')}
${L.modelos.length ? `<p><button class="lk" data-q="pastaDosModelos" data-a="{}">Abrir a pasta dos modelos</button></p>` : ''}
<h2>Ollama</h2>${Array.isArray(ol) && ol.length ? `<form class="em" data-form="ollamaBaixa"><input name="nome" placeholder="Nome do modelo, por exemplo qwen3:8b" aria-label="Nome do modelo no Ollama"><button class="b2">Baixar</button></form>` + lista(ol, x => linha(`${esc(x.id)} ${selo(E.modelo === `ollama/${x.id}`)}`, gb(x.tamanho), `${bt('usa', 'Usar', { modelo: `ollama/${x.id}` })}${bt('ollamaApaga', 'Apagar', { nome: x.id })}`)) : `<p class="sob">${ol === null ? 'Procurando' : 'Se você usa o Ollama, abra o programa: os modelos dele aparecem aqui.'} <button class="lk" data-de="ollama">Procurar de novo</button></p>`}
${lm?.modelos.length ? `<h2>LM Studio</h2>${lista(lm.modelos, x => linha(`${esc(x)} ${selo(E.modelo === `lmstudio/${x}`)}`, '', bt('usa', 'Usar', { modelo: `lmstudio/${x}` })))}` : ''}`;
		},
		procurar() {
			const r = D.hf ?? (hf(), D.hf);
			return `<div class="em">${busca('hf', 'Procurar entre todos os modelos GGUF do Hugging Face')}<select data-ordem aria-label="Ordem">${[['downloads', 'Mais baixados'], ['alta', 'Em alta'], ['gostam', 'Mais curtidos'], ['novos', 'Mais novos']].map(([k, t]) => `<option value="${k}" ${V.ordem === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
<p class="sob">Para programar com os agentes, prefira modelos com "coder" ou "instruct" no nome, a partir de 7B. Os menores respondem, mas erram o uso das ferramentas.</p>
${r?.erro ? `<p class="erro">${esc(r.erro)} <button class="lk" data-hf="1">Tentar de novo</button></p>` : `<ul class="li">${(r?.lista ?? []).map(m => { const a = V.abertos.has(m.id), v = D['v:' + m.id]; return `<li class="col"><button class="cabm" data-modelo="${esc(m.id)}" aria-expanded="${a}"><div class="tx"><b>${esc(m.id.split('/')[1])} ${m.tem ? '<span class="selo">baixado</span>' : ''}</b><small>${esc(m.id.split('/')[0])}, ${mil(m.baixados)} downloads${m.quando ? `, ${quando(m.quando)}` : ''}${m.licenca ? `, ${esc(m.licenca)}` : ''}${m.fechado ? ', pede acesso' : ''}</small></div><span class="vira"></span></button>${a ? versoes(m, v) : ''}</li>`; }).join('')}</ul>${V.hfBusca ? '<p class="vazio"><span class="gira"></span> Buscando</p>' : r?.mais ? '<p><button class="b2" data-hfmais="1">Mostrar mais</button></p>' : r && !r.lista.length ? vazio('Nenhum modelo com esse nome.') : ''}`}`;
		},
		nuvem() {
			const c = carrega('nuvem', 'nuvem'), or = E.provedores.find(p => p.id === 'openrouter'); let l = filtra(c, 'nuvem', m => m.id + ' ' + m.nome);
			if (Array.isArray(l)) { l = l.filter(m => (!V.gratis || (!m.entra && !m.sai)) && (!V.ferr || m.ferramentas)); }
			const outros = E.provedores.filter(p => p.id !== 'openrouter' && p.modelos.length && !p.semChave);
			return `<div class="em">${busca('nuvem', 'Procurar modelo na nuvem')}<label class="mk"><input type="checkbox" data-filtro="gratis" ${V.gratis ? 'checked' : ''}> Grátis</label><label class="mk"><input type="checkbox" data-filtro="ferr" ${V.ferr ? 'checked' : ''}> Usa ferramentas</label></div>
${or?.tem ? '' : `<p class="nota">Estes modelos são servidos pelo OpenRouter, com uma conta só. ${or?.conta ? bt('entra', 'Entrar no OpenRouter', { id: 'openrouter' }, 'b1') : ''} ${bt('chave', 'Colar chave', { id: 'openrouter' })}</p>`}
${outros.length ? `<details class="det"><summary>Modelos das suas chaves (${outros.reduce((s, p) => s + p.modelos.length, 0)})</summary>${outros.map(p => `<h3>${esc(p.nome)}</h3>${lista(filtra(p.modelos, 'nuvem', x => x), x => linha(`${esc(x)} ${selo(E.modelo === `${p.id}/${x}`)}`, '', bt('usa', 'Usar', { modelo: `${p.id}/${x}` })), 'Nenhum com esse nome.', 60)}`).join('')}</details>` : ''}
<div class="tab"><table><thead><tr><th>Modelo</th><th class="d">Contexto</th><th class="d">Entrada, por milhão</th><th class="d">Saída, por milhão</th><th></th></tr></thead><tbody>${Array.isArray(l) ? l.slice(0, 150).map(m => `<tr><td><b>${esc(m.nome)}</b> ${selo(E.modelo === `openrouter/${m.id}`)}<small>${esc(m.id)}${m.imagem ? ', lê imagens' : ''}${m.ferramentas ? '' : ', sem ferramentas'}</small></td><td class="d">${mil(m.contexto)}</td><td class="d">${reais(m.entra)}</td><td class="d">${reais(m.sai)}</td><td class="d">${or?.tem ? bt('usa', 'Usar', { modelo: `openrouter/${m.id}` }) : ''}</td></tr>`).join('') : ''}</tbody></table></div>${c === null ? '<p class="vazio"><span class="gira"></span> Buscando</p>' : c.erro ? `<p class="erro">${esc(c.erro)} <button class="lk" data-de="nuvem">Tentar de novo</button></p>` : `<p class="vazio">${l.length > 150 ? `Mostrando 150 de ${l.length}. Escreva na busca para achar os outros.` : `${l.length} de ${c.length} modelos.`}</p>`}`;
		},
		agentes() {
			return topo('Agentes', 'O Regente recebe o pedido e divide com os outros, que trabalham ao mesmo tempo. Cada um pode ter o próprio modelo e as próprias ferramentas.', `${bt('comando', 'Editar agentes.json', { nome: 'batuta.agentes' })}${bt('cria', 'Novo agente', { tipo: 'agente' }, 'b1')}`) +
				(E.erroAgentes ? `<p class="erro">${esc(E.erroAgentes)}</p>` : '') + `<ul class="li">${E.agentes.map(a => `<li><i class="cor" data-cor="${esc(a.cor)}"></i><div class="tx"><b>${esc(a.nome)}</b><small>${esc(a.descricao)}${a.modelo ? ` Usa ${esc(a.modelo)}.` : ''}${a.leitura ? ' Só lê.' : ''}</small></div><div class="lado">${a.arquivo ? bt('arquivo', 'Editar', { u: a.arquivo }) : ''}</div></li>`).join('')}</ul>
<h2>Vários ao mesmo tempo</h2><ul class="li">${linha('Comparar modelos', 'A mesma tarefa em dois ou mais modelos, cada um numa cópia separada do projeto. Você fica com o melhor resultado.', bt('comando', 'Comparar', { nome: 'batuta.comparar' }))}${linha('Trabalhar numa cópia separada', 'A conversa ganha a própria cópia do projeto (worktree do Git). O que ela mudar só entra quando você trouxer.', bt('comando', 'Separar a conversa', { nome: 'batuta.separar' }))}${linha('Regras do projeto', 'O que todo agente precisa saber. AGENTS.md, CLAUDE.md e as regras do Cursor também valem.', bt('comando', 'Abrir', { nome: 'batuta.regras' }))}</ul>`;
		},
		skills() {
			const l = filtra(E.skills, 'skills', s => s.nome + ' ' + s.descricao);
			return topo('Skills e comandos', 'Uma skill é um roteiro que o agente abre quando a tarefa pede. Você também pode chamar com / na conversa.', bt('cria', 'Nova skill', { tipo: 'skill' }, 'b1')) +
				`<form class="em" data-form="instala"><input name="texto" placeholder="Instalar do GitHub: dono/repositório ou o link da pasta" aria-label="Endereço da skill no GitHub"><button class="b2">Instalar</button></form>${busca('skills', 'Procurar nas suas skills')}` +
				lista(l, s => linha(`/${esc(s.nome)}`, `${esc(s.descricao.slice(0, 260))} <em>${esc(s.onde)}</em>`, `${bt('arquivo', 'Abrir', { u: s.arquivo })}${liga(s.ligada, 'liga', { nome: s.nome }, `Usar ${s.nome}`)}`)) +
				`<h2>Comandos <span class="lado">${bt('cria', 'Novo comando', { tipo: 'comando' })}</span></h2><p class="sob">Um pedido pronto. Chame com / e escreva o resto.</p>` + lista(E.comandos, c => linha(`/${esc(c.nome)}`, esc(c.descricao), bt('arquivo', 'Abrir', { u: c.arquivo })), 'Nenhum comando ainda.');
		},
		mcp() {
			const tem = new Set([...E.mcp.map(m => m.nome), ...E.mcpTem]), ind = carrega('ind', 'indicados'), r = D.mcp;
			const poe = x => { const t = tem.has(x.receita?.nome); return linha(esc(x.titulo), `${esc(x.descricao)}${x.id && x.id.includes('/') ? ` <em>${esc(x.id)}</em>` : ''}`, t ? '<span class="selo">adicionado</span>' : x.receita ? bt('mcpPoe', 'Adicionar', { receita: x.receita, github: x.github }) : x.site ? `<button class="lk" data-link="${esc(x.site)}">Instruções</button>` : ''); };
			return topo('Servidores MCP', 'Dão ferramentas novas aos agentes: navegador, documentação, banco de dados, tarefas.', `${bt('mcpReliga', 'Religar todos')}${bt('comando', 'MCP do projeto', { nome: 'batuta.mcp' })}`) +
				(E.mcpEspera ? `<p class="nota">Este projeto traz servidores MCP desligados. ${bt('mcpReliga', 'Ver e ligar')}</p>` : '') +
				(E.mcp.length ? `<ul class="li">${E.mcp.map(m => { const k = 'mcp:' + m.nome, a = V.abertos.has(k); return `<li class="col"><div class="ln"><i class="pt ${m.estado === 'ligado' ? 'ok' : m.estado === 'erro' ? 'ru' : ''}"></i><div class="tx"><b>${esc(m.nome)}</b><small>${m.estado === 'erro' ? `<span class="erro">${esc(m.erro.slice(0, 300))}</span>` : m.estado === 'ligado' ? `<button class="lk" data-abre="${esc(k)}">${m.ferramentas.length} ferramentas</button>` : 'ligando'} <em>${esc(m.onde.slice(0, 120))}${m.deQuem === 'projeto' ? ', do projeto' : ''}</em></small></div><div class="lado">${m.entrar && m.deQuem !== 'projeto' ? bt('mcpEntra', 'Entrar pelo navegador', { nome: m.nome }, 'b1') : ''}${m.deQuem === 'projeto' ? '' : bt('mcpTira', 'Tirar', { nome: m.nome })}</div></div>${a ? `<ul class="fe">${m.ferramentas.map(f => `<li><b>${esc(f.nome)}</b> ${esc(f.descricao)}</li>`).join('')}</ul>` : ''}</li>`; }).join('')}</ul>` : vazio('Nenhum servidor ligado.')) +
				`<h2>Indicados</h2>${lista(ind, poe)}<h2>Registro oficial</h2>${busca('mcp', 'Procurar no registro oficial de MCP')}${V.mcpBusca && !r ? '<p class="vazio"><span class="gira"></span> Buscando</p>' : r?.erro ? `<p class="erro">${esc(r.erro)}</p>` : r ? lista(r.lista, poe, 'Nenhum servidor com esse nome.') + (r.mais ? '<p><button class="b2" data-mcpmais="1">Mostrar mais</button></p>' : '') : vazio('Escreva o que você procura: postgres, figma, jira.')}`;
		},
		github() {
			if (!E.eu) { return topo('GitHub', 'Baixe os seus repositórios, salve projetos com um clique e guarde uma cópia das configurações.') + `<p>${bt('gitConecta', 'Conectar o GitHub', {}, 'b1')}</p><p class="sob">${E.web ? 'No navegador, com um token criado por você.' : 'A página do GitHub abre e você confirma com um código. A Batuta não vê a sua senha.'} Pede permissão para ler e gravar nos seus repositórios.</p>`; }
			const l = carrega('repos', 'repos'), f = filtra(l, 'repos', r => r.nome + ' ' + r.descricao + ' ' + r.lingua), n = V.marcados.size;
			return `<div class="cab eu">${E.eu.foto ? `<img src="${esc(E.eu.foto)}" alt="" width="48" height="48">` : ''}<div><h1>${esc(E.eu.nome)}</h1><p>${esc(E.eu.login)}</p></div><div class="lado">${bt('gitSai', 'Desconectar')}</div></div>
<ul class="li">${E.web ? '' : linha('Salvar este projeto', E.pasta ? `Guarda tudo que mudou em ${esc(E.pasta)}. Se ele ainda não está no GitHub, cria um repositório privado. Arquivos de senha ficam de fora.` : 'Abra uma pasta primeiro.', bt('salva', 'Salvar no GitHub', {}, 'b1', E.pasta ? '' : 'disabled'))}
${linha('Cópia das configurações', `${E.copia ? `Guardada ${quando(E.copia.quando)} em ${esc(E.copia.repo)}.` : 'Configurações, atalhos, skills, agentes, comandos e a lista de extensões, num repositório privado.'} Sem senhas e sem chaves.`, `${bt('restaura', 'Trazer')}${bt('copia', 'Guardar agora')}`)}
${linha('Guardar uma vez por dia', 'Sozinho, sem perguntar.', liga(E.copiaAutomatica, 'opcao', { nome: 'copia.automatica' }, 'Guardar uma vez por dia'))}${linha('Incluir as conversas', 'O texto das conversas com os agentes também vai. Ele pode ter partes do seu código.', liga(E.copiaConversas, 'opcao', { nome: 'copia.conversas' }, 'Incluir as conversas'))}</ul>
<h2>Repositórios ${Array.isArray(l) ? `<span class="n">${l.length}</span>` : ''}<span class="lado">${E.web ? '' : `${bt('clona', n ? `Baixar ${n} ${n > 1 ? 'marcados' : 'marcado'}` : 'Baixar todos', { nomes: n ? [...V.marcados] : (Array.isArray(f) ? f : []).map(r => r.nome) }, 'b1', Array.isArray(f) && f.length ? '' : 'disabled')}`}<button class="b2" data-de="repos">Atualizar</button></span></h2>${busca('repos', 'Procurar repositório')}
${lista(f, r => `<li>${E.web ? '' : `<input type="checkbox" data-marca="${esc(r.nome)}" aria-label="Marcar ${esc(r.nome)}" ${V.marcados.has(r.nome) ? 'checked' : ''}>`}<div class="tx"><b>${esc(r.nome)}</b><small>${esc([r.privado ? 'privado' : 'público', r.lingua, quando(r.quando)].filter(Boolean).join(', '))}${r.descricao ? `. ${esc(r.descricao)}` : ''}</small></div><div class="lado"><button class="lk" data-link="${esc(r.pagina)}">Ver</button>${E.web ? '' : bt('clona', 'Baixar', { nomes: [r.nome] })}</div></li>`, 'Nenhum repositório com esse nome.')}`;
		},
		aft() {
			return topo('Aft', 'A linguagem brasileira que vem dentro da Batuta: palavras-chave claras, servidor, banco, telas e testes na biblioteca padrão.') + (E.aft.existe ? `<ul class="li">${linha(`Aft ${esc(E.aft.versao)}`, `${E.aft.propria ? 'Veio com a Batuta' : 'Instalada neste computador'}. O comando <code>aft</code> já funciona no terminal, e os agentes consultam o guia e conferem o código que escrevem.`)}
${linha('Novo projeto em Aft', 'Quatorze modelos prontos: API, site, SaaS com cobrança, bot, painel, linha de comando.', bt('comando', 'Criar', { nome: 'batuta.aftNovo' }, 'b1'))}${linha('Rodar o arquivo aberto', 'Ou aperte o botão de rodar no alto do editor, num arquivo .aft.', bt('comando', 'Rodar', { nome: 'batuta.aftRodar' }))}${linha('Pedir ao agente', 'Abre uma conversa com a skill de Aft já escolhida.', bt('comando', 'Pedir', { nome: 'batuta.aftPedir' }))}</ul>` : `<p class="nota">${E.web ? 'No navegador você tem o realce e os modelos de código. Para rodar, use o aplicativo do computador.' : 'Não há pacote pronto da Aft para este sistema. Com o Python instalado, rode <code>pip install aft-language</code> e abra a Batuta de novo.'}</p>`) + `<p><button class="lk" data-link="https://aft-lang.com.br/docs">Documentação</button> <button class="lk" data-link="https://aft-lang.com.br/playground">Testar no navegador</button></p>`;
		},
		uso() {
			const dias = Object.entries(E.gasto).sort((a, b) => a[0] < b[0] ? 1 : -1), por = new Map(); for (const [, m] of dias.slice(0, 30)) { for (const [k, v] of Object.entries(m)) { const x = por.get(k) ?? [0, 0, 0]; por.set(k, x.map((y, i) => y + v[i])); } }
			const t = l => `<div class="tab"><table><thead><tr><th>${l[0]}</th><th class="d">Pedidos</th><th class="d">Entrada</th><th class="d">Saída</th></tr></thead><tbody>${l[1].map(([k, v]) => `<tr><td>${esc(k)}</td><td class="d">${v[2]}</td><td class="d">${mil(v[0])}</td><td class="d">${mil(v[1])}</td></tr>`).join('')}</tbody></table></div>`;
			return topo('Uso', 'Tokens que os agentes gastaram, contados aqui neste computador. O uso pelas contas aparece no painel de cada empresa.', dias.length ? bt('gastoLimpa', 'Zerar') : '') + (dias.length ? `<h2>Últimos 30 dias, por modelo</h2>${t(['Modelo', [...por].sort((a, b) => b[1][0] - a[1][0])])}<h2>Por dia</h2>${t(['Dia', dias.slice(0, 30).map(([d, m]) => [d.split('-').reverse().join('/'), Object.values(m).reduce((s, v) => s.map((y, i) => y + v[i]), [0, 0, 0])])])}` : vazio('Nenhum pedido ainda.'));
		},
	};
	const ir = (a, t, c = 'b2') => `<button class="${c}" data-ir="${a}">${t}</button>`;
	const selo = s => s ? '<span class="selo on">em uso</span>' : '';
	const barra = (nome, f, t, estado, id, d) => { const p = t ? Math.floor(f / t * 100) : 0; return `<div class="bx" data-dl="${esc(id)}"><div class="ln"><div class="tx"><b>${esc(nome)}</b><small>${txDl(f, t, estado, d)}</small></div><div class="lado">${id === 'motor' ? '' : estado === 'baixando' ? bt('pausa', 'Pausar', { id }) : `${bt('baixa', 'Continuar', { repo: d.repo, versao: d.versao })}${bt('esqueceBaixa', 'Descartar', { id })}`}</div></div><progress max="100" value="${p}">${p}%</progress></div>`; };
	const txDl = (f, t, estado, d) => estado === 'erro' ? `<span class="erro">${esc(d.erro)}</span>` : d?.conferindo ? 'Conferindo o arquivo' : `${gb(f)} de ${t ? gb(t) : '?'}${estado === 'pausado' ? ', pausado' : d?.velocidade ? `, ${gb(d.velocidade)}/s, falta ${falta((t - f) / d.velocidade)}` : ''}`;
	const falta = s => s > 5400 ? `${Math.round(s / 3600)} h` : s > 90 ? `${Math.round(s / 60)} min` : `${Math.max(1, Math.round(s))} s`;
	function versoes(m, v) {
		if (!v) { return '<p class="vazio"><span class="gira"></span> Vendo as versões</p>'; } if (v.erro) { return `<p class="erro">${esc(v.erro)}</p>`; }
		return `<div class="vs">${v.versoes.length ? `<ul class="li">${v.versoes.map(x => linha(`${esc(x.nome)} ${x.indicada ? '<span class="selo on">indicada</span>' : ''}`, `${gb(x.tamanho)}${x.cabe === 'nao' ? ', não cabe na memória' : x.cabe === 'aperta' ? ', cabe apertado' : ''}`, x.tem ? '<span class="selo">baixado</span>' : bt('baixa', 'Baixar', { repo: m.id, versao: x.nome }, x.indicada ? 'b1' : 'b2'))).join('')}</ul>` : vazio('Sem arquivos que a Batuta consiga usar.')}<p><button class="lk" data-link="${esc(v.pagina)}">Página do modelo</button></p></div>`;
	}
	let passeHf = 0;
	function hf(mais) {
		const n = ++passeHf; V.hfBusca = true; if (!mais) { D.hf = { lista: [], mais: '' }; }
		pede('procura', mais ? { mais: D.hf.mais } : { busca: V.busca.hf ?? '', ordem: V.ordem ?? 'downloads' }).then(r => { if (n === passeHf) { D.hf = { lista: [...(mais ? D.hf.lista : []), ...r.lista], mais: r.mais }; V.hfBusca = false; pinta(); } }, e => { if (n === passeHf) { D.hf = { erro: e.message }; V.hfBusca = false; pinta(); } });
	}
	let passeMcp = 0;
	function mcp(mais) {
		const n = ++passeMcp, q = (V.busca.mcp ?? '').trim(); V.mcpBusca = !!q; if (!mais) { D.mcp = null; } if (!q) { pinta(); return; }
		pede('mcpProcura', { busca: q, mais: mais ? D.mcp.mais : '' }).then(r => { if (n === passeMcp) { D.mcp = { lista: [...(mais ? D.mcp.lista : []), ...r.lista], mais: r.mais }; pinta(); } }, e => { if (n === passeMcp) { D.mcp = { erro: e.message }; pinta(); } });
	}

	function pinta() {
		if (!E) { return; }
		$('nav').innerHTML = `${E.eu ? `<button class="eu" data-ir="github">${E.eu.foto ? `<img src="${esc(E.eu.foto)}" alt="" width="24" height="24">` : ''}<span>${esc(E.eu.login)}</span></button>` : ''}${ABAS.filter(([k]) => k !== 'uso' || !E.web).map(([k, t]) => `<button role="tab" aria-selected="${V.aba === k}" data-ir="${k}">${t}</button>`).join('')}`;
		// O foco e o que esta sendo escrito sobrevivem a uma nova pintura.
		const a = document.activeElement, sel = a?.dataset?.busca ? `[data-busca="${a.dataset.busca}"]` : a?.closest?.('[data-form]') && a.name ? `[data-form="${a.closest('[data-form]').dataset.form}"] [name="${a.name}"]` : a?.dataset?.q ? `[data-q="${a.dataset.q}"][data-a="${CSS.escape(a.dataset.a)}"]` : a?.dataset?.ir ? `nav [data-ir="${a.dataset.ir}"]` : '', p = a?.selectionStart;
		const escrito = $$('[data-form] input').map(x => [x.closest('[data-form]').dataset.form, x.name, x.value]), det = $('details')?.open;
		tela.innerHTML = T[V.aba]();
		$$('[data-cor]').forEach(x => { x.style.setProperty('--c', x.dataset.cor); });
		for (const [f, n, v] of escrito) { const x = $(`[data-form="${f}"] [name="${n}"]`); if (x) { x.value = v; } } if (det && $('details')) { $('details').open = true; }
		if (sel) { const x = $(sel); if (x) { x.focus({ preventScroll: true }); if (p !== null && p !== undefined && x.setSelectionRange && x.type !== 'checkbox') { try { x.setSelectionRange(p, p); } catch { /* campo sem cursor */ } } } }
	}
	function vai(a) { if (a === V.aba || !T[a]) { return; } V.aba = a; api.setState({ aba: a }); pede('aba', { aba: a }).catch(() => { }); pinta(); $('main').scrollTop = 0; }
	let tAviso;
	function avisa(t, ruim) { const n = $('#avisa'); n.textContent = t; n.className = ruim ? 'on ruim' : 'on'; clearTimeout(tAviso); tAviso = setTimeout(() => { n.className = ''; }, ruim ? 9000 : 3000); }
	const DEPOIS = { clona: () => { V.marcados.clear(); }, gitConecta: () => { delete D.repos; }, gitSai: () => { delete D.repos; V.marcados.clear(); }, salva: () => { delete D.repos; }, ollamaBaixa: () => { delete D.ollama; }, ollamaApaga: () => { delete D.ollama; }, baixa: () => { V.sub = 'baixados'; }, instala: l => { if (l?.length) { avisa(`${l.length > 1 ? 'Skills instaladas' : 'Skill instalada'}: ${l.join(', ')}`); } } };
	async function faz(q, a, b) {
		if (b) { b.disabled = true; b.classList.add('oc'); }
		try { const r = await pede(q, a); DEPOIS[q]?.(r); pinta(); } catch (e) { if (e.message !== 'parado') { avisa(e.message, true); } } finally { if (b?.isConnected) { b.disabled = false; b.classList.remove('oc'); } }
	}
	document.addEventListener('click', e => {
		const t = e.target.closest('button,[data-ir]'); if (!t || t.disabled) { return; } const d = t.dataset;
		if (d.ir) { vai(d.ir); }
		else if (d.q) { faz(d.q, JSON.parse(d.a), t); }
		else if (d.link) { pede('link', { url: d.link }).catch(() => { }); }
		else if (d.sub) { V.sub = d.sub; pinta(); }
		else if (d.abre) { V.abertos.has(d.abre) ? V.abertos.delete(d.abre) : V.abertos.add(d.abre); pinta(); }
		else if (d.modelo) { const m = d.modelo; if (V.abertos.has(m)) { V.abertos.delete(m); } else { V.abertos.add(m); if (!D['v:' + m] || D['v:' + m].erro) { D['v:' + m] = null; pede('versoes', { repo: m }).then(r => { D['v:' + m] = r; }, x => { D['v:' + m] = { erro: x.message }; }).finally(pinta); } } pinta(); }
		else if (d.de) { if (d.de === 'repos') { D.repos = null; pede('repos', { forca: true }).then(r => { D.repos = r; }, x => { D.repos = { erro: x.message }; }).finally(pinta); } else if (d.de === '1') { for (const k of Object.keys(D)) { if (D[k]?.erro) { delete D[k]; } } } else { delete D[d.de]; } pinta(); }
		else if (d.hf) { delete D.hf; pinta(); } else if (d.hfmais) { hf(true); pinta(); } else if (d.mcpmais) { mcp(true); }
	});
	let tB;
	document.addEventListener('input', e => {
		const b = e.target.dataset.busca; if (!b) { return; } V.busca[b] = e.target.value; clearTimeout(tB);
		if (b === 'hf') { tB = setTimeout(() => { hf(); pinta(); }, 400); } else if (b === 'mcp') { tB = setTimeout(() => mcp(), 400); } else { tB = setTimeout(pinta, 60); }
	});
	document.addEventListener('change', e => {
		const d = e.target.dataset;
		if (d.ordem !== undefined) { V.ordem = e.target.value; hf(); pinta(); } else if (d.filtro) { V[d.filtro] = e.target.checked; pinta(); }
		else if (d.marca) { e.target.checked ? V.marcados.add(d.marca) : V.marcados.delete(d.marca); pinta(); }
		else if (d.conta) { faz('usa', { modelo: `conta/${d.conta}${e.target.value ? '/' + e.target.value : ''}` }); }
	});
	document.addEventListener('submit', e => { e.preventDefault(); const f = e.target, i = $('input', f), v = i.value.trim(); if (v) { const b = $('button', f); faz(f.dataset.form, { [i.name]: v }, b).then(() => { const n = $(`[data-form="${f.dataset.form}"] input`); if (n?.value.trim() === v) { n.value = ''; } }); } });
	document.addEventListener('keydown', e => {
		if (!['ArrowDown', 'ArrowUp'].includes(e.key) || !e.target.closest('nav')) { return; }
		e.preventDefault(); const l = $$('nav button'), n = l.indexOf(document.activeElement); l[(n + (e.key === 'ArrowDown' ? 1 : -1) + l.length) % l.length].focus();
	});
	addEventListener('message', ({ data: m }) => {
		if (m.t === 'r') { const x = espera.get(m.n); espera.delete(m.n); m.erro ? x?.nao(new Error(m.erro)) : x?.ok(m.r); return; }
		if (m.t === 'estado') { const foi = E; E = m; if (!foi && m.aba) { V.aba = m.aba; } if (foi && !!foi.eu !== !!m.eu) { delete D.repos; } pinta(); return; }
		if (m.t === 'aba') { vai(m.aba); return; }
		if (m.t === 'motor') { E.instalando = m; anda('motor', m.feito, m.total, 'baixando'); return; }
		if (m.t === 'local' && m.d && E?.locais) { const l = E.locais.downloads, i = l.findIndex(x => x.id === m.d.id), novo = i < 0 || l[i].estado !== m.d.estado; if (i < 0) { l.push(m.d); } else { l[i] = m.d; } if (novo) { pinta(); } else { anda(m.d.id, m.d.feito, m.d.total, m.d.estado, m.d); } }
	});
	/** So a barra muda enquanto baixa: repintar a tela inteira tiraria o foco e gastaria a toa. */
	function anda(id, f, t, estado, d) { const n = $(`[data-dl="${CSS.escape(id)}"]`); if (!n) { return; } $('small', n).innerHTML = txDl(f, t, estado, d); $('progress', n).value = t ? f / t * 100 : 0; }
	pede('pronto').catch(e => avisa(e.message, true));
})();
