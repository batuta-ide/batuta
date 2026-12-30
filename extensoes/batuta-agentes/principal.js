'use strict';
const vscode = require('vscode');
const { Host } = require('./host');
const { Maestro, cfg } = require('./maestro');
const { Painel } = require('./painel');
const { EdicaoEmLinha, Completar } = require('./linha');
const { Nuvem } = require('./nuvem');
const { Central } = require('./central');
const maquina = require('./nucleo/maquina');
const { eSegredo } = require('./nucleo/politica');

const MODELOS = {
	'agentes.json': `{
	// Cada agente tem um nome, um papel e, se quiser, só algumas ferramentas.
	// Um nome igual ao de um agente pronto (Regente, Explorador, Construtor, Revisor, Testador, Documentador) muda aquele agente.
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

async function activate(ctx) {
	const log = vscode.window.createOutputChannel('Batuta', { log: true });
	await projetoDoNavegador().catch(e => log.warn(String(e)));
	const host = new Host(), maestro = new Maestro(ctx, host, log), painel = new Painel(ctx, maestro, log), linha = new EdicaoEmLinha(maestro), nuvem = new Nuvem(ctx, maestro, log), central = new Central(ctx, maestro, nuvem, log);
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
	comando('telaCheia', async () => { await painel.abre(); await vscode.commands.executeCommand('workbench.action.toggleMaximizedAuxiliaryBar'); });
	comando('renomear', async id => { const c = maestro.conversa(typeof id === 'string' ? id : undefined); if (!c) { return; } const n = await vscode.window.showInputBox({ title: 'Nome da conversa', value: c.titulo }); if (n) { await maestro.renomeia(c.id, n); } });
	comando('exportar', async () => { const c = maestro.conversa(); if (!c?.itens.length) { vscode.window.showInformationMessage('Esta conversa ainda está vazia.'); return; } await vscode.window.showTextDocument(await vscode.workspace.openTextDocument({ language: 'markdown', content: maestro.emTexto(c) })); });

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
		const M = [['cli', 'Linha de comando'], ['api', 'API com servidor'], ['web', 'Aplicação web'], ['site', 'Site'], ['saas', 'SaaS completo'], ['cobranca', 'Sistema com cobrança'], ['sistema', 'Sistema com cadastro'], ['painel', 'Painel de números'], ['data', 'Análise de dados'], ['bot', 'Bot'], ['lib', 'Biblioteca'], ['oop', 'Orientado a objetos'], ['test', 'Só testes'], ['script', 'Um arquivo só']];
		const m = await vscode.window.showQuickPick(M.map(([k, t]) => ({ label: t, description: k, k })), { title: 'Novo projeto em Aft', matchOnDescription: true }); if (!m) { return; }
		const n = await vscode.window.showInputBox({ title: 'Nome do projeto', value: `meu-${m.k}`, validateInput: x => /^[a-z][a-z0-9_-]{0,60}$/i.test(x) ? '' : 'Comece com letra e use letras, números e hífen.' }); if (!n) { return; }
		const p = (await vscode.window.showOpenDialog({ title: 'Em que pasta?', openLabel: 'Criar aqui', canSelectFolders: true, canSelectFiles: false, defaultUri: host.pasta?.uri }))?.[0]; if (!p) { return; }
		const r = await maestro.aft.roda(['new', m.k, n], { raiz: p.fsPath }), u = vscode.Uri.joinPath(p, n);
		if (r.codigo || !await vscode.workspace.fs.stat(u).then(() => true, () => false)) { throw new Error(r.saida.trim().split('\n').slice(-3).join(' ') || 'A Aft não criou o projeto.'); }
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
	comando('mcp', async () => {
		const l = [...maestro.mcp.map(s => ({ label: `${s.estado === 'ligado' ? '$(pass)' : '$(error)'} ${s.nome}`, description: s.estado === 'ligado' ? `${s.ferramentas.length} ferramentas` : s.erro })), { label: '$(plug) Ligar ou religar todos', a: 'liga' }, { label: '$(edit) Editar .batuta/mcp.json', a: 'edita' }, { label: '$(gear) Servidores de todos os projetos', a: 'ajuste' }];
		const e = await vscode.window.showQuickPick(l, { title: 'Servidores MCP' });
		if (e?.a === 'liga') { maestro.mcpEspera = false; await maestro.ligaMcp(true); vscode.window.showInformationMessage(maestro.mcp.length ? `MCP: ${maestro.mcp.filter(s => s.estado === 'ligado').length} de ${maestro.mcp.length} ligados.` : 'Nenhum servidor MCP configurado.'); }
		else if (e?.a === 'edita') { await abreDoProjeto('mcp.json'); } else if (e?.a === 'ajuste') { await vscode.commands.executeCommand('workbench.action.openSettings', 'batuta.mcp'); }
	});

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

	/* barra de baixo */
	const barra = vscode.window.createStatusBarItem('batuta.estado', vscode.StatusBarAlignment.Right, 90); barra.name = 'Batuta'; barra.command = 'batuta.abrir';
	const pintaBarra = () => { const n = maestro.conversas.filter(c => c.trabalhando).length, e = maestro.esperas.size; barra.text = e ? '$(bell-dot) Agente espera você' : n ? `$(sync~spin) ${n} ${n > 1 ? 'agentes trabalhando' : 'agente trabalhando'}` : '$(comment-discussion) Agentes'; barra.tooltip = 'Abrir os agentes da Batuta'; barra.backgroundColor = e ? new vscode.ThemeColor('statusBarItem.warningBackground') : undefined; };
	pintaBarra(); barra.show(); S.push(barra, maestro.evento(m => { if (m.t === 'estado') { pintaBarra(); } }));


	S.push(vscode.workspace.onDidChangeConfiguration(e => { if (e.affectsConfiguration('batuta')) { maestro.acervo.esquece(); maestro.resumo(); } if (e.affectsConfiguration('batuta.mcp')) { maestro.ligaMcp(); } }),
		vscode.workspace.onDidGrantWorkspaceTrust(() => { maestro.acervo.esquece(); maestro.ligaMcp(); maestro.resumo(); }), vscode.workspace.onDidChangeWorkspaceFolders(() => { maestro.acervo.esquece(); host.programaRg = undefined; maestro.ligaMcp(); maestro.resumo(); }),
		vscode.workspace.onDidSaveTextDocument(d => { if (/\/(skills|comandos|commands|agentes|agents)\/.*\.md$/i.test(d.uri.path)) { maestro.acervo.esquece(); maestro.resumo(); } if (/\/\.batuta\/(agentes|mcp)\.json$/.test(d.uri.path)) { if (d.uri.path.endsWith('mcp.json')) { maestro.ligaMcp(); } maestro.resumo(); } }));
	maestro.aft.liga().then(() => { vscode.commands.executeCommand('setContext', 'batuta.aft', maestro.aft.existe); return maestro.resumo(); }).catch(e => log.warn(`Aft: ${e.message}`));
	nuvem.liga().then(() => nuvem.backupDoDia()).catch(e => log.warn(`GitHub: ${e.message}`)).finally(() => maestro.ligaMcp().catch(e => log.error(e.message)));
	maestro.atualizaModelos().catch(() => { });
	// Na primeira vez, mostra a casa.
	comando('primeirosPassos', () => vscode.commands.executeCommand('workbench.action.openWalkthrough', 'batuta.batuta-agentes#comeco', false));
	if (vscode.env.uiKind === vscode.UIKind.Web && !ctx.globalState.get('abriuNaWeb')) { await ctx.globalState.update('abriuNaWeb', true); setTimeout(() => painel.abre().catch(() => { }), 900); }
	// O idioma do sistema so e lido quando o programa abre: na primeira vez ele ainda esta em ingles.
	if (vscode.env.language === 'en' && /^pt/i.test(Intl.DateTimeFormat().resolvedOptions().locale) && !ctx.globalState.get('falouIdioma') && maquina.existe) { await ctx.globalState.update('falouIdioma', true); vscode.window.showInformationMessage('A interface fica em português na próxima vez que você abrir a Batuta.'); }
	return { maestro, host, painel, linha, nuvem, central };
}
module.exports = { activate, deactivate() { } };
