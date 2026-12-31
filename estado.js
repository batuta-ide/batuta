'use strict';
/**
 * O estado global do editor, sem perder gravacao.
 * No VS Code, cada gravacao volta como aviso e troca o objeto inteiro: quem gravar outra chave antes desse aviso chegar perde o que gravou.
 * Aqui as gravacoes vao uma por vez, e quem le recebe o valor novo desde ja.
 */
const copia = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
function semPerder(real, { espera = 50, vezes = 5 } = {}) {
	const novos = new Map(); let fila = Promise.resolve();
	return {
		keys: () => [...new Set([...real.keys(), ...novos.keys()])].filter(k => !novos.has(k) || novos.get(k).v !== undefined),
		get: (k, padrao) => { const v = novos.has(k) ? novos.get(k).v : real.get(k); return v === undefined ? padrao : v; },
		update(k, valor) {
			const x = { v: copia(valor) }; novos.set(k, x);
			const vez = fila.then(async () => {
				if (novos.get(k) !== x) { return; } // ja veio um valor mais novo, que tem a sua vez
				const certo = JSON.stringify(x.v);
				try { for (let i = 0; i < vezes; i++) { await real.update(k, x.v); if (JSON.stringify(real.get(k)) === certo) { return; } await new Promise(o => setTimeout(o, espera)); } }
				finally { if (novos.get(k) === x) { novos.delete(k); } }
			});
			fila = vez.catch(() => { }); return vez;
		},
		setKeysForSync: l => real.setKeysForSync?.(l),
	};
}
module.exports = { semPerder };
