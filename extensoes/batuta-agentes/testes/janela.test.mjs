import test from 'node:test'; import assert from 'node:assert'; import { createRequire } from 'node:module'; import Module from 'node:module';
const antes = Module._load; Module._load = (n, ...r) => n === 'vscode' ? {} : antes(n, ...r); const { diferenca } = createRequire(import.meta.url)('../janela.js');
test('janela: a diferenca linha a linha refaz o antes e o depois', () => {
	const d = diferenca('a\nb\nc\nd', 'a\nB\nc\nd\ne'); assert.equal(d.filter(l => l.s === ' ' || l.s === '-').map(l => l.t).join('\n'), 'a\nb\nc\nd'); assert.equal(d.filter(l => l.s === ' ' || l.s === '+').map(l => l.t).join('\n'), 'a\nB\nc\nd\ne'); assert.deepEqual(d.find(l => l.t === 'e'), { s: '+', t: 'e', a: undefined, b: 5 });
	const g = Array.from({ length: 200 }, (_x, i) => `l${i}`), h = [...g]; h[100] = 'novo'; const x = diferenca(g.join('\n'), h.join('\n')); assert.equal(x.filter(l => l.s === '@').length, 2); assert.equal(x.length, 10); assert.deepEqual(diferenca('', 'x').map(l => l.s), ['+']); assert.deepEqual(diferenca('x\ny', 'x\ny').filter(l => l.s !== '@'), []);
	const A = Array.from({ length: 3000 }, (_x, i) => `a${i}`).join('\n'), B = Array.from({ length: 3000 }, (_x, i) => `b${i}`).join('\n'), t0 = Date.now(); assert.equal(diferenca(A, B).length, 3000); assert.ok(Date.now() - t0 < 1500);
});
