// Um servidor MCP sem biblioteca de fora: dá ferramentas novas a qualquer agente que fale o protocolo.
// A conversa é JSON, uma mensagem por linha, pela entrada e pela saída do programa.
// Por isso nada pode ir para console.log: use console.error para recados.
import readline from 'node:readline';

// Em 2026-07-28 o protocolo perdeu a sessão: cada pedido diz a versão que fala. Os editores mais antigos ainda
// começam por "initialize". Este servidor atende os dois.
const NOVA = '2026-07-28', ANTIGAS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'], IO = 'io.modelcontextprotocol/';
const EU = { name: '__NOME__', version: '0.1.0' }, GUIA = 'Atividades da equipe. Liste antes de concluir.';
const ATIVIDADES = new Map([['1', { titulo: 'Escrever as provas', feita: false }], ['2', { titulo: 'Trocar as instruções', feita: false }]]);

/** name e description são lidos pelo modelo. annotations diz ao editor o que pede licença. */
const FERRAMENTAS = [
  {
    name: 'listar_atividades', description: 'Lista as atividades com número, título e situação.', annotations: { readOnlyHint: true },
    inputSchema: { type: 'object', properties: { so_abertas: { type: 'boolean', description: 'esconde as que já foram feitas' } } },
    faz: ({ so_abertas }) => [...ATIVIDADES].filter(([, a]) => !so_abertas || !a.feita).map(([n, a]) => `${n}. ${a.titulo}${a.feita ? ' (feita)' : ''}`).join('\n') || 'nenhuma atividade',
  },
  {
    name: 'concluir_atividade', description: 'Marca uma atividade como feita. Use o número que apareceu em listar_atividades.', annotations: { readOnlyHint: false, idempotentHint: true },
    inputSchema: { type: 'object', properties: { numero: { type: 'string', description: 'o número da atividade' } }, required: ['numero'] },
    faz: ({ numero }) => { const a = ATIVIDADES.get(numero); if (!a) throw new Error(`não existe a atividade ${numero}`); a.feita = true; return `"${a.titulo}" concluída`; },
  },
];

async function responde(m) {
  const pedida = m.params?._meta?.[`${IO}protocolVersion`];
  if (pedida && pedida !== NOVA) throw Object.assign(new Error('versão do protocolo não atendida'), { code: -32022, data: { supported: [NOVA, ...ANTIGAS], requested: pedida } });
  const r = await faz(m), lista = ['tools/list', 'server/discover'].includes(m.method);
  return pedida ? { resultType: 'complete', ...r, ...(lista && { ttlMs: 60_000, cacheScope: 'private' }), _meta: { [`${IO}serverInfo`]: EU } } : r;
}

async function faz({ method, params = {} }) {
  if (method === 'server/discover') return { supportedVersions: [NOVA, ...ANTIGAS], capabilities: { tools: {} }, instructions: GUIA };
  if (method === 'initialize') return { protocolVersion: ANTIGAS.includes(params.protocolVersion) ? params.protocolVersion : ANTIGAS[0], capabilities: { tools: {} }, serverInfo: EU, instructions: GUIA };
  if (method === 'ping') return {};
  if (method === 'tools/list') return { tools: FERRAMENTAS.map(({ faz: _faz, ...f }) => f) };
  if (method === 'tools/call') {
    const f = FERRAMENTAS.find((x) => x.name === params.name);
    if (!f) throw Object.assign(new Error(`não existe a ferramenta ${params.name}`), { code: -32602 });
    // Erro da ferramenta é resposta, não falha do protocolo: assim o modelo lê e corrige
    try {
      const dados = params.arguments ?? {}, falta = (f.inputSchema.required ?? []).filter((k) => dados[k] === undefined);
      if (falta.length) throw new Error(`faltam os campos: ${falta.join(', ')}`);
      return { content: [{ type: 'text', text: String(await f.faz(dados)) }] };
    } catch (e) { return { isError: true, content: [{ type: 'text', text: e.message }] }; }
  }
  throw Object.assign(new Error(`não conheço ${method}`), { code: -32601 });
}

const manda = (m) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`);
readline.createInterface({ input: process.stdin }).on('line', async (l) => {
  if (!l.trim()) return;
  let m;
  try { m = JSON.parse(l); } catch { return manda({ id: null, error: { code: -32700, message: 'isto não é JSON' } }); }
  if (m.id === undefined) return; // aviso, não espera resposta
  try { manda({ id: m.id, result: await responde(m) }); } catch (e) { manda({ id: m.id, error: { code: e.code ?? -32603, message: e.message, ...(e.data && { data: e.data }) } }); }
});
