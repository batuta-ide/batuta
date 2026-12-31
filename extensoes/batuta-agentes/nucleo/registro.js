'use strict';
/** O registro oficial de servidores MCP. As integracoes prontas ficam em catalogo.js. */
const MCP = 'https://registry.modelcontextprotocol.io/v0/servers';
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
module.exports = { receita, procuraMcp };
