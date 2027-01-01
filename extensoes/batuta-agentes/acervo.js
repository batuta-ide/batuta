'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const K = require('./nucleo/skills');
const { FERRAMENTAS } = require('./nucleo/ferramentas');

const cfg = () => vscode.workspace.getConfiguration('batuta');
const J = vscode.Uri.joinPath, le = async u => new TextDecoder().decode(await vscode.workspace.fs.readFile(u));
const INDICE = require('./indice');
const pasta = async u => { try { return await vscode.workspace.fs.readDirectory(u); } catch { return []; } };

/** Skills, comandos e agentes em Markdown: os da Batuta, os da pessoa e os do projeto. */
class Acervo {
	constructor(ctx, host) { Object.assign(this, { ctx, host, guardado: null }); }
	get casa() { return maquina.casa ? vscode.Uri.file(maquina.casa()) : null; }
	/** O projeto vem por ultimo e vence. Sem confianca na pasta, o que e dele nao entra. */
	lugares(tipo) {
		const outros = cfg().get('skills.deOutrosEditores') !== false;
		const nomes = { skills: ['.batuta/skills', ...(outros ? ['.agents/skills', '.claude/skills', '.cursor/skills', '.codex/skills'] : [])], comandos: ['.batuta/comandos', ...(outros ? ['.claude/commands', '.cursor/commands'] : [])], agentes: ['.batuta/agentes', ...(outros ? ['.claude/agents', '.cursor/agents'] : [])] }[tipo];
		const o = [];
		if (this.casa) { for (const n of [...nomes].reverse()) { o.push({ u: J(this.casa, n), de: 'pessoal', nome: `~/${n}` }); } }
		if (this.host.pasta && vscode.workspace.isTrusted) { for (const n of [...nomes].reverse()) { o.push({ u: J(this.host.pasta.uri, n), de: 'projeto', nome: n }); } }
		return o;
	}
	async tudo(forca) {
		if (!forca && this.guardado && Date.now() - this.guardado.quando < 5000) { return this.guardado; }
		if (this.lendo) { return this.lendo; }
		return this.lendo = (async () => {
			const desligadas = this.ctx.globalState.get('skillsDesligadas', []), S = new Map(), C = new Map(), A = new Map();
			const poeSkills = async (u, de, nome) => { await Promise.all((de === 'batuta' && INDICE ? INDICE.skills : await pasta(u)).filter(([n, t]) => (t & vscode.FileType.Directory) && !n.startsWith('.')).slice(0, 400).map(async ([n]) => { const p = J(u, n); const s = await le(J(p, 'SKILL.md')).then(t => K.leSkill(t, n), () => null); if (s) { S.set(s.nome, { ...s, pasta: p, de, onde: nome, ligada: !desligadas.includes(s.nome) }); } })); };
			await poeSkills(J(this.ctx.extensionUri, 'skills'), 'batuta', 'veio com a Batuta');
			for (const l of this.lugares('skills')) { await poeSkills(l.u, l.de, l.nome); }
			const md = async (l, f, m) => { for (const [n, t] of await pasta(l.u)) { if (/\.md$/i.test(n) && !(t & vscode.FileType.Directory)) { const x = await le(J(l.u, n)).then(y => f(y, n), () => null); if (x) { m.set(x.nome.toLowerCase(), { ...x, de: l.de, arquivo: J(l.u, n) }); } } } };
			const nomes = FERRAMENTAS.map(f => f.name);
			for (const l of this.lugares('comandos')) { await md(l, K.leComando, C); }
			for (const l of this.lugares('agentes')) { await md(l, (t, n) => K.leAgente(t, n, nomes), A); }
			return this.guardado = { quando: Date.now(), skills: [...S.values()].sort((a, b) => a.nome < b.nome ? -1 : 1), comandos: [...C.values()], agentes: [...A.values()] };
		})().finally(() => { this.lendo = undefined; });
	}
	esquece() { this.guardado = null; }
	async skills() { return (await this.tudo()).skills.filter(s => s.ligada); }
	/** O que a ferramenta use_skill devolve. */
	async usa(nome, arquivo) {
		const l = await this.skills(), s = l.find(x => x.nome === K.nomeBom(nome));
		if (!s) { throw new Error(`Não existe a skill ${nome}. As que existem: ${l.map(x => x.nome).join(', ') || 'nenhuma'}.`); }
		if (arquivo) {
			const p = String(arquivo).replace(/\\/g, '/').replace(/^\.\//, '');
			if (/^([a-zA-Z]:|\/|~)/.test(p) || p.split('/').includes('..')) { throw new Error('O arquivo precisa ficar dentro da pasta da skill.'); }
			const t = await le(J(s.pasta, p)).catch(() => { throw new Error(`A skill ${s.nome} não tem ${p}.`); });
			if (t.includes('\0')) { throw new Error('É um arquivo binário.'); }
			return t.slice(0, 100000);
		}
		const f = []; const anda = async (u, c, n) => { for (const [x, t] of s.de === 'batuta' && INDICE ? INDICE[`skills/${u.path.split('/skills/').pop()}`] ?? [] : await pasta(u)) { if (x.startsWith('.') || f.length > 80) { continue; } const k = c ? `${c}/${x}` : x; if (t & vscode.FileType.Directory) { if (n) { await anda(J(u, x), k, n - 1); } } else if (k !== 'SKILL.md') { f.push(k); } } };
		await anda(s.pasta, '', 3);
		return `${s.corpo.slice(0, 80000)}${f.length ? `\n\n[Other files of this skill, read them with use_skill and the "file" field: ${f.join(', ')}]` : ''}${s.pasta.scheme === 'file' ? `\n[Folder of this skill on disk: ${s.pasta.fsPath}]` : ''}`;
	}
	async liga(nome, sim) { const l = this.ctx.globalState.get('skillsDesligadas', []).filter(x => x !== nome); await this.ctx.globalState.update('skillsDesligadas', sim ? l : [...l, nome]); this.esquece(); }

	/** Traz skills de um repositorio do GitHub, depois de a pessoa ver o que vem. */
	async instala(texto, github) {
		const e = K.endereco(texto); if (!e) { throw new Error('Escreva dono/repositório, ou cole o link da pasta no GitHub.'); }
		const arvore = await github.arvore(e.repo, e.ref), dentro = arvore.filter(x => !e.pasta || x.caminho.startsWith(e.pasta + '/'));
		const l = dentro.filter(x => /(^|\/)SKILL\.md$/.test(x.caminho)).map(x => x.caminho.replace(/\/?SKILL\.md$/, ''));
		if (!l.length) { throw new Error(`Não achei nenhum SKILL.md em ${e.repo}${e.pasta ? '/' + e.pasta : ''}.`); }
		const q = l.length === 1 ? l : (await vscode.window.showQuickPick(l.map(x => ({ label: x.split('/').pop() || e.repo.split('/')[1], description: x, x })), { title: `Skills de ${e.repo}`, canPickMany: true, matchOnDescription: true }))?.map(y => y.x);
		if (!q?.length) { return []; }
		const destinos = [...(this.casa ? [{ label: 'Em todos os meus projetos', description: '~/.batuta/skills', u: J(this.casa, '.batuta/skills') }] : []), ...(this.host.pasta ? [{ label: 'Só neste projeto', description: '.batuta/skills', u: J(this.host.pasta.uri, '.batuta/skills') }] : [])];
		if (!destinos.length) { throw new Error('Abra uma pasta primeiro.'); }
		const d = destinos.length === 1 ? destinos[0] : await vscode.window.showQuickPick(destinos, { title: 'Onde guardar?' }); if (!d) { return []; }
		if (await vscode.window.showWarningMessage(`Instalar ${q.length > 1 ? `${q.length} skills` : 'esta skill'} de ${e.repo}?`, { modal: true, detail: 'Uma skill são instruções que os agentes vão seguir, e às vezes programas que eles podem rodar. Instale só de quem você confia.' }, 'Instalar') !== 'Instalar') { return []; }
		const feitas = [];
		for (const p of q) {
			const nome = K.nomeBom(p.split('/').pop() || e.repo.split('/')[1]), f = dentro.filter(x => p ? x.caminho.startsWith(p + '/') : true).filter(x => x.tamanho < 2e6 && !x.caminho.split('/').includes('..')).slice(0, 200);
			for (const x of f) { const r = await fetch(`https://raw.githubusercontent.com/${e.repo}/${e.ref}/${x.caminho.split('/').map(encodeURIComponent).join('/')}`, { headers: github.chave ? { authorization: `Bearer ${github.chave}` } : {}, signal: AbortSignal.timeout(30000) }); if (!r.ok) { throw new Error(`O GitHub respondeu ${r.status} ao baixar ${x.caminho}.`); } await vscode.workspace.fs.writeFile(J(d.u, nome, p ? x.caminho.slice(p.length + 1) : x.caminho), new Uint8Array(await r.arrayBuffer())); }
			feitas.push(nome);
		}
		this.esquece(); return feitas;
	}
	async cria(tipo, nome, noProjeto) {
		const base = noProjeto ? this.host.pasta?.uri : this.casa ?? this.host.pasta?.uri; if (!base) { throw new Error('Abra uma pasta primeiro.'); }
		const n = K.nomeBom(nome); if (!n) { throw new Error('Escreva um nome com letras.'); }
		const [u, t] = tipo === 'skill' ? [J(base, '.batuta/skills', n, 'SKILL.md'), `---\nname: ${n}\ndescription: Diga em uma frase o que esta skill faz e quando o agente deve usar.\n---\n\n# ${nome}\n\n1. Primeiro passo.\n2. Segundo passo.\n\n## Como conferir\n\nO que precisa estar certo no fim.\n`]
			: tipo === 'agente' ? [J(base, '.batuta/agentes', `${n}.md`), `---\nnome: ${nome}\ndescricao: Diga quando chamar este agente.\ncor: "#3BA7FF"\nferramentas: list_files, read_file, search\n---\n\nEscreva aqui o papel dele, o que entregar e o que nunca fazer.\n`]
				: [J(base, '.batuta/comandos', `${n}.md`), `---\ndescricao: O que este comando faz\n---\n\nEscreva aqui o pedido. $ARGUMENTS vira o que for escrito depois de /${n}.\n`];
		if (!await vscode.workspace.fs.stat(u).then(() => true, () => false)) { await vscode.workspace.fs.writeFile(u, new TextEncoder().encode(t)); }
		this.esquece(); return vscode.window.showTextDocument(u);
	}
}
module.exports = { Acervo };
