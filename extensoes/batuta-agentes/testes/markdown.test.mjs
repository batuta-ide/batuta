import test from 'node:test'; import assert from 'node:assert/strict'; import { createRequire } from 'node:module';
const { md } = createRequire(import.meta.url)('../media/markdown.js');
test('nada do modelo vira HTML', () => {
	for (const x of ['<img src=x onerror=alert(1)>', '`<script>`', '[a](javascript:alert(1))', '```"><script>\nx\n```', '[x](https://a.b/"onmouseover="x)', '| <b> |\n|---|\n| <i> |', '![](https://mal.dito/x.png)']) {
		const h = md(x); assert.ok(!/<(img|script|b|i)\b/.test(h) && !/href="(?!#")/.test(h) && !/\sonmouseover="/.test(h.replace(/&quot;/g, '')), `${x} => ${h}`);
	}
});
test('formas comuns', () => {
	assert.equal(md('**a** e *b* e `c`'), '<p><strong>a</strong> e <em>b</em> e <code>c</code></p>'); assert.equal(md('- a\n  - b\n- c'), '<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>');
	assert.equal(md('1. a\n2. b'), '<ol start="1"><li>a</li><li>b</li></ol>'); assert.match(md('# T'), /<h2>T<\/h2>/); assert.match(md('|a|b|\n|-|-|\n|1|2|'), /<td>2<\/td>/); assert.match(md('veja `src/a.js:12`'), /data-arq="src\/a.js" data-linha="12"/);
	assert.equal(md('snake_case_nome 2*3*4'), '<p>snake_case_nome 2*3*4</p>'); assert.match(md('```js\nabc'), /<code>abc<\/code>/); assert.match(md('a\n\n---\nb'), /<hr>/);
});
