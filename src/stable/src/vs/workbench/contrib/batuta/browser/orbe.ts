/*---------------------------------------------------------------------------------------------
 *  Batuta. Licença MIT.
 *--------------------------------------------------------------------------------------------*/

/** A nuvem de pontos do Jarvis, na tela grande e no ícone pequeno. Sem dependências. */

interface Ponto { x: number; y: number; z: number; r: number; fase: number; luz: number }

/** Quem ouve ou fala escreve aqui o volume, de 0 a 1. A nuvem só lê. */
export const volumeDaVoz = { valor: 0 };

/** Um miolo denso e uma casca rala. A semente fixa deixa o desenho sempre igual. */
function pontos(quantos: number): Ponto[] {
	let s = 20270101;
	const sorte = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
	const lista: Ponto[] = [];
	for (let i = 0; i < quantos; i++) {
		const a = sorte() * Math.PI * 2, z = sorte() * 2 - 1, c = Math.sqrt(1 - z * z);
		const r = i % 5 < 2 ? .08 + .34 * Math.pow(sorte(), .8) : .3 + .7 * Math.pow(sorte(), .75);
		lista.push({ x: Math.cos(a) * c, y: z, z: Math.sin(a) * c, r, fase: sorte() * Math.PI * 2, luz: .35 + .65 * sorte() });
	}
	return lista;
}

interface Jeito { giro: number; raio: number; treme: number; ouro: number }
const JEITOS: Record<string, Jeito> = {
	'': { giro: .1, raio: 1, treme: .02, ouro: 0 },
	ouvindo: { giro: .16, raio: 1.05, treme: .05, ouro: .25 },
	transcrevendo: { giro: .7, raio: .8, treme: .03, ouro: .6 },
	pensando: { giro: 1.1, raio: .72, treme: .05, ouro: 1 },
	falando: { giro: .24, raio: .92, treme: .09, ouro: 1 },
};

function pinta(c: CanvasRenderingContext2D, lista: Ponto[], cx: number, cy: number, raio: number, angulo: number, tempo: number, treme: number, ouro: number, tamanho: number, forca = 1): void {
	const cos = Math.cos(angulo), sen = Math.sin(angulo), inclina = .34, ci = Math.cos(inclina), si = Math.sin(inclina);
	const g = Math.round(244 - 66 * ouro), b = Math.round(238 - 172 * ouro);
	for (const p of lista) {
		const r = p.r * (1 + treme * Math.sin(tempo * 2.3 + p.fase));
		const x0 = (p.x * cos + p.z * sen) * r, z0 = (p.z * cos - p.x * sen) * r, y0 = p.y * r;
		const y = y0 * ci - z0 * si, z = y0 * si + z0 * ci, perto = 1 / (1.9 - z * .7) * 1.9;
		const a = Math.min(1, p.luz * (.3 + .5 * (z + 1) / 2) * (1.15 - p.r * .45) * (.8 + .2 * Math.sin(tempo * 1.7 + p.fase * 3)) * forca);
		c.fillStyle = `rgba(250,${g},${b},${a.toFixed(3)})`;
		const t = tamanho * (.7 + .5 * perto * p.luz);
		c.fillRect(cx + x0 * raio * perto - t / 2, cy + y * raio * perto - t / 2, t, t);
	}
}

/** Liga a nuvem num canvas. Devolve quem para tudo. `estado` é lido a cada quadro. */
export function ligaOrbe(janela: Window, canvas: HTMLCanvasElement, estado: () => string, centro: () => { x: number; y: number; raio: number }): () => void {
	const c = canvas.getContext('2d');
	if (!c) { return () => { }; }
	const lista = pontos(2600), parado = janela.matchMedia('(prefers-reduced-motion: reduce)').matches;
	const j: Jeito = { ...JEITOS[''] };
	let quadro = 0, antes = 0, angulo = 0, volume = 0, vivo = true;
	const passo = (agora: number) => {
		if (!vivo) { return; }
		const dt = Math.min(.05, (agora - (antes || agora)) / 1000);
		antes = agora;
		const alvo = JEITOS[estado()] ?? JEITOS[''], k = parado ? 1 : 1 - Math.exp(-dt * 3.2);
		j.giro += (alvo.giro - j.giro) * k; j.raio += (alvo.raio - j.raio) * k; j.treme += (alvo.treme - j.treme) * k; j.ouro += (alvo.ouro - j.ouro) * k;
		volume += (volumeDaVoz.valor - volume) * Math.min(1, dt * 12);
		angulo += parado ? 0 : dt * (j.giro + volume * .5);
		const d = Math.min(2, janela.devicePixelRatio || 1), L = canvas.clientWidth, A = canvas.clientHeight;
		if (canvas.width !== Math.round(L * d) || canvas.height !== Math.round(A * d)) { canvas.width = Math.round(L * d); canvas.height = Math.round(A * d); }
		c.setTransform(d, 0, 0, d, 0, 0);
		c.clearRect(0, 0, L, A);
		c.globalCompositeOperation = 'lighter';
		const o = centro(), raio = o.raio * j.raio * (1 + volume * .3);
		const brilho = c.createRadialGradient(o.x, o.y, 0, o.x, o.y, raio * .75);
		brilho.addColorStop(0, `rgba(${Math.round(190 + 60 * j.ouro)},${Math.round(180 - 50 * j.ouro)},${Math.round(190 - 150 * j.ouro)},${(.13 + .1 * j.ouro + volume * .16).toFixed(3)})`);
		brilho.addColorStop(1, 'rgba(0,0,0,0)');
		c.fillStyle = brilho;
		c.fillRect(o.x - raio, o.y - raio, raio * 2, raio * 2);
		pinta(c, lista, o.x, o.y, raio, angulo, parado ? 0 : agora / 1000, j.treme + volume * .16, j.ouro, 1.5);
		quadro = parado ? janela.setTimeout(() => passo(performance.now()), 400) : janela.requestAnimationFrame(passo);
	};
	quadro = janela.requestAnimationFrame(passo);
	return () => { vivo = false; if (parado) { janela.clearTimeout(quadro); } else { janela.cancelAnimationFrame(quadro); } };
}

/** A mesma nuvem em miniatura: uma fita de 48 quadros que o CSS faz andar, sem código rodando. */
export function fitaDoIcone(doc: Document, ouro: number, claro: boolean): string {
	const lado = 36, quadros = 48, canvas = doc.createElement('canvas');
	canvas.width = lado * quadros; canvas.height = lado;
	const c = canvas.getContext('2d');
	if (!c) { return ''; }
	const lista = pontos(150);
	for (let i = 0; i < quadros; i++) {
		const t = i / quadros * Math.PI * 2;
		// o giro e o tremor fecham o ciclo: o último quadro encosta no primeiro
		pinta(c, lista, lado * i + lado / 2, lado / 2, lado * .4 * (1 + .05 * Math.sin(t)), t, 0, 0, ouro, 2.1, 1.9);
	}
	if (claro) { c.globalCompositeOperation = 'source-in'; c.fillStyle = ouro ? '#b45309' : '#3b3350'; c.fillRect(0, 0, canvas.width, lado); }
	return canvas.toDataURL('image/png');
}
