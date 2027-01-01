'use strict';
/** Fish Audio: o catalogo de vozes, a fala e a transcricao. A chave e de quem usa e fica no cofre do sistema. */
const BASE = 'https://api.fish.audio';
const MODELOS = { 's3-pro-free': 'S3 Pro grátis', 's3-pro': 'S3 Pro', 's2.1-pro': 'S2.1 Pro' };
const ESTILOS = { masculina: 'male', feminina: 'female', grave: 'deep', calma: 'calm', narracao: 'narration', conversa: 'conversational' };

async function erroDe(r) {
	const t = await r.text().catch(() => ''); let m = ''; try { m = JSON.parse(t).message ?? ''; } catch { /* sem detalhe */ }
	const e = new Error({ 401: 'O Fish Audio não aceitou a chave. Confira se ela foi copiada inteira.', 402: 'A conta do Fish Audio está sem crédito de API. A voz grátis é a S3 Pro grátis.', 403: 'Esta chave do Fish Audio não tem permissão para isto.', 429: 'O Fish Audio recebeu pedidos demais. Tente em instantes.' }[r.status] ?? (/reference not found/i.test(m) ? 'Esta voz não existe mais no Fish Audio. Escolha outra.' : `O Fish Audio respondeu ${r.status}.${m ? ` ${m.slice(0, 160)}` : ''}`)); e.status = r.status; return e;
}
const junto = (s, ms) => s ? AbortSignal.any([s, AbortSignal.timeout(ms)]) : AbortSignal.timeout(ms);

/** O catalogo abre sem chave; "minhas" precisa dela. */
async function vozes({ busca = '', estilos = [], lingua = '', pagina = 1, minhas = false, chave, sinal } = {}) {
	const q = new URLSearchParams({ page_size: '24', page_number: String(Math.max(1, pagina | 0)), sort_by: busca || minhas ? 'score' : 'task_count' }); if (busca) { q.set('title', busca.slice(0, 80)); } if (lingua) { q.append('language', lingua); } if (minhas) { q.set('self', 'true'); } for (const e of estilos) { if (ESTILOS[e]) { q.append('tag', ESTILOS[e]); } }
	const r = await fetch(`${BASE}/model?${q}`, { headers: chave ? { authorization: `Bearer ${chave}` } : {}, signal: junto(sinal, 20000) }); if (!r.ok) { throw await erroDe(r); }
	const j = await r.json(); return { mais: !!j.has_more || (j.items ?? []).length === 24, lista: (j.items ?? []).filter(v => /^[\w-]{8,64}$/.test(v._id) && v.state !== 'failed').map(v => ({ id: v._id, nome: String(v.title ?? '').slice(0, 80), descricao: String(v.description ?? '').replace(/\s+/g, ' ').slice(0, 160), linguas: (v.languages ?? []).slice(0, 4), marcas: (v.tags ?? []).slice(0, 4).map(x => String(x).slice(0, 24)), usos: v.task_count ?? 0, de: String(v.author?.nickname ?? '').slice(0, 40), amostra: amostraBoa(v.samples?.[0]?.audio) })) };
}
/** A amostra so vem do endereco do proprio Fish Audio. */
function amostraBoa(u) { try { const x = new URL(u); return x.protocol === 'https:' && (x.hostname === 'fish.audio' || x.hostname.endsWith('.fish.audio')) ? x.href : ''; } catch { return ''; } }
async function amostra(u, sinal) { if (!amostraBoa(u)) { throw new Error('Esta voz não tem amostra.'); } const r = await fetch(u, { signal: junto(sinal, 20000) }); if (!r.ok) { throw new Error('A amostra desta voz não abriu.'); } const b = new Uint8Array(await r.arrayBuffer()); if (b.length > 2e7) { throw new Error('A amostra desta voz é grande demais.'); } return b; }

async function fala({ texto, voz, modelo = 's3-pro-free', ritmo = 1, lingua, chave, sinal }) {
	const c = { text: texto, format: 'mp3', mp3_bitrate: 128, latency: 'balanced', ...(voz ? { reference_id: voz } : {}), ...(lingua ? { language: lingua } : {}) };
	// A voz gratis recusa qualquer ritmo que nao seja o padrao.
	if (modelo !== 's3-pro-free' && ritmo !== 1) { c.prosody = { speed: Math.min(2, Math.max(.5, ritmo)) }; }
	const r = await fetch(`${BASE}/v1/tts`, { method: 'POST', headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json', model: MODELOS[modelo] ? modelo : 's3-pro-free' }, body: JSON.stringify(c), signal: junto(sinal, 60000) });
	if (!r.ok) { throw await erroDe(r); } const b = new Uint8Array(await r.arrayBuffer()); if (b.length < 200) { throw new Error('O Fish Audio devolveu um som vazio.'); } return b;
}
async function transcreve(wav, lingua, chave, sinal) {
	const f = new FormData(); f.set('audio', new Blob([wav], { type: 'audio/wav' }), 'fala.wav'); if (lingua) { f.set('language', lingua); } f.set('tag_audio_events', 'false');
	const r = await fetch(`${BASE}/v1/asr`, { method: 'POST', headers: { authorization: `Bearer ${chave}`, model: 'transcribe-2-pro' }, body: f, signal: junto(sinal, 60000) }); if (!r.ok) { throw await erroDe(r); } return String((await r.json()).text ?? '');
}
/** Confere a chave sem gastar nada. */
async function confere(chave) { const r = await fetch(`${BASE}/apikey/self`, { headers: { authorization: `Bearer ${chave}` }, signal: AbortSignal.timeout(15000) }); if (!r.ok) { throw await erroDe(r); } return true; }
/** Frases curtas: a primeira toca enquanto as outras ainda sao feitas. */
function emPartes(t, max = 220) { const o = []; for (const f of String(t).match(/[^.!?\n]+[.!?]*\s*/g) ?? []) { const u = o.at(-1); if (u && (u + f).length <= (o.length === 1 ? 90 : max)) { o[o.length - 1] += f; } else { o.push(f); } } return o.map(x => x.trim()).filter(Boolean); }
module.exports = { MODELOS, ESTILOS, vozes, amostra, amostraBoa, fala, transcreve, confere, emPartes };
