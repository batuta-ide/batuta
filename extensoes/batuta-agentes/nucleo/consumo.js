'use strict';
/** Quanto foi usado. Le so numeros: dos registros da Batuta e, quando a pessoa pede, dos arquivos que Claude Code e Codex deixam neste computador. */
const fs = require('fs');
const path = require('path');
const readline = require('readline');
const HORA = 3600000, zero = () => ({ entrada: 0, saida: 0, guardado: 0, vezes: 0 });

async function recentes(pasta, desde, max = 400) {
	const o = [], anda = async (p, n) => { for (const x of await fs.promises.readdir(p, { withFileTypes: true }).catch(() => [])) { const c = path.join(p, x.name); if (x.isDirectory()) { if (n < 6) { await anda(c, n + 1); } } else if (x.isFile() && x.name.endsWith('.jsonl')) { const s = await fs.promises.stat(c).catch(() => null); if (s && s.mtimeMs >= desde) { o.push({ c, quando: s.mtimeMs, tamanho: s.size }); } } } };
	await anda(pasta, 0); return o.sort((a, b) => b.quando - a.quando).slice(0, max);
}
async function linhas(arq, f) { const s = fs.createReadStream(arq, { encoding: 'utf8' }); try { for await (const l of readline.createInterface({ input: s, crlfDelay: Infinity })) { if (f(l) === false) { break; } } } catch { /* arquivo mudou no meio */ } finally { s.destroy(); } }
/** Claude Code: soma o "usage" de cada resposta. A mesma resposta aparece em varias linhas, entao conta so uma vez. */
async function claude(casa, agora = Date.now()) {
	const r = { cinco: zero(), semana: zero(), modelos: {} }, vistos = new Set(), desde = agora - 7 * 24 * HORA;
	for (const a of await recentes(path.join(casa, '.claude', 'projects'), desde)) {
		await linhas(a.c, l => {
			if (!l.includes('"usage"') || !l.includes('"assistant"')) { return; } let j; try { j = JSON.parse(l); } catch { return; } const u = j.message?.usage, t = Date.parse(j.timestamp); if (!u || !(t >= desde) || t > agora + HORA) { return; }
			const k = `${j.message.id}:${j.requestId ?? ''}`; if (vistos.has(k)) { return; } vistos.add(k); const m = String(j.message.model ?? '').slice(0, 60); if (!m || m.startsWith('<')) { return; }
			for (const x of [r.semana, ...(t >= agora - 5 * HORA ? [r.cinco] : []), r.modelos[m] ??= zero()]) { x.entrada += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0); x.guardado += u.cache_read_input_tokens || 0; x.saida += u.output_tokens || 0; x.vezes++; }
		});
	}
	return r.semana.vezes ? r : null;
}
/** Codex: o proprio programa grava quanto do limite ja foi usado e quando ele volta. Vale o registro mais novo. */
async function codex(casa, agora = Date.now()) {
	for (const a of await recentes(path.join(casa, '.codex', 'sessions'), agora - 7 * 24 * HORA, 12)) {
		let u = null; await linhas(a.c, l => { if (!l.includes('"rate_limits"')) { return; } try { const j = JSON.parse(l), x = (j.payload ?? j).rate_limits ?? j.payload?.info?.rate_limits; if (x) { u = { x, t: Date.parse(j.timestamp) || a.quando }; } } catch { /* linha pela metade */ } });
		if (!u) { continue; } const um = y => { if (!y || typeof y.used_percent !== 'number') { return null; } const volta = y.resets_at ? y.resets_at * 1000 : typeof y.resets_in_seconds === 'number' ? u.t + y.resets_in_seconds * 1000 : 0; return { usado: volta && volta < agora ? 0 : Math.max(0, Math.min(100, y.used_percent)), volta: volta > agora ? volta : 0, janela: y.window_minutes ?? 0 }; };
		const l = [um(u.x.primary), um(u.x.secondary)].filter(Boolean); if (l.length) { return { limites: l, quando: u.t }; }
	}
	return null;
}
/** Os registros da Batuta: { "2027-01-02": { modelo: [entrada, saida, vezes] } }. */
function daBatuta(gasto, hoje, dias = 7) {
	const o = { hoje: zero(), semana: zero(), modelos: {} }, corte = new Date(`${hoje}T12:00:00`); corte.setDate(corte.getDate() - dias + 1); const de = corte.toLocaleDateString('sv');
	for (const [d, m] of Object.entries(gasto ?? {})) { if (d < de || d > hoje) { continue; } for (const [n, [e, s, v]] of Object.entries(m)) { for (const x of [o.semana, ...(d === hoje ? [o.hoje] : []), o.modelos[n] ??= zero()]) { x.entrada += e || 0; x.saida += s || 0; x.vezes += v || 0; } } }
	return o;
}
const curto = n => n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',')} mi` : n >= 1e3 ? `${Math.round(n / 1e3)} mil` : String(n);
module.exports = { existe: true, claude, codex, daBatuta, curto };
