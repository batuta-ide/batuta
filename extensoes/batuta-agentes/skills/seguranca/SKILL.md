---
name: seguranca
description: Conferir a segurança de um projeto próprio: segredos, permissões, entradas e dependências.
---

# Segurança

Trabalhe só no código aberto no editor e em ambiente de teste. Não ataque endereços de produção.

Confira:
- **Segredos** no código, no histórico do Git e no que vai para o navegador. Nunca repita o valor na resposta: diga o arquivo e a linha.
- **Quem pode o quê**: toda rota confere a sessão e se o dado é daquela pessoa? O papel de administrador vem do servidor?
- **Entradas**: SQL montado com texto, HTML sem escape, caminho de arquivo, endereço que o servidor busca, redirecionamento.
- **Pagamentos e avisos**: a assinatura é conferida, e o mesmo aviso duas vezes não cobra duas vezes?
- **Dependências** com falha conhecida, pela ferramenta do próprio gerenciador.

Entregue por gravidade, com o caminho do ataque e a correção. Segredo exposto se troca, não basta apagar.
