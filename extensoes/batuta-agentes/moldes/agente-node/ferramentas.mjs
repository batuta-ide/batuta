// O que o agente pode fazer. Cada ferramenta tem nome, explicação, formato e função.
// A explicação é lida pelo modelo: diga quando usar e o que volta. Poucas e claras vencem muitas e parecidas.
import fs from 'node:fs';
import path from 'node:path';

const RAIZ = fs.realpathSync(path.join(import.meta.dirname, 'notas'));

/** Só deixa sair o que está na pasta das notas. Quem escolhe o caminho é o modelo: não confie. */
function dentro(nome) {
  const p = path.resolve(RAIZ, nome);
  if (!fs.existsSync(p)) throw new Error(`não existe ${nome}. Use listar para ver os nomes`);
  const real = fs.realpathSync(p);
  if (!real.startsWith(RAIZ + path.sep)) throw new Error('o caminho precisa ficar dentro de notas');
  return real;
}
const nomes = () => fs.readdirSync(RAIZ, { recursive: true }).filter((n) => fs.statSync(path.join(RAIZ, n)).isFile()).sort();
const ler = ({ arquivo }) => fs.readFileSync(dentro(arquivo), 'utf8');
const texto = (description) => ({ type: 'string', description });

export const FERRAMENTAS = [
  { name: 'listar', description: 'Lista os arquivos de notas. Comece por aqui quando não souber o nome.', parameters: { type: 'object', properties: {} }, faz: () => nomes().join('\n') || 'a pasta está vazia' },
  { name: 'ler', description: 'Devolve o texto inteiro de um arquivo de notas.', parameters: { type: 'object', properties: { arquivo: texto('nome que apareceu em listar') }, required: ['arquivo'] }, faz: ler },
  {
    name: 'procurar', description: 'Procura um trecho em todas as notas e devolve arquivo, linha e texto.',
    parameters: { type: 'object', properties: { texto: texto('uma palavra ou trecho curto') }, required: ['texto'] },
    faz: (d) => nomes().flatMap((n) => ler({ arquivo: n }).split('\n').flatMap((l, i) => (l.toLowerCase().includes(d.texto.toLowerCase()) ? [`${n}:${i + 1}: ${l.trim()}`] : []))).slice(0, 50).join('\n') || 'nada encontrado',
  },
  { name: 'contar_palavras', description: 'Conta as palavras de um arquivo. Use em vez de contar de cabeça.', parameters: { type: 'object', properties: { arquivo: texto('nome que apareceu em listar') }, required: ['arquivo'] }, faz: (d) => String(ler(d).split(/\s+/).filter(Boolean).length) },
];

/** Roda uma ferramenta. Nunca levanta erro: o modelo recebe o motivo e tenta de outro jeito. */
export async function executa(nome, argumentos) {
  const f = FERRAMENTAS.find((x) => x.name === nome);
  if (!f) return `ERRO: não existe a ferramenta ${nome}. As que existem: ${FERRAMENTAS.map((x) => x.name).join(', ')}`;
  try {
    const dados = typeof argumentos === 'string' ? JSON.parse(argumentos) : argumentos, { properties, required = [] } = f.parameters;
    const falta = required.filter((k) => typeof dados?.[k] !== 'string' || !dados[k]), sobra = Object.keys(dados ?? {}).filter((k) => !Object.hasOwn(properties, k));
    if (falta.length || sobra.length) return `ERRO: confira os campos. Faltam: ${falta.join(', ') || 'nenhum'}. Não existem: ${sobra.join(', ') || 'nenhum'}`;
    return String(await f.faz(dados));
  } catch (e) { return `ERRO: ${e.message}`; }
}
