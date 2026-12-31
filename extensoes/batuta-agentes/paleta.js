'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const S = vscode.QuickPickItemKind.Separator, limpa = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** A paleta da Batuta: tudo que os agentes fazem, num lugar so. O que nao casa com nada vira um pedido ao agente. */
async function abrePaleta(M, painel) {
	const web = !maquina.existe, pasta = !!M.host.pasta, ed = vscode.window.activeTextEditor, falha = M.terminais.ultimaFalha(), tem = !!await M.acha(), atalho = process.platform === 'darwin' ? '⌃⌘' : 'Ctrl+Alt+';
	const c = (icone, label, comando, description = '', se = true, args = []) => se ? [{ label: `$(${icone}) ${label}`, description, faz: () => vscode.commands.executeCommand(comando, ...args) }] : [], sep = label => ({ label, kind: S });
	const manda = (texto, agente) => async () => { await painel.abre(); await M.manda(texto, agente ? { conversa: M.nova(agente) } : {}); };
	const conversas = M.conversas.filter(x => x.itens.length).slice(0, 8), agentes = await M.agentes();
	const fixos = [
		...(falha ? [sep('Agora'), ...c('error', `Explicar o que falhou: ${falha.comando.slice(0, 50)}`, 'batuta.explicarFalha', `código ${falha.codigo}`)] : []), ...(tem ? [] : [sep('Comece por aqui'), ...c('account', 'Conectar uma IA', 'batuta.contas', 'conta, chave ou modelo neste computador')]),
		sep('Conversar'), ...c('comment-discussion', 'Abrir os agentes', 'batuta.abrir', `${atalho}I`), ...c('add', 'Nova conversa', 'batuta.nova'), ...c('mic', M.jarvis.ligado ? 'Encerrar a conversa por voz' : 'Falar com o Jarvis', 'batuta.jarvis', `${atalho}J`, !web), ...c('record', 'Ditar um pedido', 'batuta.ditar', '', !web), ...c('screen-full', 'Agentes em tela cheia', 'batuta.telaCheia', `${atalho}M`),
		sep('Código'), ...c('sparkle', 'Editar o trecho com IA', 'batuta.editarEmLinha', process.platform === 'darwin' ? '⌘I' : 'Ctrl+I', !!ed), ...c('question', 'Explicar', 'batuta.explicar', '', !!ed), ...c('beaker', 'Escrever testes', 'batuta.testar', '', !!ed), ...c('wrench', 'Consertar os problemas deste arquivo', 'batuta.consertar', '', !!ed), ...c('checklist', 'Revisar as mudanças do Git', 'batuta.revisar', '', pasta && !web), ...(pasta ? [{ label: '$(shield) Procurar falhas de segurança', description: 'Guardião', faz: manda('Procure falhas de segurança e chaves expostas neste projeto. Traga só o que você confirmou no código, do mais grave ao menos grave.', 'Guardião') }] : []), ...c('git-commit', 'Escrever a mensagem de commit', 'batuta.mensagemDeCommit', '', pasta && !web),
		sep('Terminal, navegador e automações'), ...c('terminal', 'Pedir um comando em português', 'batuta.comandoNoTerminal', 'escreve no terminal, sem rodar', !web), ...c('hubot', 'Conversar pelo terminal', 'batuta.terminalDoAgente', '', !web), ...c('browser', 'Abrir o navegador do agente', 'batuta.navegador', '', !web), ...M.automacoes.lista.map(a => ({ label: `$(run) Rodar: ${a.nome}`, description: 'automação', faz: () => M.automacoes.roda(a, {}, true) })), ...c('watch', 'Automações', 'batuta.central', 'criar, ligar e ver o que rodou', !web, ['automacoes']),
		sep('Trabalho em paralelo'), ...c('split-horizontal', 'Comparar modelos na mesma tarefa', 'batuta.comparar', '', !web), ...c('repo-forked', 'Trabalhar numa cópia separada', 'batuta.separar', '', !web),
		sep('Falar com um agente'), ...agentes.map(a => ({ label: `$(person) ${a.nome}`, description: a.descricao, faz: async () => { await painel.abre(); M.nova(a.nome); painel.posta({ t: 'foco' }); } })),
		...(conversas.length ? [sep('Conversas'), ...conversas.map(x => ({ label: `$(history) ${x.titulo}`, description: `${x.nomeAgente}${x.trabalhando ? ', trabalhando' : ''}`, faz: () => painel.abre(x.id) }))] : []),
		sep('Ajustar'), ...c('symbol-misc', 'Escolher o modelo', 'batuta.modelo', M.nomeDoModelo((await M.acha())?.nome)), ...c('plug', 'Integrações e servidores MCP', 'batuta.central', `${M.mcp.filter(s => s.estado === 'ligado').length} ligados`, true, ['mcp']), ...c('mortar-board', 'Skills e comandos', 'batuta.skills'), ...c('github', 'GitHub', 'batuta.github'), ...c('layout', 'Central da Batuta', 'batuta.central', `${atalho}B`), ...c('gear', 'Configurações dos agentes', 'batuta.ajustes'), ...c('book', 'Primeiros passos', 'batuta.primeirosPassos'), { label: '$(terminal-cmd) Todos os comandos do editor', faz: () => vscode.commands.executeCommand('workbench.action.showCommands') },
	];
	const q = vscode.window.createQuickPick(); q.title = 'Batuta'; q.placeholder = tem ? 'Procure uma ação, ou escreva o que você quer que o agente faça' : 'Procure uma ação'; q.matchOnDescription = true; q.items = fixos;
	q.onDidChangeValue(v => {
		const t = v.trim(), casa = limpa(t).split(/\s+/).filter(Boolean), n = fixos.filter(x => x.kind !== S && casa.every(y => limpa(`${x.label} ${x.description ?? ''}`).includes(y)));
		q.items = t ? [...n.map(x => ({ ...x, alwaysShow: true })), ...(t.length > 2 ? [sep('Agente'), { label: `$(send) Pedir ao agente: ${t}`, alwaysShow: true, faz: manda(t) }, ...(web ? [] : [{ label: `$(terminal) Escrever o comando no terminal: ${t}`, alwaysShow: true, faz: () => vscode.commands.executeCommand('batuta.comandoNoTerminal', t) }])] : [])] : fixos;
	});
	const e = await new Promise(o => { q.onDidAccept(() => o(q.selectedItems[0] ?? q.activeItems[0])); q.onDidHide(() => o(undefined)); q.show(); }); q.dispose(); await e?.faz?.();
}
module.exports = { abrePaleta };
