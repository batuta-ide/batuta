'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const { eSegredo, dentro } = require('./nucleo/politica');

/** Liga as ferramentas dos agentes ao editor. Tudo passa pela pasta aberta. */
class Host {
	get pasta() { return vscode.workspace.workspaceFolders?.[0]; }
	get raiz() { return this.pasta?.uri.scheme === 'file' ? this.pasta.uri.fsPath : ''; }
	/** Rodar programas exige computador, pasta de verdade e confianca na pasta. */
	get podeRodar() { return !!maquina.existe && !!this.raiz && vscode.workspace.isTrusted; }

	uri(c) {
		if (!this.pasta) { throw new Error('Nenhuma pasta aberta. Abra uma pasta para o agente trabalhar.'); }
		if (this.raiz && maquina.existe && maquina.foraDaRaiz(this.raiz, c)) { throw new Error(`${c} é um atalho para fora do projeto.`); }
		return vscode.Uri.joinPath(this.pasta.uri, c);
	}
	async ler(c) {
		const u = this.uri(c);
		// O que esta na tela, mesmo sem salvar, vale mais que o disco.
		const aberto = vscode.workspace.textDocuments.find(d => d.uri.toString() === u.toString());
		if (aberto) { return aberto.getText(); }
		try {
			const s = await vscode.workspace.fs.stat(u);
			if (s.type & vscode.FileType.Directory) { throw new Error(`${c} é uma pasta. Use list_files.`); }
			if (s.size > 2e7) { throw new Error('O arquivo tem mais de 20 MB.'); }
			return new TextDecoder().decode(await vscode.workspace.fs.readFile(u));
		} catch (e) {
			if (e instanceof vscode.FileSystemError && /NotFound|NotADirectory/.test(e.code)) { return null; }
			throw e;
		}
	}
	/** null apaga. Se o arquivo esta aberto, muda pelo editor, para o desfazer dele funcionar. */
	async escrever(c, texto) {
		const u = this.uri(c);
		if (texto === null) { await vscode.workspace.fs.delete(u, { useTrash: !!this.raiz }).then(undefined, () => vscode.workspace.fs.delete(u)); return; }
		const aberto = vscode.workspace.textDocuments.find(d => d.uri.toString() === u.toString() && !d.isClosed);
		if (aberto) {
			const antes = aberto.getText();
			if (antes !== texto) {
				let i = 0, a = antes.length, b = texto.length;
				while (i < a && i < b && antes[i] === texto[i]) { i++; }
				while (a > i && b > i && antes[a - 1] === texto[b - 1]) { a--; b--; }
				const e = new vscode.WorkspaceEdit();
				e.replace(u, new vscode.Range(aberto.positionAt(i), aberto.positionAt(a)), texto.slice(i, b));
				if (!await vscode.workspace.applyEdit(e)) { throw new Error(`O editor não aceitou a mudança em ${c}.`); }
				// Fins de linha misturados podem impedir a troca minima: confere e acerta.
				if (aberto.getText() !== texto && aberto.getText().replace(/\r\n/g, '\n') !== texto.replace(/\r\n/g, '\n')) {
					const t = new vscode.WorkspaceEdit();
					t.replace(u, new vscode.Range(0, 0, aberto.lineCount, 0), texto);
					await vscode.workspace.applyEdit(t);
				}
			}
			await aberto.save();
			return;
		}
		await vscode.workspace.fs.writeFile(u, new TextEncoder().encode(texto));
	}
	async listar(glob, max) {
		if (!this.pasta) { throw new Error('Nenhuma pasta aberta.'); }
		// Projeto guardado no navegador: a busca do editor nunca responde ali, entao anda pelas pastas.
		if (this.pasta.uri.scheme === 'vscode-userdata') { return this.anda(glob, max); }
		const l = await vscode.workspace.findFiles(new vscode.RelativePattern(this.pasta, glob), this.fora(), max);
		return l.map(u => vscode.workspace.asRelativePath(u, false)).sort();
	}
	async anda(glob, max = 3000) {
		const o = [], pastas = [''], seletor = { pattern: new vscode.RelativePattern(this.pasta, glob), scheme: this.pasta.uri.scheme };
		while (pastas.length && o.length < max) {
			const p = pastas.shift();
			for (const [n, t] of await vscode.workspace.fs.readDirectory(vscode.Uri.joinPath(this.pasta.uri, p)).then(x => x, () => [])) {
				const c = p ? `${p}/${n}` : n;
				if (t & vscode.FileType.Directory) { if (n !== 'node_modules' && n !== '.git') { pastas.push(c); } }
				else if (vscode.languages.match(seletor, { uri: vscode.Uri.joinPath(this.pasta.uri, c), languageId: '', isUntitled: false, fileName: c })) { o.push(c); }
			}
		}
		return o.slice(0, max).sort();
	}
	fora() {
		const c = vscode.workspace.getConfiguration();
		const x = { '**/node_modules': true, '**/.git': true, ...c.get('files.exclude'), ...c.get('search.exclude') };
		return `{${Object.entries(x).filter(([, v]) => v === true).map(([k]) => k).join(',')}}`;
	}
	async buscar(e) {
		if (!this.pasta) { throw new Error('Nenhuma pasta aberta.'); }
		if (e.regex) { try { new RegExp(e.query); } catch (x) { throw new Error(`Expressão inválida: ${x.message}`); } }
		if (this.raiz && maquina.existe && (this.programaRg ??= maquina.achaRg(vscode.env.appRoot))) { return maquina.rg(this.programaRg, this.raiz, e); }
		const r = new RegExp(e.regex ? e.query : e.query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), e.case_sensitive ? '' : 'i'), o = [];
		for (const c of await this.listar(e.glob || '**/*', 3000)) {
			if (eSegredo(c)) { continue; }
			const t = await this.ler(c).catch(() => null);
			if (!t || t.length > 1e6 || t.includes('\0')) { continue; }
			t.split(/\r?\n/).some((l, i) => { if (r.test(l)) { o.push(`${c}:${i + 1}:${l.slice(0, 400)}`); } return o.length >= 400; });
			if (o.length >= 400) { break; }
		}
		return o;
	}
	async diagnosticos(c) {
		if (c) { const u = this.uri(c); await vscode.workspace.openTextDocument(u); }
		await new Promise(r => setTimeout(r, 1200)); // o verificador precisa de um tempo depois de editar
		const nivel = ['error', 'warning', 'info', 'hint'], o = [];
		const alvo = c ? this.uri(c).toString() : '';
		for (const [u, l] of vscode.languages.getDiagnostics()) {
			if (alvo ? u.toString() !== alvo : vscode.workspace.getWorkspaceFolder(u) !== this.pasta) { continue; }
			for (const d of l) { if (d.severity <= 1) { o.push(`${vscode.workspace.asRelativePath(u, false)}:${d.range.start.line + 1}:${d.range.start.character + 1}: ${nivel[d.severity]}: ${d.message.replace(/\s+/g, ' ')}${d.source ? ` (${d.source})` : ''}`); } }
		}
		return o.slice(0, 200);
	}
	/* ---- o que o servidor da linguagem sabe ---- */
	async ponto(e) {
		if (!e.path || !e.symbol) { throw new Error('Faltam "path" e "symbol".'); } const p = dentro(e.path); if (!p) { throw new Error('O arquivo precisa estar dentro do projeto.'); }
		const d = await vscode.workspace.openTextDocument(this.uri(p)), r = new RegExp(`(?<![\\w$])${e.symbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`), l = e.line ? Math.max(0, Math.min(d.lineCount, e.line) - 1) : 0;
		for (let i = l; i < (e.line ? l + 1 : d.lineCount); i++) { const m = r.exec(d.lineAt(i).text); if (m) { return [d.uri, new vscode.Position(i, m.index)]; } } throw new Error(`"${e.symbol}" não aparece ${e.line ? `na linha ${e.line}` : 'no arquivo'}.`);
	}
	async simbolos(e) {
		const T = Object.fromEntries(Object.entries(vscode.SymbolKind).filter(([k]) => isNaN(+k)).map(([k, v]) => [v, k.toLowerCase()])), nome = u => vscode.workspace.asRelativePath(u, false), roda = (c, ...a) => vscode.commands.executeCommand(`vscode.execute${c}`, ...a);
		if (e.action === 'find') { if (!e.symbol) { throw new Error('Falta "symbol".'); } return ((await roda('WorkspaceSymbolProvider', e.symbol)) ?? []).filter(x => vscode.workspace.getWorkspaceFolder(x.location.uri) === this.pasta).slice(0, 100).map(x => `${nome(x.location.uri)}:${x.location.range.start.line + 1}: ${T[x.kind]} ${x.name}${x.containerName ? ` (in ${x.containerName})` : ''}`); }
		if (e.action === 'outline') { const p = dentro(e.path ?? ''); if (!p) { throw new Error('Falta "path".'); } const d = await vscode.workspace.openTextDocument(this.uri(p)), anda = (l, n) => l.flatMap(x => [`${'  '.repeat(n)}${T[x.kind]} ${x.name} (lines ${(x.range ?? x.location.range).start.line + 1}-${(x.range ?? x.location.range).end.line + 1})`, ...(n < 3 ? anda(x.children ?? [], n + 1) : [])]); return anda((await roda('DocumentSymbolProvider', d.uri)) ?? [], 0).slice(0, 400); }
		const [u, p] = await this.ponto(e);
		if (e.action === 'hover') { return ((await roda('HoverProvider', u, p)) ?? []).flatMap(h => h.contents.map(c => typeof c === 'string' ? c : c.value)).filter(Boolean); }
		const o = []; for (const x of ((await roda(e.action === 'definition' ? 'DefinitionProvider' : 'ReferenceProvider', u, p)) ?? []).slice(0, 200)) { const v = x.targetUri ?? x.uri, r = x.targetRange ?? x.range, dentroDele = vscode.workspace.getWorkspaceFolder(v) === this.pasta, d = dentroDele && await vscode.workspace.openTextDocument(v).then(y => y, () => null); o.push(`${dentroDele ? nome(v) : v.path}:${r.start.line + 1}: ${d ? d.lineAt(r.start.line).text.trim().slice(0, 300) : ''}`); } return o;
	}
	/** Calcula a troca de nome no projeto inteiro. Nao grava: quem grava e o maestro, para o desfazer valer. */
	async renomeia(e) {
		const w = await vscode.commands.executeCommand('vscode.executeDocumentRenameProvider', ...await this.ponto(e), e.new_name), o = [];
		for (const [u, l] of w?.entries() ?? []) {
			if (vscode.workspace.getWorkspaceFolder(u) !== this.pasta) { throw new Error('A troca passa por um arquivo fora do projeto.'); } const d = await vscode.workspace.openTextDocument(u), antes = d.getText();
			let t = antes; for (const x of [...l].filter(y => y.range).sort((a, b) => b.range.start.compareTo(a.range.start))) { t = t.slice(0, d.offsetAt(x.range.start)) + x.newText + t.slice(d.offsetAt(x.range.end)); } if (t !== antes) { o.push({ caminho: vscode.workspace.asRelativePath(u, false), antes, depois: t }); }
		} return o;
	}
	processos(acao, pid) { const l = [this.terminais?.processos(acao, pid), maquina.processos?.(acao, pid)].filter(Boolean); if (acao === 'list') { return l.join('\n') || 'Nothing is running.'; } if (!l.length) { throw new Error(`Não existe processo ${pid ?? ''}. Use a ação "list".`); } return l[0]; }
	gitDiff(c, p) { if (!this.podeRodar) { throw new Error('O Git não está disponível aqui.'); } return maquina.gitDiff(this.raiz, c, p); }
	comando(t, o) { if (!this.podeRodar) { throw new Error('Rodar comandos exige uma pasta de confiança neste computador.'); } return maquina.comando(this.raiz, t, o); }
	async pagina(url, sinal) {
		const u = new URL(url);
		if (!/^https?:$/.test(u.protocol)) { throw new Error('Só abro endereços http e https.'); }
		// Sem seguir sozinho para outro site: a pessoa aprovou este endereco, nao o proximo.
		const r = await fetch(u, { signal: sinal ? AbortSignal.any([sinal, AbortSignal.timeout(30000)]) : AbortSignal.timeout(30000), redirect: 'manual', headers: { accept: 'text/html,text/markdown,application/json,text/plain,*/*' } });
		if (r.status >= 300 && r.status < 400) { return `Redirects to ${new URL(r.headers.get('location') ?? '', u)}. Call fetch_url with that address if it makes sense.`; }
		const t = await r.text();
		if (!r.ok) { throw new Error(`O site respondeu ${r.status}. ${t.slice(0, 300)}`); }
		if (!/html/.test(r.headers.get('content-type') ?? '')) { return t; }
		return t.replace(/<(script|style|svg|noscript|template)\b[\s\S]*?<\/\1\s*>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(br|\/p|\/div|\/li|\/h\d|\/tr|\/pre)\b[^>]*>/gi, '\n').replace(/<li\b[^>]*>/gi, '- ').replace(/<h([1-6])\b[^>]*>/gi, (_m, n) => '\n' + '#'.repeat(n) + ' ').replace(/<[^>]+>/g, ' ')
			.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, '\'').replace(/&amp;/g, '&').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
	}
}
module.exports = { Host };
