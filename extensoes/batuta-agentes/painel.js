'use strict';
const vscode = require('vscode');
const { cfg } = require('./maestro');
const { dentro } = require('./nucleo/politica');

/** Estas mensagens respondem a quem pediu; as outras vao para todas as telas abertas. */
const ABRE_NO_EDITOR = /^batuta\.(central|contas|chaves|modelos|skills|integracoes|automacoes|voz|github|agentes|regras|mcp|mcpDoProjeto|rastro|ajustes|jarvis|exportar|primeirosPassos|provas|rodarProvas|automacoesArquivo|comparar)$/;
const SO_UMA = new Set(['anexos', 'achados', 'ditado', 'foco', 'fala']);

/** O painel da conversa. So mostra e repassa: quem decide e o maestro. */
class Painel {
	constructor(ctx, maestro, log) { Object.assign(this, { ctx, maestro, log, anexos: [], telas: new Set() }); maestro.evento(m => this.recebe(m)); }

	resolveWebviewView(v) {
		this.v = v;
		v.webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.ctx.extensionUri, 'media')] };
		const w = v.webview; v.onDidDispose(() => { if (this.v === v) { this.v = undefined; } this.tira(w); });
		v.onDidChangeVisibility(() => { if (v.visible) { v.badge = undefined; } });
		this.acrescenta(w);
	}
	tira(w) { this.telas.delete(w); if (this.alvo === w) { this.alvo = undefined; } }
	/** A mesma interface serve ao painel do lado e a janela dos agentes. */
	acrescenta(w, janela) {
		this.telas.add(w); const media = vscode.Uri.joinPath(this.ctx.extensionUri, 'media');
		const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
		const u = f => w.asWebviewUri(vscode.Uri.joinPath(media, f));
		w.onDidReceiveMessage(m => { this.alvo = w; return (m.t === 'j' ? this.janela.ouve(m) : this.ouve(m)).catch(e => { this.log.error(e.stack ?? String(e)); vscode.window.showErrorMessage(`Batuta: ${e.message}`); }); });
		w.html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src ${w.cspSource}; script-src 'nonce-${nonce}'"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="${u('painel.css')}">${janela ? `<link rel="stylesheet" href="${u('janela.css')}">` : ''}<title>Agentes</title></head><body${janela ? ' class="janela"' : ''}>${janela ? '<div id="jan"></div>' : ''}<div id="app"></div><script nonce="${nonce}" src="${u('markdown.js')}"></script><script nonce="${nonce}" src="${u('painel.js')}"></script>${janela ? `<script nonce="${nonce}" src="${u('janela.js')}"></script>` : ''}</body></html>`;
	}
	posta(m) { if (SO_UMA.has(m.t)) { const w = this.alvo ?? (this.v?.visible || !this.telas.size ? this.v?.webview : [...this.telas][0]); w?.postMessage(m); return; } for (const w of this.telas) { w.postMessage(m); } }
	recebe(m) {
		if (m.t === 'aviso') { vscode.window.showWarningMessage(m.texto); return; }
		if (m.t === 'terminou' || m.t === 'chama') {
			if (this.v && !this.v.visible) { this.v.badge = { value: 1, tooltip: m.t === 'chama' ? 'Um agente espera você' : 'Um agente terminou' }; }
			if (cfg().get('avisos') && (!vscode.window.state.focused || m.t === 'chama' || !(this.v?.visible || this.janela?.p?.visible))) {
				const mostra = m.t === 'chama' ? vscode.window.showWarningMessage : vscode.window.showInformationMessage;
				mostra(m.t === 'chama' ? `"${m.titulo}" espera você. ${m.texto.slice(0, 160)}` : `"${m.titulo}" terminou.`, 'Ver').then(x => { if (x) { this.abre(m.c); } });
			}
			return;
		}
		this.posta(m);
	}
	async abre(id) {
		if (this.janela?.p?.active) { this.alvo = this.janela.p.webview; } else { await vscode.commands.executeCommand('batuta.painel.focus'); this.alvo = this.v?.webview; }
		if (id && id !== this.maestro.atual) { this.maestro.atual = id; await this.maestro.resumo(true); }
	}
	/** Poe um arquivo, trecho ou texto na caixa de escrever. */
	async anexa(a, texto) { await this.abre(); this.anexos.push(a); await new Promise(r => setTimeout(r, this.vivo ? 0 : 600)); this.entrega(texto); }
	entrega(texto) { if (!this.vivo) { this.textoGuardado = texto; return; } this.posta({ t: 'anexos', lista: this.anexos.splice(0), texto }); }

	/** O que abre uma tela inteira vai para a janela do editor: na dos agentes, sem abas, ela taparia a conversa. */
	async noEditor() { if (this.maestro.naJanela?.()) { const j = this.janela.p; await vscode.commands.executeCommand('_batuta.janela.editor').then(undefined, () => { }); if (j?.active) { await vscode.commands.executeCommand('workbench.action.focusFirstEditorGroup').then(undefined, () => { }); } } }
	async ouve(m) {
		const M = this.maestro, c = m.c ? M.conversa(m.c) : M.conversa();
		switch (m.t) {
			case 'pronto': this.vivo = true; await M.pronto; await M.resumo(true); if (this.anexos.length || this.textoGuardado) { this.entrega(this.textoGuardado); this.textoGuardado = undefined; } return;
			case 'manda': return M.manda(m.texto, { anexos: (m.anexos ?? []).slice(0, 20), conversa: c });
			case 'para': return M.para(c);
			case 'nova': M.nova(m.agente); return;
			case 'separa': return vscode.commands.executeCommand('batuta.separar');
			case 'traz': return vscode.commands.executeCommand('batuta.trazer');
			case 'entra': await this.noEditor(); return vscode.commands.executeCommand('batuta.central', 'contas');
			case 'modelo': if (!c.trabalhando) { c.modelo = m.modelo || undefined; } return M.resumo();
			case 'troca': M.atual = m.id; return M.resumo(true);
			case 'apaga': return M.apaga(m.id);
			case 'modo': c.modo = m.modo; return M.resumo();
			case 'agente': if (!c.trabalhando) { c.nomeAgente = m.nome; } return M.resumo();
			case 'esforco': await cfg().update('esforco', m.valor, vscode.ConfigurationTarget.Global); return M.resumo();
			case 'aprovacao': { if (!['perguntar', 'editar', 'tudo'].includes(m.valor)) { return; } if (m.valor === 'tudo' && await vscode.window.showWarningMessage('Deixar os agentes rodarem comandos sem perguntar?', { modal: true, detail: 'Comandos perigosos, arquivos com senha e cliques que compram ou enviam continuam pedindo a sua aprovação.' }, 'Deixar') !== 'Deixar') { return; } await cfg().update('aprovacao.modo', m.valor, vscode.ConfigurationTarget.Global); return M.resumo(); }
			case 'meta': return M.poeMeta(c, '');
			case 'dita': return M.jarvis.dita();
			case 'voz': return M.jarvis.liga();
			case 'falou': M.jarvis.falou?.(); return;
			case 'responde': return M.responde(m.id, m.r);
			case 'repete': return M.repete(c);
			case 'volta': {
				if (await vscode.window.showWarningMessage('Voltar a este ponto?', { modal: true, detail: 'As mensagens e as mudanças de arquivo feitas a partir daqui são desfeitas. O texto volta para a caixa.' }, 'Voltar') !== 'Voltar') { return; }
				return this.posta({ t: 'anexos', lista: [], texto: await M.volta(c, m.item) });
			}
			case 'aceita': return M.aceita(c, m.caminhos);
			case 'desfaz': return M.desfaz(c, m.caminhos);
			case 'ver': await this.noEditor(); return this.ver(c, m.caminho);
			case 'abreArquivo': {
				const p = dentro(m.caminho);
				if (!p) { return; }
				const l = Math.max(0, (m.linha ?? 1) - 1);
				return vscode.window.showTextDocument(M.hostDe(c).uri(p), { selection: new vscode.Range(l, 0, l, 0), preview: true }).then(undefined, () => vscode.window.showInformationMessage(`${p} não existe mais.`));
			}
			case 'link': { const u = vscode.Uri.parse(m.url, true); if (/^https?$/.test(u.scheme)) { await vscode.env.openExternal(u); } return; }
			case 'copia': return vscode.env.clipboard.writeText(m.texto);
			case 'insere': {
				await this.noEditor();
				const e = vscode.window.activeTextEditor ?? vscode.window.visibleTextEditors[0];
				if (!e) { const d = await vscode.workspace.openTextDocument({ content: m.texto, language: m.lingua }); return vscode.window.showTextDocument(d); }
				return e.edit(x => x.replace(e.selection, m.texto));
			}
			case 'procura': {
				const q = m.texto.replace(/[[\]{}*?]/g, '');
				const glob = '**/*' + q.split('').map(x => /[a-z]/i.test(x) ? `[${x.toLowerCase()}${x.toUpperCase()}]` : x).join('*').replace(/\*?\/\*?/g, '*/**/*') + '*';
				let l = M.host.pasta ? await M.host.listar(q ? glob : '**/*', 400).catch(() => []) : [];
				const nota = x => { const b = x.split('/').pop().toLowerCase(), t = q.toLowerCase(); return (b.startsWith(t) ? 0 : b.includes(t) ? 1 : x.toLowerCase().includes(t) ? 2 : 3) * 1000 + x.length; };
				const fixos = [['git', 'Mudanças ainda não commitadas'], ['problemas', 'Erros e avisos do editor'], ...(M.terminais?.barra ? [['terminal', 'O que você rodou por último'], ['atividade', 'O que você andou fazendo']] : [])].filter(x => x[0].startsWith(q.toLowerCase())).map(x => ({ nome: x[0], sub: x[1] }));
				const pastas = q ? [...new Set(l.flatMap(x => { const p = x.split('/').slice(0, -1); return p.map((_y, i) => p.slice(0, i + 1).join('/') + '/'); }))].filter(x => x.split('/').at(-2).toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.length - b.length).slice(0, 3) : [];
				return this.posta({ t: 'achados', texto: m.texto, lista: [...fixos, ...pastas, ...l.sort((a, b) => nota(a) - nota(b)).slice(0, 12)] });
			}
			case 'solta': {
				const l = [];
				for (const x of m.uris ?? []) { const u = vscode.Uri.parse(x, true); if (vscode.workspace.getWorkspaceFolder(u)) { const k = vscode.workspace.asRelativePath(u, false); l.push({ tipo: 'arquivo', caminho: k, nome: k }); } }
				return this.posta({ t: 'anexos', lista: l });
			}
			case 'comando': if (/^batuta\.[a-zA-Z.]+$/.test(m.nome)) { if (ABRE_NO_EDITOR.test(m.nome)) { await this.noEditor(); } await vscode.commands.executeCommand(m.nome); } return;
			case 'confia': return vscode.commands.executeCommand('workbench.trust.manage');
		}
	}
	/** Mostra o antes e o depois no comparador do editor. */
	async ver(c, caminho) {
		const antes = vscode.Uri.from({ scheme: 'batuta-antes', path: '/' + caminho, query: c.id });
		const m = this.maestro.mudancas(c).find(x => x.caminho === caminho);
		const depois = m?.apagado ? vscode.Uri.from({ scheme: 'batuta-antes', path: '/' + caminho, query: 'vazio' }) : this.maestro.hostDe(c).uri(caminho);
		this.maestro.antesMudou.fire(antes);
		await vscode.commands.executeCommand('vscode.diff', antes, depois, `${caminho.split('/').pop()} (mudança do agente)`, { preview: true });
	}
}
module.exports = { Painel };
