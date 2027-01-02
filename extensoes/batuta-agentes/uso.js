'use strict';
const vscode = require('vscode');
const maquina = require('./nucleo/maquina');
const C = require('./nucleo/consumo');
const S = vscode.QuickPickItemKind.Separator, hora = t => new Date(t).toLocaleString('pt-BR', { weekday: 'short', hour: '2-digit', minute: '2-digit' });
const traco = p => '█'.repeat(Math.round(p / 10)) + '░'.repeat(10 - Math.round(p / 10));
const janela = m => m >= 1440 ? `${Math.round(m / 1440)} dias` : m >= 60 ? `${Math.round(m / 60)} horas` : 'janela atual';

/** Quanto cada conta usou. O canto de baixo mostra so o que passou pela Batuta; os outros programas sao lidos quando a pessoa abre. */
class Uso {
	constructor(ctx, maestro) { Object.assign(this, { ctx, maestro }); if (!C.existe) { return; } const b = this.barra = vscode.window.createStatusBarItem('batuta.uso', vscode.StatusBarAlignment.Right, 89); b.name = 'Consumo de IA'; b.command = 'batuta.uso'; ctx.subscriptions.push(b, maestro.evento(m => { if (m.t === 'estado' || m.t === 'terminou') { this.pinta(); } })); this.pinta(); }
	batuta() { return C.daBatuta(this.ctx.globalState.get('gasto', {}), new Date().toLocaleDateString('sv')); }
	pinta() { const { hoje } = this.batuta(), n = hoje.entrada + hoje.saida; if (!n) { this.barra.hide(); return; } this.barra.text = `$(graph) ${C.curto(n)}`; this.barra.tooltip = `Hoje, pela Batuta: ${C.curto(hoje.entrada)} de entrada e ${C.curto(hoje.saida)} de saída, em ${hoje.vezes} ${hoje.vezes > 1 ? 'pedidos' : 'pedido'}.`; this.barra.show(); }
	async abre() {
		if (!C.existe) { return; } const q = vscode.window.createQuickPick(); q.title = 'Consumo de IA, em tokens'; q.placeholder = 'Lido só neste computador. Nada sai daqui.'; q.busy = true; const d = this.batuta(), sep = label => ({ label, kind: S }), um = x => `${C.curto(x.entrada)} de entrada, ${C.curto(x.saida)} de saída${x.guardado ? `, ${C.curto(x.guardado)} lidos do cache` : ''}`;
		const daqui = [sep('Pela Batuta'), { label: '$(calendar) Hoje', description: d.hoje.vezes ? um(d.hoje) : 'nada ainda' }, { label: '$(history) Sete dias', description: d.semana.vezes ? um(d.semana) : 'nada ainda' }, ...Object.entries(d.modelos).sort((a, b) => b[1].entrada + b[1].saida - a[1].entrada - a[1].saida).slice(0, 8).map(([n, x]) => ({ label: `$(symbol-misc) ${this.maestro.nomeDoModelo(n) || n}`, description: um(x) }))];
		q.items = [...daqui, sep('Nos programas de terminal'), { label: '$(loading~spin) Lendo Claude Code e Codex' }]; let aberta = true; q.onDidHide(() => { aberta = false; q.dispose(); }); q.onDidAccept(() => q.hide()); q.show();
		const casa = maquina.casa(), [cl, cx] = await Promise.all([C.claude(casa).catch(() => null), C.codex(casa).catch(() => null)]); if (!aberta) { return; } q.busy = false;
		q.items = [...daqui, sep('Claude Code neste computador'), ...(cl ? [{ label: '$(watch) Últimas 5 horas', description: cl.cinco.vezes ? um(cl.cinco) : 'nada' }, { label: '$(history) Sete dias', description: um(cl.semana) }, ...Object.entries(cl.modelos).map(([n, x]) => ({ label: `$(symbol-misc) ${n}`, description: um(x) })), { label: '$(info) O quanto falta do plano', description: 'só o Claude Code sabe: escreva /usage nele' }] : [{ label: '$(circle-slash) Sem uso nos últimos sete dias' }]),
			sep('Codex neste computador'), ...(cx ? [...cx.limites.map(x => ({ label: `$(dashboard) ${traco(x.usado)} ${Math.round(x.usado)}%`, description: `do limite de ${janela(x.janela)}${x.volta ? `, volta ${hora(x.volta)}` : ''}` })), { label: '$(info) Registro mais novo', description: hora(cx.quando) }] : [{ label: '$(circle-slash) Sem registro de limite nos últimos sete dias' }])];
	}
}
module.exports = { Uso };
