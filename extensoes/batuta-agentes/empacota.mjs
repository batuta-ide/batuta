// Junta tudo em um arquivo para a versao web, que so carrega um script. Sem dependencia.
import fs from 'node:fs'; import path from 'node:path';
// Estes mexem em arquivos e programas do computador: na web viram um vazio.
const SO_NO_COMPUTADOR = new Set(['nucleo/baixa.js', 'nucleo/locais.js', 'nucleo/acp.js', 'nucleo/fish.js', 'nucleo/ponte.js', 'nucleo/navegador.js', 'nucleo/computador.js', 'nucleo/oauth.js', 'nucleo/ttyai.js', 'nucleo/carregar.js', 'externo.js', 'copias.js', 'nucleo/ramos.js', 'nucleo/programas.js', 'nucleo/pedidos.js', 'nucleo/consumo.js', 'nucleo/desenho.js', 'nucleo/porta.js', 'nucleo/caminhos.js']);
const aqui = import.meta.dirname, vistos = new Map();
function entra(arq) {
	const id = path.relative(aqui, arq).split(path.sep).join('/');
	if (vistos.has(id)) { return id; }
	vistos.set(id, '');
	let s = id === 'nucleo/maquina.js' ? '\'use strict\';\nmodule.exports = { existe: false, foraDaRaiz: () => false };' : SO_NO_COMPUTADOR.has(id) ? '\'use strict\';\nmodule.exports = { existe: false };' : id === 'package.json' ? `module.exports = { version: '${JSON.parse(fs.readFileSync(arq, 'utf8')).version}' };` : fs.readFileSync(arq, 'utf8');
	if (id === 'indice.js') { s = `'use strict';\nmodule.exports = ${JSON.stringify(indice())};`; }
	s = s.replace(/require\('(\.[^']+)'\)/g, (_m, r) => `__pede('${entra(path.resolve(path.dirname(arq), /\.js(on)?$/.test(r) ? r : r + '.js'))}')`);
	vistos.set(id, s); return id;
}
function indice() {
	const o = {}, anda = r => { o[r] = fs.readdirSync(path.join(aqui, r), { withFileTypes: true }).filter(x => x.name !== '.DS_Store' && !x.name.startsWith('._') && x.name !== '__pycache__').map(x => [x.name, x.isDirectory() ? 2 : 1]).sort((a, b) => a[0] < b[0] ? -1 : 1); for (const [n, t] of o[r]) { if (t === 2) { anda(`${r}/${n}`); } } };
	anda('skills'); anda('moldes'); return o;
}
entra(path.join(aqui, 'principal.js'));
export const texto = `// Gerado por empacota.mjs. Nao edite.\n'use strict';\nconst __feitos = {}, __todos = {\n${[...vistos].map(([k, v]) => `'${k}'(module, exports, __pede, require) {\n${v}\n}`).join(',\n')}\n};\nfunction __pede(k) { if (!__feitos[k]) { const m = __feitos[k] = { exports: {} }; __todos[k](m, m.exports, __pede, require); } return __feitos[k].exports; }\nmodule.exports = __pede('principal.js');\n`;
if (process.argv[1] === import.meta.filename) { fs.writeFileSync(path.join(aqui, 'web.js'), texto); }
