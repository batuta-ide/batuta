'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const V = require('./nucleo/voz');
const F = require('./nucleo/fish');
const { semChaves } = require('./nucleo/vigia');
const cfg = () => vscode.workspace.getConfiguration('batuta');
const MOTORES = { groq: 'Groq', openai: 'OpenAI', mistral: 'Mistral', fish: 'Fish Audio', local: 'Whisper neste computador', openjarvis: 'OpenJarvis' };
const PESOS = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin';

/** O Jarvis: ouve, passa o pedido ao agente dele, e le a resposta em voz alta. O microfone so abre quando a pessoa pede. */
class Jarvis {
	constructor(ctx, maestro, painel, atividade, log) { Object.assign(this, { ctx, maestro, painel, atividade, log, estado: '', ligado: false }); this.vigia(); }
	get nome() { return cfg().get('jarvis.nome') || 'Jarvis'; }
	/** A voz segue a lingua do que ele diz, e nao a da interface, que na primeira abertura ainda esta em ingles. */
	idioma(t = '') { const e = vscode.env.language || 'pt-BR'; return cfg().get('jarvis.idioma') || (/^pt/i.test(e) || V.ePortugues(t) || /portug/i.test(cfg().get('idiomaDasRespostas') ?? '') ? 'pt-BR' : e); }
	diz(estado, texto = '') { this.estado = estado; this.painel.posta({ t: 'voz', estado: estado === 'erro' ? '' : estado, texto, ligado: this.ligado, nome: this.nome }); this.naTela('estado', { estado, texto, ligado: this.ligado, nome: this.nome }); void vscode.commands.executeCommand('setContext', 'batuta.ouvindo', estado === 'ouvindo'); }

	/* ---- a tela no meio da janela, que mora no editor ---- */
	naTela(o, ...a) { return vscode.commands.executeCommand(`_batuta.jarvis.${o}`, ...a).then(x => x, () => undefined); }
	get daTela() { return this.maestro.conversa(this.ctx.workspaceState.get('jarvis')); }
	telaMudou(aberta) {
		this.tela = aberta; this.escuta?.dispose(); this.escuta = undefined; clearTimeout(this.relogioDaTela); if (!aberta) { this.leitura?.abort(new Error('parado')); this.leitura = undefined; return; }
		// O texto chega em pedacinhos: a tela recebe no maximo sete vezes por segundo.
		this.escuta = this.maestro.evento(m => { if (m.c && m.c === this.daTela?.id && !this.marcado) { this.marcado = true; this.relogioDaTela = setTimeout(() => { this.marcado = false; this.mostraConversa(); }, 150); } }); this.marcado = false;
		this.mostraConversa(); this.diz(this.estado === 'erro' ? '' : this.estado);
	}
	mostraConversa() {
		const c = this.daTela; if (!this.tela) { return; } if (!c) { this.naTela('conversa', {}); return; }
		const ult = c.itens.findLastIndex(i => i.tipo === 'usuario'), acoes = c.itens.slice(ult + 1).filter(i => i.tipo === 'ferramenta').slice(-8);
		const falas = c.itens.filter((i, n) => (n > ult - 30 && i.texto && ['usuario', 'texto', 'erro', 'aviso', 'semchave'].includes(i.tipo)) || acoes.includes(i)).slice(-16).map(i => i.tipo === 'ferramenta' ? { quem: 'acao', rotulo: String(i.rotulo ?? ''), texto: semChaves(String(i.resumo ?? '')).replace(/\s+/g, ' ').slice(0, 200), estado: i.estado } : ({ quem: i.tipo === 'usuario' ? 'eu' : 'ele', texto: V.semMarcas(semChaves(String(i.texto))).slice(-4000) }));
		const p = c.itens.find(i => i.tipo === 'ferramenta' && i.estado === 'esperando');
		this.naTela('conversa', { falas, trabalhando: !!c.trabalhando, pede: p ? { id: p.id, rotulo: p.pergunta ? 'Ele tem uma pergunta' : p.rotulo, resumo: String(p.pergunta?.texto ?? p.resumo ?? '').slice(0, 600), pergunta: !!p.pergunta } : null });
	}
	async mandaDaTela(texto) { const t = String(texto ?? '').trim(); if (!t) { return; } const c = this.conversa(); if (this.estado === 'erro') { this.diz(''); } const calar = this.calaDaTela(), antes = c.itens.length, r = this.maestro.manda(t, { conversa: c }); this.mostraConversa(); try { await r; } finally { this.mostraConversa(); } await this.leDaTela(c, antes, calar); }
	/** Quem escreve tambem ouve a resposta. Mensagem nova, parar ou fechar a tela cala a anterior. */
	calaDaTela() { this.leitura?.abort(new Error('parado')); this.leitura = undefined; if (this.ligado || !this.tela) { return undefined; } if (this.estado === 'falando') { this.calaVoz(); this.diz(''); } return this.leitura = new AbortController(); }
	async leDaTela(c, antes, l) {
		if (!l) { return; } const s = l.signal, ditas = new Set(), pede = () => { const i = c.itens.slice(antes).find(x => x.tipo === 'ferramenta' && x.estado === 'esperando' && !ditas.has(x.id)); if (i && !this.ligado) { ditas.add(i.id); void this.fala(i.pergunta ? `Tenho uma pergunta: ${i.pergunta.texto}` : `Preciso da sua licença na tela: ${i.rotulo}.`, s).then(() => { if (this.estado === 'falando' && !s.aborted) { this.diz(''); } }); } };
		const d = this.maestro.evento(m => { if (m.c === c.id) { pede(); } }); pede(); try { await this.termina(c, s); } finally { d.dispose(); }
		if (s.aborted || this.ligado || !this.tela || ['ouvindo', 'transcrevendo'].includes(this.estado)) { return; } this.calaVoz(); const x = this.ultimaFala(c, antes); if (x) { await this.fala(x, s); }
		if (this.leitura === l) { this.leitura = undefined; if (this.estado === 'falando') { this.diz(''); } }
	}
	ultimaFala(c, antes) { const n = c.itens.slice(antes); return n.filter(i => i.tipo === 'texto' && String(i.texto).trim()).at(-1)?.texto ?? n.filter(i => ['erro', 'aviso', 'semchave'].includes(i.tipo)).at(-1)?.texto; }
	paraDaTela(soVoz) { this.leitura?.abort(new Error('parado')); this.leitura = undefined; if (this.ligado || this.estado) { this.desliga(); } if (!soVoz && this.daTela?.trabalhando) { this.maestro.para(this.daTela); } }
	respondeDaTela(id, sim) { if (this.daTela?.itens.some(i => i.id === id && i.estado === 'esperando' && !i.pergunta)) { this.maestro.responde(id, { sim: sim === true }); } }
	async ajustaDaTela(id, v) {
		if (id === 'acompanhar') { if (!!cfg().get('jarvis.acompanhar') !== !!v) { await vscode.commands.executeCommand('batuta.acompanhar'); } return; }
		if (id === 'palavra') { await cfg().update('jarvis.palavra', !!v, vscode.ConfigurationTarget.Global); } else if (id === 'computador') { if (v && await vscode.window.showWarningMessage('Deixar os agentes agirem no computador?', { modal: true, detail: 'Eles poderão abrir programas, ver a tela, digitar e clicar fora do editor. Cada ação ainda pede a sua aprovação. No Mac, o sistema também pede a sua permissão.' }, 'Permitir') !== 'Permitir') { return; } await cfg().update('computador.ligado', !!v, vscode.ConfigurationTarget.Global); } else if (id === 'falar') { await cfg().update('jarvis.falar', v ? 'curto' : 'nao', vscode.ConfigurationTarget.Global); }
	}
	async situacao() {
		const M = this.maestro, m = await M.acha(), d = { erros: 0, avisos: 0 }, falha = M.terminais?.ultimaFalha?.();
		for (const [, l] of vscode.languages.getDiagnostics()) { for (const x of l) { if (x.severity === 0) { d.erros++; } else if (x.severity === 1) { d.avisos++; } } }
		let ramo, mudancas; try { const g = vscode.extensions.getExtension('vscode.git'), r = g?.isActive ? g.exports.getAPI(1).repositories[0] : undefined; if (r) { ramo = r.state.HEAD?.name ?? r.state.HEAD?.commit?.slice(0, 8); mudancas = new Set([...r.state.workingTreeChanges, ...r.state.indexChanges, ...(r.state.untrackedChanges ?? []), ...r.state.mergeChanges].map(x => x.uri.toString())).size; } } catch { /* sem Git */ }
		if (!this.motoresAte || Date.now() > this.motoresAte) { this.motoresAte = Date.now() + 15000; this.prontos = maquina.existe ? await this.motores().catch(() => []) : []; } const quer = cfg().get('jarvis.motor') || 'auto', t = quer === 'auto' ? this.prontos[0] : quer;
		return { ...d, ramo, mudancas, modelo: M.nomeDoModelo(m?.nome), transcritor: MOTORES[t], projeto: M.host.pasta?.name, falha: falha?.comando.slice(0, 120), trabalhando: M.conversas.filter(c => c.trabalhando).length, automacoes: M.automacoes ? M.automacoes.lista.filter(a => M.automacoes.ligada(a)).length : 0, falar: cfg().get('jarvis.falar') !== 'nao', palavra: !!cfg().get('jarvis.palavra'), acompanhar: !!cfg().get('jarvis.acompanhar'), temVoz: !!maquina.existe, computador: !!cfg().get('computador.ligado'), voz: this.usaFish && await this.chaveFish ? `Fish Audio${this.ctx.globalState?.get('vozFish') ? `, ${this.ctx.globalState.get('vozFish')}` : ''}` : 'do sistema', semIa: !m };
	}

	/* ---- Fish Audio: voz e ouvido, com a chave de quem usa, guardada no cofre do sistema ---- */
	get chaveFish() { return maquina.existe ? this.ctx.secrets.get('batuta.voz.fish') : Promise.resolve(''); }
	async ligaFish() {
		const k = (await vscode.window.showInputBox({ title: 'Chave do Fish Audio', prompt: 'Crie em fish.audio, em API Keys. Ela fica no cofre do sistema, neste computador.', password: true, ignoreFocusOut: true }))?.trim(); if (!k) { return false; }
		await F.confere(k); await this.ctx.secrets.store('batuta.voz.fish', k); await cfg().update('jarvis.vozDe', 'fish', vscode.ConfigurationTarget.Global); this.motoresAte = 0; return true;
	}
	async desligaFish() { await this.ctx.secrets.delete('batuta.voz.fish'); this.motoresAte = 0; if (cfg().get('jarvis.vozDe') === 'fish') { await cfg().update('jarvis.vozDe', 'sistema', vscode.ConfigurationTarget.Global); } }
	async vozesFish(o) { const r = await F.vozes({ ...o, chave: await this.chaveFish || undefined }); return { ...r, atual: cfg().get('jarvis.vozFish') || '' }; }
	async escolheFish(id, nome) { if (!/^[\w-]{8,64}$/.test(id)) { throw new Error('Esta voz não é válida.'); } await cfg().update('jarvis.vozFish', id, vscode.ConfigurationTarget.Global); await this.ctx.globalState.update('vozFish', String(nome).slice(0, 80)); if (await this.chaveFish) { await cfg().update('jarvis.vozDe', 'fish', vscode.ConfigurationTarget.Global); } }
	get usaFish() { return maquina.existe && cfg().get('jarvis.vozDe') === 'fish'; }

	/* ---- ouvir ---- */
	async motores() {
		const M = this.maestro, o = []; for (const id of Object.keys(V.NUVEM)) { const p = M.provedores().find(x => x.id === id); if (p && await M.chaveDe(p)) { o.push(id); } }
		if (maquina.existe && this.whisper() && await this.temPesos()) { o.unshift('local'); } if (await this.chaveFish) { o.push('fish'); } if (await this.openJarvis()) { o.push('openjarvis'); } return o;
	}
	whisper() { return maquina.existe ? maquina.qual('whisper-cli') : ''; }
	get pesos() { return vscode.Uri.joinPath(this.ctx.globalStorageUri, 'voz', 'ggml-small-q5_1.bin'); }
	temPesos() { return vscode.workspace.fs.stat(this.pesos).then(() => true, () => false); }
	openJarvis() { return maquina.existe ? fetch('http://localhost:8000/v1/speech/health', { signal: AbortSignal.timeout(700) }).then(async r => r.ok && (await r.json()).available !== false, () => false) : false; }
	async baixaPesos() {
		if (!this.whisper()) { throw new Error(process.platform === 'darwin' ? 'Instale antes o programa do Whisper. No terminal: brew install whisper-cpp' : 'Instale antes o whisper.cpp e deixe o comando whisper-cli no PATH.'); }
		const { baixa } = require('./nucleo/baixa'), cab = await fetch(PESOS, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(20000) }), sha256 = (cab.headers.get('x-linked-etag') ?? '').replace(/"/g, '');
		if (!/^[0-9a-f]{64}$/.test(sha256)) { throw new Error('O Hugging Face não informou a assinatura do arquivo.'); }
		await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: 'Baixando o modelo de voz (190 MB)', cancellable: true }, async (p, t) => { const c = new AbortController(); t.onCancellationRequested(() => c.abort()); let u = 0; await baixa(PESOS, this.pesos.fsPath, { sha256, sinal: c.signal, aoAndar: x => { const n = x.total ? Math.floor(x.feito / x.total * 100) : 0; if (n > u) { p.report({ message: `${n}%`, increment: n - u }); u = n; } } }); });
	}
	async transcreve(wav, sinal) {
		const quer = cfg().get('jarvis.motor') || 'auto', l = await this.motores(), m = quer === 'auto' ? l[0] : l.includes(quer) ? quer : '';
		if (!m) { throw Object.assign(new Error(quer === 'auto' ? 'Para ouvir você, o Jarvis precisa de um transcritor: a conta do Claude não transcreve. Escolha um em Voz e transcritor. O Whisper é grátis e roda neste computador.' : `${MOTORES[quer] ?? quer} não está pronto. Veja na Central, em Jarvis e voz.`), { semMotor: true }); }
		const lingua = this.idioma().slice(0, 2).toLowerCase();
		if (m === 'local') { return this.peloWhisper(wav, lingua, sinal); } if (m === 'fish') { return V.limpa(await F.transcreve(wav, lingua, await this.chaveFish, sinal)); } if (m === 'openjarvis') { return V.porServidor({ url: 'http://localhost:8000/v1/speech/transcribe' }, wav, lingua, sinal); }
		const p = this.maestro.provedores().find(x => x.id === m); return V.porServidor({ url: `${p.url}/audio/transcriptions`, chave: await this.maestro.chaveDe(p), modelo: V.NUVEM[m] }, wav, lingua, sinal);
	}
	async peloWhisper(wav, lingua, sinal) {
		const fs = require('fs'), os = require('os'), path = require('path'), d = fs.mkdtempSync(path.join(os.tmpdir(), 'batuta-voz-'));
		try { const f = path.join(d, 'fala.wav'); fs.writeFileSync(f, wav, { mode: 0o600 }); return await new Promise((ok, nao) => { require('child_process').execFile(this.whisper(), ['-m', this.pesos.fsPath, '-l', lingua, '-nt', '-np', '-f', f], { signal: sinal, timeout: 120000, windowsHide: true, env: maquina.limpaEnv({}) }, (e, o, x) => e ? nao(new Error(`Whisper: ${(x || e.message).trim().split('\n').at(-1).slice(0, 200)}`)) : ok(V.limpa(o))); }); }
		finally { fs.rmSync(d, { recursive: true, force: true }); }
	}
	/** Grava uma fala. O proprio editor corta no silencio. Devolve '' se ninguem falou. */
	async ouve(sinal) {
		this.diz('ouvindo'); const para = () => { void vscode.commands.executeCommand('_batuta.voz.para', false); }; sinal?.addEventListener('abort', para, { once: true });
		let r; try { r = await vscode.commands.executeCommand('_batuta.voz.grava', { maximo: 60, silencio: cfg().get('jarvis.silencio') ?? 1.4, espera: this.ligado ? 20 : 8 }); } finally { sinal?.removeEventListener('abort', para); }
		if (r?.erro) { throw new Error({ NotAllowedError: process.platform === 'darwin' ? 'O macOS não liberou o microfone. Libere em Ajustes do Sistema, Privacidade e Segurança, Microfone.' : 'O microfone não foi liberado.', NotFoundError: 'Não achei nenhum microfone.' }[r.erro] ?? `O microfone não abriu (${r.erro}).`); }
		if (!r?.wav || sinal?.aborted) { return ''; } this.diz('transcrevendo'); return this.transcreve(Uint8Array.from(atob(r.wav), c => c.charCodeAt(0)), sinal);
	}
	/** Um toque: fala vira texto na caixa. Outro toque termina antes do silencio. */
	async dita() {
		if (this.estado === 'ouvindo') { await vscode.commands.executeCommand('_batuta.voz.para', true); return; } if ((this.estado && this.estado !== 'erro') || this.ligado) { return; }
		await this.painel.abre(); try { const t = await this.ouve(); if (t) { this.painel.posta({ t: 'ditado', texto: t }); } } catch (e) { this.falha(e); } finally { this.diz(''); }
	}
	falha(e) { if (e.message === 'parado') { return; } this.log.warn(`voz: ${e.message}`); if (this.tela) { this.ligado = false; this.diz('erro', e.message); return; } vscode.window.showWarningMessage(e.message, ...(e.semMotor ? ['Escolher'] : [])).then(x => { if (x) { void vscode.commands.executeCommand('batuta.central', 'jarvis'); } }); }

	/** So volta quando ele terminou mesmo, inclusive o que ficou na fila. */
	termina(c, s) {
		if (!c.trabalhando && !c.fila?.length) { return Promise.resolve(); }
		return new Promise(ok => { const fim = () => { d.dispose(); clearInterval(r); s?.removeEventListener('abort', fim); ok(); }, ve = () => { if (!c.trabalhando && !c.fila?.length) { fim(); } }, d = this.maestro.evento(ve), r = setInterval(ve, 1000); s?.addEventListener('abort', fim, { once: true }); });
	}
	/** Licenca e pergunta respondidas por voz. O que e serio so se permite na tela, com a pessoa lendo o que e. */
	async respondePorVoz(c, i, s) {
		const corta = new AbortController(), para = () => corta.abort(new Error('parado')), espera = () => c.itens.some(x => x.id === i.id && x.estado === 'esperando'), d = this.maestro.evento(() => { if (!espera()) { para(); this.calaVoz(); } }); s.addEventListener('abort', para, { once: true }); const k = corta.signal;
		try {
			if (!i.pergunta && !i.porVoz) { await this.fala(`Isto é sério, então confirme na tela: ${i.rotulo}.`, k, true); return; }
			const op = i.pergunta?.opcoes ?? [], diz = i.pergunta ? `${i.pergunta.texto}${op.length ? ` As opções são: ${op.join('; ')}.` : ''}` : `Posso ${String(i.rotulo).toLowerCase()}: ${String(i.resumo ?? '').slice(0, 140)}?`;
			for (let n = 0; n < 2 && !k.aborted && espera(); n++) {
				await this.fala(n ? 'Não entendi. Diga pode, ou não.' : diz, k, true); if (k.aborted) { return; } const t = await this.ouve(k); if (k.aborted || !espera()) { return; } if (!t) { continue; }
				if (i.pergunta) { this.maestro.responde(i.id, { resposta: V.opcao(t, op) ?? t }); return; }
				const r = V.simOuNao(t); if (r !== undefined) { this.maestro.responde(i.id, { sim: r }); return; }
			}
			if (!k.aborted && espera()) { await this.fala('Deixei a pergunta na tela.', k, true); }
		} catch (e) { if (!k.aborted) { this.log.warn(`voz: ${e.message}`); } } finally { d.dispose(); s.removeEventListener('abort', para); if (!s.aborted && c.trabalhando) { this.diz('pensando'); } }
	}

	/* ---- conversar por voz ---- */
	novaDaTela() { const c = this.daTela; if (c?.trabalhando) { this.maestro.para(c); } const n = this.maestro.nova('Jarvis'); void this.ctx.workspaceState.update('jarvis', n.id).then(() => this.mostraConversa()); if (this.estado === 'erro') { this.diz(''); } return n; }
	conversa() {
		const M = this.maestro, id = this.ctx.workspaceState.get('jarvis'), c = M.conversa(id); if (c) { M.atual = c.id; void M.resumo(true); return c; }
		const n = M.nova('Jarvis'); void this.ctx.workspaceState.update('jarvis', n.id); return n;
	}
	async liga() {
		if (this.ligado) { this.desliga(); return; } this.calaDaTela(); if (!this.tela) { await this.painel.abre(); } this.ligado = true; const c = this.controle = new AbortController(), s = c.signal; let vazias = 0;
		const palavra = cfg().get('jarvis.palavra');
		try {
			while (!s.aborted) {
				let t = await this.ouve(s); if (s.aborted) { break; } if (!t) { if (++vazias >= (palavra ? 30 : 3)) { break; } continue; }
				if (palavra) { t = V.chamou(t, this.nome); if (t === null) { continue; } if (!t) { await this.fala('Pois não?', s); continue; } } vazias = 0;
				if (/^(jarvis\W*)?(pode )?(parar|para|desliga(r)?|encerra(r)?|tchau|obrigado,? (é|e) só isso)\W*$/i.test(t)) { break; }
				this.diz('pensando', t); const conversa = this.conversa(), antes = conversa.itens.length, vistos = new Set(); let perguntando = Promise.resolve();
				const ve = m => { const i = m.c === conversa.id && m.item?.estado === 'esperando' ? m.item : undefined; if (i && !vistos.has(i.id)) { vistos.add(i.id); perguntando = perguntando.then(() => this.respondePorVoz(conversa, i, s)); } }, aviso = this.maestro.evento(ve);
				try { await this.maestro.manda(t, { conversa }); await this.termina(conversa, s); await perguntando; } finally { aviso.dispose(); } if (s.aborted) { break; }
				const r = this.ultimaFala(conversa, antes); if (r) { await this.fala(r, s); }
			}
		} catch (e) { this.falha(e); } finally { if (this.controle === c) { this.ligado = false; if (this.estado !== 'erro') { this.diz(''); } } }
	}
	calaVoz() { this.calado = undefined; this.painel.posta({ t: 'cala' }); void this.naTela('cala'); this.falou?.(); }
	desliga() { this.controle?.abort(new Error('parado')); this.calaVoz(); this.ligado = false; this.diz(''); }
	/** Toca na tela do Jarvis, se ela esta aberta, ou no painel. Termina quando o som acaba ou alguem manda calar. */
	toca(o, sinal, limite) {
		return new Promise(ok => { const fim = () => { clearTimeout(r); if (this.falou === fim) { this.falou = undefined; } sinal?.removeEventListener('abort', fim); ok(); }, r = setTimeout(fim, limite); if (sinal?.aborted) { fim(); return; } this.falou = fim; sinal?.addEventListener('abort', fim, { once: true }); if (this.tela) { void this.naTela('fala', o).then(fim); } else { this.painel.posta({ t: 'fala', ...o }); } });
	}
	async fala(t, sinal, sempre) {
		const x = V.paraFalar(t, cfg().get('jarvis.falar') === 'tudo' ? 900 : 260); if (!x || (cfg().get('jarvis.falar') === 'nao' && !sempre)) { return; } this.diz('falando', x);
		const lingua = this.idioma(x), ritmo = cfg().get('jarvis.ritmo') || 1.05, sistema = y => this.toca({ texto: y, lingua, voz: cfg().get('jarvis.voz') || '', ritmo }, sinal, 4000 + y.length * 120);
		const chave = this.usaFish ? await this.chaveFish : ''; if (!chave) { return sistema(x); }
		// Uma frase toca enquanto a seguinte e feita. Se o Fish Audio falhar no meio, o resto sai pela voz do sistema.
		const l = F.emPartes(x), pede = i => { const p = i < l.length ? F.fala({ texto: l[i], voz: cfg().get('jarvis.vozFish') || '', modelo: cfg().get('jarvis.modeloFish'), ritmo, lingua: lingua.slice(0, 2).toLowerCase(), chave, sinal }) : undefined; p?.catch(() => { }); return p; };
		let prox = pede(0); const calou = this.calado = {};
		for (let i = 0; i < l.length && !sinal?.aborted && this.calado === calou; i++) {
			let som; try { som = await prox; } catch (e) { if (sinal?.aborted) { return; } this.log.warn(`Fish Audio: ${e.message}`); if (!this.avisouFish) { this.avisouFish = true; vscode.window.showWarningMessage(`${e.message} Por enquanto falo com a voz do sistema.`); } return sistema(l.slice(i).join(' ')); }
			if (sinal?.aborted || this.calado !== calou) { return; } prox = pede(i + 1); await this.toca({ som: Buffer.from(som).toString('base64'), texto: l[i] }, sinal, 90000);
		}
	}

	/* ---- acompanhar enquanto a pessoa programa ---- */
	vigia() {
		let t; const S = this.ctx.subscriptions, d = this.notas = vscode.languages.createDiagnosticCollection('Jarvis'); let ultima = 0; S.push(d);
		S.push(this.atividade.aoMudar(c => { const u = this.maestro.host.pasta && this.maestro.host.uri(c); if (u) { d.delete(u); } if (!cfg().get('jarvis.acompanhar')) { return; } clearTimeout(t); t = setTimeout(async () => { if (Date.now() - ultima < 120000 || this.maestro.conversas.some(x => x.trabalhando)) { return; } const desde = ultima || Date.now() - 600000; ultima = Date.now(); await this.olha(desde).catch(e => this.log.warn(`acompanhar: ${e.message}`)); }, 20000); }));
	}
	async olha(desde) {
		const codigo = await this.atividade.trechos(desde, 4); if (codigo.length < 80) { return; }
		const r = await this.maestro.pedeSo({ modelo: cfg().get('jarvis.modelo') || undefined, maximo: 1200, sistema: `You watch over the shoulder of a programmer. You get the excerpts they just edited. Report ONLY real defects that will break at run time or lose data: wrong condition, missing await, swapped arguments, unhandled null, injection, leaked secret. The code may be half written: ignore what is clearly unfinished. Never comment on style. Answer with at most 2 lines, each "path:line: message" with the message in ${cfg().get('idiomaDasRespostas') || 'Brazilian Portuguese'}, or exactly "OK".`, texto: codigo });
		for (const m of r.matchAll(/^[-*\s`]*([^\s:`]+):(\d+):\s*(.+)$/gm)) { const [, c, n, texto] = m; if (!codigo.includes(`path="${c}"`)) { continue; } const u = this.maestro.host.uri(c), doc = await vscode.workspace.openTextDocument(u), l = Math.min(doc.lineCount, +n) - 1; if (l < 0) { continue; } const x = new vscode.Diagnostic(doc.lineAt(l).range, texto.replace(/`$/, ''), vscode.DiagnosticSeverity.Information); x.source = 'Jarvis'; this.notas.set(u, [...(this.notas.get(u) ?? []), x]); }
	}
	async paraTela() { return { motor: cfg().get('jarvis.motor') || 'auto', prontos: await this.motores(), nomes: MOTORES, whisper: !!this.whisper(), pesos: maquina.existe && await this.temPesos(), falar: cfg().get('jarvis.falar'), palavra: !!cfg().get('jarvis.palavra'), acompanhar: !!cfg().get('jarvis.acompanhar'), nome: this.nome, fish: { tem: !!await this.chaveFish, voz: cfg().get('jarvis.vozFish') ? this.ctx.globalState.get('vozFish') ?? 'Voz escolhida' : '', modelos: F.MODELOS, origem: cfg().get('jarvis.vozDe') } }; }
}
module.exports = { Jarvis };
