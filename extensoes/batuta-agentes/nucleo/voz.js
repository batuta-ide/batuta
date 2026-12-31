'use strict';
/** Transforma a fala em texto. O audio e um WAV de 16 kHz, gravado so enquanto a pessoa pede. */
/** Provedores que transcrevem no formato da OpenAI, com o modelo de cada um. */
const NUVEM = { groq: 'whisper-large-v3-turbo', openai: 'gpt-4o-mini-transcribe', mistral: 'voxtral-mini-latest' };

async function porServidor({ url, chave, modelo, campos = {} }, wav, lingua, sinal) {
	const f = new FormData(); f.set('file', new Blob([wav], { type: 'audio/wav' }), 'fala.wav'); if (modelo) { f.set('model', modelo); } if (lingua) { f.set('language', lingua); } for (const [k, v] of Object.entries(campos)) { f.set(k, v); }
	const r = await fetch(url, { method: 'POST', headers: chave ? { authorization: `Bearer ${chave}` } : {}, body: f, signal: sinal ? AbortSignal.any([sinal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000) });
	const t = await r.text(); if (!r.ok) { throw new Error(`A transcrição respondeu ${r.status}. ${t.slice(0, 200)}`); }
	let j; try { j = JSON.parse(t); } catch { return limpa(t); } return limpa(j.text ?? '');
}
/** O Whisper escreve estas coisas quando so ha silencio ou barulho. */
const limpa = t => { const s = String(t).replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim(); return /^(legendas? (pela|por)|obrigad[oa] por assistir|amara\.org|subtitles by|thanks for watching|\W*)/i.test(s) && s.length < 60 ? '' : s; };

/** WAV PCM de 16 bits, um canal. */
function wav(amostras, taxa = 16000) {
	const b = new DataView(new ArrayBuffer(44 + amostras.length * 2)), t = (o, s) => { for (let i = 0; i < s.length; i++) { b.setUint8(o + i, s.charCodeAt(i)); } };
	t(0, 'RIFF'); b.setUint32(4, 36 + amostras.length * 2, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, taxa, true); b.setUint32(28, taxa * 2, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true); t(36, 'data'); b.setUint32(40, amostras.length * 2, true);
	for (let i = 0; i < amostras.length; i++) { const x = Math.max(-1, Math.min(1, amostras[i])); b.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true); }
	return new Uint8Array(b.buffer);
}
/** O que vale a pena ouvir: sem codigo, tabela, link nem marcacao. */
function paraFalar(t, max = 700) {
	let s = String(t).replace(/```[\s\S]*?(```|$)/g, ' O código está na tela. ').replace(/^\s*\|.*\|\s*$/gm, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, 'o endereço na tela').replace(/`([^`]*)`/g, '$1').replace(/^#{1,6}\s*/gm, '').replace(/^\s*[-*+]\s+/gm, '').replace(/[*_~#>]/g, '').replace(/(O código está na tela\.\s*)+/g, 'O código está na tela. ').replace(/\n{2,}/g, '. ').replace(/\s+/g, ' ').replace(/([.!?:,])\s*\./g, '$1').trim();
	if (s.length > max) { const c = s.slice(0, max), i = Math.max(c.lastIndexOf('. '), c.lastIndexOf('? '), c.lastIndexOf('! ')); s = `${c.slice(0, i > 200 ? i + 1 : max)} O resto está na tela.`; }
	return s;
}
const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** "Jarvis, roda os testes" vira "roda os testes". Sem o nome no comeco, devolve null. */
function chamou(t, nome = 'Jarvis') { const s = semAcento(t), n = semAcento(nome), m = new RegExp(`^\\W*(?:ei|oi|ola|hey|ok)?\\W*(?:${n}|jarves|jarbas|djarvis|javis|charvis)\\b[\\s,.:!?]*`).exec(s); return m ? String(t).normalize('NFC').slice(m[0].length).trim() : null; }
module.exports = { NUVEM, porServidor, limpa, wav, paraFalar, chamou };
