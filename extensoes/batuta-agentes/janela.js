'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const { dentro } = require('./nucleo/politica');
const { semChaves } = require('./nucleo/vigia');
const IMAGEM = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };
const b64 = d => { let s = ''; for (let i = 0; i < d.length; i += 32768) { s += String.fromCharCode(...d.subarray(i, i + 32768)); } return btoa(s); };
const aspas = t => /^[\w@%+=:,./-]+$/.test(t) ? t : process.platform === 'win32' ? `"${t.replace(/"/g, '')}"` : `'${t.replaceAll("'", "'\\''")}'`;

/** Junta o antes e o depois linha a linha, com tres linhas de contexto em volta do que mudou. Arquivo grande demais vira blocos inteiros. */
function diferenca(antes, depois) {
	const a = antes === '' ? [] : antes.split('\n'), b = depois === '' ? [] : depois.split('\n'); let i = 0, fa = a.length, fb = b.length; while (i < fa && i < fb && a[i] === b[i]) { i++; } while (fa > i && fb > i && a[fa - 1] === b[fb - 1]) { fa--; fb--; }
	const n = fa - i, m = fb - i, o = [], poe = (s, t, x, y) => o.push({ s, t, a: x, b: y });
	for (let k = 0; k < i; k++) { poe(' ', a[k], k + 1, k + 1); }
	if (n * m > 4e6) { for (let k = i; k < fa; k++) { poe('-', a[k], k + 1); } for (let k = i; k < fb; k++) { poe('+', b[k], undefined, k + 1); } }
	else {
		const L = m + 1, t = new Uint32Array((n + 1) * L); for (let x = n - 1; x >= 0; x--) { for (let y = m - 1; y >= 0; y--) { t[x * L + y] = a[i + x] === b[i + y] ? t[(x + 1) * L + y + 1] + 1 : Math.max(t[(x + 1) * L + y], t[x * L + y + 1]); } }
		let x = 0, y = 0; while (x < n || y < m) { if (x < n && y < m && a[i + x] === b[i + y]) { poe(' ', a[i + x], i + x + 1, i + y + 1); x++; y++; } else if (x < n && (y >= m || t[(x + 1) * L + y] >= t[x * L + y + 1])) { poe('-', a[i + x], i + x + 1); x++; } else { poe('+', b[i + y], undefined, i + y + 1); y++; } }
	}
	for (let k = fa; k < a.length; k++) { poe(' ', a[k], k + 1, fb + k - fa + 1); }
	const perto = new Uint8Array(o.length); o.forEach((l, k) => { if (l.s !== ' ') { for (let z = Math.max(0, k - 3); z <= Math.min(o.length - 1, k + 3); z++) { perto[z] = 1; } } });
	const r = []; o.forEach((l, k) => { if (perto[k]) { r.push(l); } else if (k === 0 || perto[k - 1]) { r.push({ s: '@' }); } }); return r.slice(0, 3000);
}

/** A janela dos agentes: a conversa no meio, as outras conversas a esquerda, e o que mudou, os arquivos e o navegador a direita. */
class Janela {
	constructor(ctx, maestro, painel, log) {
		Object.assign(this, { ctx, maestro, painel, log }); painel.janela = this; maestro.naJanela = () => !!this.p?.active;
		maestro.evento(m => { if (this.p && ['estado', 'mudancas', 'terminou'].includes(m.t)) { this.logo(); } });
		if (maestro.terminais?.barra) { ctx.subscriptions.push(vscode.window.onDidStartTerminalShellExecution(() => this.terminalLogo()), vscode.window.onDidEndTerminalShellExecution(() => this.terminalLogo())); }
		const v = vscode.workspace.createFileSystemWatcher('**/*'); let t; const muda = u => { if (!this.p || /[\\/](\.git|node_modules)[\\/]/.test(u.fsPath)) { return; } clearTimeout(t); t = setTimeout(() => this.diz('pastaMudou'), 600); }; ctx.subscriptions.push(v, v.onDidCreate(muda), v.onDidDelete(muda));
	}
	diz(j, x) { this.p?.webview.postMessage({ t: 'j', j, ...x }); }
	logo() { clearTimeout(this.relogio); this.relogio = setTimeout(() => void this.situacao(), 150); }
	async abre({ aqui, deNovo } = {}) {
		if (this.p) { this.p.reveal(); this.painel.posta({ t: 'foco' }); return; }
		const p = this.p = vscode.window.createWebviewPanel('batuta.janela', 'Agentes', { viewColumn: vscode.ViewColumn.Active, preserveFocus: false }, { enableScripts: true, retainContextWhenHidden: true, localResourceRoots: [vscode.Uri.joinPath(this.ctx.extensionUri, 'media')] });
		p.iconPath = vscode.Uri.joinPath(this.ctx.extensionUri, 'media', 'icone.png'); // Depois de fechada, ler p.webview da erro: a tela fica guardada aqui para a limpeza.
		const w = p.webview; this.painel.acrescenta(w, true);
		p.onDidDispose(() => { this.p = undefined; clearInterval(this.olhaTerminal); this.painel.tira(w); });
		if (aqui) { return; }
		// A mesma tela, numa janela so dela e sem as abas. Se o sistema nao deixar abrir outra janela, fica como aba.
		try { await new Promise(r => setTimeout(r, 120)); this.desenhou = false; await vscode.commands.executeCommand('workbench.action.moveEditorToNewWindow'); await vscode.commands.executeCommand('workbench.action.enableCompactAuxiliaryWindow'); } catch (e) { this.log.warn(`janela dos agentes: ${e.message}`); return; }
		// Muito raro: a janela abre e a tela não carrega. Fecha e abre uma vez, em vez de deixar tudo escuro.
		if (!deNovo) { setTimeout(() => { if (this.p !== p || this.desenhou) { return; } this.log.warn('janela dos agentes: a tela não carregou, abrindo de novo'); p.dispose(); void this.abre({ deNovo: true }); }, 8000); }
	}
	git() { try { const g = vscode.extensions.getExtension('vscode.git'); return g?.isActive ? g.exports.getAPI(1).repositories[0] : undefined; } catch { return undefined; } }
	async situacao() {
		if (!this.p) { return; } const M = this.maestro, g = this.git(), c = M.conversa();
		this.diz('situacao', { ramo: g?.state.HEAD?.name ?? g?.state.HEAD?.commit?.slice(0, 8) ?? '', temGit: !!g, pasta: M.host.pasta?.name ?? '', computador: !!maquina.existe, caminho: M.host.raiz, automacoes: M.automacoes ? M.automacoes.lista.filter(a => M.automacoes.ligada(a)).length : 0, atual: c?.id, mudancas: c ? M.mudancas(c) : [], contas: M.contas?.lista().map(x => x.nome) ?? [] });
	}
	async scripts() {
		const h = this.maestro.host, o = []; if (!h.pasta) { return o; }
		const p = await h.ler('package.json').catch(() => null); if (p) { let g = 'npm'; for (const [f, n] of [['pnpm-lock.yaml', 'pnpm'], ['yarn.lock', 'yarn'], ['bun.lockb', 'bun'], ['bun.lock', 'bun']]) { if (await vscode.workspace.fs.stat(h.uri(f)).then(() => true, () => false)) { g = n; break; } } try { const s = JSON.parse(p).scripts ?? {}, ordem = ['dev', 'start', 'test', 'build']; for (const k of Object.keys(s).sort((a, b) => (ordem.indexOf(a) + 1 || 9) - (ordem.indexOf(b) + 1 || 9)).slice(0, 30)) { o.push({ nome: k, comando: `${g} run ${aspas(k)}`, sub: String(s[k]).slice(0, 120) }); } } catch { /* package.json quebrado */ } }
		for (const t of await vscode.tasks.fetchTasks({ type: 'shell' }).then(x => x, () => [])) { if (t.source === 'Workspace') { o.push({ nome: t.name, tarefa: t.name, sub: 'Tarefa do projeto' }); } }
		const ab = vscode.window.activeTextEditor?.document; if (ab?.languageId === 'aft' || ab?.fileName.endsWith('.aft')) { const k = vscode.workspace.asRelativePath(ab.uri, false); o.unshift({ nome: k, comando: `aft run ${aspas(k)}`, sub: 'O arquivo Aft aberto' }); } return o;
	}
	/** O terminal desta janela e um terminal de verdade do editor: aparece nos dois lugares. */
	async terminal() {
		if (!this.maestro.host.podeRodar) { throw new Error('Abra uma pasta e confie nela para usar o terminal.'); } if (this.t && this.t.exitStatus === undefined) { return this.t; }
		const t = this.t = vscode.window.createTerminal({ name: 'Janela dos agentes', cwd: this.maestro.host.raiz, isTransient: true });
		if (!t.shellIntegration) { await new Promise(o => { const d = vscode.window.onDidChangeTerminalShellIntegration(e => { if (e.terminal === t) { fim(); } }), r = setTimeout(() => fim(), 6000), fim = () => { clearTimeout(r); d.dispose(); o(); }; }); } return t;
	}
	async roda(comando) {
		const c = String(comando ?? '').trim(); if (!c || c.length > 4000) { return; } const t = await this.terminal(); if (t.shellIntegration) { t.shellIntegration.executeCommand(c); } else { t.show(true); t.sendText(c); this.diz('terminal', { linhas: [], nota: 'O seu shell não avisa a saída para cá. O comando roda no terminal do editor.' }); } this.terminalLogo();
	}
	terminalLogo() {
		if (!this.p || !this.verTerminal) { return; } const manda = () => { const l = (this.maestro.terminais?.historico ?? []).slice(-12).map(r => ({ comando: semChaves(r.comando).slice(0, 2000), saida: semChaves(r.saida).replace(/\n%\s*$/, '\n').slice(-12000), codigo: r.codigo, fim: !!r.fim, terminal: r.terminal })); this.diz('terminal', { linhas: l }); if (!l.some(x => !x.fim)) { clearInterval(this.olhaTerminal); this.olhaTerminal = undefined; } };
		setTimeout(manda, 120); this.olhaTerminal ??= setInterval(manda, 500);
	}
	async ouve(m) {
		const M = this.maestro, h = M.host, c = (m.c ? M.conversa(m.c) : undefined) ?? M.conversa();
		switch (m.j) {
			case 'pronto': this.desenhou = true; await this.situacao(); return;
			case 'pasta': {
				const k = m.caminho ? dentro(String(m.caminho)) : ''; if (!h.pasta || (m.caminho && !k)) { this.diz('pasta', { caminho: m.caminho ?? '', lista: [] }); return; }
				const l = (await vscode.workspace.fs.readDirectory(k ? h.uri(k) : h.pasta.uri)).filter(([n]) => !/^(\.git|\.DS_Store|\._.*|Thumbs\.db)$/.test(n)).map(([n, t]) => [n, t & vscode.FileType.Directory ? 1 : 0]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR', { numeric: true })); this.diz('pasta', { caminho: k, lista: l.slice(0, 1500), mais: Math.max(0, l.length - 1500) }); return;
			}
			case 'arquivo': {
				const k = dentro(String(m.caminho ?? '')); if (!k) { return; } const u = h.uri(k), ext = k.split('.').pop().toLowerCase(); try {
					const s = await vscode.workspace.fs.stat(u); if (IMAGEM[ext] && s.size < 8e6) { this.diz('arquivo', { caminho: k, imagem: `data:${IMAGEM[ext]};base64,${b64(await vscode.workspace.fs.readFile(u))}` }); return; } if (s.size > 1e6) { this.diz('arquivo', { caminho: k, nota: 'Arquivo grande demais para mostrar aqui.' }); return; }
					const t = await h.ler(k); this.diz('arquivo', t === null ? { caminho: k, nota: 'Este arquivo não existe mais.' } : t.includes('\0') ? { caminho: k, nota: 'Este arquivo não é de texto.' } : { caminho: k, texto: t.slice(0, 400000) });
				} catch (e) { this.diz('arquivo', { caminho: k, nota: e.message }); } return;
			}
			case 'difere': { const k = dentro(String(m.caminho ?? '')); if (!k || !c) { return; } const x = M.mudancas(c).find(y => y.caminho === k); if (!x) { this.diz('difere', { caminho: k, linhas: [] }); return; } this.diz('difere', { caminho: k, c: c.id, linhas: diferenca(M.antesDe(c, k) ?? '', x.apagado ? '' : await M.hostDe(c).ler(k).catch(() => '') ?? '') }); return; }
			case 'editor': { const k = m.caminho && dentro(String(m.caminho)); await vscode.commands.executeCommand('_batuta.janela.editor'); if (k) { await vscode.window.showTextDocument(M.hostDe(c).uri(k), { viewColumn: vscode.ViewColumn.One, preview: false, selection: m.linha ? new vscode.Range(m.linha - 1, 0, m.linha - 1, 0) : undefined }); } return; }
			case 'renomeia': return M.renomeia(String(m.id), String(m.nome ?? ''));
			case 'conclui': return M.conclui(String(m.id), !!m.sim);
			case 'concluiTodas': for (const x of M.conversas.filter(y => y.itens.length && !y.trabalhando && !y.feita && !M.mudancas(y).length && y.id !== M.atual)) { await M.conclui(x.id, true); } return;
			case 'exporta': { const x = M.conversa(String(m.id)); if (x) { const u = await vscode.window.showSaveDialog({ title: 'Guardar a conversa', filters: { Markdown: ['md'] }, defaultUri: h.pasta ? vscode.Uri.joinPath(h.pasta.uri, `${x.titulo.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 50) || 'conversa'}.md`) : undefined }); if (u) { await vscode.workspace.fs.writeFile(u, new TextEncoder().encode(M.emTexto(x))); } } return; }
			case 'scripts': this.diz('scripts', { lista: await this.scripts() }); return;
			case 'roda': if (m.tarefa) { const t = (await vscode.tasks.fetchTasks()).find(x => x.name === m.tarefa && x.source === 'Workspace'); if (t) { await vscode.tasks.executeTask(t); } return; } return this.roda(m.comando);
			case 'interrompe': this.t?.sendText('\x03', false); return;
			case 'verTerminal': this.verTerminal = !!m.sim; if (m.sim) { this.terminalLogo(); } else { clearInterval(this.olhaTerminal); this.olhaTerminal = undefined; } return;
			case 'navega': {
				const u = String(m.url ?? '').trim(); this.diz('navegador', { abrindo: true });
				try { const n = M.navegador(); if (u) { await n.vai(/^https?:\/\//i.test(u) ? u : `http${/^(localhost|127\.|\[::1\])/.test(u) ? '' : 's'}://${u}`); } const f = await n.foto(); this.diz('navegador', { foto: `data:${f.formato};base64,${f.dados}`, url: await n.roda('location.href').catch(() => u), titulo: await n.roda('document.title').catch(() => '') }); } catch (e) { this.diz('navegador', { erro: e.message }); } return;
			}
			case 'pastaNova': return vscode.commands.executeCommand('workbench.action.files.openFolder');
			case 'separa': return vscode.commands.executeCommand(c?.copia ? 'batuta.trazer' : 'batuta.separar');
			case 'ramo': return vscode.commands.executeCommand('git.checkout');
		}
	}
}
module.exports = { Janela, diferenca };
