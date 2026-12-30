---
name: api
description: Desenhar ou implementar uma API: rotas, validação, erros, permissões e documentação.
---

# API

1. Veja as rotas que já existem e siga os mesmos nomes, formatos e erros.
2. Escreva primeiro o contrato: caminho, método, entrada, saída e erros de cada rota. Mostre à pessoa se a mudança quebra quem já usa.
3. Valide tudo que chega, com limite de tamanho. Responda 400 com o campo errado, 401 sem sessão, 403 sem permissão, 404 quando não existe para aquela pessoa.
4. Lista tem paginação e limite. Criação que pode repetir aceita uma chave para não duplicar.
5. Não devolva campo interno, senha ou pilha de erro.
6. Teste cada rota com sucesso, entrada ruim e sem permissão.
