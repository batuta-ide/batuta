'use strict';
/**
 * O estado global do editor, sem perder gravacao.
 * No VS Code, o que se grava volta do disco uns 200 ms depois e troca o objeto inteiro. Quem gravou outra chave nesse meio tempo ve o valor
 * sumir, e a gravacao seguinte leva a falta para o disco. Aqui o que foi gravado ha pouco vale mais do que o que volta, e e reposto se sumir.
 */
const copia = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
function semPerder(real, { ritmo = 400, calma = 5, limite = 30 } = {}) {
	const novos = new Map(); let relogio;
	const igual = (k, v) => JSON.stringify(real.get(k)) === JSON.stringify(v), repoe = menos => [...novos].filter(([k, x]) => k !== menos && !igual(k, x.v)).map(([k, x]) => { x.certo = 0; return real.update(k, copia(x.v)); });
	const confere = () => {
		relogio = undefined; for (const p of repoe()) { Promise.resolve(p).catch(() => { }); }
		for (const [k, x] of novos) { if (++x.certo > calma || ++x.voltas > limite) { novos.delete(k); } } if (novos.size) { marca(); }
	}, marca = () => { relogio ??= setTimeout(confere, ritmo); relogio.unref?.(); };
	return {
		keys: () => [...new Set([...real.keys(), ...novos.keys()])].filter(k => !novos.has(k) || novos.get(k).v !== undefined),
		get: (k, padrao) => { const v = novos.has(k) ? novos.get(k).v : real.get(k); return v === undefined ? padrao : v; },
		async update(k, valor) { novos.set(k, { v: copia(valor), certo: 0, voltas: 0 }); marca(); await Promise.all([...repoe(k), real.update(k, copia(valor))]); },
		setKeysForSync: l => real.setKeysForSync?.(l),
	};
}
module.exports = { semPerder };
