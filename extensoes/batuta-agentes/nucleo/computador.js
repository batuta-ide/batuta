'use strict';
/**
 * O que o agente pode fazer no computador, fora do projeto. Vem desligado; ligado, cada acao espera um sim.
 * Nada aqui monta um comando em texto: programa e argumentos vao separados, e o que a pessoa pediu nunca vira codigo.
 */
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { limpaEnv, qual } = require('./maquina');
const SO = process.platform;

const roda = (p, a, { entra, limite = 20000, texto = true } = {}) => new Promise((ok, nao) => {
	const f = cp.execFile(p, a, { timeout: limite, maxBuffer: 5e7, windowsHide: true, env: limpaEnv({}), encoding: texto ? 'utf8' : 'buffer' }, (e, o, x) => e ? nao(new Error(String(x || e.message).trim().slice(0, 400))) : ok(o));
	f.stdin?.on('error', () => { }); f.stdin?.end(entra ?? '');
});
const ps = (codigo, vars = {}) => new Promise((ok, nao) => { cp.execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8;${codigo}`], { timeout: 20000, windowsHide: true, maxBuffer: 5e7, env: limpaEnv(Object.fromEntries(Object.entries(vars).map(([k, v]) => [`BATUTA_${k}`, String(v)]))) }, (e, o, x) => e ? nao(new Error(String(x || e.message).trim().slice(0, 400))) : ok(o)); });
/** AppleScript que recebe os valores por "argv": aspas no texto nao saem do lugar. */
const osa = (codigo, ...a) => roda('osascript', ['-e', `on run argv\n${codigo}\nend run`, ...a.map(String)]).catch(e => { throw /assistive|not allowed|-1719|-25211|1002/i.test(e.message) ? new Error('O macOS ainda não deixa a Batuta controlar o teclado e o mouse. Libere em Ajustes do Sistema, Privacidade e Segurança, Acessibilidade.') : e; });
const falta = n => { throw new Error(`Isto precisa do programa ${n}, que não achei neste computador.`); };

const TECLAS_MAC = { enter: 36, return: 36, tab: 48, space: 49, escape: 53, delete: 51, backspace: 51, left: 123, right: 124, down: 125, up: 126, home: 115, end: 119, pageup: 116, pagedown: 121 };
const MODS_MAC = { cmd: 'command down', command: 'command down', meta: 'command down', ctrl: 'control down', control: 'control down', alt: 'option down', option: 'option down', shift: 'shift down' };
const TECLAS_WIN = { enter: '{ENTER}', return: '{ENTER}', tab: '{TAB}', space: ' ', escape: '{ESC}', delete: '{DEL}', backspace: '{BACKSPACE}', left: '{LEFT}', right: '{RIGHT}', down: '{DOWN}', up: '{UP}', home: '{HOME}', end: '{END}', pageup: '{PGUP}', pagedown: '{PGDN}' };

const acoes = {
	async abrir(alvo) {
		if (/^[a-z][a-z\d+.-]*:/i.test(alvo) && !/^[a-z]:[\\/]/i.test(alvo) && !/^(https?|mailto|tel):/i.test(alvo)) { throw new Error('Só abro endereços http, https, mailto e tel.'); }
		const url = /^(https?|mailto|tel):/i.test(alvo), arq = !url && fs.existsSync(alvo);
		if (!url && alvo.startsWith('-')) { throw new Error('Nome inválido.'); }
		if (SO === 'darwin') { await roda('open', url || arq ? [alvo] : ['-a', alvo]); }
		else if (SO === 'win32') { await ps('Start-Process -FilePath $env:BATUTA_A', { A: alvo }); }
		else if (url || arq) { await roda(qual('xdg-open') || falta('xdg-open'), [alvo]); }
		else { const p = qual(alvo); if (!p) { throw new Error(`Não achei o programa ${alvo}.`); } cp.spawn(p, [], { detached: true, stdio: 'ignore', env: limpaEnv({}) }).unref(); }
		return `Aberto: ${alvo}`;
	},
	async aplicativos() {
		if (SO === 'darwin') { const l = []; for (const d of ['/Applications', '/System/Applications', '/System/Applications/Utilities', path.join(os.homedir(), 'Applications')]) { try { l.push(...fs.readdirSync(d).filter(x => x.endsWith('.app')).map(x => x.slice(0, -4))); } catch { /* pasta que nao existe */ } } return [...new Set(l)].sort().join('\n'); }
		if (SO === 'win32') { return ps('Get-StartApps | Sort-Object Name | ForEach-Object { $_.Name }'); }
		const l = []; for (const d of ['/usr/share/applications', path.join(os.homedir(), '.local/share/applications')]) { try { l.push(...fs.readdirSync(d).filter(x => x.endsWith('.desktop')).map(x => x.slice(0, -8))); } catch { /* idem */ } } return [...new Set(l)].sort().join('\n');
	},
	async janelas() {
		if (SO === 'darwin') { return osa('tell application "System Events" to set l to name of every application process whose background only is false\nset AppleScript\'s text item delimiters to linefeed\nreturn l as text'); }
		if (SO === 'win32') { return ps('Get-Process | Where-Object { $_.MainWindowTitle } | ForEach-Object { "$($_.ProcessName): $($_.MainWindowTitle)" }'); }
		return roda(qual('wmctrl') || falta('wmctrl'), ['-l']);
	},
	async foto() {
		const d = fs.mkdtempSync(path.join(os.tmpdir(), 'batuta-foto-')), png = path.join(d, 't.png'), jpg = path.join(d, 't.jpg');
		try {
			if (SO === 'darwin') { await roda('screencapture', ['-x', '-m', png]).catch(() => { throw new Error('O macOS ainda não deixa a Batuta ver a tela. Libere em Ajustes do Sistema, Privacidade e Segurança, Gravação de Tela.'); }); await roda('sips', ['-Z', '1568', '-s', 'format', 'jpeg', '-s', 'formatOptions', '70', png, '--out', jpg]); return { formato: 'image/jpeg', dados: fs.readFileSync(jpg).toString('base64') }; }
			if (SO === 'win32') { await ps('Add-Type -AssemblyName System.Windows.Forms,System.Drawing;$b=[Windows.Forms.Screen]::PrimaryScreen.Bounds;$i=New-Object Drawing.Bitmap $b.Width,$b.Height;$g=[Drawing.Graphics]::FromImage($i);$g.CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size);$i.Save($env:BATUTA_A,[Drawing.Imaging.ImageFormat]::Jpeg)', { A: jpg }); return { formato: 'image/jpeg', dados: fs.readFileSync(jpg).toString('base64') }; }
			const p = ['gnome-screenshot', 'grim', 'scrot', 'import'].map(n => [n, qual(n)]).find(x => x[1]); if (!p) { falta('gnome-screenshot, grim ou scrot'); }
			await roda(p[1], p[0] === 'gnome-screenshot' ? ['-f', png] : p[0] === 'import' ? ['-window', 'root', png] : [png]); return { formato: 'image/png', dados: fs.readFileSync(png).toString('base64') };
		} finally { fs.rmSync(d, { recursive: true, force: true }); }
	},
	async avisar(texto, titulo = 'Batuta') {
		if (SO === 'darwin') { await osa('display notification (item 1 of argv) with title (item 2 of argv)', texto, titulo); }
		else if (SO === 'win32') { await ps('Add-Type -AssemblyName System.Windows.Forms,System.Drawing;$n=New-Object Windows.Forms.NotifyIcon;$n.Icon=[Drawing.SystemIcons]::Information;$n.Visible=$true;$n.ShowBalloonTip(6000,$env:BATUTA_T,$env:BATUTA_A,"Info");Start-Sleep 6;$n.Dispose()', { A: texto, T: titulo }); }
		else { await roda(qual('notify-send') || falta('notify-send'), ['--', titulo, texto]); }
		return 'Aviso mostrado.';
	},
	async copiado() { return SO === 'darwin' ? roda('pbpaste', []) : SO === 'win32' ? ps('Get-Clipboard -Raw') : roda(qual('wl-paste') || qual('xclip') || falta('xclip'), qual('wl-paste') ? ['-n'] : ['-selection', 'clipboard', '-o']); },
	async copiar(texto) { if (SO === 'darwin') { await roda('pbcopy', [], { entra: texto }); } else if (SO === 'win32') { await ps('Set-Clipboard -Value $env:BATUTA_A', { A: texto }); } else { await roda(qual('wl-copy') || qual('xclip') || falta('xclip'), qual('wl-copy') ? [] : ['-selection', 'clipboard'], { entra: texto }); } return 'Copiado.'; },
	async digitar(texto) {
		if (SO === 'darwin') { await osa('tell application "System Events" to keystroke (item 1 of argv)', texto); }
		else if (SO === 'win32') { await ps('Add-Type -AssemblyName System.Windows.Forms;[Windows.Forms.SendKeys]::SendWait($env:BATUTA_A)', { A: texto.replace(/[+^%~(){}[\]]/g, '{$&}').replace(/\n/g, '{ENTER}') }); }
		else { await roda(qual('xdotool') || falta('xdotool'), ['type', '--', texto]); }
		return 'Digitado.';
	},
	async tecla(combo) {
		const l = String(combo).toLowerCase().split('+').map(x => x.trim()).filter(Boolean), t = l.pop() ?? ''; if (l.some(x => !(x in MODS_MAC)) || !(t in TECLAS_MAC || t.length === 1)) { throw new Error('Escreva como cmd+s, ctrl+shift+p, enter ou down.'); }
		if (SO === 'darwin') { const m = l.length ? ` using {${l.map(x => MODS_MAC[x]).join(', ')}}` : ''; await (t in TECLAS_MAC ? osa(`tell application "System Events" to key code ${TECLAS_MAC[t]}${m}`) : osa(`tell application "System Events" to keystroke (item 1 of argv)${m}`, t)); }
		else if (SO === 'win32') { await ps('Add-Type -AssemblyName System.Windows.Forms;[Windows.Forms.SendKeys]::SendWait($env:BATUTA_A)', { A: l.map(x => ({ ctrl: '^', control: '^', cmd: '^', command: '^', meta: '^', alt: '%', option: '%', shift: '+' })[x]).join('') + (TECLAS_WIN[t] ?? t.replace(/[+^%~(){}[\]]/, '{$&}')) }); }
		else { await roda(qual('xdotool') || falta('xdotool'), ['key', '--', [...l.map(x => ({ cmd: 'super', command: 'super', meta: 'super', control: 'ctrl', option: 'alt' })[x] ?? x), { enter: 'Return', return: 'Return', escape: 'Escape', backspace: 'BackSpace', delete: 'Delete', pageup: 'Prior', pagedown: 'Next', up: 'Up', down: 'Down', left: 'Left', right: 'Right', tab: 'Tab', home: 'Home', end: 'End' }[t] ?? t].join('+')]); }
		return 'Tecla enviada.';
	},
	async clicar(x, y) {
		x = Math.round(Number(x)); y = Math.round(Number(y)); if (!(x >= 0 && y >= 0 && x < 20000 && y < 20000)) { throw new Error('Diga x e y em pontos da tela.'); }
		if (SO === 'darwin') { await osa('tell application "System Events" to click at {(item 1 of argv) as integer, (item 2 of argv) as integer}', x, y); }
		else if (SO === 'win32') { await ps('Add-Type -MemberDefinition \'[DllImport("user32.dll")] public static extern bool SetCursorPos(int x,int y);[DllImport("user32.dll")] public static extern void mouse_event(int f,int x,int y,int d,int e);\' -Name M -Namespace B;[B.M]::SetCursorPos([int]$env:BATUTA_X,[int]$env:BATUTA_Y)|Out-Null;[B.M]::mouse_event(2,0,0,0,0);[B.M]::mouse_event(4,0,0,0,0)', { X: x, Y: y }); }
		else { await roda(qual('xdotool') || falta('xdotool'), ['mousemove', String(x), String(y), 'click', '1']); }
		return `Clique em ${x}, ${y}.`;
	},
};
module.exports = { existe: true, acoes };
