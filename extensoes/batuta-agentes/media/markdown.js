/* Markdown pequeno e seguro: escapa tudo primeiro, e so entao poe as marcas. */
(function (g) {
	'use strict';
	const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
	function linha(t) {
		const guardados = [];
		const guarda = h => `\u0001${guardados.push(h) - 1}\u0002`;
		t = t.replace(/[\u0001\u0002]/g, '');
		t = t.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_m, _c, x) => {
			const m = /^([\w@.\-/]+\.\w{1,8})(?::(\d+))?(?:-\d+)?$/.exec(x.trim());
			return guarda(m ? `<code class="arq" data-arq="${esc(m[1])}" data-linha="${m[2] ?? ''}" tabindex="0">${esc(x)}</code>` : `<code>${esc(x)}</code>`);
		});
		t = t.replace(/!?\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_m, a, u) => guarda(`<a href="#" data-url="${esc(u)}" title="${esc(u)}">${esc(a)}</a>`));
		t = t.replace(/\[([^\]\n]+)\]\(([\w@.\-/]+)(?:#L?(\d+))?\)/g, (_m, a, u, l) => guarda(`<a href="#" data-arq="${esc(u)}" data-linha="${l ?? ''}">${esc(a)}</a>`));
		t = t.replace(/https?:\/\/[^\s<>()"']+[^\s<>()"'.,;:!?]/g, u => guarda(`<a href="#" data-url="${esc(u)}">${esc(u)}</a>`));
		t = esc(t).replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>').replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?![\w*])/g, '$1<em>$2</em>').replace(/(^|[^\w])_(?=\S)([^_\n]*?\S)_(?!\w)/g, '$1<em>$2</em>').replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
		return t.replace(/\u0001(\d+)\u0002/g, (_m, n) => guardados[n]);
	}
	function md(texto) {
		const L = texto.replace(/\r\n?/g, '\n').split('\n');
		let o = '', i = 0;
		const listas = [];
		const fechaListas = ate => { while (listas.length > ate) { o += `</li></${listas.pop().t}>`; } };
		while (i < L.length) {
			const l = L[i];
			const cerca = /^(\s*)(`{3,}|~{3,})\s*([^\s`]*)/.exec(l);
			if (cerca) {
				const c = []; i++;
				while (i < L.length && !(L[i].trim().startsWith(cerca[2]) && !L[i].trim().slice(cerca[2].length).replace(/[`~]/g, ''))) { c.push(L[i].startsWith(cerca[1]) ? L[i].slice(cerca[1].length) : L[i]); i++; }
				i++;
				if (!listas.length || !cerca[1]) { fechaListas(0); }
				o += `<div class="cod"><div class="codtopo"><span>${esc(cerca[3] || 'texto')}</span><button data-cod="copia">Copiar</button><button data-cod="insere" data-lingua="${esc(cerca[3])}">Inserir</button></div><pre><code>${esc(c.join('\n'))}</code></pre></div>`;
				continue;
			}
			const t = /^(#{1,6})\s+(.*)$/.exec(l);
			if (t) { fechaListas(0); const n = Math.min(t[1].length + 1, 6); o += `<h${n}>${linha(t[2].replace(/\s+#+$/, ''))}</h${n}>`; i++; continue; }
			if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { fechaListas(0); o += '<hr>'; i++; continue; }
			if (/^\s*>/.test(l)) { fechaListas(0); const c = []; while (i < L.length && /^\s*>/.test(L[i])) { c.push(L[i++].replace(/^\s*> ?/, '')); } o += `<blockquote>${md(c.join('\n'))}</blockquote>`; continue; }
			if (l.includes('|') && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/.test(L[i + 1] ?? '') && (L[i + 1] ?? '').includes('-')) {
				fechaListas(0);
				const cel = x => x.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map(y => linha(y.trim().replace(/\\\|/g, '|')));
				o += `<div class="tab"><table><thead><tr>${cel(l).map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>`; i += 2;
				while (i < L.length && L[i].includes('|') && L[i].trim()) { o += `<tr>${cel(L[i++]).map(x => `<td>${x}</td>`).join('')}</tr>`; }
				o += '</tbody></table></div>'; continue;
			}
			const li = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/.exec(l);
			if (li) {
				const r = li[1].replace(/\t/g, '    ').length, tp = /\d/.test(li[2]) ? 'ol' : 'ul';
				while (listas.length && listas.at(-1).r > r + 1) { fechaListas(listas.length - 1); }
				const u = listas.at(-1);
				if (!u || r > u.r + 1) { listas.push({ t: tp, r }); o += tp === 'ol' ? `<ol start="${parseInt(li[2], 10)}"><li>` : '<ul><li>'; }
				else if (u.t !== tp) { fechaListas(listas.length - 1); listas.push({ t: tp, r }); o += `<${tp}><li>`; }
				else { o += '</li><li>'; }
				const cx = /^\[([ xX])\]\s+(.*)$/.exec(li[3]);
				o += cx ? `<span class="cx">${cx[1] === ' ' ? '☐' : '☑'}</span> ${linha(cx[2])}` : linha(li[3]); i++; continue;
			}
			if (!l.trim()) { if (listas.length && !/^\s*([-*+]|\d{1,9}[.)])\s|^\s{2,}\S/.test(L[i + 1] ?? '')) { fechaListas(0); } i++; continue; }
			if (listas.length && /^\s+/.test(l)) { o += `<br>${linha(l.trim())}`; i++; continue; }
			fechaListas(0);
			const p = [l]; i++;
			while (i < L.length && L[i].trim() && !/^\s*(#{1,6}\s|>|[-*+]\s|\d{1,9}[.)]\s|`{3}|~{3})/.test(L[i]) && !(L[i].includes('|') && /^\s*\|?\s*:?-+/.test(L[i + 1] ?? ''))) { p.push(L[i++]); }
			o += `<p>${linha(p.join('\n')).replace(/\n/g, '<br>')}</p>`;
		}
		fechaListas(0);
		return o;
	}
	g.md = md; g.esc = esc;
	if (typeof module !== 'undefined') { module.exports = { md, esc }; }
})(typeof window !== 'undefined' ? window : globalThis);
