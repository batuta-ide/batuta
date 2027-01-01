'use strict';
const vscode = require('vscode');
const INDICE = require('./indice');
const J = vscode.Uri.joinPath;
/** Projetos prontos de agentes. Cada um roda e passa nos proprios testes, sem instalar nada. */
const MOLDES = [
	{ label: 'Agente em Python', detail: 'Laço, ferramentas, limites, trilha, testes sem modelo e provas. Só a biblioteca padrão.', pasta: 'agente-python', sugestao: 'meu-agente' },
	{ label: 'Agente em Node', detail: 'O mesmo agente em JavaScript, sem dependências.', pasta: 'agente-node', sugestao: 'meu-agente' },
	{ label: 'Servidor MCP em Python', detail: 'Ferramentas novas para qualquer agente, com testes que conversam com o servidor.', pasta: 'mcp-python', sugestao: 'minhas-ferramentas' },
	{ label: 'Servidor MCP em Node', detail: 'O mesmo servidor em JavaScript, sem dependências.', pasta: 'mcp-node', sugestao: 'minhas-ferramentas' },
];
/** Copia trocando o nome. O .gitignore viaja como "gitignore", porque o empacotador do editor descarta o outro. */
async function cria(base, molde, destino, nome) {
	const fs = vscode.workspace.fs, feitos = [];
	const anda = async (r, para) => {
		const de = J(base, r);
		await fs.createDirectory(para);
		for (const [n, t] of INDICE ? INDICE[r] ?? [] : await fs.readDirectory(de)) {
			if (n === '__pycache__' || n.startsWith('._') || n === '.DS_Store') { continue; }
			if (t & vscode.FileType.Directory) { await anda(`${r}/${n}`, J(para, n === 'batuta' ? '.batuta' : n)); continue; }
			const x = new TextDecoder().decode(await fs.readFile(J(de, n))).replaceAll('__NOME__', nome), u = J(para, n === 'gitignore' ? '.gitignore' : n); await fs.writeFile(u, new TextEncoder().encode(x)); feitos.push(u);
		}
	};
	await anda(`moldes/${molde}`, destino); return feitos;
}
module.exports = { MOLDES, cria };
