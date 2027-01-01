'use strict';
/** A ttyai, o agente de terminal: onde esta, como abre no terminal integrado e o que a Batuta divide com ela. So no computador. */
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
const maquina = require('./maquina');
const SITE = 'https://ttyai.77-216-203-35.sslip.io';
const win = process.platform === 'win32';
const casa = () => path.join(os.homedir(), '.batuta');
const padrao = () => path.join(os.homedir(), '.ttyai', 'bin', win ? 'ttyai.exe' : 'ttyai');

/** O programa: o que a pessoa escolheu, o do instalador ou o que estiver no PATH. Vazio quando nao ha. */
function acha(escolhido) { for (const p of [escolhido, padrao()]) { try { if (p && fs.statSync(p).isFile()) { return p; } } catch { /* nao esta ai */ } } return maquina.qual?.('ttyai') ?? ''; }

/** A pessoa pediu o terminal comum sempre, na pergunta da primeira abertura. */
const comum = () => fs.existsSync(path.join(casa(), 'terminal-comum'));
const voltaAttyai = () => fs.rmSync(path.join(casa(), 'terminal-comum'), { force: true });

/** Anota onde ficam os modelos baixados: a ttyai le este arquivo e usa os mesmos, sem baixar de novo. */
function anota(pasta) {
	const a = path.join(casa(), 'locais.json'), t = JSON.stringify({ pasta }, null, 2) + '\n';
	try { if (fs.readFileSync(a, 'utf8') === t) { return false; } } catch { /* primeira vez */ }
	fs.mkdirSync(casa(), { recursive: true }); const novo = `${a}.${process.pid}`; fs.writeFileSync(novo, t); fs.renameSync(novo, a); return true;
}

/* Os caminhos entram por argumento, nunca dentro do texto: nome de pasta com aspas nao vira comando. */
const SH = `T="$1"; S="$2"; C="$3"; E="$4"; J="$5"
if [ ! -x "$T" ]; then
  printf '\\n  \\033[1mttyai\\033[0m, o agente de IA deste terminal. Ela ainda não está neste computador.\\n\\n'
  printf '  \\033[38;2;255;106;74mEnter\\033[0m  instalar agora, cerca de 95 MB\\n  \\033[38;2;255;106;74ms\\033[0m      abrir o terminal comum desta vez\\n  \\033[38;2;255;106;74mn\\033[0m      abrir sempre o terminal comum\\n\\n  '
  r=s; read -r r || r=s
  case "$r" in
    '') if command -v curl >/dev/null 2>&1; then curl -fsSL ${SITE}/instalar.sh | bash; else printf '  Falta o curl para baixar.\\n'; fi ;;
    n|N) mkdir -p "$C"; : > "$C/terminal-comum"; printf '\\n  Feito. Para voltar: Batuta, Abrir a ttyai.\\n\\n' ;;
  esac
  T="$HOME/.ttyai/bin/ttyai"
  [ -z "$r" ] && N=1
else N=1; fi
PATH="$HOME/.ttyai/bin:$PATH"; export PATH
if [ -n "$N" ] && [ -x "$T" ]; then
  if [ -x "$E" ] && [ -f "$J" ]; then ELECTRON_RUN_AS_NODE=1 "$E" "$J" "$T"; fi
  "$T"; printf '\\033[?1049l\\033[?25h\\n  \\033[2mA ttyai fechou. O terminal continua aqui; escreva ttyai para voltar.\\033[0m\\n\\n'; fi
exec "$S" -l`;
const PS = (t, c, e = '', j = '') => { const a = x => `'${x.replace(/'/g, "''")}'`; return `$t=${a(t)}; $c=${a(c)}; $vai=$true
if (-not (Test-Path -LiteralPath $t)) {
  Write-Host ''; Write-Host '  ttyai, o agente de IA deste terminal. Ela ainda nao esta neste computador.'; Write-Host ''
  Write-Host '  Enter  instalar agora, cerca de 95 MB'; Write-Host '  s      abrir o terminal comum desta vez'; Write-Host '  n      abrir sempre o terminal comum'; Write-Host ''
  $r = Read-Host '  '
  if ($r -eq '') { Invoke-RestMethod ${SITE}/instalar.ps1 | Invoke-Expression; $t = Join-Path $HOME '.ttyai\\bin\\ttyai.exe' } else { $vai=$false; if ($r -eq 'n') { New-Item -ItemType Directory -Force $c | Out-Null; New-Item -ItemType File -Force (Join-Path $c 'terminal-comum') | Out-Null } }
}
$env:PATH = (Join-Path $HOME '.ttyai\\bin') + ';' + $env:PATH
if ($vai -and (Test-Path -LiteralPath $t)) {
  $e=${a(e)}; $j=${a(j)}
  if ($e -and (Test-Path -LiteralPath $e)) { $env:ELECTRON_RUN_AS_NODE='1'; $p = Start-Process -FilePath $e -ArgumentList ('"' + $j + '"'), ('"' + $t + '"') -NoNewWindow -Wait -PassThru; Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue }
  & $t; Write-Host ''; Write-Host '  A ttyai fechou. O terminal continua aqui; escreva ttyai para voltar.'; Write-Host '' }`; };

/** O que o terminal integrado roda: a ttyai e, quando ela fecha, o shell de sempre na mesma aba. */
function abre(exe, casca, carrega = true) {
	const tela = carrega ? [process.execPath, path.join(__dirname, 'carregar.js')] : ['', ''];
	if (win) { const p = /(pwsh|powershell)(\.exe)?$/i.test(casca ?? '') ? casca : 'powershell.exe'; return { shellPath: p, shellArgs: ['-NoLogo', '-NoExit', '-EncodedCommand', Buffer.from(PS(exe || padrao(), casa(), ...tela), 'utf16le').toString('base64')] }; }
	return { shellPath: '/bin/sh', shellArgs: ['-c', SH, 'ttyai', exe || padrao(), casca || process.env.SHELL || '/bin/sh', casa(), ...tela] };
}

const roda = (exe, args, entrada) => new Promise((ok, nao) => {
	const p = cp.spawn(exe, args, { windowsHide: true, env: maquina.limpaEnv?.() ?? process.env, stdio: ['pipe', 'pipe', 'pipe'] }); let s = ''; const r = setTimeout(() => p.kill(), 30000);
	p.stdout.on('data', d => { s += d; }); p.stderr.on('data', d => { s += d; }); p.on('error', nao); p.stdin.on('error', () => { }); p.on('close', c => { clearTimeout(r); ok({ codigo: c, saida: s.slice(-4000) }); }); p.stdin.end(entrada ?? '');
});
/** Deixa o motor ligado, para a tela abrir na hora. */
const aquece = exe => roda(exe, ['service', 'start']).catch(() => null);

/** Nomes que mudam de um programa para o outro. Os demais sao iguais. */
const NOMES = { moonshot: 'moonshotai', qwen: 'alibaba', together: 'togetherai', fireworks: 'fireworks-ai', novita: 'novita-ai', ollamanuvem: 'ollama-cloud' };
/** So os provedores que a ttyai conhece. */
const LEVA = new Set(['anthropic', 'openai', 'google', 'xai', 'deepseek', 'openrouter', 'mistral', 'groq', 'nvidia', 'zai', 'minimax', 'cerebras', 'huggingface', 'cohere', 'sambanova', 'deepinfra', 'nebius', 'stepfun', 'vercel', ...Object.keys(NOMES)]);
/** Leva as chaves pela entrada do programa: nao passam por arquivo nem aparecem na lista de processos. */
async function leva(exe, chaves) {
	if (!chaves.length) { return 0; }
	for (const c of chaves) { await roda(exe, ['auth', 'logout', `cred_batuta_${c.id}`]).catch(() => null); }
	const r = await roda(exe, ['auth', 'import'], JSON.stringify(chaves.map(c => ({ id: `cred_batuta_${c.id}`, integrationID: NOMES[c.id] ?? c.id, label: 'Batuta', active: true, value: { type: 'key', key: c.chave } }))));
	if (r.codigo !== 0) { throw new Error('A ttyai não aceitou as chaves. Atualize com ttyai upgrade e tente de novo.'); } return chaves.length;
}
/** O que vai para a caixa da ttyai. Arquivo salvo vai por referencia; o resto, colado. Nada aqui aperta Enter. */
function trecho({ caminho, codigo, de, ate, inteiro }) {
	// eslint-disable-next-line no-control-regex
	const limpo = t => String(t).replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '');
	if (caminho) { return `@${limpo(caminho).replace(/[\n\t]/g, ' ')} ${inteiro ? '' : de === ate ? `linha ${de} ` : `linhas ${de} a ${ate} `}`; }
	return `\x1b[200~${limpo(codigo.replace(/\r\n/g, '\n')).slice(0, 20000)}\n\x1b[201~`;
}
module.exports = { existe: true, trecho, SITE, acha, comum, voltaAttyai, anota, abre, aquece, leva, LEVA, NOMES, SH, PS, padrao };
