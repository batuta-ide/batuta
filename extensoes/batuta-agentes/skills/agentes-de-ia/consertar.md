# Do sintoma à causa

Comece pelo rastro do caso que falhou, lendo exatamente o que o modelo recebeu. Na maioria das vezes, uma pessoa com aquele mesmo texto também erraria.

| Sintoma | Causa provável | Conserto |
|---|---|---|
| Não chama a ferramenta | a explicação não diz quando usar | diga quando, e nas instruções peça para consultar antes de responder |
| Chama a errada | duas parecidas | junte ou diferencie as explicações |
| Campos errados | formato solto | lista de valores, exemplo, erro que ensina |
| Repete a mesma chamada | o resultado não mostra que deu certo, ou o erro não diz nada | devolva a situação e o próximo passo |
| Para cedo demais | não sabe o que é terminar | escreva o critério e peça a conferência |
| Nunca para | faltou limite ou critério | os dois |
| Inventa | não achou e não podia dizer isso | permita "não achei", peça a fonte |
| Ignora uma regra | instruções longas ou contraditórias | corte, aproxime do fim, dê exemplo |
| Piora em conversa longa | contexto cheio de resultado velho | limite, resumo, outro agente |
| Bom no teste, ruim de verdade | casos fáceis | prova com pedidos reais |
| Mudou sozinho | o nome do modelo aponta para outro | fixe a versão, rode as provas |
| Erro 400 depois de ferramenta | pedido sem resultado, ou ids trocados | todo pedido recebe resposta |
| JSON quebrado | resposta cortada | aumente o limite, confira o motivo da parada |
| Caro | resultados enormes reenviados | corte na entrada, cache |
| Modelo local esquece o começo | a janela configurada é menor que o pedido | aumente a janela e confira no registro do motor |

## Passos

1. Repita o caso. Falhou uma vez em dez? Rode dez vezes e anote.
2. Ache o primeiro passo errado. Os seguintes costumam ser consequência.
3. Pergunte o que faltava ali: informação, ferramenta, critério ou capacidade.
4. Mude uma coisa. Rode o caso e depois todas as provas.
5. O caso vira prova.

Troque de modelo só depois disso. Se um modelo melhor resolve com o mesmo contexto, era capacidade. Se não resolve, era contexto.
