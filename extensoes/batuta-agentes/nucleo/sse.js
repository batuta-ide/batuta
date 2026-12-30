'use strict';
/** Le um corpo em Server-Sent Events e entrega cada evento ja separado. */
async function* eventos(corpo) {
	const leitor = corpo.getReader();
	const texto = new TextDecoder();
	let sobra = '';
	try {
		for (;;) {
			const { value, done } = await leitor.read();
			sobra += done ? texto.decode() + '\n\n' : texto.decode(value, { stream: true });
			let m;
			while ((m = /\r?\n\r?\n/.exec(sobra))) {
				const bloco = sobra.slice(0, m.index);
				sobra = sobra.slice(m.index + m[0].length);
				const dados = [];
				let evento = '';
				for (const linha of bloco.split(/\r?\n/)) {
					if (linha.startsWith('data:')) { dados.push(linha.slice(5).replace(/^ /, '')); }
					else if (linha.startsWith('event:')) { evento = linha.slice(6).trim(); }
				}
				if (dados.length) { yield { evento, dados: dados.join('\n') }; }
			}
			if (done) { return; }
		}
	} finally {
		leitor.cancel().catch(() => { });
	}
}
module.exports = { eventos };
