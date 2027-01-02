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
const limpa = t => { const s = String(t).replace(/\[[^\]]*\]|\([^)]*\)|\*[^*]*\*/g, ' ').replace(/\s+/g, ' ').trim(); return !/[\p{L}\p{N}]/u.test(s) || (s.length < 60 && /^(legendas? (pela|por)|obrigad[oa] por assistir|amara\.org|subtitles by|thanks for watching)/i.test(s)) ? '' : s; };

/** O que vale a pena ouvir: sem codigo, tabela, link nem marcacao. */
function paraFalar(t, max = 700) {
	let s = String(t).replace(/```[\s\S]*?(```|$)/g, ' O código está na tela. ').replace(/^\s*\|.*\|\s*$/gm, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, 'o endereço na tela').replace(/`([^`]*)`/g, '$1').replace(/^#{1,6}\s*/gm, '').replace(/^\s*[-*+]\s+/gm, '').replace(/[*_~#>]/g, '').replace(/(O código está na tela\.\s*)+/g, 'O código está na tela. ').replace(/\n{2,}/g, '. ').replace(/\s+/g, ' ').replace(/([.!?:,])\s*\./g, '$1').trim();
	if (s.length > max) { const c = s.slice(0, max), i = Math.max(c.lastIndexOf('. '), c.lastIndexOf('? '), c.lastIndexOf('! ')); s = `${c.slice(0, i > 200 ? i + 1 : max)} O resto está na tela.`; }
	return s;
}
const semAcento = t => String(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** "Jarvis, roda os testes" vira "roda os testes". Sem o nome no comeco, devolve null. */
function chamou(t, nome = 'Jarvis') { const s = semAcento(t), n = semAcento(nome), m = new RegExp(`^\\W*(?:ei|oi|ola|hey|ok)?\\W*(?:${n}|jarves|jarbas|djarvis|javis|charvis)\\b[\\s,.:!?]*`).exec(s); return m ? String(t).normalize('NFC').slice(m[0].length).trim() : null; }
/** Para ler numa tela sem marcacao: o texto inteiro, sem os sinais de Markdown. */
// Na tela do Jarvis a tabela vira uma linha por item: "soma.js: sinal trocado".
const linhaDeTabela = l => { const c = l.trim().replace(/^\||\|$/g, '').split('|').map(x => x.trim()); return c[0] + (c.length > 1 ? ': ' + c.slice(1).filter(Boolean).join(', ') : ''); };
const semTabela = t => t.replace(/^[ \t]*\|.+\|[ \t]*\n[ \t]*\|[ \t:|-]+\|[ \t]*(\n(?:[ \t]*\|.+\|[ \t]*(?:\n|$))*)?/gm, (_m, corpo) => (corpo ?? '').split('\n').filter(l => l.trim()).map(linhaDeTabela).join('\n') + '\n');
function semMarcas(t) { return semTabela(String(t)).replace(/^```.*$/gm, '').replace(/^#{1,6}\s+/gm, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`\n]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\n{3,}/g, '\n\n').trim(); }
/** "pode", "sim, pode rodar", "nao, deixa". Na duvida, nada: quem decide e a pessoa. */
function simOuNao(t) {
	const s = semAcento(t).replace(/[^a-z ]+/g, ' ').replace(/\s+/g, ' ').trim(); if (!s || s.length > 60) { return undefined; }
	if (/\b(nao|nunca|cancela|cancelar|negativo|recuso|para|pare|deixa|espera|no)\b/.test(s)) { return false; }
	return /^(jarvis )?(sim|pode|claro|ok|okay|isso|permito|permitir|autorizo|confirmo|confirma|manda|vai|faz|faca|positivo|com certeza|yes)\b/.test(s) ? true : undefined;
}
/** A opcao que a pessoa falou: pelo numero, pela ordem ou pelo nome. */
function opcao(t, l) {
	if (!l.length) { return undefined; } const s = semAcento(t).replace(/[^a-z0-9 ]+/g, ' ').trim(), igual = l.filter(o => { const x = semAcento(o).replace(/[^a-z0-9 ]+/g, ' ').trim(); return x && (s === x || s.includes(x) || (s.length > 3 && x.includes(s))); }); if (igual.length === 1) { return igual[0]; }
	const n = [/\b(1|um|uma|primeir[ao])\b/, /\b(2|dois|duas|segund[ao])\b/, /\b(3|tres|terceir[ao])\b/, /\b(4|quatro|quart[ao])\b/, /\b(5|cinco|quint[ao])\b/].findIndex(r => r.test(s)); return s.length < 30 && n >= 0 ? l[n] : undefined;
}
const ePortugues = t => /[ãõ]|ção|\b(não|você|está|estou|olá|também|já|é|uma|para|pelo|pronto|feito|isso|aqui|projeto|arquivo)(?![\p{L}])/iu.test(String(t));
module.exports = { ePortugues, simOuNao, opcao, semMarcas, NUVEM, porServidor, limpa, paraFalar, chamou };
