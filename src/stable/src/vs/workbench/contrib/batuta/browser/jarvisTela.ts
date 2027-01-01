/*---------------------------------------------------------------------------------------------
 *  Batuta. Licença MIT.
 *--------------------------------------------------------------------------------------------*/

/** A tela do Jarvis, no meio da janela. Só desenha e repassa: quem ouve, pensa e decide é a extensão dos agentes. */

import { ligaOrbe, volumeDaVoz } from './orbe.js';

export interface Aviso { estado?: string; texto?: string; ligado?: boolean; nome?: string; semMotor?: boolean }
export interface Conversa { falas?: { quem: string; texto: string; rotulo?: string; estado?: string }[]; pede?: { id: string; rotulo: string; resumo: string; pergunta?: boolean } | null; trabalhando?: boolean }
interface Situacao {
	modelo?: string; transcritor?: string; projeto?: string; ramo?: string; mudancas?: number; erros?: number; avisos?: number;
	trabalhando?: number; automacoes?: number; falha?: string; falar?: boolean; palavra?: boolean; acompanhar?: boolean; temVoz?: boolean; computador?: boolean; voz?: string; semIa?: boolean;
}
export type Chama = (comando: string, ...args: unknown[]) => Promise<unknown>;

const DIZ: Record<string, string> = { ouvindo: 'Estou ouvindo', transcrevendo: 'Entendendo o que você disse', pensando: 'Trabalhando nisso', falando: 'Respondendo' };
type Acao = [icone: string, nome: string, pedido: string];
const GRUPOS: [titulo: string, acoes: Acao[]][] = [
	['No projeto', [
		['pulse', 'Como está o projeto?', 'Me diga em poucas linhas como está este projeto agora: o que mudou no Git, o que está com erro e por onde você começaria hoje. Não mude nada.'],
		['git-compare', 'Revisar o que mudei', 'Revise as mudanças que ainda não estão no Git. Aponte só defeito de verdade, com arquivo e linha.'],
		['beaker', 'Rodar os testes', 'Descubra como este projeto é testado, rode os testes e me diga o que falhou e por quê.'],
		['lightbulb', 'Explicar o arquivo aberto', 'Explique o arquivo que está aberto no editor: o que ele faz, quem usa e onde é fácil errar.'],
		['git-commit', 'Preparar o commit', 'Olhe as mudanças atuais e proponha a mensagem do commit. Mostre a mensagem e espere eu confirmar antes de gravar.'],
	]],
	['Na Batuta', [
		['terminal', 'Abrir o terminal', 'Abra o terminal.'],
		['symbol-color', 'Trocar o tema', 'Quero trocar o tema de cores da Batuta. Veja os temas que tenho e me pergunte qual eu quero, com até quatro opções.'],
		['watch', 'Criar uma automação', 'Quero criar uma automação neste projeto. Me pergunte o que ela deve fazer e quando, e crie.'],
	]],
	['Fora dela', [
		['globe', 'Ver um site', 'Quero que você abra um site no navegador e me diga o que tem nele. Me pergunte qual é o endereço.'],
		['device-desktop', 'Olhar a minha tela', 'Tire uma foto da minha tela e me diga o que você vê de importante nela.'],
	]],
];
const PASSO: Record<string, string> = { rodando: 'loading', escrevendo: 'loading', esperando: 'question', feito: 'check', erro: 'error', negado: 'circle-slash', cancelado: 'circle-slash' };

export class TelaDoJarvis {
	private raiz: HTMLElement | undefined;
	private partes: Record<string, HTMLElement> = {};
	private campo: HTMLTextAreaElement | undefined;
	private readonly pedidos: string[] = [];
	private onde = 0;
	private contexto: AudioContext | undefined;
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
		this.botao(topo, 'add', '', 'Nova conversa', () => { void this.chama('batuta.jarvisNova'); campo.focus(); });
		this.botao(topo, 'layout-sidebar-right', '', 'Ver a conversa no painel dos agentes', () => { this.fecha(); void this.chama('batuta.jarvisNoPainel'); });
		this.botao(topo, 'settings-gear', '', 'Voz e transcritor', () => { this.fecha(); void this.chama('batuta.voz'); });
		this.botao(topo, 'close', '', 'Fechar', () => this.fecha());

		const esquerda = this.el('div', 'lado', '', tela);
		for (const [titulo, acoes] of GRUPOS) {
			this.el('h3', '', titulo, esquerda);
			for (const [icone, nome, pedido] of acoes) { this.botao(esquerda, icone, nome, pedido, () => this.manda(pedido)); }
		}
		P.falha = this.botao(esquerda, 'error', 'Explicar a última falha', 'Explica o último comando que falhou no terminal', () => this.manda('O último comando que rodei no terminal falhou. Leia a saída, diga a causa em poucas linhas e proponha o conserto.'));
		P.falha.hidden = true;

		const meio = this.el('div', 'meio', '', tela);
		P.falas = this.el('div', 'falas', '', meio);
		P.falta = this.el('div', 'falta', '', meio); P.falta.hidden = true;
		P.pede = this.el('div', 'pede', '', meio); P.pede.hidden = true;
		P.estado = this.el('p', 'estado', '', meio); P.estado.setAttribute('role', 'status');

		const direita = this.el('div', 'lado agora', '', tela);
		this.el('h3', '', 'Agora', direita);
		P.dados = this.el('div', '', '', direita);
		P.chaves = this.el('div', '', '', direita);

		const pe = this.el('div', 'pe', '', tela), campo = this.campo = this.el('textarea', '', '', pe);
		campo.rows = 1; campo.placeholder = 'Peça qualquer coisa: abrir, mudar, rodar, procurar';
		campo.oninput = () => this.cresce(); campo.setAttribute('aria-label', 'Escreva para o Jarvis'); campo.spellcheck = false;
		P.para = this.botao(pe, 'debug-stop', '', 'Parar o que ele está fazendo', () => { void this.chama('batuta.jarvisPara'); });
		this.botao(pe, 'arrow-up', '', 'Enviar', () => this.envia());
		P.fala = this.botao(pe, 'mic', 'Falar', 'Falar com o Jarvis', () => { void this.chama('batuta.jarvis'); });
		P.fala.classList.add('fala');

		raiz.addEventListener('mousedown', e => { if (e.target === raiz) { this.fecha(); } });
		raiz.addEventListener('keydown', e => {
			if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.fecha(); return; }
			if (e.key === 'Enter' && e.target === campo && !e.shiftKey && !e.isComposing) { e.preventDefault(); this.envia(); }
			// As setas trazem os pedidos anteriores, como no terminal.
			if (e.target === campo && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && !campo.value.includes('\n') && this.pedidos.length && (this.onde < this.pedidos.length || !campo.value)) {
				e.preventDefault(); this.onde = Math.max(0, Math.min(this.pedidos.length, this.onde + (e.key === 'ArrowUp' ? -1 : 1)));
				campo.value = this.pedidos[this.onde] ?? ''; this.cresce();
			}
			if (e.key === 'Tab') {
				const l = [...raiz.querySelectorAll<HTMLElement>('button,textarea')].filter(x => x.offsetParent && !(x as HTMLButtonElement).disabled), i = l.indexOf(doc.activeElement as HTMLElement), n = (i + (e.shiftKey ? -1 : 1) + l.length) % l.length;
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

	private envia(): void { const t = this.campo?.value.trim(); if (t && this.campo) { this.campo.value = ''; this.cresce(); this.pedidos.push(t); this.onde = this.pedidos.length; this.manda(t); } }
	private cresce(): void { const c = this.campo; if (c) { c.style.height = 'auto'; c.style.height = `${Math.min(130, c.scrollHeight + 2)}px`; } }
	private manda(texto: string): void { void this.chama('batuta.jarvisManda', texto); }

	/* ---- o que a extensão conta ---- */
	estado(a: Aviso): void { this.aviso = a; this.janela.document.documentElement.classList.toggle('batuta-jarvis-ativo', !!a.estado || !!a.ligado); this.pinta(); }
	falas(c: Conversa): void { this.conversa = c; this.pintaConversa(); this.pinta(); }

	private pinta(): void {
		const P = this.partes, a = this.aviso;
		if (!this.raiz) { return; }
		P.nome.textContent = a.nome || 'Jarvis';
		const ativo = this.conversa.falas?.findLast(f => f.quem === 'acao' && f.estado === 'rodando');
		P.estado.classList.toggle('erro', a.estado === 'erro');
		P.estado.textContent = a.estado === 'erro' ? a.texto ?? '' : DIZ[a.estado ?? ''] ?? (this.conversa.trabalhando ? ativo ? `${ativo.rotulo}` : DIZ.pensando : this.conversa.falas?.length ? '' : 'O que vamos fazer?');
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
		P.falas.replaceChildren(...(c.falas ?? []).map(f => {
			if (f.quem !== 'acao') { return this.el('p', f.quem === 'eu' ? 'eu' : '', f.texto); }
			const l = this.el('div', `acao ${f.estado ?? ''}`), i = this.el('span', `codicon codicon-${PASSO[f.estado ?? ''] ?? 'check'}`, '', l);
			i.setAttribute('aria-hidden', 'true'); if (i.classList.contains('codicon-loading')) { i.classList.add('codicon-modifier-spin'); }
			this.el('b', '', f.rotulo ?? '', l); this.el('span', 'que', f.texto, l).title = f.texto;
			return l;
		}));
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
		P.modelo.textContent = d.modelo || 'Nenhuma IA conectada';
		this.pintaFalta();
		const linhas: [string, string | undefined][] = [
			['Projeto', d.projeto || 'nenhuma pasta'], ['Ramo', d.ramo], ['Mudanças', d.mudancas === undefined ? undefined : d.mudancas ? `${d.mudancas} ${d.mudancas > 1 ? 'arquivos' : 'arquivo'}` : 'nenhuma'],
			['Problemas', d.erros || d.avisos ? [d.erros ? `${d.erros} ${d.erros > 1 ? 'erros' : 'erro'}` : '', d.avisos ? `${d.avisos} ${d.avisos > 1 ? 'avisos' : 'aviso'}` : ''].filter(x => x).join(', ') : 'nenhum'],
			['Agentes', d.trabalhando ? `${d.trabalhando} trabalhando` : 'parados'], ['Automações', d.automacoes ? `${d.automacoes} ${d.automacoes > 1 ? 'ligadas' : 'ligada'}` : 'nenhuma'],
			['Ouve com', d.temVoz === false ? undefined : d.transcritor || 'nada ainda'], ['Voz', d.temVoz === false ? undefined : d.voz],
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
		const chaves: [string, string, boolean | undefined][] = [['falar', 'Responder em voz alta', d.falar], ['palavra', 'Só quando eu chamar', d.palavra], ['acompanhar', 'Acompanhar o que programo', d.acompanhar], ['computador', 'Agir no computador', d.computador]];
		for (const [id, nome, ligada] of chaves) {
			const b = this.el('button', '', '', P.chaves); b.type = 'button'; b.dataset.chave = id;
			b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(!!ligada));
			this.el('span', '', nome, b); this.el('span', 'chave', '', b);
			b.onclick = () => { void this.chama('batuta.jarvisAjusta', id, !ligada).then(() => this.chama('batuta.jarvisSituacao')).then(x => { if (x) { this.dados = x as Situacao; this.pintaDados(); } }); };
			if (focada === id) { b.focus(); }
		}
	}

	/** O que ainda falta para ele funcionar inteiro, com o botão que resolve. */
	private pintaFalta(): void {
		const P = this.partes, d = this.dados, falta: [string, string, () => void][] = [];
		if (d.semIa) { falta.push(['Falta uma IA: entre com a sua conta ou guarde uma chave.', 'Conectar', () => { this.fecha(); void this.chama('batuta.contas'); }]); }
		else if (d.temVoz !== false && d.temVoz !== undefined && !d.transcritor) { falta.push(['Para falar com ele, falta escolher quem transcreve a sua voz. Escrever já funciona.', 'Escolher', () => { this.fecha(); void this.chama('batuta.voz'); }]); }
		const chave = falta.map(f => f[0]).join();
		P.falta.hidden = !falta.length || !!this.conversa.falas?.length && !d.semIa;
		if (P.falta.dataset.tem === chave) { return; }
		P.falta.dataset.tem = chave;
		P.falta.replaceChildren();
		for (const [texto, nome, faz] of falta) { this.el('span', '', texto, P.falta); const b = this.el('button', 'sim', nome, P.falta); b.type = 'button'; b.onclick = faz; }
	}

	/* ---- falar ---- */
	/** O som pronto, feito fora. A nuvem segue o volume de verdade. */
	private async toca(som: string): Promise<void> {
		const c = this.contexto ??= new AudioContext(); let parou = false;
		const fim = new Promise<void>(ok => { this.termina = () => { parou = true; ok(); }; });
		try {
			await c.resume();
			const dados = await c.decodeAudioData(Uint8Array.from(atob(som), x => x.charCodeAt(0)).buffer);
			if (parou) { return; }
			const fonte = c.createBufferSource(), medidor = c.createAnalyser(), onda = new Float32Array(1024);
			medidor.fftSize = 1024; fonte.buffer = dados; fonte.connect(medidor); medidor.connect(c.destination);
			const acabou = new Promise<void>(ok => { fonte.onended = () => ok(); });
			const r = this.janela.setInterval(() => { medidor.getFloatTimeDomainData(onda); volumeDaVoz.valor = Math.min(1, Math.sqrt(onda.reduce((a, x) => a + x * x, 0) / onda.length) * 5); }, 40);
			fonte.start();
			await Promise.race([acabou, fim]);
			this.janela.clearInterval(r); fonte.onended = null; fonte.stop(); fonte.disconnect();
		} catch { /* som que não abre não prende a conversa */ }
		volumeDaVoz.valor = 0; if (!parou) { this.termina = undefined; }
	}
	fala(o: { texto: string; lingua?: string; voz?: string; ritmo?: number; som?: string }): Promise<void> {
		const s = this.janela.speechSynthesis;
		if (!this.raiz || (!s && !o.som) || !o.texto) { return Promise.resolve(); }
		this.cala();
		if (o.som) { return this.toca(o.som); }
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
