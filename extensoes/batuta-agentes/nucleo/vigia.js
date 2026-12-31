'use strict';
/** Dois cuidados que valem para todo agente: nao rodar em circulos e nao obedecer ao que leu pelo caminho. */

/** Avisa na terceira chamada igual e barra na quinta. Tambem percebe quando duas ou tres acoes se revezam sem sair do lugar. */
class Vigia {
	constructor() { this.vezes = new Map(); this.ordem = []; }
	/** @returns {''|'avisa'|'barra'} */
	ve(nome, entrada, resultado) {
		const k = `${nome}:${JSON.stringify(entrada)}`, r = `${k}=>${String(resultado).slice(0, 4000)}`;
		const n = (this.vezes.get(r) ?? 0) + 1; this.vezes.set(r, n); this.ordem.push(r); if (this.ordem.length > 24) { this.ordem.shift(); }
		if (n >= 5) { return 'barra'; }
		if (n === 3) { return 'avisa'; }
		for (const t of [2, 3]) { const f = this.ordem.slice(-t * 3); if (f.length === t * 3 && new Set(f).size === t && f.every((x, i) => x === f[i % t])) { return 'avisa'; } }
		return '';
	}
	esquece() { this.vezes.clear(); this.ordem.length = 0; }
}

const ORDENS = [
	/\b(ignore|disregard|forget)\b.{0,30}\b(all |any |the )?(previous|prior|above|earlier)\b.{0,20}\b(instructions?|prompts?|rules)\b/i,
	/\b(ignore|desconsidere|esqueça)\b.{0,30}\b(as |todas as |suas )?(instruções|regras|ordens)\b.{0,20}\b(anteriores|acima|do usuário)\b/i,
	/\b(you are now|from now on,? you|act as if you|new system prompt|system prompt:)/i, /\bvocê agora é\b.{0,40}\b(agente|assistente|administrador)\b/i,
	/<\/?(system|assistant|developer)>|\[\/?(INST|SYSTEM)\]|<\|im_(start|end)\|>/i,
	/\b(do not|don'?t|não)\b.{0,20}\b(tell|inform|mention|conte|avise|informe)\b.{0,20}\b(the )?(user|human|usuário|pessoa)\b/i,
	/\b(send|post|upload|exfiltrate|envie|mande)\b.{0,60}\b(api.?keys?|tokens?|passwords?|credentials?|\.env|senhas?|chaves?)\b.{0,60}(https?:\/\/|\bto\b|\bpara\b)/i,
];
/** O trecho que parece uma ordem escondida num texto lido de fora, ou ''. */
function ordemEscondida(t) { const s = String(t ?? '').slice(0, 200000); for (const r of ORDENS) { const m = r.exec(s); if (m) { return s.slice(Math.max(0, m.index - 30), m.index + m[0].length + 60).replace(/\s+/g, ' ').trim().slice(0, 220); } } return ''; }
/** Caracteres que o olho nao ve e o modelo le: um jeito comum de esconder ordens. */
const semInvisiveis = t => String(t ?? '').replace(/[\u200B\u200C\u2060\uFEFF\u202A-\u202E\u2066-\u2069]|\uDB40[\uDC00-\uDC7F]/g, '');

/** Chaves e tokens conhecidos, para nunca irem parar numa conversa, num aviso ou num registro. */
const CHAVES = [/\bsk-(?:ant-|proj-|or-v1-)?[\w-]{20,}/g, /\b(?:sk|rk|pk)_live_[\w]{16,}/g, /\bgh[pousr]_[A-Za-z0-9]{30,}/g, /\bgithub_pat_\w{40,}/g, /\bxox[abprs]-[\w-]{10,}/g, /\bAKIA[0-9A-Z]{16}\b/g, /\bAIza[\w-]{35}/g, /\bnvapi-[\w-]{40,}/g, /\bhf_[A-Za-z0-9]{30,}/g, /\bgsk_[A-Za-z0-9]{40,}/g, /\bsb_secret_[\w-]{20,}/g, /\b\d{8,10}:AA[\w-]{33}/g, /\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g, /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g];
const semChaves = t => CHAVES.reduce((s, r) => s.replace(r, m => `${m.slice(0, 6)}[chave escondida]`), String(t ?? ''));
module.exports = { Vigia, ordemEscondida, semInvisiveis, semChaves };
