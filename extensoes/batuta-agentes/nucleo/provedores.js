'use strict';
const { eventos } = require('./sse');

/** Provedores que ja vem prontos. A chave de cada um fica no cofre do sistema, nunca em arquivo. */
const PRONTOS = [
	{ id: 'anthropic', nome: 'Anthropic (Claude)', tipo: 'anthropic', url: 'https://api.anthropic.com', painel: 'https://platform.claude.com/settings/keys', modelos: ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5', 'claude-fable-5-2'] },
	{ id: 'openai', nome: 'OpenAI (GPT)', tipo: 'openai', url: 'https://api.openai.com/v1', painel: 'https://platform.openai.com/api-keys' },
	{ id: 'google', nome: 'Google (Gemini)', tipo: 'openai', url: 'https://generativelanguage.googleapis.com/v1beta/openai', painel: 'https://aistudio.google.com/apikey' },
	{ id: 'xai', nome: 'xAI (Grok)', tipo: 'openai', url: 'https://api.x.ai/v1', painel: 'https://console.x.ai' },
	{ id: 'deepseek', nome: 'DeepSeek', tipo: 'openai', url: 'https://api.deepseek.com/v1', painel: 'https://platform.deepseek.com/api_keys' },
	{ id: 'openrouter', nome: 'OpenRouter', tipo: 'openai', url: 'https://openrouter.ai/api/v1', painel: 'https://openrouter.ai/keys', conta: true, resumo: 'Uma conta só para centenas de modelos, alguns grátis' },
	{ id: 'mistral', nome: 'Mistral', tipo: 'openai', url: 'https://api.mistral.ai/v1', painel: 'https://console.mistral.ai/api-keys' },
	{ id: 'groq', nome: 'Groq', tipo: 'openai', url: 'https://api.groq.com/openai/v1', painel: 'https://console.groq.com/keys' },
	{ id: 'nvidia', nome: 'NVIDIA NIM', tipo: 'openai', url: 'https://integrate.api.nvidia.com/v1', painel: 'https://build.nvidia.com' },
	{ id: 'moonshot', nome: 'Moonshot (Kimi)', tipo: 'openai', url: 'https://api.moonshot.ai/v1', painel: 'https://platform.moonshot.ai/console/api-keys' },
	{ id: 'qwen', nome: 'Alibaba (Qwen)', tipo: 'openai', url: 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1', painel: 'https://modelstudio.console.alibabacloud.com' },
	{ id: 'zai', nome: 'Z.ai (GLM)', tipo: 'openai', url: 'https://api.z.ai/api/paas/v4', painel: 'https://z.ai/manage-apikey/apikey-list' },
	{ id: 'minimax', nome: 'MiniMax', tipo: 'openai', url: 'https://api.minimax.io/v1', painel: 'https://platform.minimax.io' },
	{ id: 'cerebras', nome: 'Cerebras', tipo: 'openai', url: 'https://api.cerebras.ai/v1', painel: 'https://cloud.cerebras.ai' },
	{ id: 'together', nome: 'Together AI', tipo: 'openai', url: 'https://api.together.ai/v1', painel: 'https://api.together.ai/settings/api-keys' },
	{ id: 'fireworks', nome: 'Fireworks', tipo: 'openai', url: 'https://api.fireworks.ai/inference/v1', painel: 'https://app.fireworks.ai/settings/users/api-keys' },
	{ id: 'huggingface', nome: 'Hugging Face', tipo: 'openai', url: 'https://router.huggingface.co/v1', painel: 'https://huggingface.co/settings/tokens' },
	{ id: 'cohere', nome: 'Cohere', tipo: 'openai', url: 'https://api.cohere.ai/compatibility/v1', painel: 'https://dashboard.cohere.com/api-keys' },
	{ id: 'sambanova', nome: 'SambaNova', tipo: 'openai', url: 'https://api.sambanova.ai/v1', painel: 'https://cloud.sambanova.ai/apis' },
	{ id: 'deepinfra', nome: 'DeepInfra', tipo: 'openai', url: 'https://api.deepinfra.com/v1/openai', painel: 'https://deepinfra.com/dash/api_keys' },
	{ id: 'nebius', nome: 'Nebius', tipo: 'openai', url: 'https://api.tokenfactory.nebius.com/v1', painel: 'https://tokenfactory.nebius.com' },
	{ id: 'novita', nome: 'Novita', tipo: 'openai', url: 'https://api.novita.ai/openai/v1', painel: 'https://novita.ai/settings/key-management' },
	{ id: 'stepfun', nome: 'StepFun', tipo: 'openai', url: 'https://api.stepfun.ai/v1', painel: 'https://platform.stepfun.ai' },
	{ id: 'vercel', nome: 'Vercel AI Gateway', tipo: 'openai', url: 'https://ai-gateway.vercel.sh/v1', painel: 'https://vercel.com/dashboard/ai' },
	{ id: 'ollamanuvem', nome: 'Ollama na nuvem', tipo: 'openai', url: 'https://ollama.com/v1', painel: 'https://ollama.com/settings/keys' },
	{ id: 'local', nome: 'Baixados na Batuta', tipo: 'openai', url: 'http://127.0.0.1:0/v1', semChave: true, local: true, interno: true },
	{ id: 'openjarvis', nome: 'OpenJarvis (neste computador)', tipo: 'openai', url: 'http://localhost:8000/v1', semChave: true, local: true },
	{ id: 'ollama', nome: 'Ollama (neste computador)', tipo: 'openai', url: 'http://localhost:11434/v1', semChave: true, local: true },
	{ id: 'lmstudio', nome: 'LM Studio (neste computador)', tipo: 'openai', url: 'http://localhost:1234/v1', semChave: true, local: true },
];

class ErroDoModelo extends Error {
	constructor(mensagem, { status = 0, tipo = '', espera = 0 } = {}) {
		super(mensagem);
		this.name = 'ErroDoModelo';
		this.status = status;
		this.tipo = tipo;
		this.espera = espera;
	}
}

function explica(status, detalhe, provedor) {
	const d = detalhe ? ` Resposta: ${detalhe}` : '';
	if (status === 401 || status === 403) { return `${provedor.nome} recusou a chave. Confira na Central da Batuta, em Contas.${d}`; }
	if (status === 402) { return `${provedor.nome} avisou que faltam créditos na conta.${d}`; }
	if (status === 404) { return `O modelo ou o endereço não existe em ${provedor.nome}.${d}`; }
	if (status === 413) { return `A conversa ficou grande demais para um pedido. Use /compactar.${d}`; }
	if (status === 429) { return `${provedor.nome} pediu para esperar: limite de uso atingido.${d}`; }
	if (status >= 500) { return `${provedor.nome} está com problema agora (${status}).${d}`; }
	return `${provedor.nome} recusou o pedido (${status}).${d}`;
}

async function erroDe(resposta, provedor) {
	let detalhe = '', tipo = '';
	try {
		const t = await resposta.text();
		try {
			const j = JSON.parse(t);
			const e = Array.isArray(j) ? j[0]?.error : j.error;
			detalhe = typeof e === 'string' ? e : e?.message ?? j.message ?? j.detail ?? '';
			tipo = e?.type ?? '';
			if (typeof detalhe !== 'string') { detalhe = JSON.stringify(detalhe); }
		} catch { detalhe = t; }
	} catch { /* corpo ilegivel */ }
	detalhe = String(detalhe).replace(/\s+/g, ' ').slice(0, 400);
	return new ErroDoModelo(explica(resposta.status, detalhe, provedor), {
		status: resposta.status, tipo, espera: Number(resposta.headers.get('retry-after')) || 0,
	});
}

const dorme = (ms, sinal) => new Promise((ok, nao) => {
	const fim = () => { clearTimeout(t); nao(sinal.reason ?? new Error('parado')); };
	const t = setTimeout(() => { sinal?.removeEventListener('abort', fim); ok(); }, ms);
	if (sinal?.aborted) { fim(); } else { sinal?.addEventListener('abort', fim, { once: true }); }
});

/** Pede de novo so quando faz sentido: queda de rede, 429 e erro do servidor, antes de chegar qualquer texto. */
async function pede(url, opcoes, provedor, { tentativas = 3, base = 1500, aviso } = {}) {
	for (let i = 0; ; i++) {
		let erro;
		try {
			const r = await fetch(url, opcoes);
			if (r.ok) { return r; }
			erro = await erroDe(r, provedor);
			if (![408, 409, 429].includes(r.status) && r.status < 500) { throw erro; }
		} catch (e) {
			if (opcoes.signal?.aborted) { throw e; }
			if (e instanceof ErroDoModelo && e !== erro) { throw e; }
			if (e === erro && ![408, 409, 429].includes(e.status) && e.status < 500) { throw e; }
			erro ??= new ErroDoModelo(provedor.semChave
				? `Não consegui falar com ${provedor.nome} em ${provedor.url}. O programa está aberto?`
				: `Não consegui falar com ${provedor.nome}. Confira a internet.`, { tipo: 'rede' });
		}
		if (i + 1 >= tentativas) { throw erro; }
		const espera = Math.min(erro.espera ? erro.espera * 1000 : base * 2 ** i, 60000);
		aviso?.(`${erro.message} Tento de novo em ${Math.ceil(espera / 1000)} s.`);
		await dorme(espera, opcoes.signal);
	}
}

const junta = (url, caminho) => url.replace(/\/+$/, '') + caminho;

function cabecalhos(provedor, chave) {
	const c = { 'content-type': 'application/json', ...(provedor.cabecalhos ?? {}) };
	if (provedor.tipo === 'anthropic') {
		c['anthropic-version'] = '2026-10-21';
		if (chave) { c['x-api-key'] = chave; }
		if (typeof process === 'undefined' || !process.versions?.node) { c['anthropic-dangerous-direct-browser-access'] = 'true'; }
	} else if (chave) { c.authorization = `Bearer ${chave}`; }
	return c;
}

function lePartes(json) {
	if (!json || !json.trim()) { return { entrada: {} }; }
	try {
		const v = JSON.parse(json);
		if (v && typeof v === 'object' && !Array.isArray(v)) { return { entrada: v }; }
	} catch { /* cai no aviso */ }
	return { entrada: {}, invalida: json.slice(0, 2000) };
}

/* ---------- Anthropic ---------- */

/** So os campos que a API conhece: o que comeca com "_" e nosso. */
function limpaBloco(b) {
	const o = {};
	for (const k of Object.keys(b)) { if (k[0] !== '_') { o[k] = b[k]; } }
	return o;
}

async function anthropic({ provedor, chave, modelo, sistema, mensagens, ferramentas, esforco, maximo, sinal, aoReceber, aviso, base }) {
	const corpo = {
		model: modelo,
		max_tokens: maximo || 64000,
		stream: true,
		system: sistema,
		messages: mensagens.map(m => ({ role: m.role, content: typeof m.content === 'string' ? m.content : m.content.map(limpaBloco) })),
		cache_control: { type: 'ephemeral' },
	};
	if (ferramentas?.length) {
		corpo.tools = ferramentas.map(f => ({ name: f.name, description: f.description, input_schema: f.input_schema, eager_input_streaming: true }));
	}
	if (!/haiku-4|sonnet-4-5|opus-4-[015]|claude-3/.test(modelo)) {
		corpo.thinking = { type: 'adaptive', display: 'summarized' };
		if (esforco && esforco !== 'padrao') { corpo.output_config = { effort: esforco }; }
	}
	const c = cabecalhos(provedor, chave);
	if (/fable-5|opus-5|sonnet-5-[56]/.test(modelo) && provedor.url.includes('api.anthropic.com')) {
		c['anthropic-beta'] = 'server-side-fallback-2026-07-01';
		corpo.fallbacks = 'default';
	}
	const resposta = await pede(junta(provedor.url, '/v1/messages'), { method: 'POST', headers: c, body: JSON.stringify(corpo), signal: sinal }, provedor, { aviso, base });
	const blocos = [], partes = [];
	let parada = '', detalhe = null, acabou = false;
	const uso = { entrada: 0, saida: 0, cache: 0 };
	const soma = u => {
		if (!u) { return; }
		if (u.input_tokens !== undefined) {
			uso.cache = u.cache_read_input_tokens ?? 0;
			uso.entrada = (u.input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) + uso.cache;
		}
		if (u.output_tokens !== undefined) { uso.saida = u.output_tokens; }
	};
	for await (const { dados } of eventos(resposta.body)) {
		const e = JSON.parse(dados);
		if (e.type === 'message_start') { soma(e.message?.usage); }
		else if (e.type === 'content_block_start') {
			blocos[e.index] = { ...e.content_block };
			partes[e.index] = '';
			if (e.content_block.type === 'tool_use') { aoReceber?.({ tipo: 'ferramenta', id: e.content_block.id, nome: e.content_block.name }); }
			if (e.content_block.type === 'thinking') { aoReceber?.({ tipo: 'pensando', texto: '' }); }
		} else if (e.type === 'content_block_delta') {
			const b = blocos[e.index], d = e.delta;
			if (d.type === 'text_delta') { b.text += d.text; aoReceber?.({ tipo: 'texto', texto: d.text }); }
			else if (d.type === 'thinking_delta') { b.thinking += d.thinking; aoReceber?.({ tipo: 'pensando', texto: d.thinking }); }
			else if (d.type === 'signature_delta') { b.signature = (b.signature ?? '') + d.signature; }
			else if (d.type === 'input_json_delta') { partes[e.index] += d.partial_json; aoReceber?.({ tipo: 'escrevendo', id: b.id, tamanho: partes[e.index].length }); }
		} else if (e.type === 'content_block_stop') {
			const b = blocos[e.index];
			if (b?.type === 'tool_use') {
				const { entrada, invalida } = partes[e.index] ? lePartes(partes[e.index]) : { entrada: b.input ?? {} };
				b.input = entrada;
				if (invalida !== undefined) { b._invalida = invalida; }
			}
		} else if (e.type === 'message_delta') {
			parada = e.delta?.stop_reason ?? parada;
			detalhe = e.delta?.stop_details ?? detalhe;
			soma(e.usage);
		} else if (e.type === 'message_stop') { acabou = true; }
		else if (e.type === 'error') { throw new ErroDoModelo(`${provedor.nome}: ${e.error?.message ?? 'erro no meio da resposta'}`, { status: e.error?.type === 'overloaded_error' ? 529 : 500, tipo: e.error?.type }); }
	}
	if (!acabou) { throw new ErroDoModelo('A resposta foi cortada no meio. Peça para continuar.', { tipo: 'cortada' }); }
	return { conteudo: blocos.filter(Boolean), parada: parada === 'tool_use' ? 'ferramentas' : parada === 'max_tokens' ? 'limite' : parada === 'refusal' ? 'recusa' : 'fim', detalhe, uso };
}

/* ---------- Compativeis com a OpenAI ---------- */

function paraOpenAI(sistema, mensagens) {
	const saida = [{ role: 'system', content: sistema }];
	for (const m of mensagens) {
		if (typeof m.content === 'string') { saida.push({ role: m.role, content: m.content }); continue; }
		if (m.role === 'assistant') {
			const texto = m.content.filter(b => b.type === 'text').map(b => b.text).join('');
			const chamadas = m.content.filter(b => b.type === 'tool_use').map(b => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) } }));
			saida.push({ role: 'assistant', content: texto || (chamadas.length ? null : ''), ...(chamadas.length ? { tool_calls: chamadas } : {}) });
			continue;
		}
		const resto = [], fotos = [];
		for (const b of m.content) {
			if (b.type === 'tool_result') {
				const t = typeof b.content === 'string' ? b.content : (b.content ?? []).map(x => x.text ?? '').join('');
				// Este formato nao leva imagem na resposta de uma ferramenta: ela vai logo depois, numa mensagem propria.
				if (Array.isArray(b.content)) { fotos.push(...b.content.filter(x => x.type === 'image')); }
				saida.push({ role: 'tool', tool_call_id: b.tool_use_id, content: (b.is_error ? 'ERRO: ' : '') + t });
			} else if (b.type === 'text') { resto.push({ type: 'text', text: b.text }); }
			else if (b.type === 'image') { resto.push({ type: 'image_url', image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } }); }
		}
		if (fotos.length) { resto.unshift({ type: 'text', text: 'Image returned by the tool:' }, ...fotos.map(b => ({ type: 'image_url', image_url: { url: `data:${b.source.media_type};base64,${b.source.data}` } }))); }
		if (resto.length) { saida.push({ role: 'user', content: resto.every(x => x.type === 'text') ? resto.map(x => x.text).join('\n\n') : resto }); }
	}
	return saida;
}

async function openai({ provedor, chave, modelo, sistema, mensagens, ferramentas, maximo, sinal, aoReceber, aviso, base }) {
	const corpo = { model: modelo, stream: true, messages: paraOpenAI(sistema, mensagens), stream_options: { include_usage: true } };
	if (maximo) { corpo[provedor.id === 'openai' ? 'max_completion_tokens' : 'max_tokens'] = maximo; }
	if (ferramentas?.length) { corpo.tools = ferramentas.map(f => ({ type: 'function', function: { name: f.name, description: f.description, parameters: f.input_schema } })); }
	const envia = () => pede(junta(provedor.url, '/chat/completions'), { method: 'POST', headers: cabecalhos(provedor, chave), body: JSON.stringify(corpo), signal: sinal }, provedor, { aviso, base });
	let resposta;
	try { resposta = await envia(); }
	catch (e) {
		// Alguns servidores nao aceitam stream_options.
		if (e.status !== 400 || !/stream_options|include_usage/i.test(e.message)) { throw e; }
		delete corpo.stream_options;
		resposta = await envia();
	}
	let texto = '', pensa = '', parada = '', acabou = false;
	const chamadas = [];
	const uso = { entrada: 0, saida: 0, cache: 0 };
	for await (const { dados } of eventos(resposta.body)) {
		if (dados.trim() === '[DONE]') { acabou = true; break; }
		let e;
		try { e = JSON.parse(dados); } catch { continue; }
		if (e.error) { throw new ErroDoModelo(`${provedor.nome}: ${e.error.message ?? JSON.stringify(e.error).slice(0, 300)}`, { status: Number(e.error.code) || 500 }); }
		if (e.usage) { uso.entrada = e.usage.prompt_tokens ?? 0; uso.saida = e.usage.completion_tokens ?? 0; uso.cache = e.usage.prompt_tokens_details?.cached_tokens ?? 0; }
		const o = e.choices?.[0];
		if (!o) { continue; }
		const d = o.delta ?? {};
		const p = d.reasoning_content ?? d.reasoning;
		if (typeof p === 'string' && p) { pensa += p; aoReceber?.({ tipo: 'pensando', texto: p }); }
		if (d.content) { texto += d.content; aoReceber?.({ tipo: 'texto', texto: d.content }); }
		for (const c of d.tool_calls ?? []) {
			const i = c.index ?? (c.id && chamadas.findIndex(x => x?.id === c.id) >= 0 ? chamadas.findIndex(x => x?.id === c.id) : c.id ? chamadas.length : Math.max(0, chamadas.length - 1));
			if (!chamadas[i]) { chamadas[i] = { id: '', nome: '', json: '', dito: false }; }
			const x = chamadas[i];
			if (c.id) { x.id = c.id; }
			if (c.function?.name && !x.nome) { x.nome = c.function.name; }
			if (c.function?.arguments) { x.json += typeof c.function.arguments === 'string' ? c.function.arguments : JSON.stringify(c.function.arguments); }
			if (x.nome && !x.dito) { x.id ||= `chamada_${Date.now().toString(36)}_${i}`; x.dito = true; aoReceber?.({ tipo: 'ferramenta', id: x.id, nome: x.nome }); }
			else if (x.dito) { aoReceber?.({ tipo: 'escrevendo', id: x.id, tamanho: x.json.length }); }
		}
		if (o.finish_reason) { parada = o.finish_reason; acabou = true; }
	}
	if (!acabou) { throw new ErroDoModelo('A resposta foi cortada no meio. Peça para continuar.', { tipo: 'cortada' }); }
	const conteudo = [];
	if (texto) { conteudo.push({ type: 'text', text: texto }); }
	for (const c of chamadas.filter(Boolean)) {
		const { entrada, invalida } = lePartes(c.json);
		conteudo.push({ type: 'tool_use', id: c.id, name: c.nome, input: entrada, ...(invalida !== undefined ? { _invalida: invalida } : {}) });
	}
	const temChamada = conteudo.some(b => b.type === 'tool_use');
	return { conteudo, parada: parada === 'length' ? 'limite' : temChamada ? 'ferramentas' : parada === 'content_filter' ? 'recusa' : 'fim', detalhe: null, uso };
}

const conversa = p => (p.provedor.tipo === 'anthropic' ? anthropic(p) : openai(p));

/** Modelos que a conta enxerga, perguntando ao proprio provedor. */
async function listaModelos(provedor, chave, sinal) {
	const url = provedor.tipo === 'anthropic' ? junta(provedor.url, '/v1/models?limit=100') : junta(provedor.url, '/models');
	const r = await pede(url, { headers: cabecalhos(provedor, chave), signal: sinal }, provedor, { tentativas: 1 });
	const j = await r.json();
	const l = (Array.isArray(j) ? j : j.data ?? j.models ?? []).map(m => String(m.id ?? m.name ?? '').replace(/^models\//, '')).filter(Boolean);
	const fora = /embed|whisper|tts|dall-e|moderation|rerank|guard|image|audio|realtime|transcri|detector|nvclip|riva|translate|gliner|decider|-pii|starcoder|calibration/i;
	return l.filter(m => !fora.test(m));
}

/** Catalogo da nuvem com preco e tamanho, da pagina publica do OpenRouter. Nao precisa de conta. */
async function catalogo(sinal) {
	const r = await fetch('https://openrouter.ai/api/v1/models', { signal: sinal ?? AbortSignal.timeout(20000) });
	if (!r.ok) { throw new Error(`O catálogo respondeu ${r.status}.`); }
	return (await r.json()).data.filter(m => (m.architecture?.output_modalities ?? ['text']).every(x => x === 'text' || x === 'image') && (m.architecture?.output_modalities ?? ['text']).includes('text')).map(m => ({
		id: m.id, nome: m.name, contexto: m.context_length ?? 0, entra: Number(m.pricing?.prompt) * 1e6 || 0, sai: Number(m.pricing?.completion) * 1e6 || 0, criado: m.created ?? 0,
		ferramentas: (m.supported_parameters ?? []).includes('tools'), imagem: (m.architecture?.input_modalities ?? []).includes('image'), pensa: (m.supported_parameters ?? []).includes('reasoning'),
	})).filter(m => m.entra >= 0);
}

module.exports = { PRONTOS, ErroDoModelo, conversa, listaModelos, catalogo, paraOpenAI, dorme };
