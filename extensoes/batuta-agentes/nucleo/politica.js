'use strict';
/**
 * O que o agente pode fazer sem perguntar. Regra geral: na duvida, pergunta.
 * Um arquivo do projeto nunca consegue dar permissao a si mesmo.
 */

/** Caminho dentro do projeto, com "/" e sem sair dele. Devolve null se sair. */
function dentro(caminho) {
	const p = String(caminho ?? '').replace(/\\/g, '/').replace(/^\.\//, '');
	if (!p || p === '.') { return ''; }
	if (/^([a-zA-Z]:|\/|~)/.test(p) || p.includes('\0')) { return null; }
	const o = [];
	for (const x of p.split('/')) {
		if (!x || x === '.') { continue; }
		if (x === '..') { if (!o.length) { return null; } o.pop(); }
		else { o.push(x); }
	}
	return o.join('/');
}

const SEGREDO = /(^|\/)(\.env(\..+)?|.*\.(pem|key|p12|pfx|keystore|jks)|id_(rsa|dsa|ecdsa|ed25519)|\.npmrc|\.pypirc|\.netrc|credentials(\.json)?|secrets?\.(json|ya?ml|toml))$/i;
const EXEMPLO = /(^|\/)\.env\.(example|exemplo|sample|template)$/i;
const eSegredo = p => SEGREDO.test(p) && !EXEMPLO.test(p);
/** Arquivos que mudam o que o proprio editor ou o Git executam. */
const eDelicado = p => /(^|\/)(\.git|\.batuta|\.vscode|\.husky|\.github\/workflows|\.idea|\.cursor|\.claude)(\/|$)/i.test(p) || eSegredo(p);

const COMPOSTO = /[;&|`<>\n\r]|\$\(|\$\{|\^|%[A-Za-z_]+%/;

/** "npm test" libera "npm test" e "npm test -- x", nunca "npm test && rm". */
function casa(comando, padroes) {
	const c = comando.trim().replace(/[ \t]+/g, ' ');
	if (COMPOSTO.test(comando.trim())) { return false; }
	return (padroes ?? []).some(p => {
		const q = String(p).trim().replace(/[ \t]+/g, ' ').replace(/ ?\*$/, '');
		return q && (c === q || c.startsWith(q + ' '));
	});
}

const PERIGO = [
	[/\brm\s+(-\w+\s+)*-\w*[rR]\w*\b|\brm\s+(-\w+\s+)*--recursive\b/, 'apaga pastas inteiras'],
	[/\b(rmdir|rd|del)\s+\/s\b|remove-item\b.*-recurse/i, 'apaga pastas inteiras'],
	[/\bgit\s+push\b.*(--force|-f\b|\+\w)/, 'força o envio e pode apagar o histórico dos outros'],
	[/\bgit\s+(reset\s+--hard|clean\s+-\w*f|checkout\s+--\s|restore\b)/, 'joga fora mudanças não salvas no Git'],
	[/\b(mkfs|fdisk|diskutil\s+erase|format\s+[a-z]:)|\bdd\s+.*\bof=/i, 'mexe no disco'],
	[/\b(sudo|doas|runas)\b/, 'pede poder de administrador'],
	[/\b(curl|wget|iwr|invoke-webrequest)\b.*\|\s*(ba|z|da|fi)?sh\b|\biex\b/i, 'baixa e executa um programa da internet'],
	[/\b(shutdown|reboot|halt|poweroff)\b/, 'desliga o computador'],
	[/\b(drop|truncate)\s+(table|database|schema)\b/i, 'apaga dados do banco'],
	[/:\s*\(\s*\)\s*\{.*\}\s*;\s*:/, 'trava o computador'],
	[/\bchmod\s+(-\w+\s+)*777\b/, 'abre a permissão do arquivo para todos'],
	[/\b(npm|pnpm|yarn)\s+publish\b|\bgh\s+release\s+create\b|\bvercel\b.*--prod|\bterraform\s+(apply|destroy)\b/, 'publica ou muda algo fora deste computador'],
];
const perigo = comando => PERIGO.find(([r]) => r.test(comando))?.[1] ?? '';

/**
 * @param acao {tipo:'ler'|'editar'|'comando'|'rede'|'navegar'|'computador'|'mcp', alvo, serio?, mexe?}
 * @param cfg {modo:'perguntar'|'editar'|'tudo', permitidos, bloqueados, dominios, mcpPermitidos}
 * @returns {{ d:'sim'|'perguntar'|'nao', por?:string }}
 */
function decide(acao, cfg, modoDaConversa = 'agente') {
	if (modoDaConversa !== 'agente' && acao.tipo !== 'ler') {
		if (acao.tipo === 'editar' || acao.tipo === 'comando' || acao.tipo === 'mcp' || acao.tipo === 'computador' || acao.tipo === 'editor' || (acao.tipo === 'navegar' && acao.mexe)) {
			return { d: 'nao', por: `Esta conversa está no modo ${modoDaConversa}: só leitura. Descreva o que faria e peça para mudar para o modo agente.` };
		}
	}
	if (acao.tipo === 'ler') { return eSegredo(acao.alvo) ? { d: 'perguntar', por: 'este arquivo costuma guardar senhas, e o conteúdo iria para o provedor da IA' } : { d: 'sim' }; }
	if (acao.tipo === 'editar') {
		// A propria ferramenta mostra tudo e pergunta antes de valer.
		if (acao.confirmaDepois) { return { d: 'sim' }; }
		if (eDelicado(acao.alvo)) { return { d: 'perguntar', por: 'este arquivo guarda segredos ou muda o que o editor e o Git executam' }; }
		return cfg.modo === 'perguntar' ? { d: 'perguntar' } : { d: 'sim' };
	}
	if (acao.tipo === 'comando') {
		if ((cfg.bloqueados ?? []).some(b => b && acao.alvo.includes(b))) { return { d: 'nao', por: 'Este comando está na lista de bloqueados do usuário.' }; }
		const p = perigo(acao.alvo);
		if (p) { return { d: 'perguntar', por: p, sempre: true }; }
		if (cfg.modo === 'tudo' || casa(acao.alvo, cfg.permitidos)) { return { d: 'sim' }; }
		return { d: 'perguntar' };
	}
	if (acao.tipo === 'rede') {
		let h = '';
		try { h = new URL(acao.alvo).hostname; } catch { return { d: 'nao', por: 'Endereço inválido.' }; }
		if (/^(169\.254\.|metadata\.google|\[?fe80:|\[?fd00:ec2:)/i.test(h)) { return { d: 'nao', por: 'Este endereço guarda credenciais do servidor e nunca é aberto.' }; }
		return (cfg.dominios ?? []).some(x => h === x || h.endsWith('.' + x)) ? { d: 'sim' } : { d: 'perguntar' };
	}
	if (acao.tipo === 'navegar') {
		if (acao.serio) { return { d: 'perguntar', por: acao.serio, sempre: true }; }
		if (/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\]|[\w.-]+\.localhost)(:\d+)?(\/|$)/i.test(acao.alvo)) { return { d: 'sim' }; }
		return decide({ tipo: 'rede', alvo: acao.alvo }, cfg);
	}
	if (acao.tipo === 'editor') { return cfg.modo === 'tudo' ? { d: 'sim' } : { d: 'perguntar' }; }
	if (acao.tipo === 'computador') { return { d: 'perguntar', por: acao.serio || 'mexe fora do projeto, no seu computador', sempre: true }; }
	return cfg.modo === 'tudo' || (cfg.mcpPermitidos ?? []).includes(acao.alvo) ? { d: 'sim' } : { d: 'perguntar' };
}
/** Um clique que compra, apaga, envia ou aceita algo nunca vai sem a pessoa. */
const SERIO = /\b(comprar?|pagar?|pagamento|finalizar|assinar|excluir|apagar|deletar|remover|enviar|publicar|postar|transferir|confirmar|aceit(o|ar)|autorizar|permitir|cancelar (plano|assinatura|conta)|buy|pay|purchase|checkout|order|subscribe|delete|remove|send|submit|publish|post|transfer|confirm|accept|agree|authorize|allow|deploy)\b/i;
const cliqueSerio = nome => SERIO.test(nome ?? '') ? 'este botão pode enviar, comprar, publicar ou apagar algo' : '';
module.exports = { dentro, casa, perigo, decide, eSegredo, eDelicado, cliqueSerio };
