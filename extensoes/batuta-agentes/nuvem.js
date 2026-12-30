'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const { GitHub, pedeCodigo, esperaChave, semSegredos } = require('./nucleo/github');
const { eSegredo } = require('./nucleo/politica');
const { leJson } = require('./nucleo/texto');
const { nomeBom } = require('./nucleo/skills');

const J = vscode.Uri.joinPath, SEGREDO = 'batuta.github', REPO = 'batuta-backup', cfg = () => vscode.workspace.getConfiguration('batuta');
const le = async u => new TextDecoder().decode(await vscode.workspace.fs.readFile(u)), poe = (u, t) => vscode.workspace.fs.writeFile(u, new TextEncoder().encode(t));
const espera = (titulo, f, cancela = true) => vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: titulo, cancellable: cancela }, (p, t) => { const c = new AbortController(); t.onCancellationRequested(() => c.abort(new Error('parado'))); return f(p, c.signal); });

/** A conta do GitHub: entrar, repositorios, publicar o projeto e a copia de seguranca da Batuta. */
class Nuvem {
	constructor(ctx, maestro, log) { Object.assign(this, { ctx, maestro, log }); }
	async liga() {
		this.gh = new GitHub(await this.ctx.secrets.get(SEGREDO) ?? '');
		if (!this.gh.chave) { return this.mostra(null); }
		await this.mostra(this.ctx.globalState.get('eu') ?? null);
		void this.credencial();
		try { await this.mostra(await this.gh.eu()); } catch (e) { if (e.status === 401) { await this.sai(true); vscode.window.showWarningMessage(e.message); } else { this.log.warn(`GitHub: ${e.message}`); } }
	}
	async mostra(eu) {
		this.maestro.eu = eu; await this.ctx.globalState.update('eu', eu ?? undefined);
		await vscode.commands.executeCommand('setContext', 'batuta.github', !!eu);
		vscode.commands.executeCommand('_batuta.fotoDaConta', eu?.foto || '', eu?.login || '').then(undefined, () => { });
		await this.maestro.resumo();
	}
	/** O Git do editor (enviar, receber) usa esta conta sem pedir senha. */
	async credencial() {
		if (this.temCredencial || !maquina.existe) { return; }
		const g = vscode.extensions.getExtension('vscode.git'), api = g && (g.isActive ? g.exports : await g.activate().then(x => x, () => null))?.getAPI?.(1); if (!api) { return; }
		this.temCredencial = true;
		this.ctx.subscriptions.push(api.registerCredentialsProvider({ getCredentials: u => u.authority === 'github.com' && this.gh.chave ? { username: 'x-access-token', password: this.gh.chave } : undefined }));
	}
	async conecta() {
		let chave;
		if (vscode.env.uiKind === vscode.UIKind.Web) {
			chave = await vscode.window.showInputBox({ title: 'Conectar o GitHub', password: true, ignoreFocusOut: true, prompt: 'No navegador o GitHub não deixa entrar com um código. Crie um token em github.com/settings/tokens com as permissões repo, gist e read:user, e cole aqui.' }); if (!chave?.trim()) { return false; }
		} else {
			const d = await pedeCodigo();
			if (await vscode.window.showInformationMessage(`Seu código: ${d.user_code}`, { modal: true, detail: 'A página do GitHub vai abrir. O código já fica copiado: cole lá e autorize a Batuta.' }, 'Copiar e abrir o GitHub') !== 'Copiar e abrir o GitHub') { return false; }
			await vscode.env.clipboard.writeText(d.user_code); await vscode.env.openExternal(vscode.Uri.parse(d.verification_uri, true));
			chave = await espera(`Espero você autorizar no GitHub (código ${d.user_code})`, (_p, s) => esperaChave(d, s)).catch(e => { if (e.message === 'parado') { return null; } throw e; }); if (!chave) { return false; }
		}
		const gh = new GitHub(chave.trim()), eu = await gh.eu();
		await this.ctx.secrets.store(SEGREDO, gh.chave); this.gh = gh; this.repos = null; void this.credencial(); await this.mostra(eu); return true;
	}
	async sai(ja) {
		if (!ja && await vscode.window.showWarningMessage('Desconectar o GitHub deste computador?', { modal: true, detail: 'Os projetos ficam como estão. Para tirar o acesso também do lado do GitHub, abra Settings, Applications.' }, 'Desconectar') !== 'Desconectar') { return; }
		await this.ctx.secrets.delete(SEGREDO); this.gh = new GitHub(''); this.repos = null; await this.mostra(null);
	}
	async precisa() { if (!this.gh?.chave && !await this.conecta()) { throw new Error('Conecte o GitHub primeiro.'); } }
	async repositorios(forca) { await this.precisa(); return this.repos && !forca ? this.repos : this.repos = await this.gh.repositorios(); }

	/* ---- trazer projetos ---- */
	async clona(nomes) {
		await this.precisa(); if (!maquina.existe) { throw new Error('Baixar repositórios precisa do aplicativo no computador.'); }
		const l = (await this.repositorios()).filter(r => nomes.includes(r.nome)); if (!l.length) { return []; }
		const tam = l.reduce((s, r) => s + r.tamanho, 0) / 1024;
		const p = await vscode.window.showOpenDialog({ title: `Onde guardar ${l.length > 1 ? `os ${l.length} repositórios` : l[0].nome}? (cerca de ${tam > 1024 ? (tam / 1024).toFixed(1).replace('.', ',') + ' GB' : Math.max(1, Math.round(tam)) + ' MB'})`, openLabel: 'Baixar aqui', canSelectFolders: true, canSelectFiles: false, canSelectMany: false, defaultUri: this.ctx.globalState.get('pastaDosRepos') ? vscode.Uri.file(this.ctx.globalState.get('pastaDosRepos')) : undefined }); if (!p?.[0]) { return []; }
		const base = p[0]; await this.ctx.globalState.update('pastaDosRepos', base.fsPath);
		const feitos = [], falhas = [], fila = [...l]; let n = 0;
		await espera('Baixando repositórios', async (pr, s) => {
			const um = async () => { for (let r; !s.aborted && (r = fila.shift());) {
				const u = J(base, r.nome.split('/')[1]);
				pr.report({ message: `${++n} de ${l.length}: ${r.nome}`, increment: 100 / l.length });
				if (await vscode.workspace.fs.stat(u).then(() => true, () => false)) { feitos.push({ nome: r.nome, pasta: u.fsPath, jaTinha: true }); continue; }
				try { await maquina.git(base.fsPath, ['clone', '--quiet', r.url, u.fsPath], { env: this.gh.ambiente() }); if (!await vscode.workspace.fs.stat(J(u, '.git')).then(() => true, () => false)) { throw new Error('não terminou'); } feitos.push({ nome: r.nome, pasta: u.fsPath }); } catch (e) { falhas.push(`${r.nome}: ${e.message.split('\n').at(-1)}`); }
			} };
			await Promise.all([um(), um(), um()]);
		});
		if (falhas.length) { this.log.warn(falhas.join('\n')); vscode.window.showWarningMessage(`${falhas.length} ${falhas.length > 1 ? 'repositórios não vieram' : 'repositório não veio'}. ${falhas[0]}`); }
		const novos = feitos.filter(f => !f.jaTinha).length, juntos = feitos.length;
		if (juntos === 1) { if (await vscode.window.showInformationMessage(`${feitos[0].nome} ${feitos[0].jaTinha ? 'já estava na pasta' : 'está pronto'}.`, 'Abrir') === 'Abrir') { await vscode.commands.executeCommand('vscode.openFolder', vscode.Uri.file(feitos[0].pasta), { forceNewWindow: !!this.maestro.host.pasta }); } }
		else if (juntos) { vscode.window.showInformationMessage(`${novos} baixados, ${juntos - novos} já estavam na pasta.`); }
		return feitos;
	}

	/* ---- levar projetos ---- */
	/** Prepara tudo que mudou para o commit, deixando de fora arquivos que guardam senhas. */
	async prepara(raiz) {
		await maquina.git(raiz, ['add', '-A']);
		const l = (await maquina.git(raiz, ['diff', '--cached', '--name-only', '-z', '--diff-filter=d'])).split('\0').filter(Boolean), s = l.filter(eSegredo);
		if (s.length) { await maquina.git(raiz, ['rm', '--cached', '--quiet', '--ignore-unmatch', '--', ...s]).catch(() => { }); }
		return { arquivos: l.length - s.length, segredos: s };
	}
	quem() { const e = this.maestro.eu; return ['-c', `user.name=${e.nome}`, '-c', `user.email=${e.login}@users.noreply.github.com`]; }
	async commita(raiz, mensagem) {
		const tem = await maquina.git(raiz, ['config', 'user.email']).then(x => x.trim(), () => '');
		await maquina.git(raiz, [...(tem ? [] : this.quem()), 'commit', '--quiet', '-m', mensagem]);
	}
	/** Se um arquivo de senha ja estava no Git, apaga-lo daqui mudaria o projeto da pessoa: melhor parar e avisar. */
	async jaTemSegredo(raiz) { return (await maquina.git(raiz, ['ls-files', '-z']).catch(() => '')).split('\0').filter(c => c && eSegredo(c)); }
	async salva() {
		const h = this.maestro.host; if (!h.podeRodar) { throw new Error('Abra uma pasta de confiança neste computador.'); } await this.precisa();
		const raiz = h.raiz, tem = await maquina.git(raiz, ['rev-parse', '--show-toplevel']).then(x => x.trim(), () => '');
		const remoto = tem ? await maquina.git(raiz, ['remote', 'get-url', 'origin']).then(x => x.trim(), () => '') : '';
		if (!remoto) { return this.publica(raiz, !!tem); }
		if (!/^https:\/\/([^@/]+@)?github\.com\//.test(remoto) && !/^git@github\.com:/.test(remoto)) { throw new Error('Este projeto guarda a cópia em outro lugar, não no GitHub. Use o painel do Git.'); }
		await vscode.workspace.saveAll(false);
		const sujo = await this.jaTemSegredo(raiz); if (sujo.length) { throw new Error(`Há arquivos de senha dentro do Git (${sujo.slice(0, 3).join(', ')}). Tire do Git e troque as senhas antes de enviar.`); }
		const { arquivos, segredos } = await this.prepara(raiz);
		if (arquivos) {
			let sug = ''; if (await this.maestro.acha()) { await vscode.commands.executeCommand('batuta.mensagemDeCommit').then(undefined, () => { }); const g = vscode.extensions.getExtension('vscode.git')?.exports?.getAPI?.(1)?.repositories.find(r => r.rootUri.fsPath === tem); if (g) { sug = g.inputBox.value; g.inputBox.value = ''; } }
			const m = await vscode.window.showInputBox({ title: `Salvar ${arquivos} ${arquivos > 1 ? 'arquivos' : 'arquivo'} no GitHub`, value: sug || 'Atualiza o projeto', prompt: 'O que mudou?', ignoreFocusOut: true }); if (!m?.trim()) { return; }
			await this.commita(raiz, m.trim());
		}
		await this.envia(raiz); vscode.window.showInformationMessage(arquivos ? 'Projeto salvo no GitHub.' : 'O GitHub já estava em dia.');
		if (segredos.length) { vscode.window.showWarningMessage(`Ficaram de fora, por guardarem senhas: ${segredos.slice(0, 5).join(', ')}. Ponha no .gitignore.`); }
	}
	async envia(raiz) {
		const ramo = (await maquina.git(raiz, ['branch', '--show-current'])).trim(); if (!ramo) { throw new Error('O projeto não está em nenhum ramo do Git.'); }
		await espera('Enviando ao GitHub', () => new Promise((ok, nao) => require('child_process').execFile('git', ['push', '--set-upstream', 'origin', ramo], { cwd: raiz, env: maquina.limpaEnv({ ...this.gh.ambiente(), GIT_TERMINAL_PROMPT: '0' }), windowsHide: true, timeout: 600000 }, (e, _o, x) => e ? nao(new Error(/rejected|fetch first|non-fast-forward/.test(x) ? 'O GitHub tem mudanças que não estão aqui. Receba primeiro (Git: Pull) e salve de novo.' : (x || e.message).trim().split('\n').at(-1))) : ok())), false);
	}
	async publica(raiz, temGit) {
		const nome = await vscode.window.showInputBox({ title: 'Guardar este projeto no GitHub', prompt: `Nome do repositório em ${this.maestro.eu.login}. Ele nasce privado.`, value: nomeBom(this.maestro.host.pasta.name), ignoreFocusOut: true, validateInput: x => /^[\w.-]{1,100}$/.test(x) ? '' : 'Use letras, números, ponto e hífen.' }); if (!nome) { return; }
		if (await this.gh.existe(`${this.maestro.eu.login}/${nome}`)) { throw new Error(`Já existe um repositório ${nome} na sua conta. Escolha outro nome.`); }
		await vscode.workspace.saveAll(false);
		if (!temGit) {
			await maquina.git(raiz, ['init', '--quiet', '-b', 'main']);
			const u = J(vscode.Uri.file(raiz), '.gitignore'); if (!await vscode.workspace.fs.stat(u).then(() => true, () => false)) { await poe(u, 'node_modules/\n.venv/\n__pycache__/\ndist/\n.next/\n.env\n.env.*\n!.env.example\n.DS_Store\n'); }
		}
		const sujo = await this.jaTemSegredo(raiz); if (sujo.length) { throw new Error(`Há arquivos de senha no histórico do Git (${sujo.slice(0, 3).join(', ')}). Tire antes de publicar.`); }
		const { arquivos, segredos } = await this.prepara(raiz);
		if (arquivos) { await this.commita(raiz, temGit ? 'Atualiza o projeto' : 'Primeira versão'); }
		const r = await this.gh.cria(nome, { privado: true });
		await maquina.git(raiz, ['remote', 'add', 'origin', r.clone_url]); await this.envia(raiz); this.repos = null;
		if (segredos.length) { vscode.window.showWarningMessage(`Ficaram de fora, por guardarem senhas: ${segredos.slice(0, 5).join(', ')}.`); }
		if (await vscode.window.showInformationMessage(`Projeto guardado em ${r.full_name} (privado).`, 'Ver no GitHub') === 'Ver no GitHub') { await vscode.env.openExternal(vscode.Uri.parse(r.html_url, true)); }
	}

	/* ---- copia de seguranca da Batuta ---- */
	get usuario() { return J(this.ctx.globalStorageUri, '..', '..'); }
	async junta() {
		const o = {}, tenta = async (n, u, f = x => x) => { const t = await le(u).catch(() => null); if (t !== null && t.length < 1e6) { const x = f(t); if (x) { o[n] = x; } } };
		await tenta('settings.json', J(this.usuario, 'settings.json'), t => { try { return JSON.stringify(semSegredos(leJson(t)), null, '\t') + '\n'; } catch { return ''; } });
		await tenta('keybindings.json', J(this.usuario, 'keybindings.json'));
		for (const [n] of await vscode.workspace.fs.readDirectory(J(this.usuario, 'snippets')).then(x => x, () => [])) { await tenta(`snippets/${n}`, J(this.usuario, 'snippets', n)); }
		o['extensoes.txt'] = vscode.extensions.all.filter(e => !e.packageJSON.isBuiltin && !e.extensionPath.startsWith(vscode.env.appRoot)).map(e => e.id).sort().join('\n') + '\n';
		if (maquina.casa) {
			const base = J(vscode.Uri.file(maquina.casa()), '.batuta'); let n = 0;
			const anda = async (u, c) => { for (const [x, t] of await vscode.workspace.fs.readDirectory(u).then(y => y, () => [])) { if (x.startsWith('.') || eSegredo(x) || n > 400) { continue; } if (t & vscode.FileType.Directory) { await anda(J(u, x), `${c}/${x}`); } else { n++; await tenta(`${c}/${x}`, J(u, x), y => y.includes('\0') || semSegredos(y) === undefined ? '' : y); } } };
			for (const p of ['skills', 'comandos', 'agentes']) { await anda(J(base, p), `batuta/${p}`); }
		}
		o['batuta/estado.json'] = JSON.stringify({ modelo: this.ctx.globalState.get('modelo'), skillsDesligadas: this.ctx.globalState.get('skillsDesligadas', []) }, null, '\t') + '\n';
		if (cfg().get('copia.conversas')) { for (const c of this.maestro.conversas.filter(x => x.itens.length)) { o[`conversas/${nomeBom(this.maestro.host.pasta?.name ?? 'sem-pasta')}/${c.id}.md`] = this.maestro.emTexto(c).split('\n').map(l => semSegredos(l) ?? '[linha com segredo retirada]').join('\n'); } }
		return o;
	}
	async backup(quieto) {
		if (quieto && !this.gh?.chave) { return; } await this.precisa();
		const repo = `${this.maestro.eu.login}/${REPO}`, r = await this.gh.existe(repo);
		if (!r) { await this.gh.cria(REPO, { privado: true, descricao: 'Cópia das configurações da Batuta' }); } else if (!r.private) { throw new Error(`O repositório ${repo} está público. Torne privado antes de guardar a cópia nele.`); }
		const f = await this.junta(), sha = await this.gh.grava(repo, f, `Cópia de ${new Date().toLocaleString('pt-BR')}`);
		await this.ctx.globalState.update('copia', { quando: Date.now(), repo, arquivos: Object.keys(f).length });
		if (!quieto) { vscode.window.showInformationMessage(sha ? `Cópia guardada em ${repo}.` : 'Nada mudou desde a última cópia.'); } return true;
	}
	/** Uma vez por dia, se a pessoa ligou. */
	async backupDoDia() { const c = this.ctx.globalState.get('copia'); if (cfg().get('copia.automatica') && this.gh?.chave && Date.now() - (c?.quando ?? 0) > 864e5) { await this.backup(true).catch(e => this.log.warn(`cópia: ${e.message}`)); } }
	async restaura() {
		await this.precisa(); const repo = `${this.maestro.eu.login}/${REPO}`; if (!await this.gh.existe(repo)) { throw new Error('Ainda não há cópia guardada nesta conta.'); }
		const l = (await this.gh.arvore(repo)).map(x => x.caminho).filter(c => /^(settings\.json|keybindings\.json|extensoes\.txt|snippets\/[^/]+|batuta\/.+)$/.test(c) && !c.split('/').includes('..'));
		if (await vscode.window.showWarningMessage('Trazer a cópia para este computador?', { modal: true, detail: 'As configurações da cópia entram por cima das iguais daqui. O arquivo de antes fica guardado ao lado, com o final ".antes".' }, 'Trazer') !== 'Trazer') { return; }
		await espera('Trazendo a cópia', async p => {
			for (const c of l) {
				p.report({ message: c }); const t = await this.gh.le(repo, c); if (t === null) { continue; }
				if (c === 'extensoes.txt') { for (const id of t.split('\n').filter(x => /^[\w-]+\.[\w.-]+$/.test(x) && !vscode.extensions.getExtension(x))) { await vscode.commands.executeCommand('workbench.extensions.installExtension', id).then(undefined, e => this.log.warn(`${id}: ${e.message}`)); } }
				else if (c === 'batuta/estado.json') { const j = JSON.parse(t); if (j.modelo) { await this.ctx.globalState.update('modelo', j.modelo); } await this.ctx.globalState.update('skillsDesligadas', j.skillsDesligadas ?? []); }
				else if (c.startsWith('batuta/')) { if (maquina.casa) { await poe(J(vscode.Uri.file(maquina.casa()), '.batuta', c.slice(7)), t); } }
				else {
					const u = J(this.usuario, c), antes = await le(u).catch(() => null); if (antes === t) { continue; } if (antes !== null) { await poe(u.with({ path: u.path + '.antes' }), antes); }
					await poe(u, c === 'settings.json' && antes ? JSON.stringify({ ...leJson(antes), ...JSON.parse(t) }, null, '\t') + '\n' : t);
				}
			}
		}, false);
		this.maestro.acervo.esquece(); await this.maestro.resumo(); vscode.window.showInformationMessage('Cópia trazida. As chaves de IA não vão na cópia: conecte as contas de novo.');
	}
}
module.exports = { Nuvem, SEGREDO };
