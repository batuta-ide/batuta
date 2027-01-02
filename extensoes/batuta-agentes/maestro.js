'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const { PRONTOS: PROVEDORES, listaModelos } = require('./nucleo/provedores');
const { roda, escolhe, compacta, novoId } = require('./nucleo/agente');
const { reune, valida, sistema } = require('./nucleo/agentes');
const { FERRAMENTAS } = require('./nucleo/ferramentas');
const { ServidorMcp, leConfig, chaveDoCofre } = require('./nucleo/mcp');
const { leJson } = require('./nucleo/texto');
const { dentro, eSegredo } = require('./nucleo/politica');
const { usaComando, paraOPrompt, nomeBom } = require('./nucleo/skills');
const { Locais } = require('./nucleo/locais');
const { Acervo } = require('./acervo');
const { Contas } = require('./contas');
const { Externos } = require('./externo');
const { LEVA } = require('./nucleo/ponte');
const { HostCopia, criaCopia, trazCopia, apagaCopia } = require('./copias');
const { Aft } = require('./aft');
const { Navegador, acha: achaNavegador } = require('./nucleo/navegador');
const { acoes: computador } = require('./nucleo/computador');
const { entra: entraMcp, renova } = require('./nucleo/oauth');
const { decide } = require('./nucleo/politica');
const editor = require('./editor');
const { semChaves } = require('./nucleo/vigia');

const cfg = () => vscode.workspace.getConfiguration('batuta');
const MODOS = { agente: 'Agente', planejar: 'Planejar', perguntar: 'Perguntar' };

/** As fotos pesam: so a conversa aberta guarda as dela no disco. */
function semFotos(c) {
	const b = x => x.type === 'image' ? { type: 'text', text: '[image not kept]' } : x.type === 'tool_result' && Array.isArray(x.content) ? { ...x, content: x.content.map(b) } : x, item = i => { const { imagem: _i, ...r } = i; return r.equipe ? { ...r, equipe: r.equipe.map(s => ({ ...s, itens: s.itens.map(item) })) } : r; };
	return { ...c, itens: c.itens.map(item), mensagens: c.mensagens.map(m => Array.isArray(m.content) ? { ...m, content: m.content.map(b) } : m) };
}

const AFT_DOCS = { servidores: { 'aft-docs': { url: 'https://aft-lang.com.br/mcp' } } };
/** Guarda as conversas, roda os agentes e conta tudo ao painel. */
class Maestro {
	constructor(ctx, host, log) {
		Object.assign(this, { ctx, host, log, conversas: [], atual: '', mcp: [], esperas: new Map(), travas: new Map(), modelos: ctx.globalState.get('modelos', {}), copias: new Map(), navegadores: new Map(), renovando: new Map() });
		this.acervo = new Acervo(ctx, host); this.contas = new Contas(ctx, log); this.externos = Externos ? new Externos(this.contas, log) : { solta() { }, fecha() { } }; this.aft = new Aft(ctx, log);
		if (Locais) {
			this.locais = new Locais(cfg().get('locais.pasta') || vscode.Uri.joinPath(ctx.globalStorageUri, 'locais').fsPath, { log: t => log.info(t), aoMudar: d => this.localMudou(d), opcoes: () => ({ contexto: cfg().get('locais.contexto'), minutosParado: cfg().get('locais.minutosParado'), simultaneos: cfg().get('locais.simultaneos'), vulkan: cfg().get('locais.placaDeVideo') === 'vulkan', argumentos: cfg().get('locais.argumentos') }) });
		}
		this.mudou = new vscode.EventEmitter();
		this.evento = this.mudou.event;
		this.pronto = this.carrega();
	}
	diz(m) { this.mudou.fire(m); }
	/** Navegador e computador nao dependem de uma pasta; so do aplicativo e, havendo pasta, da confianca nela. */
	get podeForaDaPasta() { return !!maquina.existe && (this.host.podeRodar || !this.host.pasta); }
	/** Um canto vazio para o programa de uma conta abrir quando nao ha pasta aberta. */
	async canto() { if (this.host.raiz || !maquina.existe) { return ''; } const u = vscode.Uri.joinPath(this.ctx.globalStorageUri, 'sem-pasta'); await vscode.workspace.fs.createDirectory(u); return u.fsPath; }

	/* ---- provedores, chaves e modelos ---- */
	provedores() {
		const meus = (cfg().get('provedores') ?? []).filter(p => p?.id && p?.url).map(p => ({ tipo: 'openai', nome: p.id, ...p }));
		return [...PROVEDORES.filter(p => !meus.some(m => m.id === p.id) && (!p.interno || this.locais)), ...meus];
	}
	localMudou(d) { this.diz({ t: 'local', d: d && { ...d, controle: undefined } }); if (!d || d.estado === 'pronto') { if (this.locais) { this.modelos.local = this.locais.lista().map(m => m.id); if (!this.modelos.local.length) { delete this.modelos.local; } void this.ctx.globalState.update('modelos', this.modelos); } this.resumo(); } }
	chaveDe(p) { return p.interno ? Promise.resolve('') : this.ctx.secrets.get(`batuta.chave.${p.id}.${new URL(p.url).host}`); }
	async guardaChave(p, valor) {
		const k = `batuta.chave.${p.id}.${new URL(p.url).host}`;
		if (valor) { await this.ctx.secrets.store(k, valor); } else { await this.ctx.secrets.delete(k); }
	}
	async acha(modelo) {
		const m = modelo || cfg().get('modelo') || this.ctx.globalState.get('modelo') || '';
		const i = m.indexOf('/');
		if (m.startsWith('conta/')) { const [, id, ...resto] = m.split('/'), conta = this.contas.acha(id); return conta ? { externo: true, conta, modelo: resto.join('/'), nome: m } : null; }
		const p = this.provedores().find(x => x.id === m.slice(0, i));
		if (!p) { return null; }
		const chave = await this.chaveDe(p);
		if (!chave && !p.semChave) { return null; }
		return { provedor: p, modelo: m.slice(i + 1), chave: chave ?? '', nome: m };
	}
	/** O motor dos modelos locais so abre quando alguem vai usar. */
	async prepara(m, estado) {
		if (!m?.provedor?.interno) { return m; }
		if (!this.locais.url) { estado?.('Abrindo o motor local'); }
		return { ...m, provedor: { ...m.provedor, url: `${await this.locais.liga()}/v1` }, chave: this.locais.chave };
	}
	/** Nome curto de um modelo, como a pessoa ve. */
	nomeDoModelo(n) { if (!n) { return ''; } if (n.startsWith('conta/')) { const [, id, ...x] = n.split('/'), c = this.contas.acha(id); return `${c?.nome ?? id}${x.length ? `: ${c?.modelos?.find(y => y.id === x.join('/'))?.nome ?? x.join('/')}` : ''}`; } return n.split('/').pop(); }
	gastou(nome, u) {
		const t = { ...this.ctx.globalState.get('gasto', {}) }, dia = new Date().toLocaleDateString('sv'), d = { ...t[dia] }, x = d[nome] ?? [0, 0, 0];
		d[nome] = [x[0] + (u.entrada || 0), x[1] + (u.saida || 0), x[2] + 1]; t[dia] = d;
		for (const k of Object.keys(t).sort().slice(0, -90)) { delete t[k]; }
		void this.ctx.globalState.update('gasto', t);
	}
	async usaModelo(m) {
		await this.ctx.globalState.update('modelo', m);
		if (cfg().get('modelo')) { await cfg().update('modelo', undefined, vscode.ConfigurationTarget.Global); }
		this.resumo();
	}
	/** Pergunta os modelos a cada provedor que ja tem chave. */
	async atualizaModelos(so) {
		const erros = [];
		await Promise.all(this.provedores().filter(p => !so || p.id === so).map(async p => {
			if (p.interno) { const l = this.locais.lista().map(m => m.id); if (l.length) { this.modelos.local = l; } else { delete this.modelos.local; } return; }
			const chave = await this.chaveDe(p);
			if (!chave && !p.semChave) { delete this.modelos[p.id]; return; }
			try { this.modelos[p.id] = await listaModelos(p, chave, AbortSignal.timeout(p.semChave ? 1500 : 15000)); }
			catch (e) { if (!p.semChave) { erros.push(e.message); this.modelos[p.id] ??= p.modelos ?? []; } else { delete this.modelos[p.id]; } }
		}));
		await this.ctx.globalState.update('modelos', this.modelos);
		this.resumo();
		return erros;
	}

	/* ---- agentes, regras e MCP do projeto ---- */
	async leDoProjeto(c) { if (!this.host.pasta || !vscode.workspace.isTrusted) { return null; } try { return await this.host.ler(c); } catch { return null; } }
	async agentes() {
		const md = (await this.acervo.tudo()).agentes, junta = l => reune([...md, ...l]);
		const t = await this.leDoProjeto('.batuta/agentes.json');
		if (!t) { this.erroAgentes = ''; return junta([]); }
		try {
			const j = leJson(t), { bons, erros } = valida(Array.isArray(j) ? j : j.agentes ?? []);
			this.erroAgentes = erros.join(' ');
			return junta(bons);
		} catch (e) { this.erroAgentes = `.batuta/agentes.json não é um JSON válido: ${e.message}`; return junta([]); }
	}
	async regras(soNossas) {
		const o = [], minhas = cfg().get('regras');
		if (minhas) { o.push(`## Rules of the user\n${minhas}`); }
		for (const c of ['.batuta/regras.md', '.batuta/memoria.md', ...(soNossas ? [] : ['AGENTS.md', 'CLAUDE.md', '.cursorrules'])]) {
			const t = await this.leDoProjeto(c);
			if (t?.trim()) { o.push(`## ${c}\n${t.slice(0, 40000)}`); }
		}
		if (!soNossas && vscode.workspace.isTrusted && this.host.pasta) {
			for (const c of (await this.host.listar('.cursor/rules/*.mdc', 20).catch(() => []))) {
				const t = await this.leDoProjeto(c);
				if (t && /alwaysApply:\s*true/.test(t)) { o.push(`## ${c}\n${t.slice(0, 20000)}`); }
			}
		}
		return o.join('\n\n');
	}
	/* ---- entrar nas integracoes pelo navegador: o acesso fica no cofre, preso ao endereco ---- */
	acessoMcp(url, forca) {
		const k = `batuta.mcp.oauth.${url}`; if (this.renovando.has(k)) { return this.renovando.get(k); }
		const p = (async () => { const g = await this.ctx.secrets.get(k); if (!g || !renova) { return ''; } const t = JSON.parse(g), n = await renova(t, forca); if (n !== t) { await this.ctx.secrets.store(k, JSON.stringify(n)); } return n.acesso; })().finally(() => this.renovando.delete(k)); this.renovando.set(k, p); return p;
	}
	async entraMcp(nome, sinal) {
		const s = this.mcp.find(x => x.nome === nome); if (!s?.cfg.url || !entraMcp) { throw new Error('Esta integração não usa login pelo navegador.'); }
		await this.ctx.secrets.store(`batuta.mcp.oauth.${s.cfg.url}`, JSON.stringify(await entraMcp(s.cfg.url, u => vscode.env.openExternal(vscode.Uri.parse(u, true)), { cabecalho: s.desafio, sinal }))); await s.liga(); await this.resumo(); if (s.estado !== 'ligado') { throw new Error(`${nome}: ${s.erro}`); }
	}
	/** O navegador de um agente. Cada conversa, e cada agente de uma equipe, tem a sua janela. */
	navegador(dono = this) {
		let n = this.navegadores.get(dono); if (n) { return n; } if (!Navegador || !this.podeForaDaPasta) { throw new Error('O navegador do agente precisa do aplicativo no computador.'); }
		const usados = new Set([...this.navegadores.values()].map(x => x.lugar)); let i = 0; while (usados.has(i)) { i++; }
		n = new Navegador({ pasta: vscode.Uri.joinPath(this.ctx.globalStorageUri, 'navegador', String(i)).fsPath, programa: cfg().get('navegador.programa'), escondido: cfg().get('navegador.mostrar') === false, largura: 1280, altura: 860 }); n.lugar = i; this.navegadores.set(dono, n); return n;
	}
	fechaNavegador(dono) { this.navegadores.get(dono)?.fecha(); this.navegadores.delete(dono); }
	async ligaMcp(pedido) {
		for (const s of this.mcp) { s.para(); }
		this.mcp = [];
		const fontes = [cfg().get('mcp') ?? {}], minha = fontes[0];
		this.mcpConfig = []; const t = await this.leDoProjeto('.batuta/mcp.json');
		if (t) {
			let j;
			try { j = leJson(t); } catch (e) { this.diz({ t: 'aviso', texto: `.batuta/mcp.json não é um JSON válido: ${e.message}` }); }
			// Programa escolhido pelo projeto so roda depois de um sim, e de outro sim se o arquivo mudar.
			const marca = `mcp:${this.host.pasta.uri}:${JSON.stringify(j ?? null)}`;
			if (j && leConfig(j).length) {
				if (this.ctx.globalState.get('mcpAceito', []).includes(marca)) { fontes.push(j); }
				else if (pedido) {
					const nomes = leConfig(j).map(x => `${x.nome}: ${x.cfg.url ?? [x.cfg.comando, ...x.cfg.args].join(' ')}`).join('\n');
					if (await vscode.window.showWarningMessage('Este projeto quer ligar servidores MCP. Eles rodam programas neste computador.', { modal: true, detail: nomes }, 'Ligar') === 'Ligar') {
						await this.ctx.globalState.update('mcpAceito', [...this.ctx.globalState.get('mcpAceito', []), marca].slice(-50));
						fontes.push(j);
					}
				} else { this.mcpEspera = true; }
			}
		}
		// Projeto em Aft: a documentacao da linguagem vem junto. So leitura, e sai com "batuta.aft.documentacao" desligado.
		if (cfg().get('aft.documentacao') !== false && this.host.pasta && !fontes.some(f => leConfig(f).some(x => x.nome === 'aft-docs')) && await this.projetoAft()) { fontes.unshift(AFT_DOCS); }
		// Duas ligacoes ao mesmo tempo deixariam programas orfaos: a mais nova vale.
		const vez = this.vezMcp = (this.vezMcp ?? 0) + 1;
		const l = this.mcpConfig = fontes.flatMap(f => leConfig(f).map(x => ({ ...x, deQuem: f === minha || f === AFT_DOCS ? 'pessoa' : 'projeto' })));
		// Senhas ficam no cofre: "${chave:nome}" so e trocada na lista da propria pessoa, nunca na de um projeto.
		for (const x of l.filter(y => y.deQuem === 'pessoa')) { for (const k of ['env', 'headers']) { for (const [n, v] of Object.entries(x.cfg[k] ?? {})) { const m = /\$\{chave:([\w./-]+)\}/.exec(v); if (m) { x.cfg[k] = { ...x.cfg[k], [n]: v.replace(m[0], await this.segredoMcp(chaveDoCofre(m[1], x.nome, x.cfg, l.map(y => y.nome)), x.nome)) }; } } } }
		const novos = await Promise.all(l.map(({ nome, cfg: c, deQuem }) => Object.assign(new ServidorMcp(nome, c, this.host.raiz || undefined, this.host.podeRodar || !this.host.raiz ? maquina : null, { acesso: c.url ? f => this.acessoMcp(c.url, f) : undefined, aoMudar: () => this.resumo() }), { deQuem }).liga()));
		if (vez !== this.vezMcp) { for (const s of novos) { s.para(); } return; } this.mcp = novos;
		for (const s of this.mcp.filter(x => x.estado === 'erro')) { this.log.warn(`MCP ${s.nome}: ${s.erro}`); }
		this.resumo();
	}

	async projetoAft() { return !!(await vscode.workspace.findFiles(new vscode.RelativePattern(this.host.pasta, '{aft.toml,*.aft,src/**/*.aft}'), '**/node_modules/**', 1).then(l => l.length, () => 0)); }
	async segredoMcp(k, nome) { if (!k) { this.log.warn(`MCP ${nome}: pediu a chave de outro serviço e ficou sem.`); return ''; } return await this.ctx.secrets.get(k) ?? ''; }

	/* ---- conversas ---- */
	conversa(id = this.atual) { return this.conversas.find(c => c.id === id); }
	nova(agente = 'Regente', forca) {
		const vazia = forca ? undefined : this.conversas.find(c => !c.itens.length && c.nomeAgente === agente && !c.copia);
		const c = vazia ?? { id: novoId('c'), titulo: 'Nova conversa', nomeAgente: agente, modo: cfg().get('modoInicial') ?? 'agente', itens: [], mensagens: [], voltas: [], plano: [], uso: { entrada: 0, saida: 0, contexto: 0 }, quando: Date.now(), fila: [] };
		if (!vazia) { this.conversas.unshift(c); }
		this.atual = c.id;
		this.resumo(true);
		return c;
	}
	get arquivo() { const b = this.ctx.storageUri ?? this.ctx.globalStorageUri; return vscode.Uri.joinPath(b, 'conversas.json'); }
	async carrega() {
		try {
			const j = JSON.parse(new TextDecoder().decode(await vscode.workspace.fs.readFile(this.arquivo)));
			this.conversas = j.conversas ?? [];
			for (const c of this.conversas) { c.fila = []; c.trabalhando = false; for (const i of c.itens) { if (['rodando', 'esperando', 'escrevendo'].includes(i.estado)) { i.estado = 'cancelado'; } } this.remenda(c); }
			this.atual = this.conversa(j.atual)?.id ?? this.conversas[0]?.id ?? '';
		} catch { /* primeira vez */ }
		if (!this.conversas.length) { this.nova(); }
	}
	/** Se o editor fechou no meio de uma ferramenta, a chamada precisa de uma resposta. */
	remenda(c) {
		const u = c.mensagens.at(-1);
		const soltas = u?.role === 'assistant' && Array.isArray(u.content) ? u.content.filter(b => b.type === 'tool_use') : [];
		if (soltas.length) { c.mensagens.push({ role: 'user', content: soltas.map(b => ({ type: 'tool_result', tool_use_id: b.id, is_error: true, content: 'Interrupted. It may have happened in part.' })) }); }
	}
	guarda() {
		return this.gravando = (this.gravando ?? Promise.resolve()).then(async () => {
			const l = this.conversas.filter(c => c.itens.length).slice(0, cfg().get('conversasGuardadas') ?? 60)
				.map(({ fila, trabalhando, controle, passo, ...c }) => c.id === this.atual ? c : semFotos(c));
			await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(this.arquivo, '..'));
			await vscode.workspace.fs.writeFile(this.arquivo, new TextEncoder().encode(JSON.stringify({ atual: this.atual, conversas: l })));
		}).catch(e => this.log.error(`Não consegui guardar as conversas: ${e.message}`));
	}
	/** Onde esta conversa trabalha: na pasta aberta ou numa copia separada. */
	hostDe(c) { if (!c?.copia) { return this.host; } let h = this.copias.get(c.copia.pasta); if (!h) { h = new HostCopia(c.copia); this.copias.set(c.copia.pasta, h); } return h; }
	async resumo(cheio) {
		const c = this.conversa(), agentes = await this.agentes(), m = await this.acha(c?.modelo), acervo = await this.acervo.tudo();
		this.diz({
			t: 'estado', cheio: !!cheio, atual: this.atual,
			conversas: this.conversas.map(x => ({ id: x.id, titulo: x.titulo, agente: x.nomeAgente, trabalhando: !!x.trabalhando, espera: x.itens.some(i => i.estado === 'esperando'), quando: x.quando, vazia: !x.itens.length, copia: !!x.copia, feita: !!x.feita, arquivos: new Set(x.voltas.flatMap(v => Object.entries(v.arquivos).filter(([, a]) => !a.aceito).map(([k]) => k))).size })),
			conversa: c && { id: c.id, titulo: c.titulo, agente: c.nomeAgente, modo: c.modo, trabalhando: !!c.trabalhando, passo: c.passo ?? '', uso: c.uso, plano: c.plano, mudancas: this.mudancas(c), itens: cheio ? c.itens : undefined, modelo: c.modelo, fila: c.fila.length, copia: c.copia && { ramo: c.copia.ramo, pasta: c.copia.pasta, fica: !!c.copia.fica }, meta: c.meta ?? '' },
			agentes: agentes.map(a => ({ nome: a.nome, cor: a.cor, descricao: a.descricao })), erroAgentes: this.erroAgentes, modos: MODOS, modelo: m?.nome ?? '', modeloNome: this.nomeDoModelo(m?.nome), temChave: !!m, externo: !!m?.externo, eu: this.eu && { login: this.eu.login, foto: this.eu.foto }, podeCopiar: this.host.podeRodar,
			atalhos: [...acervo.comandos.map(x => ['/' + x.nome, x.descricao]), ...acervo.skills.filter(x => x.ligada).map(x => ['/' + x.nome, x.descricao.slice(0, 160)]), ...this.mcp.flatMap(s => s.estado === 'ligado' ? s.pedidos.map(p => [`/${s.nome}:${p.name}`, (p.description ?? p.title ?? '').slice(0, 160)]) : [])].slice(0, 200),
			esforco: cfg().get('esforco'), aprovacao: cfg().get('aprovacao.modo'), pasta: this.host.pasta?.name ?? '', confia: vscode.workspace.isTrusted,
			mcp: this.mcp.map(s => ({ nome: s.nome, estado: s.estado, erro: s.erro, total: s.ferramentas.length })), mcpEspera: !!this.mcpEspera, limite: cfg().get('contexto.limite'),
		});
	}

	/* ---- mandar uma mensagem ---- */
	async manda(texto, { anexos = [], conversa } = {}) {
		await this.pronto;
		const c = conversa ?? this.conversa() ?? this.nova();
		texto = String(texto ?? '').trim();
		if (!texto && !anexos.length) { return; }
		if (/^\/compactar\b/.test(texto)) { return this.compacta(c); }
		if (/^\/meta\b/.test(texto)) { return this.poeMeta(c, texto.slice(5).trim()); }
		const partes = await this.monta(await this.atalho(texto, anexos), anexos, c);
		const item = { id: novoId('i'), tipo: 'usuario', texto, anexos: anexos.map(a => a.nome) };
		if (c.trabalhando) { c.fila.push({ partes, item }); this.poe(c, { ...item, naFila: true }); this.resumo(); return; }
		if (!c.itens.length) { c.titulo = texto.split('\n')[0].slice(0, 60) || anexos[0]?.nome || 'Conversa'; }
		const volta = { item: item.id, mensagens: c.mensagens.length, arquivos: {} }; c.feita = undefined;
		c.plano = [];
		c.voltas.push(volta);
		c.mensagens.push({ role: 'user', content: partes });
		this.poe(c, item);
		return this.trabalha(c, volta);
	}
	/** "/nome resto": um comando vira o texto dele; uma skill entra inteira junto do pedido. */
	async atalho(texto, anexos) {
		const m = /^\/([\w:.-]+)(?:\s+([\s\S]*))?$/.exec(texto); if (!m) { return texto; }
		const [sv, ...pd] = m[1].split(':'), servidor = pd.length && this.mcp.find(x => x.nome === sv && x.estado === 'ligado'); if (servidor) { return await servidor.pedido(pd.join(':'), m[2]?.trim() ?? '') || texto; }
		const { comandos, skills } = await this.acervo.tudo(), c = comandos.find(x => x.nome === m[1]);
		if (c) { return usaComando(c, m[2] ?? ''); }
		const s = skills.find(x => x.nome === m[1]); if (!s) { return texto; }
		anexos.push({ tipo: 'texto', nome: `skill ${s.nome}`, texto: await this.acervo.usa(s.nome) });
		return m[2]?.trim() || `Use a skill ${s.nome} neste projeto.`;
	}
	/** Junta ao texto o modo, os arquivos citados com @ e os anexos. */
	async monta(texto, anexos, c) {
		const p = [], vistos = new Set(), host = this.hostDe(c);
		const cita = async (caminho, linhas) => {
			const k = dentro(caminho);
			if (!k || vistos.has(k + (linhas ?? ''))) { return; }
			vistos.add(k + (linhas ?? ''));
			if (eSegredo(k)) { p.push({ type: 'text', text: `<file path="${k}">Not attached: it usually holds secrets. Use read_file, and the user will be asked.</file>` }); return; }
			let t = await host.ler(k).catch(() => null);
			if (t === null || t.includes('\0')) { return; }
			if (linhas) { const [a, b] = linhas; t = t.split(/\r?\n/).slice(a - 1, b).join('\n'); }
			p.push({ type: 'text', text: `<file path="${k}"${linhas ? ` lines="${linhas.join('-')}"` : ''}>\n${t.slice(0, 80000)}${t.length > 80000 ? '\n[cut: use read_file for the rest]' : ''}\n</file>` });
		};
		for (const a of anexos) {
			if (a.tipo === 'imagem') { p.push({ type: 'image', source: { type: 'base64', media_type: a.formato, data: a.dados } }); }
			else if (a.tipo === 'arquivo') { await cita(a.caminho, a.linhas); }
			else if (a.tipo === 'texto') { p.push({ type: 'text', text: `<context name="${a.nome}">\n${a.texto.slice(0, 80000)}\n</context>` }); }
		}
		const junto = (nome, t) => { if (t) { p.push({ type: 'text', text: `<context name="${nome}">\n${t.slice(0, 60000)}\n</context>` }); } };
		for (const m of texto.matchAll(/(?:^|\s)@([^\s@]+)/g)) {
			const x = m[1].replace(/[.,;:!?)]+$/, '');
			if (x === 'git') { junto('git', host.podeRodar ? await maquina.gitDiff(host.raiz).catch(e => e.message) : ''); }
			else if (x === 'terminal') { junto('terminal', semChaves(this.terminais?.ler(3) ?? '') || 'The user has not run anything in the terminal yet.'); }
			else if (x === 'atividade') { junto('recent activity', semChaves(await this.atividade?.texto(20) ?? '') || 'Nothing recent.'); }
			else if (x === 'problemas') { junto('problems', (await host.diagnosticos().catch(() => [])).join('\n') || 'No problems reported.'); }
			else if (x.endsWith('/')) { const k = dentro(x); if (k) { junto(`folder ${k}`, (await host.listar(`${k}/**/*`, 400).catch(() => [])).join('\n')); } }
			else { await cita(x); }
		}
		const ed = vscode.window.activeTextEditor;
		if (ed && !c.copia && cfg().get('contexto.arquivoAberto') && this.host.pasta && vscode.workspace.getWorkspaceFolder(ed.document.uri)) {
			const k = vscode.workspace.asRelativePath(ed.document.uri, false), s = ed.selection;
			p.push({ type: 'text', text: `<editor open="${k}" cursor_line="${s.active.line + 1}"${s.isEmpty ? '' : ` selected_lines="${s.start.line + 1}-${s.end.line + 1}"`}/>` });
		}
		if (c.modo !== c.modoDito) {
			c.modoDito = c.modo;
			p.push({ type: 'text', text: `<mode>${{ agente: 'agent: you may change files and run commands', planejar: 'plan: read only. Investigate and deliver a numbered plan with the files to change and how to verify. Do not change anything', perguntar: 'ask: read only. Answer the question' }[c.modo]}</mode>` });
		}
		p.push({ type: 'text', text: texto || 'Veja o anexo.' });
		return p;
	}
	/** "/meta npm test": o agente so termina quando este comando passar. */
	async poeMeta(c, comando) {
		if (comando && !this.hostDe(c).podeRodar) { throw new Error('A meta roda um comando: precisa de uma pasta de confiança neste computador.'); }
		c.meta = comando || undefined; this.poe(c, { id: novoId('i'), tipo: 'aviso', texto: comando ? `Meta desta conversa: o agente só termina quando "${comando}" passar. Agora diga o que ele deve fazer.` : 'Meta retirada.' }); await this.guarda(); await this.resumo();
	}
	/** A hora de cada passo, para o rastro. O tempo de uma ferramenta comeca quando ela roda, e nao quando espera o sim. */
	marca(i) { i.de ??= Date.now(); if (i.tipo === 'ferramenta' && i.estado !== i.era) { if (i.estado === 'rodando') { i.de = Date.now(); } else if (['feito', 'erro', 'negado', 'cancelado'].includes(i.estado)) { i.ate = Date.now(); } i.era = i.estado; } }
	poe(c, i) { this.marca(i); c.itens.push(i); c.quando = Date.now(); this.diz({ t: 'item', c: c.id, item: i }); }

	politica() {
		const a = cfg().get('aprovacao') ?? {};
		return { modo: vscode.workspace.isTrusted ? a.modo : 'perguntar', permitidos: a.comandosPermitidos, bloqueados: a.comandosBloqueados, dominios: a.sitesPermitidos, mcpPermitidos: a.mcpPermitidos };
	}
	async trabalha(c, volta) {
		const agentes = await this.agentes();
		const agente = agentes.find(a => a.nome === c.nomeAgente) ?? agentes[0];
		let m = await this.acha(c.modelo || agente.modelo);
		if (!m) {
			c.mensagens.length = volta.mensagens; c.voltas.pop();
			this.poe(c, { id: novoId('i'), tipo: 'semchave', texto: 'Para conversar, entre com a conta de IA que você já tem (Claude, ChatGPT, Gemini, Grok e outras), cole uma chave, ou baixe um modelo que roda neste computador.' });
			this.resumo(); return;
		}
		c.trabalhando = true; c.controle = new AbortController(); c.passo = 'Pensando'; this.resumo();
		vscode.commands.executeCommand('setContext', 'batuta.trabalhando', true);
		try {
			m = await this.prepara(m, x => this.passo(c, x)); if (m.externo) { this.cantoPronto = await this.canto(); }
			if (!m.externo && c.uso.contexto > (cfg().get('contexto.limite') ?? 150000) && c.mensagens.length > 4) { await this.resume(c, m, volta); }
			if (!m.externo && (!c.sistema || c.sistemaDe !== agente.nome)) {
				c.sistema = await this.montaSistema(agente, agentes, true, c); c.sistemaDe = agente.nome;
			}
			const d = this.dependencias(c, agente, agentes, m, volta, { delega: true, sinal: c.controle.signal });
			let r, voltas = 0;
			for (;;) {
				r = m.externo ? await this.comFolego(c, d) : await roda(c, d);
				if (r.fim === 'parado') { break; }
				if (!c.fila.length) {
					const falhou = voltas < (c.meta ? 12 : 3) && r.fim === 'fim' && await this.confereNoFim(c, volta, d); if (!falhou) { break; }
					voltas++; c.mensagens.push({ role: 'user', content: [{ type: 'text', text: falhou }] }); continue;
				}
				const f = c.fila.splice(0); this.saiuDaFila(c, f);
				c.mensagens.push({ role: 'user', content: f.flatMap(x => x.partes) });
			}
			c.fila = [];
			if (r.fim === 'parado') { this.poe(c, { id: novoId('i'), tipo: 'aviso', texto: 'Parado por você.' }); }
		} catch (e) {
			this.log.error(e.stack ?? String(e));
			this.poe(c, { id: novoId('i'), tipo: 'erro', texto: e.message ?? String(e), repetir: true, entrar: e.entrar });
		} finally {
			this.remenda(c);
			c.trabalhando = false; c.controle = undefined; c.passo = '';
			vscode.commands.executeCommand('setContext', 'batuta.trabalhando', this.conversas.some(x => x.trabalhando));
			await this.guarda(); this.resumo();
			if (c.id !== this.atual || !vscode.window.state.focused) { this.diz({ t: 'terminou', c: c.id, titulo: c.titulo }); }
		}
	}
	/** O programa de uma conta as vezes cai ou perde a sessao entre um pedido e outro. Se ele ainda nao fez nada, recomeca uma vez, com a conversa junto. */
	async comFolego(c, d) {
		const n = c.itens.length;
		try { return await this.rodaExterno(c, d); }
		catch (e) {
			if (e.entrar || d.sinal.aborted || c.itens.length > n) { throw e; }
			this.log.warn(`${d.conta.nome} falhou antes de começar (${e.message}). Tentando de novo.`); this.passo(c, `Reabrindo ${d.conta.nome}`);
			this.externos.solta(c.id, true); c.sessaoExterna = undefined; c.externoAte = 0; return this.rodaExterno(c, d);
		}
	}
	/** Uma volta com o programa de uma conta (Claude, Gemini, Grok...). A conversa continua sendo da Batuta. */
	async rodaExterno(c, d) {
		const partes = c.mensagens.at(-1).content, feito = c.externoAte ?? 0;
		const r = await this.externos.roda(c, typeof partes === 'string' ? [{ type: 'text', text: partes }] : partes, { ...d, contexto: novo => this.contextoExterno(c, d, novo ? 0 : feito, novo) });
		c.mensagens.push({ role: 'assistant', content: [{ type: 'text', text: r.texto || '(sem texto)' }] }); c.externoAte = c.mensagens.length;
		return r;
	}
	async contextoExterno(c, d, desde, novo) {
		const o = [], diz = b => b.type === 'text' ? b.text : b.type === 'tool_use' ? `[${b.name} ${JSON.stringify(b.input).slice(0, 300)}]` : '';
		if (novo) {
			const papel = d.agente.instrucoes, regras = await this.regras(true), idioma = cfg().get('idiomaDasRespostas'), nossas = (d.ferramentas ?? []).filter(f => !f.mcp && LEVA.has(f.name)), skills = nossas.some(f => f.name === 'use_skill') ? paraOPrompt(await this.acervo.skills()) : '', equipe = nossas.some(f => f.name === 'delegate') ? (await this.agentes()).filter(a => a.nome !== d.agente.nome) : [];
			const l = [nossas.length && `You work inside Batuta, a code editor, and the user is looking at it. Besides your own tools, the MCP server whose name starts with "batuta" gives you: ${nossas.map(f => f.name).join(', ')}. They act on the real window, browser, computer and terminal of the user. When a request needs them, load and call them: do not say you cannot. Batuta itself asks the user for permission when needed.`, equipe.length && `Agents you can call with delegate:\n${equipe.map(a => `- ${a.nome}: ${a.descricao}`).join('\n')}`, skills && `Skills (load with use_skill):\n${skills}`, !this.host.pasta && 'No folder is open in the editor. Use the batuta tools; to work on files, ask the user to open a folder.', papel && `Your role in this session (${d.agente.nome}): ${papel}`, idioma && `Reply in ${idioma}.`, regras && `Rules of the user and of the project:\n${regras}`].filter(Boolean); if (l.length) { o.push({ type: 'text', text: `<instructions>\n${l.join('\n\n')}\n</instructions>` }); }
		}
		const antes = c.mensagens.slice(desde, -1).map(m => `${m.role === 'user' ? 'User' : 'Agent'}: ${typeof m.content === 'string' ? m.content : m.content.map(diz).filter(Boolean).join('\n')}`).join('\n\n');
		if (antes.trim()) { o.push({ type: 'text', text: `<earlier_in_this_conversation>\n${antes.slice(-60000)}\n</earlier_in_this_conversation>` }); }
		return o;
	}
	/** Gancho "aoTerminar": roda a conferencia da pessoa e, se falhar, devolve o resultado ao agente. */
	async confereNoFim(c, volta, d) {
		const t = c.meta || cfg().get('ganchos')?.aoTerminar, host = this.hostDe(c);
		if (!t || c.modo !== 'agente' || !host.podeRodar || d.sinal.aborted || (!c.meta && !Object.keys(volta.arquivos).length) || volta.conferido === JSON.stringify(volta.arquivos)) { return ''; }
		volta.conferido = undefined;
		const i = { id: novoId('i'), tipo: 'ferramenta', nome: 'run_command', rotulo: c.meta ? 'Conferir a meta' : 'Conferir no fim', resumo: t, estado: 'rodando' }; this.poe(c, i); this.passo(c, 'Conferindo');
		const x = await (d.terminal ?? ((y, o) => host.comando(y, o)))(t, { limite: 900000, sinal: d.sinal, aoSair: y => { i.saida = ((i.saida ?? '') + y).slice(-20000); this.diz({ t: 'muda', c: c.id, item: i }); } });
		i.nota = { codigo: x.codigo }; i.estado = x.codigo ? 'erro' : 'feito'; this.diz({ t: 'muda', c: c.id, item: i });
		if (!x.codigo || !c.meta) { volta.conferido = JSON.stringify(volta.arquivos); }
		return x.codigo && !d.sinal.aborted ? `The check the user runs at the end failed.\n$ ${t}\n${x.saida.slice(-20000)}\n[exit code ${x.codigo}]\nFix the cause.` : '';
	}
	async montaSistema(agente, agentes, delega, c) {
		const skills = paraOPrompt(await this.acervo.skills());
		return this.regras().then(regras => sistema({ agente, agentes, skills, aft: this.aft.existe && this.hostDe(c).podeRodar, delega: delega && !agente.ferramentas, projeto: this.host.pasta?.name, so: typeof process !== 'undefined' && process.platform ? `${process.platform} ${process.arch}${process.platform === 'win32' ? ' (run_command uses cmd.exe)' : ''}` : 'browser', regras, idioma: cfg().get('idiomaDasRespostas') }));
	}
	saiuDaFila(c, l) { for (const { item } of l) { const i = c.itens.find(x => x.id === item.id); if (i) { delete i.naFila; this.diz({ t: 'muda', c: c.id, item: i }); } } }

	/** Tudo que o laco do agente precisa. "pai" existe quando e um agente chamado por outro. */
	dependencias(c, agente, agentes, m, volta, { delega, sinal, pai }) {
		const host = this.hostDe(c), d0 = this.cantoPronto;
		return {
			...m, agente, esforco: agente.esforco ?? cfg().get('esforco'), maximo: cfg().get('maximoDeSaida') || 0, sinal, host, mcp: this.mcpConfig ?? [],
			maxPassos: cfg().get('agentes.maximoDePassos') ?? 80,
			ferramentas: escolhe(agente, { extras: this.mcp.flatMap(s => s.estado === 'ligado' ? s.comoFerramentas() : []), delega, semPasta: !host.pasta, maquina: host.podeRodar || this.podeForaDaPasta, aft: this.aft.existe, skills: !!this.acervo.guardado?.skills.some(x => x.ligada), navegador: !!Navegador && cfg().get('navegador.ligado') !== false && !!achaNavegador(cfg().get('navegador.programa')), computador: !!computador && this.podeForaDaPasta && (!!cfg().get('computador.ligado') || agente.nome === 'Jarvis'), editor: !c.copia && !!this.terminais }).filter(f => !pai || !['ask_user', 'update_plan'].includes(f.name)),
			modo: () => c.modo, politica: () => this.politica(), decideArquivo: k => decide({ tipo: 'editar', alvo: k }, this.politica(), c.modo).d,
			// Na copia separada o comando roda escondido, na pasta dela.
			terminal: c.copia || !this.terminais ? undefined : (t, o) => this.terminais.roda(t, o), lerTerminal: (n, f) => this.terminais.ler(n, f), atividade: n => this.atividade.texto(n), automacao: (e, g) => this.automacoes.usa(e, g),
			navegador: () => this.navegador(pai ?? c), computador, editor, semPasta: d0, computadorLigado: () => !!cfg().get('computador.ligado'), ligaComputador: () => cfg().update('computador.ligado', true, vscode.ConfigurationTarget.Global),
			item: i => { this.poe(c, i); if (i.tipo === 'ferramenta') { this.passo(c, i.rotulo); } },
			delta: (i, texto) => { this.diz({ t: 'delta', c: c.id, id: i.id, texto }); if (i.tipo === 'texto') { this.passo(c, 'Escrevendo'); } },
			fecha: i => { if (!pai) { this.diz({ t: 'fecha', c: c.id, id: i.id }); } },
			muda: i => { this.marca(i); this.diz({ t: 'muda', c: c.id, item: i }); },
			uso: u => { this.gastou(m.nome, u); c.uso.entrada += u.entrada; c.uso.saida += u.saida; if (!pai) { c.uso.contexto = u.entrada + u.saida; } this.diz({ t: 'uso', c: c.id, uso: c.uso }); },
			medida: u => { if (!pai) { c.uso.contexto = u.used; c.uso.tamanho = u.size; c.uso.custo = u.cost; this.diz({ t: 'uso', c: c.id, uso: c.uso }); } },
			registra: (k, antes, depois) => this.registra(c, volta, k, antes, depois), skill: (n, a) => this.acervo.usa(n, a), lembra: x => this.memoriza(host, c, volta, x),
			aft: (a, x) => this.aft.usa(a, x, host.raiz, sinal),
			estado: x => this.passo(c, x), guarda: () => this.guarda(),
			plano: p => { c.plano = p; this.diz({ t: 'plano', c: c.id, plano: p }); },
			recados: () => { if (pai || !c.fila.length) { return []; } const f = c.fila.splice(0); this.saiuDaFila(c, f); return f.flatMap(x => x.partes); },
			grava: (k, antes, depois) => this.grava(c, volta, k, antes, depois),
			aprova: (i, acao) => this.espera(c, i, sinal).then(async r => { if (r.lembrar) { await this.lembra(acao, r.lembrar); } return r; }),
			pergunta: (i, q, opcoes) => { i.pergunta = { texto: q, opcoes: opcoes.slice(0, 6) }; i.estado = 'esperando'; this.diz({ t: 'muda', c: c.id, item: i }); return this.espera(c, i, sinal).then(r => { if (r.resposta === undefined) { throw new Error('A pessoa não respondeu.'); } i.pergunta.resposta = r.resposta; return r.resposta; }); },
			delega: (l, i) => this.delega(c, l, i, agentes, m, volta, sinal),
		};
	}
	passo(c, x) { if (c.passo !== x) { c.passo = x; this.diz({ t: 'passo', c: c.id, passo: x }); } }

	/** Varios agentes ao mesmo tempo. Cada um comeca do zero, so com a tarefa. */
	async delega(c, tarefas, cartao, agentes, m, volta, sinal) {
		if (tarefas.length > 12) { throw new Error('No máximo 12 tarefas por vez.'); }
		const falta = tarefas.filter(t => !agentes.some(a => a.nome.toLowerCase() === t.agent.toLowerCase())).map(t => t.agent);
		if (falta.length) { throw new Error(`Não existe agente com o nome ${falta.join(', ')}. Use: ${agentes.map(a => a.nome).join(', ')}.`); }
		cartao.equipe = tarefas.map(t => { const a = agentes.find(x => x.nome.toLowerCase() === t.agent.toLowerCase()); return { nome: a.nome, cor: a.cor, tarefa: t.task.slice(0, 1500), estado: 'fila', itens: [] }; });
		this.diz({ t: 'muda', c: c.id, item: cartao });
		const respostas = [], vagas = Math.max(1, Math.min(cfg().get('agentes.simultaneos') ?? 4, 8));
		let prox = 0;
		await Promise.all(Array.from({ length: Math.min(vagas, tarefas.length) }, async () => {
			while (prox < tarefas.length) {
				const n = prox++, sub = cartao.equipe[n], a = agentes.find(x => x.nome === sub.nome);
				sub.estado = 'rodando'; this.mudaEquipe(c, cartao);
				try {
					const mm = await this.prepara(await this.acha(a.modelo) ?? m), s = { id: novoId('s'), agente: a, sistema: await this.montaSistema(a, agentes, false, c), mensagens: [{ role: 'user', content: [{ type: 'text', text: tarefas[n].task + (c.modo === 'agente' ? '' : '\n<mode>read only</mode>') }] }] };
					const dep = this.dependencias(c, a, agentes, mm, volta, { delega: false, sinal, pai: sub });
					Object.assign(dep, { item: i => { this.marca(i); sub.itens.push(i); this.mudaEquipe(c, cartao); }, delta: () => this.mudaEquipe(c, cartao), muda: i => { if (i) { this.marca(i); } this.mudaEquipe(c, cartao); } });
					const r = mm.externo ? await this.externos.roda(s, s.mensagens[0].content, { ...dep, umaVez: true, contexto: () => this.contextoExterno(s, dep, 0, true) }) : await roda(s, dep);
					sub.estado = r.fim === 'fim' ? 'feito' : 'erro';
					respostas[n] = `## ${sub.nome} (task ${n + 1})\n${r.texto || `Stopped: ${r.fim}. ${sub.itens.filter(i => i.tipo === 'texto').at(-1)?.texto ?? ''}`}`;
				} catch (e) { sub.estado = 'erro'; sub.erro = e.message; respostas[n] = `## ${sub.nome} (task ${n + 1})\nFailed: ${e.message}`; }
				this.fechaNavegador(sub); this.mudaEquipe(c, cartao);
			}
		}));
		if (sinal.aborted) { throw new Error('parado'); }
		return respostas.join('\n\n');
	}
	mudaEquipe(c, cartao) {
		if (this.relogioEquipe?.has(cartao.id)) { return; }
		(this.relogioEquipe ??= new Set()).add(cartao.id);
		setTimeout(() => { this.relogioEquipe.delete(cartao.id); this.diz({ t: 'muda', c: c.id, item: cartao }); }, 150);
	}

	/* ---- aprovacoes ---- */
	espera(c, i, sinal) {
		return new Promise(ok => {
			const fim = r => { this.esperas.delete(i.id); sinal.removeEventListener('abort', para); this.resumo(); ok(r); };
			const para = () => fim({ sim: false });
			sinal.addEventListener('abort', para, { once: true });
			this.esperas.set(i.id, fim);
			this.passo(c, 'Esperando você');
			this.resumo();
			if (c.id !== this.atual || !vscode.window.state.focused) { this.diz({ t: 'chama', c: c.id, titulo: c.titulo, texto: i.pergunta?.texto ?? `${i.rotulo}: ${i.resumo}` }); }
		});
	}
	responde(id, r) { this.esperas.get(id)?.(r); }
	async lembra(acao, valor) {
		const chave = { comando: 'comandosPermitidos', rede: 'sitesPermitidos', navegar: 'sitesPermitidos', mcp: 'mcpPermitidos' }[acao.tipo];
		if (!chave) { return; }
		const novo = acao.tipo === 'comando' ? String(valor).trim() : ['rede', 'navegar'].includes(acao.tipo) ? new URL(acao.alvo).hostname : acao.alvo;
		if (!novo) { return; }
		const l = cfg().get(`aprovacao.${chave}`) ?? [];
		if (!l.includes(novo)) { await cfg().update(`aprovacao.${chave}`, [...l, novo], vscode.ConfigurationTarget.Global); }
	}

	/* ---- arquivos: gravar, mostrar o que mudou e desfazer ---- */
	/** Dois agentes nunca gravam o mesmo arquivo ao mesmo tempo, nem por cima de uma versao que nao leram. */
	async grava(c, volta, k, antes, depois) {
		const host = this.hostDe(c), trava = `${c.copia?.pasta ?? ''}|${k}`, anterior = this.travas.get(trava) ?? Promise.resolve();
		const vez = anterior.catch(() => { }).then(async () => {
			const agora = await host.ler(k);
			if (agora !== antes) { throw new Error(`${k} mudou enquanto você trabalhava. Leia de novo.`); }
			if (!(k in volta.arquivos)) { volta.arquivos[k] = { antes }; }
			await host.escrever(k, depois);
			volta.arquivos[k].depois = depois;
			const g = cfg().get('ganchos')?.depoisDeEditar;
			if (g && depois !== null && host.podeRodar) { await host.comando(g.replaceAll('{arquivo}', process.platform === 'win32' ? `"${k.replace(/["%]/g, '')}"` : `'${k.replaceAll("'", "'\\''")}'`), { limite: 60000 }).catch(e => this.log.warn(`depoisDeEditar: ${e.message}`)); volta.arquivos[k].depois = await host.ler(k); }
		});
		this.travas.set(trava, vez);
		await vez;
		this.diz({ t: 'mudancas', c: c.id, mudancas: this.mudancas(c) });
	}
	/** O que um programa de fora mudou sem passar por nos. Se outra conversa fez a mesma mudanca, e dela. */
	registra(c, volta, k, antes, depois) {
		if (this.conversas.some(x => x !== c && x.trabalhando && x.copia?.pasta === c.copia?.pasta && x.voltas.at(-1)?.arquivos[k]?.depois === depois)) { return; }
		if (volta.arquivos[k]) { volta.arquivos[k].depois = depois; } else { volta.arquivos[k] = { antes, depois }; }
		this.diz({ t: 'mudancas', c: c.id, mudancas: this.mudancas(c) });
	}
	async memoriza(host, c, volta, fato) {
		const k = '.batuta/memoria.md', antes = await host.ler(k), t = String(fato).replace(/\s+/g, ' ').trim().slice(0, 600);
		if (!t || antes?.includes(t)) { return; }
		await this.grava(c, volta, k, antes, `${antes ?? '# Memória do projeto\n\nO que os agentes aprenderam e precisam lembrar. Pode editar à vontade.\n'}${antes && !antes.endsWith('\n') ? '\n' : ''}\n- ${t}\n`);
	}
	/** Soma das voltas ainda nao aceitas: o antes da primeira e o depois da ultima. */
	mudancas(c) {
		const m = new Map();
		for (const v of c.voltas) { for (const [k, a] of Object.entries(v.arquivos)) { if (a.aceito) { continue; } const x = m.get(k); m.set(k, { antes: x ? x.antes : a.antes, depois: a.depois }); } }
		const { conta } = require('./nucleo/texto');
		return [...m].filter(([, a]) => a.antes !== a.depois).map(([caminho, a]) => ({ caminho, novo: a.antes === null, apagado: a.depois === null, ...conta(a.antes ?? '', a.depois ?? '') }));
	}
	antesDe(c, k) { for (const v of c.voltas) { const a = v.arquivos[k]; if (a && !a.aceito) { return a.antes; } } return null; }
	async desfaz(c, caminhos, desde = 0) {
		if (c.trabalhando) { return false; }
		const alvo = new Map(), host = this.hostDe(c);
		for (const v of c.voltas.slice(desde)) { for (const [k, a] of Object.entries(v.arquivos)) { if (a.aceito || (caminhos && !caminhos.includes(k))) { continue; } const x = alvo.get(k); alvo.set(k, { antes: x ? x.antes : a.antes, depois: a.depois }); } }
		const mexidos = [];
		for (const [k, a] of alvo) { if (await host.ler(k) !== a.depois) { mexidos.push(k); } }
		if (mexidos.length && await vscode.window.showWarningMessage('Estes arquivos mudaram depois que o agente mexeu neles. Desfazer apaga também essas mudanças.', { modal: true, detail: mexidos.join('\n') }, 'Desfazer mesmo assim') !== 'Desfazer mesmo assim') { return false; }
		for (const [k, a] of alvo) { if (a.antes === null && await host.ler(k) === null) { continue; } await host.escrever(k, a.antes); }
		for (const v of c.voltas.slice(desde)) { for (const k of Object.keys(v.arquivos)) { if (alvo.has(k)) { delete v.arquivos[k]; } } }
		if (alvo.size && !desde) { c.mensagens.push({ role: 'user', content: [{ type: 'text', text: `<note>The user undid your changes in: ${[...alvo.keys()].join(', ')}</note>` }] }); }
		await this.guarda(); this.resumo();
		return true;
	}
	async aceita(c, caminhos) { for (const v of c.voltas) { for (const [k, a] of Object.entries(v.arquivos)) { if (!caminhos || caminhos.includes(k)) { a.aceito = true; } } } await this.guarda(); this.resumo(); }

	/** Volta a conversa e os arquivos ao ponto antes de uma mensagem. */
	async volta(c, item) {
		const n = c.voltas.findIndex(v => v.item === item);
		if (n < 0 || c.trabalhando) { return ''; }
		if (!await this.desfaz(c, null, n)) { return ''; }
		const i = c.itens.findIndex(x => x.id === item), texto = c.itens[i]?.texto ?? '';
		c.mensagens.length = Math.min(c.mensagens.length, c.voltas[n].mensagens);
		c.itens.length = i; c.voltas.length = n; c.modoDito = undefined; c.plano = [];
		c.sessaoExterna = undefined; c.externoAte = 0; this.externos.solta(c.id, true);
		await this.guarda(); this.resumo(true);
		return texto;
	}
	para(c = this.conversa()) { c?.controle?.abort(new Error('parado')); }
	async repete(c) {
		if (c.trabalhando || !c.mensagens.length) { return; }
		c.itens = c.itens.filter((i, n) => !(n === c.itens.length - 1 && i.tipo === 'erro'));
		this.resumo(true);
		if (c.mensagens.at(-1).role === 'assistant') { c.mensagens.push({ role: 'user', content: [{ type: 'text', text: 'Continue.' }] }); }
		return this.trabalha(c, c.voltas.at(-1) ?? { mensagens: 0, arquivos: {} });
	}
	async resume(c, m, volta) {
		this.passo(c, 'Resumindo a conversa');
		// A ultima mensagem da pessoa fica de fora do resumo e entra inteira depois dele.
		const ultima = volta ? c.mensagens.pop() : null;
		const r = await compacta(c, { ...m, sinal: c.controle.signal, estado: x => this.passo(c, x) }).catch(e => { if (ultima) { c.mensagens.push(ultima); } throw e; });
		for (const v of c.voltas) { v.mensagens = 0; }
		if (ultima) { volta.mensagens = c.mensagens.length; c.mensagens.push(ultima); }
		c.uso.contexto = 0; c.sistema = undefined;
		this.poe(c, { id: novoId('i'), tipo: 'resumo', texto: r });
	}
	async compacta(c) {
		const m = await this.acha(c.modelo).then(x => this.prepara(x));
		if (m?.externo) { vscode.window.showInformationMessage(`${m.conta.nome} cuida do tamanho da conversa sozinho.`); return; }
		if (!m || c.trabalhando || c.mensagens.length < 2) { return; }
		c.trabalhando = true; c.controle = new AbortController(); this.resumo();
		try { await this.resume(c, m, null); } catch (e) { this.poe(c, { id: novoId('i'), tipo: 'erro', texto: e.message }); }
		finally { c.trabalhando = false; c.controle = undefined; c.passo = ''; await this.guarda(); this.resumo(); }
	}
	async apaga(id) {
		const c = this.conversa(id); if (!c) { return; }
		if (c.copia && !c.copia.fica && await vscode.window.showWarningMessage('Apagar esta conversa e a cópia separada dela?', { modal: true, detail: `${this.mudancas(c).length ? 'O que não foi trazido para o projeto se perde.\n' : ''}${c.copia.pasta}` }, 'Apagar') !== 'Apagar') { return; }
		this.para(c); this.fechaNavegador(c); this.externos.solta(c.id, true); if (c.copia && !c.copia.fica) { await apagaCopia(c.copia); this.copias.delete(c.copia.pasta); }
		this.conversas = this.conversas.filter(x => x.id !== id);
		if (this.atual === id) { this.atual = this.conversas[0]?.id ?? ''; }
		if (!this.conversas.length) { this.nova(); }
		await this.guarda(); this.resumo(true);
	}
	/** Um pedido solto, sem ferramentas: edicao em linha, mensagem de commit, completar. */
	async pedeSo({ sistema: s, texto, modelo, sinal, aoReceber, maximo, esforco = 'low' }) {
		const { conversa } = require('./nucleo/provedores');
		const m = await this.prepara(await this.acha(modelo) ?? (modelo ? await this.acha() : null));
		if (!m) { throw new Error('Escolha de onde vem a IA na Central da Batuta, em Contas.'); }
		if (m.externo) { return this.pedeSoExterno(m, s, texto, sinal, aoReceber); }
		const r = await conversa({ ...m, sistema: s, mensagens: [{ role: 'user', content: texto }], sinal, aoReceber, maximo, esforco });
		this.gastou(m.nome, r.uso ?? {});
		return r.conteudo.filter(b => b.type === 'text').map(b => b.text).join('');
	}
	/** Pedido solto pela conta: nenhuma permissao e dada, so o texto interessa. */
	async pedeSoExterno(m, s, texto, sinal, aoReceber) {
		const raiz = this.host.raiz || await this.canto();
		let o = '';
		const e = await this.contas.abre(m.conta, raiz, { atualiza: (_i, u) => { if (u.sessionUpdate === 'agent_message_chunk' && u.content?.type === 'text') { o += u.content.text; aoReceber?.({ tipo: 'texto', texto: u.content.text }); } }, permite: async (_i, p) => { const n = p.options.find(x => x.kind.startsWith('reject')); return { outcome: n ? { outcome: 'selected', optionId: n.optionId } : { outcome: 'cancelled' } }; } });
		try {
			const n = await e.sessao(), om = n.configOptions?.find(x => x.category === 'model'); if (m.modelo && om) { await e.ajusta(n.sessionId, om.id, m.modelo).catch(() => { }); }
			const plano = n.modes?.availableModes?.find(x => /plan|ask|read/i.test(x.id)); if (plano) { await e.modo(n.sessionId, plano.id).catch(() => { }); }
			await e.manda(n.sessionId, [{ type: 'text', text: `<instructions>\n${s}\nDo not use tools: answer directly.\n</instructions>\n\n${texto}` }], sinal);
			if (sinal?.aborted) { throw new Error('parado'); } return o;
		} finally { e.para(); }
	}

	/* ---- copias separadas e varios modelos na mesma tarefa ---- */
	async separa(c, titulo) {
		if (c.copia) { return c; } if (c.trabalhando) { throw new Error('Espere o agente terminar para separar.'); }
		if (this.mudancas(c).length) { throw new Error('Mantenha ou desfaça as mudanças desta conversa antes de separar.'); }
		c.copia = await criaCopia(this.host, titulo || c.titulo); c.sessaoExterna = undefined; c.externoAte = 0; this.externos.solta(c.id, true);
		await this.guarda(); await this.resumo(); return c;
	}
	async traz(c) {
		if (!c.copia || c.trabalhando) { return 0; } if (c.copia.fica) { throw new Error(`Esta conversa trabalha no ramo ${c.copia.ramo}, que continua existindo. Junte pelo Git ou abra um pull request em Trabalhos.`); }
		await vscode.workspace.saveAll(false); const n = await trazCopia(c.copia);
		await this.aceita(c); await apagaCopia(c.copia); this.copias.delete(c.copia.pasta); c.copia = undefined; c.sessaoExterna = undefined; c.externoAte = 0; this.externos.solta(c.id, true);
		c.mensagens.push({ role: 'user', content: [{ type: 'text', text: '<note>Your changes were merged into the main project folder. From now on you work there.</note>' }] });
		await this.guarda(); await this.resumo(); return n;
	}
	/** A mesma tarefa em varios modelos, cada um na sua copia. A pessoa compara e fica com o melhor. */
	async compara(texto, modelos) {
		const l = [];
		for (const m of modelos) { const c = this.nova('Regente', true); c.modelo = m; c.titulo = `${this.nomeDoModelo(m)}: ${texto}`.slice(0, 70); await this.separa(c, `${this.nomeDoModelo(m)}`); l.push(c); }
		this.atual = l[0].id; await this.resumo(true);
		return Promise.all(l.map(c => { const t = c.titulo; const p = this.manda(texto, { conversa: c }); setTimeout(() => { c.titulo = t; this.resumo(); }, 300); return p; }));
	}
	/** Concluida sai da lista principal. Um pedido novo traz de volta. */
	async conclui(id, sim) { const c = this.conversa(id); if (!c || (sim && c.trabalhando)) { return; } c.feita = sim || undefined; if (sim && this.atual === id) { this.nova(); } await this.guarda(); this.resumo(sim); }
	async renomeia(id, nome) { const c = this.conversa(id); if (c && nome.trim()) { c.titulo = nome.trim().slice(0, 80); await this.guarda(); this.resumo(); } }
	emTexto(c) {
		const p = i => i.tipo === 'usuario' ? `## Você\n\n${i.texto}` : i.tipo === 'texto' ? i.texto : i.tipo === 'ferramenta' ? `> ${i.rotulo}: ${i.resumo ?? ''}${i.estado === 'feito' ? '' : ` (${i.estado})`}` : i.tipo === 'pensando' ? '' : `> ${i.texto ?? ''}`;
		return `# ${c.titulo}\n\n${c.itens.map(p).filter(Boolean).join('\n\n')}\n`;
	}
	fecha() { for (const c of this.conversas) { this.para(c); } for (const s of this.mcp) { s.para(); } for (const n of this.navegadores.values()) { n.fecha(); } this.externos.fecha(); this.locais?.fecha(); maquina.encerra?.(); }
}
module.exports = { Maestro, MODOS, cfg, FERRAMENTAS, nomeBom };
