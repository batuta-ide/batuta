'use strict';
const vscode = require('vscode');

/** O que o agente faz na propria Batuta. Mostrar coisas e livre; mudar ajuste fora da lista e rodar comando qualquer pedem licenca. */
const MOSTRA = {
	terminal: 'workbench.action.terminal.focus', new_terminal: 'workbench.action.terminal.new', files: 'workbench.view.explorer', search: 'workbench.view.search', git: 'workbench.view.scm', problems: 'workbench.actions.view.problems', output: 'workbench.action.output.toggleOutput', extensions: 'workbench.view.extensions', debug: 'workbench.view.debug', settings: 'workbench.action.openSettings', shortcuts: 'workbench.action.openGlobalKeybindings', commands: 'workbench.action.showCommands',
	agents: 'batuta.abrir', agents_window: 'batuta.janela', central: 'batuta.central', accounts: 'batuta.contas', models: 'batuta.modelos', skills: 'batuta.skills', integrations: 'batuta.integracoes', automations: 'batuta.automacoes', voice: 'batuta.voz', github: 'batuta.github',
	open_folder: 'workbench.action.files.openFolder', recent: 'workbench.action.openRecent', new_file: 'workbench.action.files.newUntitledFile', save_all: 'workbench.action.files.saveAll', close_tab: 'workbench.action.closeActiveEditor', split: 'workbench.action.splitEditor', sidebar: 'workbench.action.toggleSidebarVisibility', panel: 'workbench.action.togglePanel', zen: 'workbench.action.toggleZenMode', full_screen: 'workbench.action.toggleFullScreen', zoom_in: 'workbench.action.zoomIn', zoom_out: 'workbench.action.zoomOut', zoom_reset: 'workbench.action.zoomReset', format: 'editor.action.formatDocument', back: 'workbench.action.navigateBack', forward: 'workbench.action.navigateForward', walkthrough: 'batuta.primeirosPassos',
};
const LIVRES = new Set(['workbench.colorTheme', 'workbench.iconTheme', 'editor.fontSize', 'editor.fontFamily', 'editor.fontLigatures', 'editor.lineHeight', 'editor.wordWrap', 'editor.minimap.enabled', 'editor.tabSize', 'editor.insertSpaces', 'editor.formatOnSave', 'editor.lineNumbers', 'editor.cursorBlinking', 'editor.cursorStyle', 'editor.renderWhitespace', 'editor.stickyScroll.enabled', 'editor.bracketPairColorization.enabled', 'files.autoSave', 'window.zoomLevel', 'terminal.integrated.fontSize', 'terminal.integrated.cursorStyle', 'workbench.sideBar.location', 'workbench.activityBar.location', 'breadcrumbs.enabled', 'window.autoDetectColorScheme', 'batuta.jarvis.falar', 'batuta.jarvis.nome', 'batuta.jarvis.ritmo']);
/** Ajustes que dao poder a alguem, ou dizem qual programa abrir: so a pessoa muda, na tela de ajustes. */
const SO_A_PESSOA = /^(security\.|batuta\.(?!jarvis\.(falar|nome|ritmo|palavra|silencio|idioma)|terminal\.|navegador\.mostrar|avisos)|http\.|terminal\.integrated\.(profiles|automation|env|shell|defaultProfile|commandsToSkipShell)|git\.(path|.*hook)|task|launch|remote|extensions\.|update\.|chat\.|settingsSync)|(path|executable|command|args|env|token|secret|password|proxy|interpreter|sdk|cli)\b/i;
/** Comandos que instalam, confiam, apagam ou rodam texto: nem com licenca do agente. */
const NUNCA = /^_|trust|installExtension|uninstallExtension|install-extension|runCommands|terminal\.sendSequence|eval|resetSettings|clear.*(storage|history)|deleteFile|signIn|signOut|secret|^batuta\.(aprovacao|jarvisResponde|restaurar)/i;

const titulos = () => vscode.extensions.all.flatMap(x => (x.packageJSON?.contributes?.commands ?? []).map(c => [c.command, typeof c.title === 'string' ? c.title : c.title?.value ?? '']));
const valorDe = v => { if (typeof v !== 'string') { return v; } try { return JSON.parse(v); } catch { return v; } };
const temas = () => vscode.extensions.all.flatMap(x => (x.packageJSON?.contributes?.themes ?? []).map(t => t.id ?? t.label)).filter(Boolean);
const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** O que a politica precisa saber antes. */
function acao(e) {
	const falta = k => { if (e[k] === undefined || e[k] === '') { throw new Error(`Falta "${k}".`); } return String(e[k]); };
	if (e.action === 'open') { falta('path'); return { tipo: 'ler', alvo: e.path }; }
	if (e.action === 'setting') { const k = falta('key'); if (e.value === undefined) { return { tipo: 'ler', alvo: '' }; } if (LIVRES.has(k)) { return { tipo: 'ler', alvo: '' }; } if (SO_A_PESSOA.test(k)) { throw new Error(`"${k}" só a pessoa muda, na tela de ajustes. Use show settings.`); } return { tipo: 'editor', alvo: `${k} = ${JSON.stringify(e.value)}` }; }
	if (e.action === 'command') { const k = falta('id'); if (NUNCA.test(k)) { throw new Error(`O comando "${k}" só a pessoa roda.`); } return Object.values(MOSTRA).includes(k) ? { tipo: 'ler', alvo: '' } : { tipo: 'editor', alvo: k }; }
	return { tipo: 'ler', alvo: '' };
}
async function usa(e, host) {
	switch (e.action) {
		case 'open': { const l = Math.max(0, (e.line ?? 1) - 1); const d = await vscode.workspace.openTextDocument(host.uri(e.path)).then(x => x, () => { throw new Error(`Não abri ${e.path}. Procure o caminho certo com a busca.`); }); await vscode.window.showTextDocument(d, { preview: false, selection: new vscode.Range(l, 0, l, 0) }); return `Opened ${e.path}${e.line ? ` at line ${e.line}` : ''} in the editor.`; }
		case 'show': { const c = MOSTRA[e.place]; if (!c) { throw new Error(`Não conheço "${e.place}". Use: ${Object.keys(MOSTRA).join(', ')}.`); } if (c === 'workbench.action.openSettings' && e.query) { await vscode.commands.executeCommand(c, e.query); } else { void vscode.commands.executeCommand(c).then(undefined, () => { }); await new Promise(r => setTimeout(r, 250)); } return `Done: ${e.place}.`; }
		case 'status': { const d = vscode.window.activeTextEditor?.document; return [`Open file: ${d ? vscode.workspace.asRelativePath(d.uri, false) : 'none'}`, `Tabs: ${vscode.window.tabGroups.all.flatMap(g => g.tabs).map(t => t.label).slice(0, 40).join(', ') || 'none'}`, `Folder: ${host.pasta?.name ?? 'none'}`, `Theme: ${vscode.workspace.getConfiguration().get('workbench.colorTheme')}`, `Terminals: ${vscode.window.terminals.map(t => t.name).join(', ') || 'none'}`].join('\n'); }
		case 'themes': return temas().join('\n');
		case 'setting': {
			const c = vscode.workspace.getConfiguration(), i = c.inspect(e.key); if (!i || i.defaultValue === undefined && i.globalValue === undefined) { throw new Error(`O ajuste "${e.key}" não existe nesta versão.`); } if (e.value === undefined) { return `${e.key} = ${JSON.stringify(c.get(e.key))}`; }
			let v = valorDe(e.value); const p = i.defaultValue; if (p !== undefined && p !== null && typeof p !== typeof v && !(e.key === 'editor.fontLigatures' || e.key === 'editor.lineNumbers')) { throw new Error(`"${e.key}" espera ${typeof p}.`); }
			if (e.key === 'workbench.colorTheme') { const l = temas(), q = semAcento(v), t = l.find(x => semAcento(x) === q) ?? l.find(x => semAcento(x).includes(q)); if (!t) { throw new Error(`Não há tema com o nome "${v}". Veja a lista com a ação themes.`); } v = t; }
			await c.update(e.key, v, vscode.ConfigurationTarget.Global); return `${e.key} is now ${JSON.stringify(vscode.workspace.getConfiguration().get(e.key))}.`;
		}
		case 'find_command': { const q = semAcento(e.query ?? '').split(/\s+/).filter(Boolean), t = new Map(titulos()), l = (await vscode.commands.getCommands(true)).filter(x => !NUNCA.test(x)).filter(x => q.every(y => semAcento(`${x} ${t.get(x) ?? ''}`).includes(y))).slice(0, 40); return l.map(x => `${x}${t.get(x) ? `: ${t.get(x)}` : ''}`).join('\n') || 'No command found.'; }
		case 'command': { if (!(await vscode.commands.getCommands(true)).includes(e.id)) { throw new Error(`O comando "${e.id}" não existe. Procure com find_command.`); } const r = await Promise.race([vscode.commands.executeCommand(e.id).then(x => ({ x })), new Promise(o => setTimeout(() => o({ espera: true }), 4000))]); return r.espera ? `Started ${e.id}. It may be waiting for the user on the screen.` : `Ran ${e.id}.`; }
	}
	throw new Error(`Ação desconhecida: ${e.action}`);
}
module.exports = { usa, acao, MOSTRA, LIVRES, SO_A_PESSOA, NUNCA };
