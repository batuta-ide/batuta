'use strict';
const vscode = require('vscode');
const { Host } = require('./host');
const { Maestro, cfg } = require('./maestro');
const { Painel } = require('./painel');
const { Janela } = require('./janela');
const { EdicaoEmLinha, Completar } = require('./linha');
const { Nuvem } = require('./nuvem');
const { Central } = require('./central');
const maquina = require('./nucleo/maquina');
const ttyai = require('./nucleo/ttyai');
const { semPerder } = require('./nucleo/estado');
const { eSegredo, perigo } = require('./nucleo/politica');
const { semChaves } = require('./nucleo/vigia');
const { Terminais, Conversa, NOME } = require('./terminal');
const { Atividade } = require('./atividade');
const { Automacoes, ARQ } = require('./automacoes');
const { Jarvis } = require('./jarvis');
const { Provas } = require('./provas');
const { rastro } = require('./nucleo/rastro');
const { cria: criaMolde, MOLDES } = require('./moldes');
const { abrePaleta } = require('./paleta');
const { Trabalhos, deFora } = require('./trabalhos');
const { Notas } = require('./notas');
const { Uso } = require('./uso');
const desenho = require('./nucleo/desenho');
const { poeNoCaminho } = require('./rota');
const { Porta } = require('./nucleo/porta');
const { resolve } = require('./nucleo/caminhos');

const MODELOS = {
	'agentes.json': `{
	// Cada agente tem um nome, um papel e, se quiser, só algumas ferramentas.
	// Um nome igual ao de um agente pronto (Regente, Jarvis, Construtor, Revisor e os outros da lista) muda aquele agente.
	"agentes": [
		{
			"nome": "Tradutor",
			"cor": "#3DD68C",
			"descricao": "Traduz os textos da interface e confere se nada ficou de fora.",
			"instrucoes": "Traduza só os textos que a pessoa vê. Não mude chaves, nomes de variáveis nem marcações.",
			"ferramentas": ["list_files", "read_file", "search", "edit_file"]
		}
	]
}
`,
	'mcp.json': `{
	// Servidores MCP dão ferramentas novas aos agentes. O formato "mcpServers" de outros editores também vale.
	"servidores": {
		// "exemplo": { "comando": "npx", "args": ["-y", "nome-do-servidor"] },
		// "por-endereco": { "url": "https://exemplo.com/mcp" }
	}
}
`,
	'regras.md': `# Regras deste projeto

Os agentes leem este arquivo em toda conversa. Escreva aqui o que eles precisam saber:

- Como rodar os testes:
- O que nunca deve ser mudado:
- Jeito de escrever código que vocês usam:
`,
};

/** Na versao web, sem pasta do computador, o projeto mora no proprio navegador. Cria na primeira vez. */
async function projetoDoNavegador() {
	const p = vscode.workspace.workspaceFolders?.[0]?.uri;
	if (vscode.env.uiKind !== vscode.UIKind.Web || p?.scheme !== 'vscode-userdata') { return; }
	if (await vscode.workspace.fs.stat(p).then(() => true, () => false)) { return; }
	const poe = (c, t) => vscode.workspace.fs.writeFile(vscode.Uri.joinPath(p, c), new TextEncoder().encode(t));
	await vscode.workspace.fs.createDirectory(p);
	await poe('LEIA-ME.md', `# Meu projeto

Este projeto mora dentro deste navegador. Limpar os dados do site apaga tudo, então baixe o que for importante: botão direito no arquivo, **Baixar**.

- Para trazer arquivos, arraste para a lista da esquerda.
- No Chrome e no Edge, **Arquivo, Abrir Pasta** abre uma pasta do computador.
- Aqui não há terminal nem Git. Para isso, use a Batuta no computador.
`);
	await poe('index.html', '<!doctype html>\n<html lang="pt-BR">\n<meta charset="utf-8">\n<title>Olá</title>\n<h1>Olá, mundo</h1>\n</html>\n');
	await vscode.commands.executeCommand('workbench.files.action.refreshFilesExplorer');
}

/** O comando batuta-ctl nos terminais da Batuta. Abrir agente e falar com agente passam pelo sim da pessoa. */
async function ligaPorta({ ctx, trabalhos: T, notas, log, host }) {
	let livre = false; const sim = async (o, detalhe) => { if (livre || cfg().get('ctl.perguntar') === false) { return; } const r = await vscode.window.showWarningMessage(o, { modal: true, detail: `${detalhe}\n\nO pedido veio do comando batuta-ctl, num terminal desta janela.` }, 'Permitir', 'Permitir até fechar a janela'); if (!r) { throw new Error('A pessoa não permitiu.'); } livre = r !== 'Permitir'; };
	const abertos = () => [...T.agentes.values()], ramo = a => T.lista.find(x => x.real === a.pasta)?.ramo ?? '', de = d => resolve(String(d.cwd ?? host.raiz), String(d.arquivo ?? '')); let avisou = 0;
	const atende = async (c, d) => {
		switch (c) {
			case 'trabalhos': await T.le(); return T.lista.map(x => ({ ramo: x.ramo, pasta: x.pasta, aqui: x.real === T.aqui, mais: x.mais, menos: x.menos, soltos: x.soltos, frente: x.frente, quem: T.dentro(x).map(y => y.a ? y.a.programa.nome : y.c.titulo) }));
			case 'agentes': return { abertos: abertos().map((a, i) => ({ n: i + 1, nome: a.programa.nome, titulo: a.ouvido.titulo, estado: a.ouvido.estado, ramo: ramo(a) })), instalados: T.programas().map(p => ({ id: p.id, nome: p.nome })) };
			case 'novo': { const p = d.agente && T.programas().find(x => x.id === d.agente || x.nome.toLowerCase() === String(d.agente).toLowerCase()); if (d.agente && !p) { throw new Error(`O agente "${d.agente}" não está instalado. Veja batuta-ctl agentes.`); } if (p) { await sim(`Abrir ${p.nome} num trabalho novo, ${d.nome}?`, String(d.pedido ?? 'Sem pedido.').slice(0, 800)); } const t = await T.novo({ ramo: String(d.nome), base: d.base && String(d.base).replace(/^-+/, ''), quem: p ? [{ p }] : [], pedido: String(d.pedido ?? '') }); return `Trabalho ${t.ramo} em ${t.pasta}`; }
			case 'diz': { const a = abertos()[d.n - 1]; if (!a || !String(d.texto ?? '').trim()) { throw new Error('Diga o número do agente e o texto. Veja batuta-ctl agentes.'); } await sim(`Mandar um texto para ${a.programa.nome}${ramo(a) ? ` em ${ramo(a)}` : ''}?`, String(d.texto).slice(0, 800)); await T.manda(a, String(d.texto)); return 'Mandado.'; }
			case 'abrir': { const l = Math.max(0, (d.linha || 1) - 1); await vscode.window.showTextDocument(vscode.Uri.file(de(d)), { selection: new vscode.Range(l, 0, l, 0) }); return 'Aberto.'; }
			case 'nota': { if (!d.linha || !String(d.texto ?? '').trim()) { throw new Error('Use: batuta-ctl nota arquivo:linha "texto"'); } const u = vscode.Uri.file(de(d)); await vscode.workspace.fs.stat(u); notas.poe(u, new vscode.Range(d.linha - 1, 0, d.linha - 1, 0), String(d.texto)); notas.guarda(); return 'Nota guardada.'; }
			case 'avisa': { if (Date.now() - avisou < 3000) { throw new Error('Espere um pouco entre um aviso e outro.'); } avisou = Date.now(); vscode.window.showInformationMessage(`Terminal: ${String(d.texto ?? '').replace(/\s+/g, ' ').slice(0, 300)}`); return 'Avisado.'; }
			case 'pr': { await T.le(); const x = T.lista.filter(y => String(d.cwd).startsWith(y.pasta) || String(d.cwd).startsWith(y.real)).sort((a, b) => b.pasta.length - a.pasta.length)[0] ?? T.lista.find(y => y.real === T.aqui); if (!x?.ramo) { return null; } const a = await T.api(), p = await a.doRamo(x.ramo); return p && { ...p, corpo: undefined, verificacoes: await a.verificacoes(p.ponto) }; }
		} throw new Error(`Não conheço "${c}".`);
	};
	const p = await new Porta(atende).liga(), bin = await p.instala(vscode.Uri.joinPath(ctx.globalStorageUri, 'bin').fsPath, vscode.Uri.joinPath(ctx.extensionUri, 'cli', 'batuta-ctl.js').fsPath), v = ctx.environmentVariableCollection; ctx.subscriptions.push({ dispose: () => p.fecha() });
	v.replace('BATUTA_PORTA', p.onde); v.replace('BATUTA_SENHA', p.senha); poeNoCaminho(ctx, bin);
	log.info('batuta-ctl pronto nos terminais');
}

async function activate(original) {
	const ctx = Object.create(original, { globalState: { value: semPerder(original.globalState), enumerable: true } });
	const log = vscode.window.createOutputChannel('Batuta', { log: true });
	await projetoDoNavegador().catch(e => log.warn(String(e)));
	const host = new Host(), maestro = new Maestro(ctx, host, log), painel = new Painel(ctx, maestro, log), linha = new EdicaoEmLinha(maestro), nuvem = new Nuvem(ctx, maestro, log);
	const terminais = maestro.terminais = host.terminais = new Terminais(ctx, host, log), atividade = maestro.atividade = new Atividade(ctx, host, maestro, terminais), automacoes = maestro.automacoes = new Automacoes(ctx, maestro, terminais, log), jarvis = maestro.jarvis = new Jarvis(ctx, maestro, painel, atividade, log), central = new Central(ctx, maestro, nuvem, log), janela = new Janela(ctx, maestro, painel, log);
	maestro.antesMudou = new vscode.EventEmitter();
	const S = ctx.subscriptions, comando = (n, f) => S.push(vscode.commands.registerCommand(`batuta.${n}`, async (...a) => { try { return await f(...a); } catch (e) { log.error(e.stack ?? String(e)); vscode.window.showErrorMessage(`Batuta: ${e.message}`); } }));
	S.push(log, maestro.mudou, maestro.antesMudou, { dispose: () => maestro.fecha() },
		vscode.window.registerWebviewViewProvider('batuta.painel', painel, { webviewOptions: { retainContextWhenHidden: true } }),
		vscode.workspace.registerTextDocumentContentProvider('batuta-antes', { onDidChange: maestro.antesMudou.event, provideTextDocumentContent: u => { if (u.query === 'vazio') { return ''; } const c = maestro.conversa(u.query); return (c && maestro.antesDe(c, u.path.slice(1))) ?? ''; } }));
	linha.liga(ctx);

	/* conversa */
	comando('abrir', async () => { await painel.abre(); painel.posta({ t: 'foco' }); });
	comando('nova', async () => { await painel.abre(); maestro.nova(); painel.posta({ t: 'foco' }); });
	comando('parar', () => maestro.para());
	comando('compactar', () => maestro.compacta(maestro.conversa()));
	comando('perguntar', async () => { const t = await vscode.window.showInputBox({ title: 'Perguntar aos agentes', placeHolder: 'O que vamos fazer?' }); if (t) { await painel.abre(); await maestro.manda(t); } });
	comando('janela', () => janela.abre()); comando('janelaAqui', () => janela.abre({ aqui: true }));
	comando('telaCheia', async () => { await painel.abre(); await vscode.commands.executeCommand('workbench.action.toggleMaximizedAuxiliaryBar'); });
	comando('renomear', async id => { const c = maestro.conversa(typeof id === 'string' ? id : undefined); if (!c) { return; } const n = await vscode.window.showInputBox({ title: 'Nome da conversa', value: c.titulo }); if (n) { await maestro.renomeia(c.id, n); } });
	comando('exportar', async () => { const c = maestro.conversa(); if (!c?.itens.length) { vscode.window.showInformationMessage('Esta conversa ainda está vazia.'); return; } await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({ language: 'markdown', content: maestro.emTexto(c) })); });

	/* paleta, terminal, navegador, automacoes e voz */
	const soNoComputador = () => { if (!host.podeRodar) { throw new Error('Isto precisa de uma pasta de confiança aberta neste computador.'); } };
	comando('paleta', () => abrePaleta(maestro, painel));
	comando('explicarFalha', async () => {
		const r = terminais.ultimaFalha(); if (!r) { vscode.window.showInformationMessage('Nenhum comando falhou no terminal desde que a Batuta abriu.'); return; } terminais.barra?.hide(); await painel.abre();
		await maestro.manda(`Este comando falhou no terminal. Ache a causa, conserte e rode de novo para provar:\n${r.comando}`, { anexos: [{ tipo: 'texto', nome: 'terminal', texto: semChaves(`$ ${r.comando}\n${r.saida.trimEnd().slice(-20000)}\n[código de saída ${r.codigo}]`) }] });
	});
	comando('comandoNoTerminal', async pedido => {
		if (!maquina.existe) { throw new Error('Aqui não há terminal. Use a Batuta no computador.'); }
		const t = typeof pedido === 'string' ? pedido : await vscode.window.showInputBox({ title: 'O que o comando deve fazer?', placeHolder: 'Por exemplo: achar os dez maiores arquivos desta pasta', prompt: 'A Batuta escreve o comando no terminal. Quem aperta Enter é você.' }); if (!t?.trim()) { return; }
		const alvo = vscode.window.activeTerminal && vscode.window.activeTerminal.name !== NOME ? vscode.window.activeTerminal : vscode.window.createTerminal(), casca = alvo.state?.shell ?? (process.platform === 'win32' ? 'powershell' : 'shell do sistema'); alvo.show();
		const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Window, title: 'Escrevendo o comando' }, () => maestro.pedeSo({ maximo: 400, sistema: `You turn a request into ONE shell command. Shell: ${casca}. System: ${process.platform}. Answer with only the command, on a single line, with no explanation and no code fence. Prefer safe, read-only forms when the request allows. If it cannot be done with a command, answer exactly: NAO`, texto: t }) );
		const x = r.replace(/^```\w*\s*|\s*```$/g, '').split(/\r?\n/).map(y => y.trim()).filter(Boolean)[0]?.replace(/[\x00-\x1f\x7f]/g, '') ?? ''; if (!x || x === 'NAO') { vscode.window.showInformationMessage('Não achei um comando para isso. Peça ao agente na conversa.'); return; }
		alvo.sendText(x, false); const p = perigo(x); if (p) { vscode.window.showWarningMessage(`Confira antes de apertar Enter: este comando ${p}.`); }
	});
	const perfil = () => ({ name: 'Conversa com a Batuta', iconPath: new vscode.ThemeIcon('comment-discussion'), pty: new Conversa(maestro) });
	S.push(vscode.window.registerTerminalProfileProvider('batuta.conversa', { provideTerminalProfile: () => new vscode.TerminalProfile(perfil()) }));
	comando('terminalDoAgente', () => vscode.window.createTerminal(perfil()).show());

	/* a ttyai, o agente de terminal: abre com o terminal e usa os mesmos modelos */
	const TINO = 'https://tino.77-216-203-35.sslip.io', casca = () => vscode.env.shell || '', exeTtyai = () => ttyai.acha(cfg().get('ttyai.caminho'));
	const perfilTtyai = comum => new vscode.TerminalProfile(comum ? { name: 'Terminal', shellPath: casca() || undefined } : { name: 'ttyai', iconPath: vscode.Uri.joinPath(ctx.extensionUri, 'media', 'ttyai.svg'), ...ttyai.abre(exeTtyai(), casca(), cfg().get('ttyai.carregamento') !== false) });
	S.push(vscode.window.registerTerminalProfileProvider('batuta.ttyai', { provideTerminalProfile: () => perfilTtyai(!ttyai.existe || !cfg().get('ttyai.abrirNoTerminal') || ttyai.comum()) }));
	comando('ttyai', () => { soNoComputador(); ttyai.voltaAttyai(); vscode.window.createTerminal(perfilTtyai(false).options).show(); });
	comando('terminalComum', () => { soNoComputador(); vscode.window.createTerminal(perfilTtyai(true).options).show(); });
	comando('ttyaiPedir', async () => {
		soNoComputador(); const ed = vscode.window.activeTextEditor; if (!ed) { return; }
		if (!exeTtyai()) { const r = await vscode.window.showInformationMessage('A ttyai ainda não está neste computador.', 'Abrir o terminal e instalar'); if (r) { await vscode.commands.executeCommand('batuta.ttyai'); } return; }
		const d = ed.document, pasta = vscode.workspace.getWorkspaceFolder(d.uri), texto = ttyai.trecho({ caminho: pasta && !d.isDirty ? vscode.workspace.asRelativePath(d.uri, false) : '', codigo: d.getText(ed.selection.isEmpty ? undefined : ed.selection), de: ed.selection.start.line + 1, ate: ed.selection.end.line + 1, inteiro: ed.selection.isEmpty });
		const aberto = vscode.window.terminals.find(t => t.name === 'ttyai' && t.exitStatus === undefined), t = aberto ?? vscode.window.createTerminal(perfilTtyai(false).options); t.show();
		if (!aberto) { await new Promise(o => setTimeout(o, 2500)); } t.sendText(texto, false);
	});
	comando('ttyaiChaves', async () => {
		soNoComputador(); const exe = exeTtyai(); if (!exe) { const r = await vscode.window.showInformationMessage('A ttyai ainda não está neste computador.', 'Abrir o terminal e instalar'); if (r) { await vscode.commands.executeCommand('batuta.ttyai'); } return; }
		const l = []; for (const p of maestro.provedores()) { if (p.interno || p.local) { continue; } const chave = await maestro.chaveDe(p); if (chave && ttyai.LEVA.has(p.id)) { l.push({ label: p.nome, id: p.id, chave, picked: true }); } }
		if (!l.length) { vscode.window.showInformationMessage('Nenhuma chave guardada na Batuta para levar. Os modelos baixados já aparecem na ttyai sozinhos.'); return; }
		const e = await vscode.window.showQuickPick(l.map(({ chave: _c, ...x }) => x), { title: 'Que chaves a ttyai também pode usar?', canPickMany: true, placeHolder: 'Elas ficam guardadas na ttyai, neste computador' }); if (!e?.length) { return; }
		const n = await ttyai.leva(exe, l.filter(x => e.some(y => y.id === x.id))); vscode.window.showInformationMessage(n > 1 ? `${n} chaves levadas para a ttyai.` : 'Chave levada para a ttyai.');
	});
	comando('tino', () => vscode.env.openExternal(vscode.Uri.parse(`${TINO}/novo`)));
	if (ttyai.existe && maestro.locais) {
		const anota = () => { try { ttyai.anota(maestro.locais.pasta); } catch (e) { log.warn(`Modelos para a ttyai: ${e.message}`); } }; anota();
		S.push(vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('batuta.locais.pasta')) { anota(); } }));
		if (cfg().get('ttyai.abrirNoTerminal') && !ttyai.comum() && cfg().get('ttyai.deixarPronta')) { const t = setTimeout(() => { const exe = exeTtyai(); if (exe) { void ttyai.aquece(exe); } }, 4000); S.push({ dispose: () => clearTimeout(t) }); }
	}
	comando('navegador', async () => { soNoComputador(); const u = await vscode.window.showInputBox({ title: 'Navegador do agente', value: 'http://localhost:3000', prompt: 'Uma janela separada da sua. Entre aqui nos sites em que o agente precisa trabalhar.' }); if (u) { await maestro.navegador().vai(/^[a-z]+:/i.test(u) && !/^localhost:/i.test(u) ? u : `http${/^(localhost|127\.)/.test(u) ? '' : 's'}://${u}`); } });
	comando('automacoes', () => central.abre('automacoes')); comando('integracoes', () => central.abre('mcp'));
	comando('automacoesArquivo', async () => { if (!host.pasta) { vscode.window.showInformationMessage('Abra uma pasta primeiro.'); return; } if (await host.ler(ARQ) === null) { await host.escrever(ARQ, '{\n\t"automacoes": []\n}\n'); } await vscode.window.showTextDocument(host.uri(ARQ)); });
	comando('jarvis', async () => { await jarvis.naTela('abre'); jarvis.tela ??= true; try { soNoComputador(); } catch (e) { jarvis.diz('erro', e.message); return; } return jarvis.liga(); });
	comando('jarvisTelaMudou', v => jarvis.telaMudou(!!v)); comando('jarvisNova', () => { jarvis.novaDaTela(); }); comando('jarvisSituacao', () => jarvis.situacao()); comando('jarvisManda', t => jarvis.mandaDaTela(t)); comando('jarvisPara', soVoz => jarvis.paraDaTela(soVoz === true)); comando('jarvisResponde', (id, sim) => jarvis.respondeDaTela(String(id), sim)); comando('jarvisAjusta', (id, v) => jarvis.ajustaDaTela(String(id), v)); comando('jarvisNoPainel', () => painel.abre(jarvis.daTela?.id));
	 comando('ditar', () => { if (!maquina.existe) { throw new Error('A voz funciona no aplicativo do computador.'); } return jarvis.dita(); }); comando('voz', () => central.abre('jarvis'));
	comando('acompanhar', async () => { const v = !cfg().get('jarvis.acompanhar'); if (v && await vscode.window.showInformationMessage('Deixar o Jarvis acompanhar o que você programa?', { modal: true, detail: 'Quando você para de digitar, os trechos que você mudou vão para o modelo escolhido, no máximo uma vez a cada dois minutos. Isso gasta tokens. Arquivos de senha nunca vão.' }, 'Ligar') !== 'Ligar') { return; } await cfg().update('jarvis.acompanhar', v, vscode.ConfigurationTarget.Global); vscode.window.showInformationMessage(v ? 'O Jarvis está acompanhando. O que ele notar aparece em Problemas.' : 'O Jarvis parou de acompanhar.'); });
	/** O editor le daqui a situacao que mostra na tela vazia. */
	comando('situacao', async () => ({ modelo: maestro.nomeDoModelo((await maestro.acha())?.nome), mcp: maestro.mcp.filter(s => s.estado === 'ligado').length, github: maestro.eu?.login ?? '', conversas: maestro.conversas.filter(c => c.itens.length).slice(0, 4).map(c => ({ id: c.id, titulo: c.titulo })), automacoes: automacoes.lista.filter(a => automacoes.ligada(a)).length }));
	comando('conversa', id => painel.abre(String(id)));

	/* copias separadas e comparacao de modelos */
	comando('separar', async () => { await painel.abre(); const c = maestro.conversa(); if (c.copia) { vscode.window.showInformationMessage(`Esta conversa já trabalha numa cópia: ${c.copia.pasta}`); return; } await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Criando a cópia do projeto' }, () => maestro.separa(c)); });
	comando('trazer', async () => { const c = maestro.conversa(); if (!c?.copia) { vscode.window.showInformationMessage('Esta conversa trabalha direto no projeto.'); return; } const n = await maestro.traz(c); vscode.window.showInformationMessage(n ? `${n} ${n > 1 ? 'arquivos trazidos' : 'arquivo trazido'} para o projeto. Confira no Git antes de commitar.` : 'A cópia não tinha mudanças.'); });
	comando('abrirCopia', async () => { const c = maestro.conversa(); if (c?.copia) { await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(c.copia.pasta), { forceNewWindow: true }); } });
	comando('comparar', async () => {
		if (!host.podeRodar) { vscode.window.showInformationMessage('Comparar modelos precisa de uma pasta com Git neste computador.'); return; }
		const l = [...maestro.contas.lista().flatMap(c => [{ label: c.nome, description: 'conta', m: `conta/${c.id}` }, ...c.modelos.slice(0, 30).map(x => ({ label: `${c.nome}: ${x.nome}`, description: 'conta', m: `conta/${c.id}/${x.id}` }))]), ...maestro.provedores().flatMap(p => (maestro.modelos[p.id] ?? []).map(m => ({ label: m, description: p.nome, m: `${p.id}/${m}` })))];
		if (l.length < 2) { return central.abre('contas'); }
		const e = await vscode.window.showQuickPick(l, { title: 'Que modelos fazem a mesma tarefa? (de 2 a 5)', canPickMany: true, matchOnDescription: true }); if (!e?.length) { return; }
		if (e.length < 2 || e.length > 5) { vscode.window.showWarningMessage('Escolha de dois a cinco modelos.'); return; }
		const t = await vscode.window.showInputBox({ title: 'O que eles devem fazer?', ignoreFocusOut: true, placeHolder: 'Cada um trabalha numa cópia separada do projeto' }); if (!t?.trim()) { return; }
		await painel.abre(); void maestro.compara(t, e.map(x => x.m)).catch(x => { log.error(x.stack); vscode.window.showErrorMessage(`Batuta: ${x.message}`); });
	});

	/* central, GitHub e Aft */
	comando('central', aba => central.abre(typeof aba === 'string' ? aba : undefined));
	comando('modelos', () => central.abre('modelos')); comando('skills', () => central.abre('skills')); comando('contas', () => central.abre('contas'));
	comando('github', async () => { if (!maestro.eu) { await nuvem.conecta(); } await central.abre('github'); });
	comando('salvarNoGitHub', () => nuvem.salva()); comando('copiar', () => nuvem.backup()); comando('restaurar', () => nuvem.restaura());
	const aftPronta = () => { if (!maestro.aft.existe) { throw new Error('A Aft não está disponível aqui. Veja em Central, Aft.'); } };
	comando('aftRodar', async u => { aftPronta(); const d = u instanceof vscode.Uri ? u : vscode.window.activeTextEditor?.document.uri; if (!d?.path.endsWith('.aft') || d.scheme !== 'file') { vscode.window.showInformationMessage('Abra um arquivo .aft primeiro.'); return; } await vscode.workspace.saveAll(false); const t = vscode.window.terminals.find(x => x.name === 'Aft' && x.exitStatus === undefined) ?? vscode.window.createTerminal('Aft'); t.show(true); t.sendText(`aft run ${process.platform === 'win32' ? `"${d.fsPath}"` : `'${d.fsPath.replaceAll("'", "'\\''")}'`}`); });
	comando('aftNovo', async () => {
		aftPronta();
		const M = [['cli', 'Linha de comando'], ['api', 'API com servidor'], ['web', 'Aplicação web'], ['site', 'Site'], ['saas', 'SaaS completo'], ['cobranca', 'Sistema com cobrança'], ['sistema', 'Sistema com cadastro'], ['painel', 'Painel de números'], ['data', 'Análise de dados'], ['bot', 'Bot'], ['lib', 'Biblioteca'], ['oop', 'Orientado a objetos'], ['agente', 'Agente de IA'], ['llm', 'Modelo de linguagem'], ['test', 'Só testes'], ['script', 'Um arquivo só']];
		const m = await vscode.window.showQuickPick(M.map(([k, t]) => ({ label: t, description: k, k })), { title: 'Novo projeto em Aft', matchOnDescription: true }); if (!m) { return; }
		const n = await vscode.window.showInputBox({ title: 'Nome do projeto', value: `meu-${m.k}`, validateInput: x => /^[a-z][a-z0-9_-]{0,60}$/i.test(x) ? '' : 'Comece com letra e use letras, números e hífen.' }); if (!n) { return; }
		const p = (await vscode.window.showOpenDialog({ title: 'Em que pasta?', openLabel: 'Criar aqui', canSelectFolders: true, canSelectFiles: false, defaultUri: host.pasta?.uri }))?.[0]; if (!p) { return; }
		const r = await maestro.aft.roda(['new', m.k, n], { raiz: p.fsPath }), u = vscode.Uri.joinPath(p, n);
		if (r.codigo || !await vscode.workspace.fs.stat(u).then(() => true, () => false)) { throw new Error(r.saida.trim().split('\n').slice(-3).join(' ') || 'A Aft não criou o projeto.'); }
		await vscode.commands.executeCommand('vscode.openFolder', u, { forceNewWindow: !!host.pasta });
	});
	/* agentes de IA: projeto pronto, provas e rastro */
	const provas = new Provas(ctx, maestro, log);
	comando('provas', (q, nome) => q === 'rodar' ? provas.roda(nome) : provas.abre()); comando('rodarProvas', () => provas.roda());
	comando('rastro', async () => { const c = maestro.conversa(); if (!c?.itens.length) { vscode.window.showInformationMessage('Esta conversa ainda está vazia.'); return; } await provas.mostra('Rastro da conversa', rastro(c, { modelo: maestro.nomeDoModelo((await maestro.acha(c.modelo))?.nome) })); });
	comando('novoAgente', async () => {
		const m = await vscode.window.showQuickPick([...MOLDES, ...(maestro.aft.existe ? [{ label: 'Agente em Aft', detail: 'Consulta documentos, usa ferramentas e pede licença. Feito na linguagem que vem com a Batuta.', aft: 'agente' }, { label: 'Modelo de linguagem em Aft', detail: 'Dados, treino, medida e conversa, do zero.', aft: 'llm' }] : [])], { title: 'Novo agente de IA', placeHolder: 'Todos rodam e passam nos próprios testes', matchOnDetail: true }); if (!m) { return; }
		const n = await vscode.window.showInputBox({ title: 'Nome do projeto', value: m.sugestao ?? `meu-${m.aft}`, validateInput: x => /^[a-z][a-z0-9_-]{0,60}$/i.test(x) ? '' : 'Comece com letra e use letras, números e hífen.' }); if (!n) { return; }
		const onde = maquina.existe ? (await vscode.window.showOpenDialog({ title: 'Em que pasta?', openLabel: 'Criar aqui', canSelectFolders: true, canSelectFiles: false, defaultUri: host.pasta?.uri }))?.[0] : host.pasta?.uri; if (!onde) { return; }
		const u = vscode.Uri.joinPath(onde, n); if (await vscode.workspace.fs.stat(u).then(() => true, () => false)) { throw new Error(`Já existe uma pasta ${n} aí.`); }
		if (m.aft) { const r = await maestro.aft.roda(['new', m.aft, n], { raiz: onde.fsPath }); if (r.codigo) { throw new Error(r.saida.trim().split('\n').slice(-3).join(' ')); } } else { await criaMolde(ctx.extensionUri, m.pasta, u, n); }
		if (!maquina.existe || host.pasta && u.path.startsWith(`${host.pasta.uri.path}/`)) { await vscode.window.showTextDocument(vscode.Uri.joinPath(u, m.aft ? 'README.md' : 'LEIA-ME.md')).then(undefined, () => { }); return; }
		await vscode.commands.executeCommand('vscode.openFolder', u, { forceNewWindow: !!host.pasta });
	});
	comando('aftPedir', async () => { await painel.abre(); painel.posta({ t: 'anexos', lista: [], texto: '/aft ' }); });
	comando('ajustes', () => vscode.commands.executeCommand('workbench.action.openSettings', '@ext:batuta.batuta-agentes'));
	comando('registro', () => log.show());

	/* anexos */
	const trecho = ed => { const s = ed.selection, k = vscode.workspace.asRelativePath(ed.document.uri, false), dentro = !!vscode.workspace.getWorkspaceFolder(ed.document.uri) && !ed.document.isUntitled;
		const l = s.isEmpty ? undefined : [s.start.line + 1, s.end.character === 0 && s.end.line > s.start.line ? s.end.line : s.end.line + 1];
		return dentro && !ed.document.isDirty || dentro ? { tipo: 'arquivo', caminho: k, linhas: l, nome: l ? `${k}:${l[0]}-${l[1]}` : k } : { tipo: 'texto', nome: k.split('/').pop(), texto: ed.document.getText(s.isEmpty ? undefined : s) }; };
	comando('anexarSelecao', async () => { const ed = vscode.window.activeTextEditor; if (ed) { await painel.anexa(trecho(ed)); } });
	const pedeSobre = t => async () => { const ed = vscode.window.activeTextEditor; if (!ed) { return; } const a = trecho(ed); await painel.abre(); await maestro.manda(t, { anexos: [a] }); };
	comando('explicar', pedeSobre('Explique este código: o que faz, quem usa e o que merece cuidado.'));
	comando('testar', pedeSobre('Escreva testes para este código, com a ferramenta de testes que o projeto já usa, e rode.'));
	comando('revisar', async () => { await painel.abre(); maestro.nova('Revisor'); await maestro.manda('Revise as mudanças ainda não commitadas no Git. Procure defeitos reais e diga como provar cada um.'); });
	comando('anexarArquivo', async (u, varios) => {
		let l = varios?.length ? varios : u instanceof vscode.Uri ? [u] : null;
		if (!l) {
			if (!host.pasta) { vscode.window.showInformationMessage('Abra uma pasta primeiro.'); return; }
			const e = await vscode.window.showQuickPick(host.listar('**/*', 5000), { title: 'Anexar arquivos do projeto', canPickMany: true, matchOnDescription: true });
			if (!e?.length) { return; } l = e.map(x => host.uri(x));
		}
		for (const x of l.slice(0, 20)) { const k = vscode.workspace.asRelativePath(x, false); await painel.anexa({ tipo: 'arquivo', caminho: k, nome: k }); }
	});
	comando('anexarTerminal', async () => {
		const antes = await vscode.env.clipboard.readText();
		await vscode.commands.executeCommand('workbench.action.terminal.copySelection');
		const t = await vscode.env.clipboard.readText(); await vscode.env.clipboard.writeText(antes);
		if (!t.trim() || t === antes) { vscode.window.showInformationMessage('Selecione o texto do terminal primeiro.'); return; }
		await painel.anexa({ tipo: 'texto', nome: 'terminal', texto: t }, 'Explique o que aconteceu e conserte.');
	});
	comando('consertar', async (u, problemas) => {
		const ed = vscode.window.activeTextEditor; u ??= ed?.document.uri; if (!u) { return; }
		const l = (problemas ?? vscode.languages.getDiagnostics(u)).slice(0, 30); const k = vscode.workspace.asRelativePath(u, false);
		if (!l.length) { vscode.window.showInformationMessage('Este arquivo não tem problemas apontados.'); return; }
		await painel.abre(); await maestro.manda(`Conserte ${l.length > 1 ? 'estes problemas' : 'este problema'} em ${k}, na causa e não no sintoma:\n${l.map(d => `linha ${d.range.start.line + 1}: ${d.message}`).join('\n')}`, { anexos: [{ tipo: 'arquivo', caminho: k, nome: k }] });
	});
	S.push(vscode.languages.registerCodeActionsProvider({ scheme: 'file' }, { provideCodeActions(doc, _r, c) { if (!c.diagnostics.length) { return; } const a = new vscode.CodeAction('Consertar com o agente', vscode.CodeActionKind.QuickFix); a.command = { title: a.title, command: 'batuta.consertar', arguments: [doc.uri, [...c.diagnostics]] }; a.diagnostics = [...c.diagnostics]; return [a]; } }, { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }));

	/* edicao em linha e completar */
	comando('editarEmLinha', t => linha.abre(typeof t === 'string' ? t : undefined));
	S.push(vscode.languages.registerInlineCompletionItemProvider({ pattern: '**' }, new Completar(maestro, log)));
	comando('completar', async () => { const v = !cfg().get('completar.ligado'); await cfg().update('completar.ligado', v, vscode.ConfigurationTarget.Global); vscode.window.showInformationMessage(v ? 'Completar com IA ligado. Cada pausa ao digitar faz um pedido ao modelo.' : 'Completar com IA desligado.'); });

	/* chaves e modelos */
	const modelo = async so => {
		const itens = () => maestro.provedores().filter(p => !so || p.id === so).flatMap(p => { const l = maestro.modelos[p.id] ?? []; return l.length ? [{ label: p.nome, kind: vscode.QuickPickItemKind.Separator }, ...l.map(m => ({ label: m, description: p.id, valor: `${p.id}/${m}` }))] : []; });
		const q = vscode.window.createQuickPick(); q.title = 'Modelo dos agentes'; q.placeholder = 'Escolha, ou escreva provedor/modelo'; q.matchOnDescription = true; q.busy = true;
		const contas = () => so ? [] : maestro.contas.lista().flatMap(c => [{ label: c.nome, kind: vscode.QuickPickItemKind.Separator }, { label: c.modelos.length ? `${c.nome}: modelo padrão` : c.nome, description: 'conta', valor: `conta/${c.id}` }, ...c.modelos.map(m => ({ label: m.nome, description: `conta ${c.nome}`, valor: `conta/${c.id}/${m.id}` }))]);
		const pe = [{ label: '', kind: vscode.QuickPickItemKind.Separator }, { label: '$(account) Conectar outra conta ou chave', acao: 'contas' }, ...(maestro.locais ? [{ label: '$(cloud-download) Baixar um modelo para este computador', acao: 'modelos' }] : [])];
		const poe = () => { q.items = [...contas(), ...itens(), ...pe]; }; poe(); q.show();
		maestro.atualizaModelos(so).then(e => { poe(); q.busy = false; if (e.length) { vscode.window.showWarningMessage(e.join(' ')); } }, () => { q.busy = false; });
		const x = await new Promise(ok => { q.onDidAccept(() => ok(q.selectedItems[0] ?? { valor: q.value.trim() })); q.onDidHide(() => ok(undefined)); }); q.dispose();
		if (x?.acao) { return central.abre(x.acao); }
		if (x?.valor) { if (!x.valor.startsWith('conta/') && !maestro.provedores().some(p => x.valor.startsWith(p.id + '/'))) { vscode.window.showWarningMessage('Escreva no formato provedor/modelo, por exemplo ollama/qwen3-coder.'); return; } await maestro.usaModelo(x.valor); }
	};
	comando('modelo', async so => { const tem = maestro.contas.lista().length || (await Promise.all(maestro.provedores().map(p => maestro.chaveDe(p)))).some(Boolean) || Object.keys(maestro.modelos).length; return tem ? modelo(typeof so === 'string' ? so : undefined) : central.abre('contas'); });
	comando('chaves', () => central.abre('contas'));

	/* arquivos do projeto */
	const abreDoProjeto = async nome => {
		if (!host.pasta) { vscode.window.showInformationMessage('Abra uma pasta primeiro: estas configurações ficam no projeto.'); return; }
		const u = vscode.Uri.joinPath(host.pasta.uri, '.batuta', nome);
		try { await vscode.workspace.fs.stat(u); } catch { await vscode.workspace.fs.writeFile(u, new TextEncoder().encode(MODELOS[nome])); }
		await vscode.window.showTextDocument(u);
	};
	comando('agentes', () => abreDoProjeto('agentes.json'));
	comando('regras', () => abreDoProjeto('regras.md'));
	comando('mcp', () => central.abre('mcp')); comando('mcpDoProjeto', () => abreDoProjeto('mcp.json'));

	/* mensagem de commit */
	comando('mensagemDeCommit', async sc => {
		if (!host.podeRodar) { vscode.window.showInformationMessage('O Git não está disponível aqui.'); return; }
		const git = vscode.extensions.getExtension('vscode.git'); const api = (git?.isActive ? git.exports : await git?.activate())?.getAPI(1);
		const rep = api?.repositories.find(r => sc?.rootUri && r.rootUri.toString() === sc.rootUri.toString()) ?? api?.repositories[0]; if (!rep) { vscode.window.showInformationMessage('Nenhum repositório Git aberto.'); return; }
		await vscode.window.withProgress({ location: vscode.ProgressLocation.SourceControl, title: 'Escrevendo a mensagem' }, async () => {
			const raiz = rep.rootUri.fsPath, tira = ['--', '.', ':(exclude,glob)**/.env*', ':(exclude,glob)**/*.pem', ':(exclude,glob)**/*.key', ':(exclude,glob)**/package-lock.json', ':(exclude,glob)**/*.lock'];
			let d = await maquina.git(raiz, ['diff', '--cached', '--no-ext-diff', '--no-textconv', '--stat', '-p', ...tira]); if (!d.trim()) { d = await maquina.git(raiz, ['diff', '--no-ext-diff', '--no-textconv', '--stat', '-p', ...tira]); }
			const st = (await maquina.git(raiz, ['status', '--short'])).split('\n').filter(l => !eSegredo(l.slice(3))).join('\n');
			if (!d.trim() && !st.trim()) { vscode.window.showInformationMessage('Não há mudanças para descrever.'); return; }
			const ult = await maquina.git(raiz, ['log', '-12', '--pretty=%s']).catch(() => '');
			rep.inputBox.value = (await maestro.pedeSo({ modelo: cfg().get('commit.modelo'), sistema: 'You write git commit messages. Answer with ONLY the message: a subject of at most 72 characters and, only if it helps, a blank line and a short body that says why. Follow the language and the style of the recent subjects. No quotes, no code fences.', texto: `${cfg().get('commit.instrucoes') ? `Rules: ${cfg().get('commit.instrucoes')}\n` : ''}Recent subjects:\n${ult || '(none: write in Brazilian Portuguese)'}\n\nStatus:\n${st}\n\nDiff:\n${d.slice(0, 60000)}` })).trim();
		});
	});

	/* trabalhos em paralelo, pull request, notas na revisao, apontar na pagina, consumo e o comando batuta-ctl */
	const trabalhos = maestro.trabalhos = new Trabalhos(ctx, maestro, painel, nuvem, log), notas = new Notas(ctx, trabalhos), uso = new Uso(ctx, maestro); trabalhos.comandos(comando); notas.comandos(comando); comando('uso', () => uso.abre());
	comando('apontar', async endereco => {
		soNoComputador(); if (cfg().get('navegador.mostrar') === false) { throw new Error('Para apontar na página, o navegador do agente precisa aparecer: ligue batuta.navegador.mostrar.'); }
		const nav = maestro.navegador(), antes = nav.aberto && /^https?:/.test(nav.url) ? nav.url : ctx.workspaceState.get('apontou', 'http://localhost:3000'), u = typeof endereco === 'string' ? endereco : await vscode.window.showInputBox({ title: 'Que página você quer mudar?', value: antes, prompt: 'Ela abre no navegador do agente. Clique nos elementos, escreva as notas e escolha Mandar.' }); if (!u?.trim()) { return; }
		await nav.liga(); if (nav.url !== u.trim()) { await nav.vai(u.trim()); } await ctx.workspaceState.update('apontou', nav.url || u.trim()); await nav.na('Page.bringToFront').catch(() => { });
		const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Aponte na página o que mudar', cancellable: true }, (_p, t) => { const c = new AbortController(); t.onCancellationRequested(() => c.abort()); return desenho.aponta(nav, c.signal); }); if (!r) { return; }
		const { pedido, dados } = desenho.emTexto(r), d = await trabalhos.destino('Mandar para quem?'), anexos = [...r.fotos.map((f, i) => ({ tipo: 'imagem', nome: i ? `página, nota fora da tela ${i}` : 'página com as marcas', formato: f.formato, dados: f.dados })), ...(dados ? [{ tipo: 'texto', nome: 'elementos da página', texto: deFora('page elements', dados) }] : [])];
		await trabalhos.entrega(d, pedido, { anexos, titulo: r.notas[0]?.nota.slice(0, 60) || 'Mudanças na página' });
	});
	if (Porta && maquina.existe && vscode.workspace.isTrusted) { ligaPorta({ ctx, trabalhos, notas, log, host }).catch(e => log.warn(`batuta-ctl: ${e.message}`)); }

	/* barra de baixo */
	const barra = vscode.window.createStatusBarItem('batuta.estado', vscode.StatusBarAlignment.Right, 90); barra.name = 'Batuta'; barra.command = 'batuta.abrir';
	const pintaBarra = () => { const n = maestro.conversas.filter(c => c.trabalhando).length, e = maestro.esperas.size; barra.text = e ? '$(bell-dot) Agente espera você' : n ? `$(sync~spin) ${n} ${n > 1 ? 'agentes trabalhando' : 'agente trabalhando'}` : '$(comment-discussion) Agentes'; barra.tooltip = 'Abrir os agentes da Batuta'; barra.backgroundColor = e ? new vscode.ThemeColor('statusBarItem.warningBackground') : undefined; };
	pintaBarra(); barra.show(); S.push(barra, maestro.evento(m => { if (m.t === 'estado') { pintaBarra(); } }));


	S.push(vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('batuta')) { maestro.acervo.esquece(); maestro.resumo(); } if (e.affectsConfiguration('batuta.mcp')) { maestro.ligaMcp(); } }),
		vscode.workspace.onDidGrantWorkspaceTrust(() => { maestro.acervo.esquece(); maestro.ligaMcp(); maestro.resumo(); }), vscode.workspace.onDidChangeWorkspaceFolders(() => { maestro.acervo.esquece(); host.programaRg = undefined; maestro.ligaMcp(); maestro.resumo(); }),
		vscode.workspace.onDidSaveTextDocument(d => { if (/\/(skills|comandos|commands|agentes|agents)\/.*\.md$/i.test(d.uri.path)) { maestro.acervo.esquece(); maestro.resumo(); } if (/\/\.batuta\/(agentes|mcp)\.json$/.test(d.uri.path)) { if (d.uri.path.endsWith('mcp.json')) { maestro.ligaMcp(); } maestro.resumo(); } }));
	maestro.aft.liga().then(() => { vscode.commands.executeCommand('setContext', 'batuta.aft', maestro.aft.existe); return maestro.resumo(); }).catch(e => log.warn(`Aft: ${e.message}`));
	nuvem.liga().then(() => nuvem.backupDoDia()).catch(e => log.warn(`GitHub: ${e.message}`)).finally(() => maestro.ligaMcp().catch(e => log.error(e.message)));
	maestro.atualizaModelos().catch(() => { }); automacoes.inicia(); S.push(automacoes.mudou.event(() => central.logo()));
	// Na primeira vez, mostra a casa.
	comando('primeirosPassos', () => vscode.commands.executeCommand('workbench.action.openWalkthrough', 'batuta.batuta-agentes#comeco', false));
	if (vscode.env.uiKind === vscode.UIKind.Web && !ctx.globalState.get('abriuNaWeb')) { await ctx.globalState.update('abriuNaWeb', true); setTimeout(() => painel.abre().catch(() => { }), 900); }
	// O idioma do sistema so e lido quando o programa abre: na primeira vez ele ainda esta em ingles.
	if (vscode.env.language === 'en' && /^pt/i.test(Intl.DateTimeFormat().resolvedOptions().locale) && !ctx.globalState.get('falouIdioma') && maquina.existe) { await ctx.globalState.update('falouIdioma', true); vscode.window.showInformationMessage('A interface fica em português na próxima vez que você abrir a Batuta.'); }
	return { maestro, host, painel, linha, nuvem, central, terminais, automacoes, jarvis, atividade, trabalhos, notas, uso };
}
module.exports = { activate, deactivate() { } };
