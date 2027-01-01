/*---------------------------------------------------------------------------------------------
 *  Batuta. Licença MIT.
 *--------------------------------------------------------------------------------------------*/

import { mainWindow } from '../../../../base/browser/window.js';
import { encodeBase64, VSBuffer } from '../../../../base/common/buffer.js';
import { CommandsRegistry } from '../../../../platform/commands/common/commands.js';
import { volumeDaVoz } from './orbe.js';

/* A gravação mora no editor porque as telas das extensões não alcançam o microfone. O som nunca toca o disco aqui. */

const TAXA = 16000;
let termina: ((aproveita: boolean) => void) | undefined;

const entre = (v: unknown, min: number, max: number, padrao: number) => typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : padrao;

/** WAV de 16 bits, um canal, que todo transcritor entende. */
function emWav(som: Float32Array): string {
	const b = new DataView(new ArrayBuffer(44 + som.length * 2));
	const texto = (onde: number, t: string) => { for (let i = 0; i < t.length; i++) { b.setUint8(onde + i, t.charCodeAt(i)); } };
	texto(0, 'RIFF'); b.setUint32(4, 36 + som.length * 2, true); texto(8, 'WAVEfmt ');
	b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
	b.setUint32(24, TAXA, true); b.setUint32(28, TAXA * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
	texto(36, 'data'); b.setUint32(40, som.length * 2, true);
	for (let i = 0; i < som.length; i++) { b.setInt16(44 + i * 2, Math.max(-1, Math.min(1, som[i])) * 0x7fff, true); }
	return encodeBase64(VSBuffer.wrap(new Uint8Array(b.buffer)));
}

/** Grava até a pessoa parar de falar. Sem fala, devolve vazio. */
async function grava(pedido: { maximo?: number; silencio?: number; espera?: number } = {}): Promise<{ wav?: string; erro?: string }> {
	termina?.(false);
	const maximo = entre(pedido.maximo, 1, 120, 60) * 1000, silencio = entre(pedido.silencio, .4, 10, 1.4) * 1000, espera = entre(pedido.espera, 1, 60, 8) * 1000;
	let entrada: MediaStream | undefined, contexto: AudioContext | undefined, relogio: number | undefined, cancelado = false;
	const cancela = () => { cancelado = true; };
	termina = cancela;
	try {
		entrada = await mainWindow.navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
		if (cancelado) { return {}; }
		contexto = new mainWindow.AudioContext();
		void contexto.resume();
		const medidor = contexto.createAnalyser();
		medidor.fftSize = 2048;
		contexto.createMediaStreamSource(entrada).connect(medidor);
		const partes: Blob[] = [], onda = new Float32Array(medidor.fftSize);
		const gravador = new mainWindow.MediaRecorder(entrada);
		gravador.ondataavailable = e => { if (e.data.size) { partes.push(e.data); } };
		const fechou = new Promise<void>(ok => { gravador.onstop = () => ok(); gravador.onerror = () => ok(); });

		const aproveita = await new Promise<boolean>(ok => {
			const inicio = Date.now();
			let ruido = .008, seguidas = 0, falou = false, ultima = inicio;
			termina = ok;
			entrada!.getAudioTracks()[0].onended = () => ok(falou);
			relogio = mainWindow.setInterval(() => {
				medidor.getFloatTimeDomainData(onda);
				let soma = 0;
				for (const x of onda) { soma += x * x; }
				const volume = Math.sqrt(soma / onda.length), agora = Date.now();
				volumeDaVoz.valor = Math.min(1, volume * 9);
				if (volume > Math.max(.012, ruido * 2.5)) {
					// Três medidas seguidas: um estalo ou uma tecla não contam como fala.
					if (++seguidas >= 3) { falou = true; }
					if (falou) { ultima = agora; }
				} else { seguidas = 0; ruido = ruido * .95 + volume * .05; }
				if (agora - inicio > maximo) { ok(falou); }
				else if (falou ? agora - ultima > silencio : agora - inicio > espera) { ok(falou); }
			}, 50);
			gravador.start(500);
		});
		mainWindow.clearInterval(relogio);
		if (gravador.state !== 'inactive') { gravador.stop(); await fechou; }
		if (!aproveita || !partes.length) { return {}; }
		const bruto = await contexto.decodeAudioData(await new Blob(partes, { type: gravador.mimeType }).arrayBuffer());
		const quadros = Math.ceil(bruto.duration * TAXA);
		if (!quadros) { return {}; }
		const saida = new mainWindow.OfflineAudioContext(1, quadros, TAXA), fonte = saida.createBufferSource();
		fonte.buffer = bruto;
		fonte.connect(saida.destination);
		fonte.start();
		return { wav: emWav((await saida.startRendering()).getChannelData(0)) };
	} catch (e) {
		return { erro: e instanceof Error || e instanceof DOMException ? e.name : 'erro' };
	} finally {
		mainWindow.clearInterval(relogio);
		volumeDaVoz.valor = 0;
		entrada?.getTracks().forEach(t => t.stop());
		void contexto?.close();
		termina = undefined;
	}
}

CommandsRegistry.registerCommand('_batuta.voz.grava', (_accessor, pedido) => grava(pedido ?? {}));
CommandsRegistry.registerCommand('_batuta.voz.para', (_accessor, aproveita: unknown) => termina?.(aproveita !== false));
