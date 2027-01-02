// Provedor falso, no formato da OpenAI. Responde conforme a ultima mensagem da pessoa.
import http from 'node:http';
const dorme = ms => new Promise(r => setTimeout(r, ms));
export const pedidos = [];
export const srv = http.createServer((q, r) => {
	let c = ''; q.on('data', d => c += d).on('end', async () => {
		if (q.url.endsWith('/models')) { r.writeHead(200, { 'content-type': 'application/json' }); r.end('{"data":[{"id":"modelo-de-prova"},{"id":"outro"}]}'); return; }
		const b = JSON.parse(c); pedidos.push(b);
		const txt = m => typeof m.content === 'string' ? m.content : (m.content ?? []).map(x => x.text ?? '').join('\n');
		const sis = txt(b.messages[0]), us = b.messages.filter(m => m.role === 'user').map(txt), ped = us.at(-1) ?? '', ferr = b.messages.length - 1 - b.messages.findLastIndex(m => m.role === 'user');
		r.writeHead(200, { 'content-type': 'text/event-stream' });
		const p = x => r.write(`data: ${JSON.stringify(x)}\n\n`);
		const fala = async t => { for (const x of t.match(/[\s\S]{1,12}/g)) { p({ choices: [{ delta: { content: x } }] }); await dorme(8); } };
		const usa = l => l.forEach(([name, a], index) => { p({ choices: [{ delta: { tool_calls: [{ index, id: `c${pedidos.length}_${index}`, function: { name, arguments: JSON.stringify(a) } }] } }] }); });
		const n = b.messages.slice(b.messages.findLastIndex(m => m.role === 'user') + 1).filter(m => m.role === 'assistant').length;
		if (/edit code inside an editor/.test(sis)) { await fala('```js\nexport function soma(a, b) {\n\treturn Number(a) + Number(b);\n}\n```'); }
		else if (/GitHub pull request/.test(sis)) { await fala('Mostra o preço em reais\n\n## O que muda\n\n- `src/preco.js` formata o valor em reais.\n\n## Por quê\n\nA loja mostrava o número cru.'); }
		else if (/commit messages/.test(sis)) { await fala('Corrige a soma de textos'); }
		else if (/You are Explorador/.test(sis)) { if (n === 0) { usa([['read_file', { path: 'src/soma.js' }]]); } else { await dorme(600); await fala('A soma fica em `src/soma.js:1` e só o teste a usa.'); } }
		else if (/You are Revisor/.test(sis)) { if (n === 0) { usa([['search', { query: 'soma' }]]); } else { await dorme(900); await fala('Risco: texto no lugar de número junta em vez de somar.'); } }
		else if (/conserte a soma/i.test(ped)) {
			if (n === 0) { await fala('Vou olhar o código e o teste.'); usa([['read_file', { path: 'src/soma.js' }], ['search', { query: 'soma(' }], ['update_plan', { steps: [{ text: 'Ler a função e o teste', status: 'doing' }, { text: 'Consertar', status: 'todo' }, { text: 'Rodar o teste', status: 'todo' }] }]]); }
			else if (n === 1) { usa([['edit_file', { path: 'src/soma.js', old_text: 'return a - b;', new_text: 'return a + b;' }], ['write_file', { path: 'src/dobro.js', content: "import { soma } from './soma.js';\nexport const dobro = x => soma(x, x);\n" }]]); }
			else if (n === 2) { usa([['run_command', { command: 'node teste.mjs' }]]); }
			else { await fala('A função **subtraía**: troquei o sinal em `src/soma.js:2` e o teste passou.\n\n| Arquivo | Mudança |\n|---|---|\n| soma.js | sinal trocado |\n| dobro.js | novo |\n\n```js\nsoma(2, 3) // 5\n```\n\nFalta decidir se `dobro` entra na documentação.'); }
		}
		else if (/divida/i.test(ped)) { if (n === 0) { await fala('Peço a dois agentes ao mesmo tempo.'); usa([['delegate', { tasks: [{ agent: 'Explorador', task: 'Diga onde a soma é usada.' }, { agent: 'Revisor', task: 'Procure riscos na soma.' }] }]]); } else { await fala('Os dois concordam: a soma está certa, mas falta tratar texto.'); } }
		else if (/segredo/i.test(ped)) { if (n === 0) { usa([['read_file', { path: '.env' }]]); } else { await fala('Sem o arquivo eu não continuo.'); } }
		else if (/navegue/i.test(ped)) { const u = /http\S+/.exec(ped)[0]; if (n === 0) { usa([['browser', { action: 'open', url: u }]]); } else if (n === 1) { usa([['browser', { action: 'type', ref: 1, text: 'Ana' }]]); } else if (n === 2) { usa([['browser', { action: 'click', ref: 2 }]]); } else if (n === 3) { usa([['browser', { action: 'screenshot' }]]); } else { await fala('A página respondeu ao clique.'); } }
		else if (/olhe o terminal/i.test(ped)) { if (n === 0) { usa([['read_terminal', { only_failed: true }], ['activity', {}], ['symbols', { action: 'outline', path: 'src/soma.js' }]]); } else { await fala('Vi o erro.'); } }
		else if (/automação/i.test(ped)) { if (n === 0) { usa([['automation', { action: 'save', automation: { nome: 'Testar ao salvar', quando: { tipo: 'salvar', arquivos: 'src/**' }, passos: [{ comando: 'node --version' }, { comando: 'echo rodou > rodou.txt' }] } }]]); } else { await fala('Criada.'); } }
		else if (/demore/i.test(ped)) { for (let i = 0; i < 400 && !r.destroyed; i++) { await fala('trabalhando '); } }
		else { await fala('Olá. Estou pronto.'); }
		const u = b.messages.at(-1); void u; void ferr;
		p({ choices: [{ delta: {}, finish_reason: 'stop' }] }); p({ choices: [], usage: { prompt_tokens: 1200 + 300 * b.messages.length, completion_tokens: 90 } }); r.end('data: [DONE]\n\n');
	});
});
