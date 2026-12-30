---
name: testes
description: Escrever ou completar testes automáticos para uma parte do projeto.
---

# Testes

1. Descubra como o projeto testa: veja o arquivo de pacote, a pasta de testes e um teste existente. Use a mesma ferramenta e o mesmo jeito.
2. Liste os comportamentos que importam: o caso comum, os limites, a entrada inválida e o defeito que motivou o pedido.
3. Escreva um teste por comportamento, com nome que diz o que se espera. Teste o resultado, não o passo interno.
4. Rode. Um teste novo precisa falhar quando o código está errado: confirme quebrando a condição ou lendo com cuidado.
5. Não mude o código testado para o teste passar, a não ser que ele esteja errado. Se estiver, avise.

Evite simular o que dá para usar de verdade. Nunca use serviço de produção num teste.
