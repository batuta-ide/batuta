/*---------------------------------------------------------------------------------------------
 *  Batuta. Licença MIT.
 *--------------------------------------------------------------------------------------------*/

/** A tela do Jarvis, no meio da janela. Só desenha e repassa: quem ouve, pensa e decide é a extensão dos agentes. */

import { ligaOrbe, volumeDaVoz } from './orbe.js';

export interface Aviso { estado?: string; texto?: string; ligado?: boolean; nome?: string; semMotor?: boolean }
export interface Conversa { falas?: { quem: string; texto: string }[]; pede?: { id: string; rotulo: string; resumo: string; pergunta?: boolean } | null; trabalhando?: boolean }
interface Situacao {
	modelo?: string; transcritor?: string; projeto?: string; ramo?: string; mudancas?: number; erros?: number; avisos?: number;
	trabalhando?: number; automacoes?: number; falha?: string; falar?: boolean; palavra?: boolean; acompanhar?: boolean; temVoz?: boolean; computador?: boolean;
}
export type Chama = (comando: string, ...args: unknown[]) => Promise<unknown>;

const DIZ: Record<string, string> = { ouvindo: 'Estou ouvindo', transcrevendo: 'Entendendo o que você disse', pensando: 'Trabalhando nisso', falando: 'Respondendo' };
const ACOES: [icone: string, nome: string, pedido: string][] = [
	['pulse', 'Como está o projeto?', 'Me diga em poucas linhas como está este projeto agora: o que mudou no Git, o que está com erro e por onde você começaria hoje. Não mude nada.'],
	['git-compare', 'Revisar o que mudei', 'Revise as mudanças que ainda não estão no Git. Aponte só defeito de verdade, com arquivo e linha.'],
	['beaker', 'Rodar os testes', 'Descubra como este projeto é testado, rode os testes e me diga o que falhou e por quê.'],
	['lightbulb', 'Explicar o arquivo aberto', 'Explique o arquivo que está aberto no editor: o que ele faz, quem usa e onde é fácil errar.'],
	['edit', 'Preparar o commit', 'Olhe as mudanças atuais e proponha a mensagem do commit. Mostre a mensagem e espere eu confirmar antes de gravar.'],
];

export class TelaDoJarvis {
	private raiz: HTMLElement | undefined;
	private partes: Record<string, HTMLElement> = {};
	private campo: HTMLInputElement | undefined;
	private para: (() => void) | undefined;
	private relogio: number | undefined;
	private foco: HTMLElement | null = null;
	private aviso: Aviso = {};
	private conversa: Conversa = {};
	private dados: Situacao = {};
	private termina: (() => void) | undefined;

	constructor(private readonly janela: Window, private readonly pai: () => HTMLElement, private readonly chama: Chama, private readonly mudou: (aberta: boolean) => void) { }

	get aberta(): boolean { return !!this.raiz; }
	alterna(): void { if (this.raiz) { this.fecha(); } else { this.abre(); } }

	private el<K extends keyof HTMLElementTagNameMap>(nome: K, classe = '', texto = '', pai?: HTMLElement): HTMLElementTagNameMap[K] {
		const e = this.janela.document.createElement(nome);
		if (classe) { e.className = classe; }
		if (texto) { e.textContent = texto; }
		pai?.appendChild(e);
		return e;
	}
	private botao(pai: HTMLElement, icone: string, texto: string, dica: string, clica: () => void): HTMLButtonElement {
		const b = this.el('button', '', '', pai);
		b.type = 'button';
		b.title = dica;
		b.setAttribute('aria-label', dica);
		const i = this.el('span', `codicon codicon-${icone}`, '', b);
		i.setAttribute('aria-hidden', 'true');
		if (texto) { this.el('span', 'texto', texto, b); }
		b.onclick = clica;
		return b;
	}

	abre(): void {
		if (this.raiz) { this.campo?.focus(); return; }
		const doc = this.janela.document;
		this.foco = doc.activeElement as HTMLElement | null;
		const raiz = this.raiz = this.el('div', 'batuta-jarvis'), tela = this.el('div', 'tela', '', raiz);
		tela.setAttribute('role', 'dialog'); tela.setAttribute('aria-modal', 'true'); tela.setAttribute('aria-label', 'Jarvis'); tela.tabIndex = -1;
		const canvas = this.el('canvas', '', '', tela); canvas.setAttribute('aria-hidden', 'true');
		const P = this.partes = {} as Record<string, HTMLElement>;

		const topo = this.el('div', 'topo', '', tela);
		P.nome = this.el('b', '', 'Jarvis', topo);
		P.modelo = this.el('span', 'modelo', '', topo);
		this.botao(topo, 'layout-sidebar-right', '', 'Ver a conversa no painel dos agentes', () => { this.fecha(); void this.chama('batuta.jarvisNoPainel'); });
		this.botao(topo, 'settings-gear', '', 'Voz, modelo e transcritor', () => { this.fecha(); void this.chama('batuta.voz'); });
		this.botao(topo, 'close', '', 'Fechar', () => this.fecha());

		const esquerda = this.el('div', 'lado', '', tela);
		this.el('h3', '', 'Pedir ao Jarvis', esquerda);
		for (const [icone, nome, pedido] of ACOES) { this.botao(esquerda, icone, nome, pedido, () => this.manda(pedido)); }
		P.falha = this.botao(esquerda, 'error', 'Explicar a última falha', 'Explica o último comando que falhou no terminal', () => this.manda('O último comando que rodei no terminal falhou. Leia a saída, diga a causa em poucas linhas e proponha o conserto.'));
		P.falha.hidden = true;

		const meio = this.el('div', 'meio', '', tela);
		P.falas = this.el('div', 'falas', '', meio);
		P.pede = this.el('div', 'pede', '', meio); P.pede.hidden = true;
		P.estado = this.el('p', 'estado', '', meio); P.estado.setAttribute('role', 'status');

		const direita = this.el('div', 'lado agora', '', tela);
		this.el('h3', '', 'Agora', direita);
		P.dados = this.el('div', '', '', direita);
		P.chaves = this.el('div', '', '', direita);

		const pe = this.el('div', 'pe', '', tela), campo = this.campo = this.el('input', '', '', pe);
		campo.type = 'text'; campo.placeholder = 'Escreva para o Jarvis'; campo.setAttribute('aria-label', 'Escreva para o Jarvis'); campo.spellcheck = false;
		P.para = this.botao(pe, 'debug-stop', '', 'Parar o que ele está fazendo', () => { void this.chama('batuta.jarvisPara'); });
		this.botao(pe, 'arrow-up', '', 'Enviar', () => this.envia());
		P.fala = this.botao(pe, 'mic', 'Falar', 'Falar com o Jarvis', () => { void this.chama('batuta.jarvis'); });
		P.fala.classList.add('fala');

		raiz.addEventListener('mousedown', e => { if (e.target === raiz) { this.fecha(); } });
		raiz.addEventListener('keydown', e => {
			if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.fecha(); return; }
			if (e.key === 'Enter' && e.target === campo) { e.preventDefault(); this.envia(); }
			if (e.key === 'Tab') {
				const l = [...raiz.querySelectorAll<HTMLElement>('button,input')].filter(x => x.offsetParent && !(x as HTMLButtonElement).disabled), i = l.indexOf(doc.activeElement as HTMLElement), n = (i + (e.shiftKey ? -1 : 1) + l.length) % l.length;
				e.preventDefault(); l[n]?.focus();
			}
			if (!e.metaKey && !e.ctrlKey && !e.altKey) { e.stopPropagation(); }
		});
		this.pai().appendChild(raiz);
		// A nuvem fica no vão entre o topo e a conversa.
		this.para = ligaOrbe(this.janela, canvas, () => this.aviso.estado || (this.conversa.trabalhando ? 'pensando' : ''), () => {
			const L = tela.clientWidth, A = tela.clientHeight, baixo = P.falas.childElementCount ? P.falas.offsetTop + meio.offsetTop + 20 : A - 120;
			return { x: meio.offsetLeft + meio.clientWidth / 2, y: 30 + (baixo - 30) / 2, raio: Math.max(70, Math.min(L * .34, (baixo - 30) * .56)) };
		});
		this.pinta(); this.pintaConversa(); this.pintaDados();
		campo.focus();
		this.mudou(true);
		const le = () => this.chama('batuta.jarvisSituacao').then(d => { if (d && this.raiz === raiz) { this.dados = d as Situacao; this.pintaDados(); } }, () => undefined);
		void le();
		this.relogio = this.janela.setInterval(le, 4000);
	}

	fecha(): void {
		if (!this.raiz) { return; }
		this.janela.clearInterval(this.relogio);
		this.para?.(); this.cala();
		this.raiz.remove(); this.raiz = undefined; this.campo = undefined; this.partes = {};
		if (this.aviso.ligado || this.aviso.estado === 'ouvindo') { void this.chama('batuta.jarvisPara', true); }
		this.aviso = { nome: this.aviso.nome };
		this.mudou(false);
		if (this.foco?.isConnected) { this.foco.focus(); }
	}

	private envia(): void { const t = this.campo?.value.trim(); if (t && this.campo) { this.campo.value = ''; this.manda(t); } }
	private manda(texto: string): void { void this.chama('batuta.jarvisManda', texto); }

	/* ---- o que a extensão conta ---- */
	estado(a: Aviso): void { this.aviso = a; this.janela.document.documentElement.classList.toggle('batuta-jarvis-ativo', !!a.estado || !!a.ligado); this.pinta(); }
	falas(c: Conversa): void { this.conversa = c; this.pintaConversa(); this.pinta(); }

	private pinta(): void {
		const P = this.partes, a = this.aviso;
		if (!this.raiz) { return; }
		P.nome.textContent = a.nome || 'Jarvis';
		P.estado.textContent = a.estado === 'erro' ? a.texto ?? '' : DIZ[a.estado ?? ''] ?? (this.conversa.trabalhando ? DIZ.pensando : this.conversa.falas?.length ? '' : 'O que vamos fazer?');
		P.para.hidden = !this.conversa.trabalhando && a.estado !== 'falando';
		const fala = P.fala.querySelector('.texto');
		if (fala) { fala.textContent = a.ligado ? 'Encerrar' : 'Falar'; }
		P.fala.title = a.ligado ? 'Encerrar a conversa por voz' : 'Falar com o Jarvis';
		P.fala.setAttribute('aria-label', P.fala.title);
	}

	private pintaConversa(): void {
		const P = this.partes, c = this.conversa;
		if (!this.raiz) { return; }
		const embaixo = P.falas.scrollHeight - P.falas.scrollTop - P.falas.clientHeight < 60;
		P.falas.replaceChildren(...(c.falas ?? []).map(f => this.el('p', f.quem === 'eu' ? 'eu' : '', f.texto)));
		P.falas.hidden = !c.falas?.length;
		if (embaixo) { P.falas.scrollTop = P.falas.scrollHeight; }
		const p = c.pede;
		P.pede.hidden = !p;
		P.pede.replaceChildren();
		if (!p) { return; }
		this.el('span', '', `${p.rotulo}${p.resumo ? `: ${p.resumo}` : ''}`, P.pede);
		if (p.pergunta) { const b = this.el('button', 'sim', 'Responder no painel', P.pede); b.type = 'button'; b.onclick = () => { this.fecha(); void this.chama('batuta.jarvisNoPainel'); }; return; }
		const nao = this.el('button', '', 'Não permitir', P.pede), sim = this.el('button', 'sim', 'Permitir', P.pede);
		nao.type = sim.type = 'button';
		nao.onclick = () => { void this.chama('batuta.jarvisResponde', p.id, false); };
		sim.onclick = () => { void this.chama('batuta.jarvisResponde', p.id, true); };
	}

	private pintaDados(): void {
		const P = this.partes, d = this.dados;
		if (!this.raiz) { return; }
		P.modelo.textContent = [d.modelo || 'Nenhuma IA conectada', d.transcritor ? `ouve com ${d.transcritor}` : ''].filter(x => x).join(', ');
		const linhas: [string, string | undefined][] = [
			['Projeto', d.projeto || 'nenhuma pasta'], ['Ramo', d.ramo], ['Mudanças', d.mudancas === undefined ? undefined : d.mudancas ? `${d.mudancas} ${d.mudancas > 1 ? 'arquivos' : 'arquivo'}` : 'nenhuma'],
			['Problemas', d.erros || d.avisos ? [d.erros ? `${d.erros} ${d.erros > 1 ? 'erros' : 'erro'}` : '', d.avisos ? `${d.avisos} ${d.avisos > 1 ? 'avisos' : 'aviso'}` : ''].filter(x => x).join(', ') : 'nenhum'],
			['Agentes', d.trabalhando ? `${d.trabalhando} trabalhando` : 'parados'], ['Automações', d.automacoes ? `${d.automacoes} ${d.automacoes > 1 ? 'ligadas' : 'ligada'}` : 'nenhuma'],
		];
		P.dados.replaceChildren(...linhas.filter(([, v]) => v).map(([n, v]) => { const l = this.el('div', 'dado'); this.el('span', '', n, l); this.el('span', '', v, l).title = v ?? ''; return l; }));
		P.falha.hidden = !d.falha;
		P.falha.title = d.falha ? `Explica por que falhou: ${d.falha}` : '';
		P.fala.hidden = d.temVoz === false;
		// O foco não se perde quando a lista se atualiza.
		const focada = (this.janela.document.activeElement as HTMLElement | null)?.dataset?.chave;
		P.chaves.replaceChildren();
		if (d.temVoz === false) { return; }
		this.el('h3', '', 'Ajustes', P.chaves);
		const chaves: [string, string, boolean | undefined][] = [['falar', 'Responder em voz alta', d.falar], ['palavra', 'Só quando eu chamar', d.palavra], ['acompanhar', 'Acompanhar o que programo', d.acompanhar]];
		for (const [id, nome, ligada] of chaves) {
			const b = this.el('button', '', '', P.chaves); b.type = 'button'; b.dataset.chave = id;
			b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(!!ligada));
			this.el('span', '', nome, b); this.el('span', 'chave', '', b);
			b.onclick = () => { void this.chama('batuta.jarvisAjusta', id, !ligada).then(() => this.chama('batuta.jarvisSituacao')).then(x => { if (x) { this.dados = x as Situacao; this.pintaDados(); } }); };
			if (focada === id) { b.focus(); }
		}
	}

	/* ---- falar ---- */
	fala(o: { texto: string; lingua?: string; voz?: string; ritmo?: number }): Promise<void> {
		const s = this.janela.speechSynthesis;
		if (!this.raiz || !s || !o.texto) { return Promise.resolve(); }
		this.cala();
		return new Promise(ok => {
			const u = new SpeechSynthesisUtterance(o.texto), l = (o.lingua || 'pt-BR').slice(0, 2).toLowerCase(), vozes = s.getVoices().filter(v => v.lang.toLowerCase().startsWith(l));
			u.lang = l === 'pt' ? 'pt-BR' : o.lingua || l; u.rate = o.ritmo || 1.05;
			const voz = vozes.find(v => o.voz && v.name.toLowerCase().includes(o.voz.toLowerCase())) ?? vozes.find(v => /premium|enhanced|natural|aprimorad/i.test(v.name)) ?? vozes.find(v => /luciana|francisca|google/i.test(v.name) && v.lang.replace('_', '-') === u.lang) ?? vozes.find(v => v.lang.replace('_', '-') === u.lang) ?? vozes[0];
			if (voz) { u.voice = voz; }
			// O sistema não entrega o som da voz: a nuvem pulsa a cada palavra dita.
			const baixa = this.janela.setInterval(() => { volumeDaVoz.valor *= .8; }, 60);
			const fim = () => { this.janela.clearInterval(baixa); volumeDaVoz.valor = 0; this.termina = undefined; ok(); };
			u.onboundary = () => { volumeDaVoz.valor = .55 + Math.random() * .35; };
			u.onend = u.onerror = fim;
			this.termina = fim;
			s.speak(u);
		});
	}
	cala(): void { const t = this.termina; this.termina = undefined; if (t) { this.janela.speechSynthesis?.cancel(); t(); } }
}
