# O laço

```text
mensagens = [instruções, pedido]
repita até o limite de passos:
    resposta = modelo(mensagens, ferramentas)
    guarde a resposta inteira em mensagens
    se não pediu ferramenta: devolva o texto
    para cada pedido: confira os campos, rode, guarde o resultado com o mesmo id
```

O projeto pronto de **Novo agente de IA** tem isso em cerca de cem linhas, com testes.

## Detalhes que quebram

- **Guarde a resposta inteira**, não só o texto. Os pedidos de ferramenta e, em alguns provedores, os blocos de raciocínio precisam voltar como vieram.
- **Id por id.** O resultado leva o id do pedido. Pedido sem resultado faz o próximo envio ser recusado.
- **Vários pedidos na mesma resposta.** Leituras podem rodar juntas. O que muda alguma coisa, uma por vez e na ordem.
- **Resposta cortada.** Veja o motivo da parada: fim, ferramenta, limite de tamanho ou recusa. Cortada no meio de um pedido, o JSON vem incompleto: não rode.
- **Argumentos chegam como texto** em alguns provedores. Leia o JSON com tratamento de erro e devolva o erro ao modelo.

## Limites

| Limite | Por quê |
|---|---|
| Passos | um modelo confuso repete para sempre |
| Tempo total | a pessoa já foi embora |
| Gasto | um laço de madrugada vira conta |
| Mesma chamada | na terceira vez igual, avise o modelo; na quinta, pare |
| Falhas seguidas | cinco erros em sequência pedem uma pessoa |

Ao parar, diga o que foi feito e o que falta. "Parei" sozinho não ajuda.

## Falhas do provedor

Tente de novo só em 429 e 5xx, com espera que dobra e um pouco de acaso, respeitando o cabeçalho `retry-after`. Erro 400 é defeito seu: mostre o texto dele. Nunca repita sozinho uma ferramenta que cobra ou envia; use uma chave para a repetição não duplicar.

## Resposta aos poucos

Mostre o texto conforme chega e o nome da ferramenta assim que aparece. Junte os pedaços dos argumentos e só leia o JSON no fim. Cancelar precisa parar o pedido ao modelo e a ferramenta que está rodando.
