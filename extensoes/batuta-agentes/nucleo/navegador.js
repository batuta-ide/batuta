'use strict';
/**
 * O navegador dos agentes: um Chrome (ou Edge, Brave, Chromium) da propria pessoa, com um perfil separado, sem as contas dela.
 * A conversa vai por um cano entre os dois programas, e nao por uma porta de rede: nenhum outro programa consegue entrar.
 */
const cp = require('child_process');
const fs = require('fs');
const path = require('path');
const { limpaEnv, qual } = require('./maquina');

const TECLAS = { enter: ['Enter', 13, '\r'], tab: ['Tab', 9], escape: ['Escape', 27], backspace: ['Backspace', 8], delete: ['Delete', 46], arrowup: ['ArrowUp', 38], arrowdown: ['ArrowDown', 40], arrowleft: ['ArrowLeft', 37], arrowright: ['ArrowRight', 39], pageup: ['PageUp', 33], pagedown: ['PageDown', 34], home: ['Home', 36], end: ['End', 35], space: [' ', 32, ' '] };

function acha(preferido) {
	if (preferido) { return fs.existsSync(preferido) ? preferido : ''; }
	const l = process.platform === 'darwin' ? ['Google Chrome', 'Microsoft Edge', 'Brave Browser', 'Chromium', 'Google Chrome Canary'].flatMap(n => ['/Applications', path.join(process.env.HOME ?? '', 'Applications')].map(p => `${p}/${n}.app/Contents/MacOS/${n}`))
		: process.platform === 'win32' ? [process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap(p => ['Google\\Chrome\\Application\\chrome.exe', 'Microsoft\\Edge\\Application\\msedge.exe', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe', 'Chromium\\Application\\chrome.exe'].map(x => path.join(p, x)))
			: [];
	const p = l.find(x => fs.existsSync(x)); if (p) { return p; }
	for (const n of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'brave-browser']) { const x = qual(n); if (x) { return x; } }
	return '';
}

/** Roda dentro da pagina, num mundo separado: a pagina nao ve nem muda o que esta aqui. */
const NA_PAGINA = `(() => {
	const B = globalThis.__batuta ??= { n: 0, por: new Map(), de: new WeakMap() };
	const ve = e => { const r = e.getBoundingClientRect(), s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0'; };
	const curto = (t, n = 160) => String(t ?? '').replace(/\\s+/g, ' ').trim().slice(0, n);
	const nome = e => curto(e.getAttribute('aria-label') || (e.getAttribute('aria-labelledby') ?? '').split(' ').map(i => document.getElementById(i)?.textContent ?? '').join(' ').trim() || (e.labels?.[0]?.textContent) || (/^(INPUT|TEXTAREA|SELECT)$/.test(e.tagName) ? '' : e.innerText) || e.getAttribute('placeholder') || e.title || e.alt || e.querySelector?.('img[alt]')?.alt || e.getAttribute('name') || '');
	const segredo = e => e.type === 'password' || /^cc-|current-password|new-password|one-time-code/.test(e.autocomplete || '');
	const papel = e => { const r = e.getAttribute('role'); if (r) { return r; } switch (e.tagName) { case 'A': return e.href ? 'link' : ''; case 'BUTTON': case 'SUMMARY': return 'button'; case 'SELECT': return 'select'; case 'TEXTAREA': return 'textbox'; case 'INPUT': return e.type === 'hidden' ? '' : /^(button|submit|reset|image)$/.test(e.type) ? 'button' : /^(checkbox|radio)$/.test(e.type) ? e.type : 'textbox'; } return e.isContentEditable && !e.parentElement?.isContentEditable ? 'textbox' : typeof e.onclick === 'function' ? 'button' : ''; };
	const ATIVO = /^(link|button|select|textbox|checkbox|radio|tab|menuitem|option|switch|combobox|searchbox|slider|menuitemcheckbox|treeitem)$/;
	const ref = e => { let n = B.de.get(e); if (!n) { n = ++B.n; B.de.set(e, n); B.por.set(n, new WeakRef(e)); } return n; };
	B.pega = n => { const e = B.por.get(n)?.deref(); return e?.isConnected ? e : null; };
	B.info = n => { const e = B.pega(n); return e ? { papel: papel(e), nome: nome(e), segredo: segredo(e), envia: e.type === 'submit' || (e.tagName === 'BUTTON' && !!e.form && e.type !== 'button') } : null; };
	B.ponto = n => { const e = B.pega(n); if (!e) { return null; } e.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }); const r = e.getClientRects()[0] ?? e.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2; let a = document.elementFromPoint(x, y); while (a?.shadowRoot) { const d = a.shadowRoot.elementFromPoint(x, y); if (!d || d === a) { break; } a = d; } const livre = !!a && (e === a || e.contains(a) || a.contains(e) || [...(e.labels ?? [])].some(l => l.contains(a))); return { x, y, livre, tapa: livre || !a ? '' : curto(a.innerText || a.tagName, 60) }; };
	B.foca = (n, limpa) => { const e = B.pega(n); if (!e) { return false; } e.focus(); if (limpa) { if (e.select) { e.select(); } else { getSelection().selectAllChildren(e); } } return true; };
	B.noSegredo = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) { a = a.shadowRoot.activeElement; } return !!a && segredo(a); };
	B.escolhe = (n, v) => { const e = B.pega(n); if (!e || e.tagName !== 'SELECT') { return null; } const o = [...e.options].find(x => x.value === v || curto(x.textContent) === curto(v)); if (!o) { return [...e.options].map(x => curto(x.textContent, 60)).slice(0, 60); } e.value = o.value; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return true; };
	B.le = max => {
		const o = []; let t = 0, cheio = false; const poe = x => { if (!x || cheio) { return; } if ((t += x.length + 1) > max) { cheio = true; return; } o.push(x); };
		let solto = ''; const despeja = () => { const x = curto(solto, 600); solto = ''; if (x) { poe(x); } };
		const anda = (n, f) => {
			if (cheio) { return; }
			if (n.nodeType === 3) { solto += n.textContent + ' '; return; }
			if (n.nodeType !== 1 || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|svg|HEAD)$/.test(n.tagName) || n.getAttribute('aria-hidden') === 'true') { return; }
			const s = getComputedStyle(n); if (s.display === 'none' || s.visibility === 'hidden') { return; }
			const p = papel(n), bloco = !/^inline/.test(s.display);
			if (ATIVO.test(p) && ve(n)) {
				despeja(); let x = '[' + ref(n) + '] ' + p + ' "' + nome(n) + '"';
				if (p === 'link') { const h = n.getAttribute('href') || ''; if (h && !h.startsWith('javascript')) { x += ' -> ' + h.slice(0, 120); } }
				if (/^(textbox|searchbox|combobox)$/.test(p)) { x += segredo(n) ? ' (secret field: only the user fills it)' : ' value="' + curto(n.value ?? n.innerText, 120) + '"' + (n.type && n.type !== 'text' ? ' type=' + n.type : ''); }
				if (p === 'select') { x += ' value="' + curto(n.selectedOptions?.[0]?.textContent, 60) + '" options: ' + [...n.options].slice(0, 25).map(y => curto(y.textContent, 40)).join(' | '); }
				if (/^(checkbox|radio|switch)$/.test(p)) { x += (n.checked ?? n.getAttribute('aria-checked') === 'true') ? ' (on)' : ' (off)'; }
				if (n.disabled || n.getAttribute('aria-disabled') === 'true') { x += ' (disabled)'; } if (n.getAttribute('aria-expanded')) { x += ' expanded=' + n.getAttribute('aria-expanded'); }
				poe(x); return;
			}
			if (/^H[1-6]$/.test(n.tagName)) { despeja(); poe('#'.repeat(+n.tagName[1]) + ' ' + curto(n.innerText, 200)); if (!n.querySelector('a,button')) { return; } }
			if (n.tagName === 'IMG') { if (n.alt) { solto += '(image: ' + curto(n.alt, 80) + ') '; } return; }
			if (n.tagName === 'IFRAME') { despeja(); let d = null; try { d = n.contentDocument; } catch { } if (d?.body) { poe('--- frame ---'); anda(d.body); despeja(); poe('--- end of frame ---'); } else { poe('(frame from another site: ' + (n.title || n.src || '').slice(0, 100) + ')'); } return; }
			if (bloco) { despeja(); } if (n.tagName === 'LI') { solto += '- '; } if (n.tagName === 'TD' || n.tagName === 'TH') { solto += '| '; }
			for (const c of (n.shadowRoot ?? n).childNodes) { anda(c); }
			if (bloco && !/^(TD|TH)$/.test(n.tagName)) { despeja(); }
		};
		if (document.body) { anda(document.body); despeja(); }
		return { titulo: document.title, url: location.href, texto: o.join('\\n'), cheio, rola: Math.round(scrollY), alto: document.documentElement.scrollHeight, tela: innerHeight };
	};
	return true;
})()`;

class Navegador {
	/** o: {pasta, programa, escondido, largura, altura, aoMudar} */
	constructor(o) { Object.assign(this, { o, id: 0, espera: new Map(), paginas: new Map(), atual: '', console: [], avisos: [] }); }
	get aberto() { return !!this.p && this.p.exitCode === null; }
	get url() { return this.paginas.get(this.atual)?.url ?? ''; }
	get programa() { return acha(this.o.programa); }

	async liga() {
		if (this.aberto && this.atual) { return; }
		if (this.ligando) { return this.ligando; }
		return this.ligando = this.abre().finally(() => { this.ligando = null; });
	}
	async abre() {
		const prog = this.programa; if (!prog) { throw new Error('Não achei o Chrome, o Edge, o Brave nem o Chromium neste computador. Instale um deles, ou diga onde está em batuta.navegador.programa.'); }
		this.fecha(); await fs.promises.mkdir(this.o.pasta, { recursive: true });
		const p = this.p = cp.spawn(prog, ['--remote-debugging-pipe', `--user-data-dir=${this.o.pasta}`, '--no-first-run', '--no-default-browser-check', '--disable-sync', '--disable-features=Translate,MediaRouter', '--password-store=basic', '--use-mock-keychain', `--window-size=${this.o.largura ?? 1280},${this.o.altura ?? 860}`, ...(this.o.escondido ? ['--headless=new'] : []), 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], env: limpaEnv({}), windowsHide: false });
		let sobra = '', erro = ''; p.stderr.on('data', d => { erro = (erro + d).slice(-600); });
		p.stdio[4].setEncoding('utf8').on('data', d => { sobra += d; let i; while ((i = sobra.indexOf('\0')) >= 0) { const l = sobra.slice(0, i); sobra = sobra.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; } this.chegou(m); } });
		p.stdio[3].on('error', () => { }); p.stdio[4].on('error', () => { });
		const caiu = m => { if (this.p !== p) { return; } this.p = null; this.paginas.clear(); this.atual = ''; for (const e of this.espera.values()) { e.nao(new Error(m)); } this.espera.clear(); this.o.aoMudar?.(); };
		p.on('error', e => caiu(e.message)); p.on('exit', () => caiu(`O navegador fechou. ${/already running|SingletonLock|ProcessSingleton/i.test(erro) ? 'Ele já está aberto em outra janela da Batuta.' : ''}`.trim()));
		await this.pede('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => { });
		await this.pede('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: true });
		await this.pede('Target.setDiscoverTargets', { discover: true });
		for (let i = 0; i < 100 && !this.atual; i++) { await new Promise(r => setTimeout(r, 50)); }
		if (!this.atual) { throw new Error('O navegador abriu sem nenhuma página.'); }
		this.o.aoMudar?.();
	}
	pede(method, params = {}, sessao, limite = 30000) {
		if (!this.aberto) { return Promise.reject(new Error('O navegador não está aberto.')); }
		const id = ++this.id;
		return new Promise((ok, nao) => {
			const t = setTimeout(() => { this.espera.delete(id); nao(new Error('O navegador demorou demais para responder.')); }, limite);
			this.espera.set(id, { ok: v => { clearTimeout(t); ok(v); }, nao: e => { clearTimeout(t); nao(e); } });
			this.p.stdio[3].write(JSON.stringify({ id, method, params, ...(sessao ? { sessionId: sessao } : {}) }) + '\0');
		});
	}
	na(method, params, limite) { return this.pede(method, params, this.atual, limite); }
	chegou(m) {
		if (m.id) { const e = this.espera.get(m.id); this.espera.delete(m.id); if (e) { if (m.error) { e.nao(new Error(m.error.message)); } else { e.ok(m.result); } } return; }
		const s = m.sessionId, p = m.params ?? {}, g = this.paginas.get(s);
		switch (m.method) {
			case 'Target.attachedToTarget': {
				if (p.targetInfo.type !== 'page') { return; }
				this.paginas.set(p.sessionId, { alvo: p.targetInfo.targetId, url: p.targetInfo.url, titulo: p.targetInfo.title, pedidos: 0 }); this.atual = p.sessionId;
				for (const x of ['Page.enable', 'Runtime.enable', 'Network.enable', 'Log.enable']) { this.pede(x, {}, p.sessionId).catch(() => { }); }
				return;
			}
			case 'Target.detachedFromTarget': this.paginas.delete(p.sessionId); if (this.atual === p.sessionId) { this.atual = [...this.paginas.keys()].at(-1) ?? ''; } return;
			case 'Target.targetInfoChanged': for (const x of this.paginas.values()) { if (x.alvo === p.targetInfo.targetId) { x.url = p.targetInfo.url; x.titulo = p.targetInfo.title; } } this.o.aoMudar?.(); return;
			case 'Page.frameNavigated': if (g && !p.frame.parentId) { g.url = p.frame.url; g.mundo = undefined; } return;
			case 'Page.loadEventFired': if (g) { g.carregou = true; } return;
			case 'Page.javascriptDialogOpening': this.avisos.push(`The page opened a dialog (${p.type}): "${String(p.message).slice(0, 300)}". It was ${p.type === 'alert' || p.type === 'beforeunload' ? 'closed' : 'answered with Cancel'}.`); this.pede('Page.handleJavaScriptDialog', { accept: p.type === 'alert' || p.type === 'beforeunload' }, s).catch(() => { }); return;
			case 'Network.requestWillBeSent': if (g) { g.pedidos++; } return;
			case 'Network.loadingFinished': if (g) { g.pedidos = Math.max(0, g.pedidos - 1); } return;
			case 'Network.loadingFailed': if (g) { g.pedidos = Math.max(0, g.pedidos - 1); } if (!p.canceled && p.errorText) { this.anota('network', p.errorText); } return;
			case 'Network.responseReceived': if (p.response.status >= 400) { this.anota('network', `${p.response.status} ${p.response.url.slice(0, 200)}`); } return;
			case 'Runtime.consoleAPICalled': this.anota(p.type, p.args.map(a => a.value ?? a.description ?? a.type).join(' ')); return;
			case 'Runtime.exceptionThrown': this.anota('exception', p.exceptionDetails.exception?.description ?? p.exceptionDetails.text); return;
			case 'Log.entryAdded': if (p.entry.level === 'error' && p.entry.source !== 'network') { this.anota('error', p.entry.text); } return;
		}
	}
	anota(tipo, t) { this.console.push(`[${tipo}] ${String(t).replace(/\s+/g, ' ').slice(0, 500)}`); if (this.console.length > 300) { this.console.shift(); } }

	async roda(expressao) {
		const g = this.paginas.get(this.atual); if (!g) { throw new Error('Nenhuma página aberta. Use a ação "open" primeiro.'); }
		for (let i = 0; ; i++) {
			try {
				if (!g.mundo) { const q = (await this.na('Page.getFrameTree')).frameTree.frame.id; g.mundo = (await this.na('Page.createIsolatedWorld', { frameId: q, worldName: 'batuta' })).executionContextId; await this.na('Runtime.evaluate', { expression: NA_PAGINA, contextId: g.mundo }); }
				const r = await this.na('Runtime.evaluate', { expression: expressao, contextId: g.mundo, returnByValue: true, awaitPromise: true });
				if (r.exceptionDetails) { throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); } return r.result.value;
			} catch (e) { if (i < 3 && /context|navigated|Cannot find/i.test(e.message)) { g.mundo = undefined; await new Promise(r => setTimeout(r, 250)); continue; } throw e; }
		}
	}
	/** Espera a pagina assentar: carregada e sem pedidos por um instante, com um teto. */
	async assenta(max = 8000, sinal) {
		const fim = Date.now() + max; let calmo = 0; await new Promise(r => setTimeout(r, 120));
		while (Date.now() < fim && calmo < 3 && !sinal?.aborted) { const g = this.paginas.get(this.atual); calmo = g && g.pedidos <= 0 ? calmo + 1 : 0; await new Promise(r => setTimeout(r, 120)); }
	}
	async vai(url, sinal) {
		await this.liga(); if (!url || url === 'about:blank') { return this.le(); } const u = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(url) ? url : `${/^(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(url) ? 'http' : 'https'}://${url}`);
		if (!/^https?:$/.test(u.protocol)) { throw new Error('O navegador dos agentes só abre endereços http e https.'); }
		const r = await this.na('Page.navigate', { url: u.href }, 45000); if (r.errorText && !/ERR_ABORTED/.test(r.errorText)) { throw new Error(`Não abriu: ${r.errorText}`); }
		await this.assenta(12000, sinal); return this.le();
	}
	async le(max = 24000) {
		const r = await this.roda(`__batuta.le(${Number(max)})`), a = this.avisos.splice(0), abas = this.paginas.size;
		return `URL: ${r.url}\nTitle: ${r.titulo}\nScroll: ${r.rola} of ${Math.max(0, r.alto - r.tela)}${abas > 1 ? `\nTabs open: ${abas} (this is the newest)` : ''}\n${a.length ? a.join('\n') + '\n' : ''}\n${r.texto || '(no visible text)'}${r.cheio ? '\n[cut: the page is longer]' : ''}`;
	}
	info(ref) { return this.roda(`__batuta.info(${Number(ref)})`); }
	async precisa(ref) { const i = await this.info(ref); if (!i) { throw new Error(`O elemento [${ref}] não existe mais. Leia a página de novo.`); } return i; }
	async clica(ref, sinal) {
		await this.precisa(ref); let q; for (let i = 0; i < 10; i++) { q = await this.roda(`__batuta.ponto(${Number(ref)})`); if (q?.livre) { break; } await new Promise(r => setTimeout(r, 150)); }
		if (!q) { throw new Error('O elemento sumiu da página.'); } if (!q.livre) { throw new Error(`O elemento está coberto por "${q.tapa}". Feche o que está na frente primeiro.`); }
		for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) { await this.na('Input.dispatchMouseEvent', { type, x: q.x, y: q.y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 }); }
		await this.assenta(8000, sinal);
	}
	async escreve(ref, texto, { envia, sinal } = {}) {
		const i = await this.precisa(ref); if (i.segredo) { throw new Error('Este campo guarda senha, código ou cartão: só a pessoa preenche. Peça a ela para escrever na janela do navegador e avisar quando terminar.'); }
		if (!await this.roda(`__batuta.foca(${Number(ref)}, true)`)) { throw new Error('O campo sumiu da página.'); }
		if (texto) { await this.na('Input.insertText', { text: String(texto) }); } else { await this.tecla('Backspace'); }
		if (envia) { await this.tecla('Enter'); } await this.assenta(envia ? 8000 : 1500, sinal);
	}
	async tecla(nome) {
		const [ultima, ...mods] = String(nome).split('+').reverse(), m = mods.reduce((s, x) => s | ({ alt: 1, control: 2, ctrl: 2, meta: 4, cmd: 4, shift: 8 }[x.toLowerCase()] ?? 0), 0), t = TECLAS[ultima.toLowerCase()];
		const k = t ? { key: t[0], code: t[0] === ' ' ? 'Space' : t[0], windowsVirtualKeyCode: t[1], text: t[2] } : { key: ultima, text: m & 6 ? undefined : ultima, windowsVirtualKeyCode: ultima.toUpperCase().charCodeAt(0) };
		if (!t && ultima.length !== 1) { throw new Error(`Tecla desconhecida: ${ultima}. Use Enter, Tab, Escape, setas, PageDown ou uma letra.`); }
		if (!t && await this.roda('__batuta.noSegredo()')) { throw new Error('Este campo guarda senha, código ou cartão: só a pessoa preenche.'); }
		await this.na('Input.dispatchKeyEvent', { type: k.text ? 'keyDown' : 'rawKeyDown', modifiers: m, ...k }); await this.na('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: m, ...k, text: undefined });
	}
	async escolhe(ref, v) { const r = await this.roda(`__batuta.escolhe(${Number(ref)}, ${JSON.stringify(String(v))})`); if (r === null) { throw new Error('Este elemento não é uma lista de opções.'); } if (r !== true) { throw new Error(`A opção não existe. As que existem: ${r.join(' | ')}`); } await this.assenta(3000); }
	async rola(y) { await this.roda(`scrollBy({ top: ${Math.max(-20000, Math.min(20000, Number(y) || 0))}, behavior: 'instant' })`); await this.assenta(1500); }
	async volta() { const h = await this.na('Page.getNavigationHistory'), e = h.entries[h.currentIndex - 1]; if (!e) { throw new Error('Não há página anterior.'); } await this.na('Page.navigateToHistoryEntry', { entryId: e.id }); await this.assenta(8000); }
	async esperaTexto(t, max, sinal) { const fim = Date.now() + max; while (Date.now() < fim) { if (sinal?.aborted) { throw new Error('parado'); } if (await this.roda(`(document.body?.innerText ?? '').includes(${JSON.stringify(String(t))})`)) { return true; } await new Promise(r => setTimeout(r, 250)); } return false; }
	async tamanho(l, a) { await this.na('Emulation.setDeviceMetricsOverride', { width: Math.max(280, Math.min(3000, l)), height: Math.max(300, Math.min(3000, a)), deviceScaleFactor: 1, mobile: l < 600 }); await this.assenta(2500); }
	async foto() { const r = await this.na('Page.captureScreenshot', { format: 'jpeg', quality: 72, optimizeForSpeed: true }); return { formato: 'image/jpeg', dados: r.data }; }
	fecha() { const p = this.p; this.p = null; this.paginas.clear(); this.atual = ''; for (const e of this.espera.values()) { e.nao(new Error('O navegador foi fechado.')); } this.espera.clear(); if (p && p.exitCode === null) { p.kill(); } this.o.aoMudar?.(); }
}
module.exports = { existe: true, Navegador, acha };
