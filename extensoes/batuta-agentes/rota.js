'use strict';
/** Pastas que a Batuta poe no PATH dos terminais. O editor guarda uma mudanca so por variavel: quem quiser entrar passa por aqui. */
const pastas = new Map(), sep = () => process.platform === 'win32' ? ';' : ':';
function poeNoCaminho(ctx, pasta, antes) {
	pastas.set(pasta, !!antes); const v = ctx.environmentVariableCollection, l = [...pastas].sort((a, b) => b[1] - a[1]).map(x => x[0]), o = { applyAtProcessCreation: true, applyAtShellIntegration: true };
	v.persistent = false; v.description = 'Os comandos da Batuta: aft e batuta-ctl';
	if (l.some(x => pastas.get(x))) { v.prepend('PATH', l.map(x => x + sep()).join(''), o); } else { v.append('PATH', l.map(x => sep() + x).join(''), o); }
}
module.exports = { poeNoCaminho };
