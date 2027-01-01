'use strict';
const vscode = require('vscode');
const { cfg } = require('./maestro');
const { catalogo } = require('./nucleo/provedores');
const { procuraMcp } = require('./nucleo/registro');
const { INTEGRACOES } = require('./nucleo/catalogo');
const { MODELOS: AUTOMACOES } = require('./nucleo/automacoes');
const { leConfig } = require('./nucleo/mcp');
const { deOutros, emPartes, emLinhas, enderecoSimples } = require('./importa');
const { ollama } = require('./nucleo/locais');
const { entraOpenRouter } = require('./entrar');
const maquina = require('./nucleo/maquina');

const OPCOES = ['jarvis.motor', 'jarvis.vozDe', 'jarvis.modeloFish', 'jarvis.ritmo', 'jarvis.falar', 'jarvis.palavra', 'jarvis.acompanhar', 'navegador.ligado', 'navegador.mostrar', 'computador.ligado', 'terminal.usar', 'terminal.mostrar', 'terminal.oferecer', 'aprovacao.modo'];
/** A aba que reune contas, modelos, agentes, skills, MCP, GitHub e Aft. A tela pede, aqui se faz. */
class Central {
	constructor(ctx, maestro, nuvem, log) { Object.assign(this, { ctx, maestro, nuvem, log }); maestro.evento(m => { if (m.t === 'estado') { this.logo(); } else if (m.t === 'local') { this.p?.webview.postMessage(m); } }); }
	async abre(aba) {
		if (aba) { this.aba = aba; }
		if (this.p) { this.p.reveal(); this.p.webview.postMessage({ t: 'aba', aba: this.aba }); return; }
		const media = vscode.Uri.joinPath(this.ctx.extensionUri, 'media'), p = this.p = vscode.window.createWebviewPanel('batuta.central', 'Central da Batuta', this.maestro.naJanela?.() ? vscode.ViewColumn.One : vscode.ViewColumn.Active, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [media] });
		p.iconPath = vscode.Uri.joinPath(media, 'icone.png');
		const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join(''), u = f => p.webview.asWebviewUri(vscode.Uri.joinPath(media, f));
		p.onDidDispose(() => { this.p = undefined; this.busca?.abort(); });
		p.webview.onDidReceiveMessage(async m => {
			const f = Object.hasOwn(this.faz, m.q) ? this.faz[m.q] : null; let r, erro;
			try { if (!f) { throw new Error('pedido desconhecido'); } r = await f(m.a ?? {}); } catch (e) { if (e.name !== 'AbortError') { this.log.error(e.stack ?? String(e)); } erro = e.message ?? String(e); }
			this.p?.webview.postMessage({ t: 'r', n: m.n, r, erro });
		});
		p.webview.html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src ${p.webview.cspSource}; script-src 'nonce-${nonce}'"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="${u('central.css')}"><title>Central da Batuta</title></head><body><div id="app"></div><script nonce="${nonce}" src="${u('central.js')}"></script></body></html>`;
	}
	logo() { if (!this.p) { return; } clearTimeout(this.t); this.t = setTimeout(() => this.manda().catch(e => this.log.warn(e.message)), 80); }
	async manda() { const e = await this.estado(); this.p?.webview.postMessage(e); }
	async estado() {
		const M = this.maestro, ac = await M.acervo.tudo(), m = await M.acha();
		return {
			t: 'estado', aba: this.aba ?? 'inicio', web: !maquina.existe, pasta: M.host.pasta?.name ?? '', confia: vscode.workspace.isTrusted, modelo: m?.nome ?? '', modeloNome: M.nomeDoModelo(m?.nome),
			eu: M.eu ?? null, copia: this.ctx.globalState.get('copia') ?? null, copiaAutomatica: !!cfg().get('copia.automatica'), copiaConversas: !!cfg().get('copia.conversas'),
			podeContas: M.contas.existe, contas: M.contas.lista().map(({ programa: _p, ...c }) => c),
			provedores: await Promise.all(M.provedores().filter(p => !p.interno).map(async p => ({ id: p.id, nome: p.nome, resumo: p.resumo ?? '', site: new URL(p.url).host, painel: p.painel ?? '', conta: !!p.conta && !!maquina.existe, semChave: !!p.semChave, tem: !!await M.chaveDe(p), modelos: M.modelos[p.id] ?? [] }))),
			locais: M.locais ? await M.locais.estado() : null, instalando: this.instalando ?? null,
			agentes: (await M.agentes()).map(a => ({ nome: a.nome, cor: a.cor, descricao: a.descricao, modelo: a.modelo ?? '', leitura: !!a.ferramentas && !a.ferramentas.some(f => /edit_file|write_file|run_command/.test(f)), arquivo: a.arquivo?.toString() ?? '' })), erroAgentes: M.erroAgentes ?? '',
			skills: ac.skills.map(s => ({ nome: s.nome, descricao: s.descricao, de: s.de, onde: s.onde, ligada: s.ligada, arquivo: vscode.Uri.joinPath(s.pasta, 'SKILL.md').toString() })), comandos: ac.comandos.map(c => ({ nome: c.nome, descricao: c.descricao, arquivo: c.arquivo.toString() })),
			mcp: M.mcp.map(s => ({ nome: s.nome, estado: s.estado, erro: s.erro, onde: s.cfg.url ?? [s.cfg.comando, ...(s.cfg.args ?? [])].join(' '), deQuem: s.deQuem, entrar: !!s.pedeEntrar && !!maquina.existe, pedidos: s.pedidos.map(p => ({ nome: p.name, descricao: (p.description ?? '').slice(0, 200) })), ferramentas: s.ferramentas.map(f => ({ nome: f.name, descricao: (f.description ?? '').slice(0, 300) })) })), mcpEspera: !!M.mcpEspera, mcpTem: Object.keys(this.meusMcp()), mcpDesligados: Object.entries(this.meusMcp()).filter(([, c]) => c?.desligado || c?.disabled).map(([n]) => n),
			automacoes: await M.automacoes.paraTela(), jarvis: await this.vozAgora(), opcoes: Object.fromEntries(OPCOES.map(k => [k, cfg().get(k)])),
			aft: { existe: M.aft.existe, versao: M.aft.versao, propria: !!M.aft.propria }, gasto: this.ctx.globalState.get('gasto', {}),
		};
	}
	/** Perguntar ao OpenJarvis e ao disco a cada pintura seria demais: vale por alguns segundos. */
	async vozAgora() { if (!this.voz || Date.now() - this.vozEm > 8000) { this.vozEm = Date.now(); this.voz = await this.maestro.jarvis.paraTela(); } return this.voz; }
	/** Guarda no cofre o que for segredo e devolve a configuracao so com a referencia. */
	async semSegredos(nome, c) {
		const n = { ...c }; for (const k of ['env', 'headers']) { for (const [q, v] of Object.entries(n[k] ?? {})) { if (/\$\{chave:/.test(v) || !v) { continue; } await this.ctx.secrets.store(`batuta.mcp.${nome}.${q}`, String(v)); n[k] = { ...n[k], [q]: `\${chave:${nome}.${q}}` }; } } return n;
	}
	meusMcp() { const c = cfg().inspect('mcp')?.globalValue ?? {}; return c.servidores ?? c.mcpServers ?? c.servers ?? {}; }
	async gravaMcp(s) { await cfg().update('mcp', { servidores: s }, vscode.ConfigurationTarget.Global); }
	/** Abre um arquivo que a propria lista mostrou, nunca um caminho qualquer. */
	async abreArquivo(texto) { const e = await this.estado(), l = [...e.agentes, ...e.skills, ...e.comandos].map(x => x.arquivo); if (l.includes(texto)) { await vscode.window.showTextDocument(vscode.Uri.parse(texto)); } }
	get faz() {
		if (this.acoes) { return this.acoes; }
		const M = this.maestro, N = this.nuvem, L = () => { if (!M.locais) { throw new Error('Modelos locais precisam do aplicativo no computador.'); } return M.locais; }, prov = id => { const p = M.provedores().find(x => x.id === id); if (!p) { throw new Error('Provedor desconhecido.'); } return p; };
		return this.acoes = {
			pronto: () => this.manda(), aba: a => { this.aba = a.aba; },
			link: async a => { const u = vscode.Uri.parse(a.url, true); if (/^https?$/.test(u.scheme)) { await vscode.env.openExternal(u); } },
			comando: async a => { if (/^(batuta\.[a-zA-Z.]+|workbench\.action\.files\.openFolder|workbench\.trust\.manage)$/.test(a.nome)) { await vscode.commands.executeCommand(a.nome); } },
			arquivo: a => this.abreArquivo(a.u),
			usa: async a => { if (!await M.acha(a.modelo)) { throw new Error('Conecte a conta ou guarde a chave deste provedor primeiro.'); } await M.usaModelo(a.modelo); },

			/* contas */
			registro: () => M.contas.registro().then(l => l.map(x => ({ id: x.id, nome: x.nome, conta: x.conta, versao: x.versao, site: x.site, destaque: x.destaque }))),
			conecta: async a => { const c = await M.contas.conecta(a.id, M.host.raiz); if (c && !await M.acha()) { await M.usaModelo(`conta/${c.id}`); } await M.resumo(); return !!c; },
			desconecta: async a => { const c = M.contas.acha(a.id); if (c && await vscode.window.showWarningMessage(`Desconectar ${c.nome}?`, { modal: true, detail: 'Apaga o programa que a Batuta baixou. O login fica guardado pelo próprio programa: para sair da conta, use o comando dele.' }, 'Desconectar') === 'Desconectar') { M.externos.fecha(); await M.contas.tira(a.id); await M.resumo(); } },
			chave: async a => {
				const p = prov(a.id), k = await vscode.window.showInputBox({ title: `Chave de ${p.nome}`, password: true, ignoreFocusOut: true, prompt: `Vai para o cofre do sistema e só é enviada a ${new URL(p.url).host}.` }); if (!k?.trim()) { return false; }
				await M.guardaChave(p, k.trim()); return this.confere(p);
			},
			entra: async a => { const p = prov(a.id); if (p.id !== 'openrouter') { throw new Error('Este provedor só aceita chave.'); } const k = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Termine o login na página do OpenRouter', cancellable: true }, (_p, t) => { const c = new AbortController(); t.onCancellationRequested(() => c.abort()); return entraOpenRouter(c.signal); }); await M.guardaChave(p, k); return this.confere(p); },
			tiraChave: async a => { const p = prov(a.id); if (await vscode.window.showWarningMessage(`Apagar a chave de ${p.nome} deste computador?`, { modal: true }, 'Apagar') === 'Apagar') { await M.guardaChave(p, ''); delete M.modelos[p.id]; await M.resumo(); } },
			atualiza: async () => { const e = await M.atualizaModelos(); if (e.length) { throw new Error(e.join(' ')); } },

			/* modelos */
			nuvem: async () => this.cat && Date.now() - this.catEm < 36e5 ? this.cat : (this.catEm = Date.now(), this.cat = await catalogo()),
			procura: a => { this.busca?.abort(); this.busca = new AbortController(); return L().procura(a, AbortSignal.any([this.busca.signal, AbortSignal.timeout(20000)])); },
			versoes: a => L().arquivos(String(a.repo)),
			baixa: async a => { const l = L(); if (!l.motor()) { await this.motor(); } l.baixaModelo(String(a.repo), String(a.versao)).then(async id => { if (l.downloads.get(id)?.estado === 'pronto') { if (!await M.acha()) { await M.usaModelo(`local/${id}`); } if (await vscode.window.showInformationMessage(`${id} está pronto para usar.`, 'Usar agora') === 'Usar agora') { await M.usaModelo(`local/${id}`); } } }, e => vscode.window.showErrorMessage(`Batuta: ${e.message}`)); },
			pausa: a => L().paraDeBaixar(a.id), esqueceBaixa: a => L().apaga(a.id),
			apaga: async a => { if (await vscode.window.showWarningMessage(`Apagar ${a.id} deste computador?`, { modal: true, detail: 'Para usar de novo será preciso baixar outra vez.' }, 'Apagar') === 'Apagar') { await L().apaga(a.id); } },
			motor: () => this.motor(), desligaMotor: () => L().desliga(),
			pastaDosModelos: () => vscode.commands.executeCommand('revealFileInOS', vscode.Uri.file(L().modelos)),
			ollama: () => ollama?.lista() ?? null,
			ollamaBaixa: async a => { const nome = String(a.nome).trim(); if (!/^[\w./:-]+$/.test(nome)) { throw new Error('Escreva o nome como aparece no Ollama, por exemplo qwen3:8b.'); } await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Ollama: ${nome}`, cancellable: true }, (p, t) => { const c = new AbortController(); t.onCancellationRequested(() => c.abort()); return ollama.baixa(nome, x => p.report({ message: x.total ? `${Math.floor(x.feito / x.total * 100)}%` : x.texto }), c.signal); }); await M.atualizaModelos('ollama'); },
			ollamaApaga: async a => { if (await vscode.window.showWarningMessage(`Apagar ${a.nome} do Ollama?`, { modal: true }, 'Apagar') === 'Apagar') { await ollama.apaga(a.nome); await M.atualizaModelos('ollama'); } },

			/* agentes, skills e comandos */
			liga: async a => { await M.acervo.liga(a.nome, !!a.sim); await M.resumo(); },
			instala: async a => { const l = await M.acervo.instala(a.texto, N.gh); await M.resumo(); return l; },
			cria: async a => {
				const nome = await vscode.window.showInputBox({ title: { skill: 'Nova skill', agente: 'Novo agente', comando: 'Novo comando' }[a.tipo], placeHolder: { skill: 'Migrar banco', agente: 'Tradutor', comando: 'publicar' }[a.tipo] }); if (!nome?.trim()) { return; }
				const onde = M.host.pasta && maquina.existe ? await vscode.window.showQuickPick([{ label: 'Em todos os meus projetos', n: false }, { label: `Só em ${M.host.pasta.name}`, n: true }], { title: 'Onde vale?' }) : { n: !!M.host.pasta }; if (!onde) { return; }
				await M.acervo.cria(a.tipo, nome.trim(), onde.n); await M.resumo();
			},

			/* MCP */
			indicados: () => INTEGRACOES.filter(x => maquina.existe || x.cfg.url).map(x => ({ id: x.nome, grupo: x.grupo, titulo: x.titulo, descricao: x.descricao, receita: { nome: x.nome, cfg: x.cfg, falta: x.falta }, github: x.github })),
			mcpProcura: async a => { const r = await procuraMcp(a); return { ...r, lista: r.lista.map(x => maquina.existe || x.receita?.cfg.url ? x : { ...x, receita: null }) }; },
			mcpPoe: async a => {
				const { nome, cfg: c, falta = [] } = a.receita; if (!/^[\w-]{1,60}$/.test(nome) || !(c?.url ? /^https:\/\//.test(c.url) : c?.comando) || !INTEGRACOES.some(x => x.nome === nome && JSON.stringify(x.cfg) === JSON.stringify(c)) && /\$\{chave:/.test(JSON.stringify(c))) { throw new Error('Configuração inválida.'); }
				if (a.github && !M.eu) { await N.precisa(); }
				const faz = c.url ? `Conecta em ${c.url}` : `Roda neste computador: ${[c.comando, ...(c.args ?? [])].join(' ')}`;
				if (await vscode.window.showInformationMessage(`Ligar o servidor ${nome}?`, { modal: true, detail: `${faz}\n\nAs ferramentas dele só são usadas com a sua aprovação.` }, 'Ligar') !== 'Ligar') { return false; }
				const n = { ...c };
				for (const f of falta) {
					const v = await vscode.window.showInputBox({ title: `${nome}: ${f.nome}`, prompt: f.descricao || 'O servidor pede este valor.', password: !!f.segredo || /key|token|secret|authorization/i.test(f.nome), ignoreFocusOut: true }); if (v === undefined) { return false; }
					await this.ctx.secrets.store(`batuta.mcp.${nome}.${f.nome}`, v.trim()); n[f.onde] = { ...n[f.onde], [f.nome]: `\${chave:${nome}.${f.nome}}` };
				}
				await this.gravaMcp({ ...this.meusMcp(), [nome]: n }); return true;
			},
			mcpNovo: async a => {
				const nome = String(a.nome).trim().replace(/[^\w-]+/g, '-').slice(0, 60), onde = String(a.onde).trim(), url = /^https?:\/\//.test(onde), p = url ? [] : emPartes(onde), pares = emLinhas(a.pares); if (!nome || !onde) { throw new Error('Preencha o nome e o endereço ou comando.'); }
				if (this.meusMcp()[nome]) { throw new Error(`Já existe um servidor chamado ${nome}.`); } if (url && !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)[:/]/.test(onde)) { throw new Error('Use https. Só endereços deste computador podem ser http.'); } if (!url && !maquina.existe) { throw new Error('No navegador só entram servidores por endereço.'); }
				const c = url ? { url: onde, headers: pares } : { comando: p[0], args: p.slice(1), env: pares };
				if (await vscode.window.showInformationMessage(`Ligar o servidor ${nome}?`, { modal: true, detail: `${url ? `Conecta em ${onde}` : `Roda neste computador: ${onde}`}\n\nOs valores que você escreveu vão para o cofre do sistema. As ferramentas só são usadas com a sua aprovação.` }, 'Ligar') !== 'Ligar') { return false; }
				await this.gravaMcp({ ...this.meusMcp(), [nome]: await this.semSegredos(nome, c) }); return true;
			},
			mcpImporta: async () => {
				const tem = this.meusMcp(), l = deOutros().filter(x => !tem[x.nome]); if (!l.length) { vscode.window.showInformationMessage('Não achei servidores novos no Cursor, no VS Code, no Windsurf nem no Claude.'); return false; }
				const e = await vscode.window.showQuickPick(l.map(x => ({ label: x.nome, description: x.de, detail: x.cfg.url ?? [x.cfg.comando, ...x.cfg.args].join(' '), x })), { title: 'Quais servidores trazer? As chaves deles vão para o cofre.', canPickMany: true, matchOnDescription: true }); if (!e?.length) { return false; }
				const n = { ...tem }; for (const { x } of e) { n[x.nome] = await this.semSegredos(x.nome, x.cfg); } await this.gravaMcp(n); return true;
			},
			mcpLiga: async a => { const s = { ...this.meusMcp() }; if (!s[a.nome]) { throw new Error('Este servidor vem do projeto: mude em .batuta/mcp.json.'); } const { desligado: _d, disabled: _x, ...c } = s[a.nome]; s[a.nome] = a.sim ? c : { ...c, desligado: true }; await this.gravaMcp(s);
			},
			mcpTira: async a => { const s = { ...this.meusMcp() }; if (!s[a.nome]) { throw new Error('Este servidor vem do projeto: mude em .batuta/mcp.json.'); } const u = s[a.nome].url; delete s[a.nome]; for (const { nome, cfg: c } of leConfig({ servidores: { [a.nome]: this.meusMcp()[a.nome] } })) { for (const v of [...Object.values(c.env ?? {}), ...Object.values(c.headers ?? {})]) { const m = new RegExp(`\\$\\{chave:(${nome}\\.[^}]+)\\}`).exec(v); if (m) { await this.ctx.secrets.delete(`batuta.mcp.${m[1]}`); } } } if (u) { await this.ctx.secrets.delete(`batuta.mcp.oauth.${u}`); } await this.gravaMcp(s); },
			mcpEntra: a => vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: `Termine o login de ${a.nome} no navegador`, cancellable: true }, (_p, t) => { const c = new AbortController(); t.onCancellationRequested(() => c.abort()); return M.entraMcp(String(a.nome), c.signal); }),
			mcpReliga: async () => { M.mcpEspera = false; await M.ligaMcp(true); },

			/* automacoes */
			autoLiga: a => M.automacoes.liga(String(a.nome), !!a.sim), autoRoda: a => { void M.automacoes.roda(M.automacoes.acha(String(a.nome)), {}, true).catch(e => vscode.window.showErrorMessage(`Batuta: ${e.message}`)); }, autoPara: a => M.automacoes.para(String(a.nome)), autoEdita: () => vscode.commands.executeCommand('batuta.automacoesArquivo'),
			autoTira: async a => { if (await vscode.window.showWarningMessage(`Apagar a automação ${a.nome}?`, { modal: true }, 'Apagar') === 'Apagar') { await M.automacoes.muda(l => l.filter(x => x.nome !== a.nome)); } },
			autoModelo: async a => { let x = AUTOMACOES[Number(a.i)]?.a; if (!x) { throw new Error('Modelo desconhecido.'); } if (!M.host.pasta) { throw new Error('Abra uma pasta primeiro: as automações ficam no projeto.'); } if (M.automacoes.lista.some(y => y.nome === x.nome)) { throw new Error(`A automação ${x.nome} já está no projeto.`); }
				if (JSON.stringify(x).includes('https://example.com')) { const u = await vscode.window.showInputBox({ title: x.nome, prompt: 'Endereço que a automação deve conferir', value: 'https://', validateInput: v => enderecoSimples(v) ? '' : 'Escreva um endereço http ou https, sem aspas nem espaços.' }); if (!u) { return; } x = JSON.parse(JSON.stringify(x).replaceAll('https://example.com', enderecoSimples(u))); }
				await M.automacoes.guarda(x); await M.automacoes.liga(x.nome, true); },
			autoPede: async a => { await vscode.commands.executeCommand('batuta.abrir'); void M.manda(`Crie uma automação neste projeto: ${String(a.texto).slice(0, 2000)}`, { conversa: M.nova('Jarvis') }); },
			canal: a => M.automacoes.configuraCanal(a.id), canalTira: a => M.automacoes.tiraCanal(a.id),
			/* Jarvis e opcoes */
			vozBaixa: async () => { await M.jarvis.baixaPesos(); this.voz = undefined; }, vozConfere: () => { this.voz = undefined; return this.manda(); }, vozTesta: () => vscode.commands.executeCommand('batuta.ditar'),
			fishLiga: async () => { const r = await M.jarvis.ligaFish(); this.voz = undefined; return r; }, fishTira: async () => { await M.jarvis.desligaFish(); this.voz = undefined; }, fishSite: () => vscode.env.openExternal(vscode.Uri.parse('https://fish.audio/app/api-keys/')),
			vozes: a => M.jarvis.vozesFish({ busca: String(a.busca ?? ''), estilos: (a.estilos ?? []).map(String), lingua: /^[a-z]{2}$/.test(a.lingua) ? a.lingua : '', pagina: Number(a.pagina) || 1, minhas: !!a.minhas }), vozAmostra: async a => Buffer.from(await require('./nucleo/fish').amostra(String(a.url))).toString('base64'),
			vozUsa: async a => { await M.jarvis.escolheFish(String(a.id), a.nome); this.voz = undefined; }, vozFala: async () => { M.jarvis.avisouFish = false; await M.jarvis.fala('Oi! Esta é a minha voz. Pode me pedir o que precisar.', undefined, true); M.jarvis.diz(''); },
			ajusta: async a => { if (a.nome === 'jarvis.ritmo') { a = { nome: a.nome, valor: Math.min(2, Math.max(.5, Number(a.valor) || 1)) }; } if (!OPCOES.includes(a.nome)) { throw new Error('Opção desconhecida.'); } if (a.nome === 'computador.ligado' && a.sim && await vscode.window.showWarningMessage('Deixar os agentes agirem no computador?', { modal: true, detail: 'Eles poderão abrir programas, ver a tela, digitar e clicar fora do editor. Cada ação ainda pede a sua aprovação. No Mac, o sistema também pede a sua permissão.' }, 'Permitir') !== 'Permitir') { return; } await cfg().update(a.nome, a.valor ?? !!a.sim, vscode.ConfigurationTarget.Global); this.voz = undefined; },
			navegadorAbre: async a => { const n = M.navegador(); await n.vai(String(a.url || 'about:blank')); }, navegadorLimpa: async () => { if (await vscode.window.showWarningMessage('Apagar os dados do navegador do agente?', { modal: true, detail: 'Sai de todos os sites em que você entrou por ele.' }, 'Apagar') === 'Apagar') { for (const d of [...M.navegadores.keys()]) { M.fechaNavegador(d); } await vscode.workspace.fs.delete(vscode.Uri.joinPath(this.ctx.globalStorageUri, 'navegador'), { recursive: true }).then(undefined, () => { }); } },

			/* GitHub */
			gitConecta: () => N.conecta(), gitSai: () => N.sai(), repos: a => N.repositorios(a.forca), clona: a => N.clona((a.nomes ?? []).map(String)),
			salva: () => N.salva(), copia: () => N.backup(), restaura: () => N.restaura(),
			opcao: async a => { if (/^copia\.(automatica|conversas)$/.test(a.nome)) { await cfg().update(a.nome, !!a.sim, vscode.ConfigurationTarget.Global); } },
			gastoLimpa: async () => { await this.ctx.globalState.update('gasto', {}); await this.manda(); },
		};
	}
	async confere(p) {
		const e = await this.maestro.atualizaModelos(p.id); if (e.length) { await this.maestro.guardaChave(p, ''); delete this.maestro.modelos[p.id]; await this.maestro.resumo(); throw new Error(`${e[0]} A chave não foi guardada.`); }
		const l = this.maestro.modelos[p.id] ?? []; if (l.length && !await this.maestro.acha()) { await vscode.commands.executeCommand('batuta.modelo', p.id); } return true;
	}
	async motor() {
		if (this.instalando) { return; } this.instalando = { feito: 0, total: 0 }; await this.manda(); let ult = 0;
		try { await this.maestro.locais.instalaMotor(x => { this.instalando = { feito: x.feito, total: x.total }; if (Date.now() - ult > 500) { ult = Date.now(); this.p?.webview.postMessage({ t: 'motor', ...this.instalando }); } }); } finally { this.instalando = null; await this.manda(); }
	}
}
module.exports = { Central };
