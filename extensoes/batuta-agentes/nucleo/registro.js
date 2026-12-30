'use strict';
/** O registro oficial de servidores MCP, e uns poucos que quase todo mundo quer. */
const MCP = 'https://registry.modelcontextprotocol.io/v0/servers';
const INDICADOS = [
	{ nome: 'playwright', titulo: 'Navegador (Playwright)', descricao: 'Os agentes abrem páginas, clicam, preenchem e tiram fotos para testar o que fizeram.', cfg: { comando: 'npx', args: ['-y', '@playwright/mcp@latest'] } },
	{ nome: 'context7', titulo: 'Documentação atual (Context7)', descricao: 'Traz a documentação da versão certa das bibliotecas que o projeto usa.', cfg: { url: 'https://mcp.context7.com/mcp' } },
	{ nome: 'deepwiki', titulo: 'Repositórios públicos (DeepWiki)', descricao: 'Responde como funciona qualquer repositório público do GitHub.', cfg: { url: 'https://mcp.deepwiki.com/mcp' } },
	{ nome: 'pensar', titulo: 'Pensar em etapas', descricao: 'Um caderno de raciocínio para problemas longos.', cfg: { comando: 'npx', args: ['-y', '@modelcontextprotocol/server-sequential-thinking'] } },
	{ nome: 'memoria', titulo: 'Memória em grafo', descricao: 'Guarda fatos e as ligações entre eles num arquivo deste computador.', cfg: { comando: 'npx', args: ['-y', '@modelcontextprotocol/server-memory'] } },
	{ nome: 'github', titulo: 'GitHub', descricao: 'Issues, pull requests, Actions e código dos seus repositórios, com a conta que você conectou na Batuta.', cfg: { url: 'https://api.githubcopilot.com/mcp/', headers: { Authorization: 'Bearer ${chave:github}' } }, github: true },
	{ nome: 'linear', titulo: 'Linear', descricao: 'Lê e escreve tarefas. O login abre no navegador.', cfg: { comando: 'npx', args: ['-y', 'mcp-remote', 'https://mcp.linear.app/mcp'] } },
	{ nome: 'notion', titulo: 'Notion', descricao: 'Lê e escreve páginas. O login abre no navegador.', cfg: { comando: 'npx', args: ['-y', 'mcp-remote', 'https://mcp.notion.com/mcp'] } },
	{ nome: 'sentry', titulo: 'Sentry', descricao: 'Erros de produção, com a pilha e o contexto. O login abre no navegador.', cfg: { comando: 'npx', args: ['-y', 'mcp-remote', 'https://mcp.sentry.dev/mcp'] } },
	{ nome: 'supabase', titulo: 'Supabase', descricao: 'Tabelas, SQL e registros dos seus projetos. O login abre no navegador.', cfg: { comando: 'npx', args: ['-y', 'mcp-remote', 'https://mcp.supabase.com/mcp'] } },
];
/** De uma ficha do registro para a nossa configuracao. "falta" sao as chaves que a pessoa precisa preencher. */
function receita(s) {
	const nome = s.name.split('/').pop().replace(/[^\w-]/g, '-');
	const remoto = (s.remotes ?? []).find(r => r.type === 'streamable-http' && !/[{}]/.test(r.url));
	const pede = l => (l ?? []).filter(x => x.isRequired).map(x => ({ nome: x.name, descricao: x.description ?? '', segredo: !!x.isSecret }));
	if (remoto) { return { nome, cfg: { url: remoto.url }, falta: pede(remoto.headers).map(x => ({ ...x, onde: 'headers' })) }; }
	const p = (s.packages ?? []).find(x => ['npm', 'pypi', 'oci'].includes(x.registryType) && (x.transport?.type ?? 'stdio') === 'stdio');
	if (!p || !/^[@\w./:-]+$/.test(p.identifier)) { return null; }
	const v = p.version && p.version !== 'latest' && /^[\w.+-]+$/.test(p.version) ? p.version : '', env = pede(p.environmentVariables).map(x => ({ ...x, onde: 'env' }));
	const fixos = (p.packageArguments ?? []).filter(a => a.value && !/[{}]/.test(a.value)).flatMap(a => a.type === 'named' ? [a.name, a.value] : [a.value]);
	const nomeado = (p.packageArguments ?? []).some(a => a.isRequired && !a.value && !a.default);
	if (nomeado) { return null; }
	const c = p.registryType === 'npm' ? { comando: 'npx', args: ['-y', `${p.identifier}${v ? '@' + v : ''}`, ...fixos] } : p.registryType === 'pypi' ? { comando: 'uvx', args: [`${p.identifier}${v ? '==' + v : ''}`, ...fixos] } : { comando: 'docker', args: ['run', '-i', '--rm', ...env.flatMap(e => ['-e', e.nome]), p.identifier.includes(':') || !v ? p.identifier : `${p.identifier}:${v}`, ...fixos] };
	return { nome, cfg: c, falta: env };
}
async function procuraMcp({ busca = '', mais = '' } = {}, sinal) {
	const u = new URL(MCP); u.searchParams.set('limit', '50'); u.searchParams.set('version', 'latest'); if (busca) { u.searchParams.set('search', busca); } if (mais) { u.searchParams.set('cursor', mais); }
	const r = await fetch(u, { signal: sinal ?? AbortSignal.timeout(20000) }); if (!r.ok) { throw new Error(`O registro de MCP respondeu ${r.status}.`); }
	const j = await r.json(), vistos = new Set();
	return { lista: (j.servers ?? []).map(x => ({ id: x.server.name, titulo: x.server.title ?? x.server.name.split('/').pop(), descricao: x.server.description ?? '', site: x.server.repository?.url ?? x.server.websiteUrl ?? '', receita: receita(x.server) })).filter(x => !vistos.has(x.id) && vistos.add(x.id)), mais: j.metadata?.nextCursor ?? '' };
}
module.exports = { INDICADOS, receita, procuraMcp };
