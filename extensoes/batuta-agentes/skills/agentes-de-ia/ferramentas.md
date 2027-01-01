# Ferramentas

O modelo só conhece a ferramenta pelo nome, pela explicação e pelo formato. Escreva para alguém competente que acabou de chegar.

## Uma boa explicação diz

1. O que faz e o que devolve.
2. Quando usar, e quando usar outra.
3. O formato de cada campo, com um exemplo quando não for óbvio.
4. O que acontece quando não acha nada.

| Fraca | Boa |
|---|---|
| "Busca pedidos" | "Procura pedidos de um cliente pelo e-mail. Devolve até 20, do mais novo ao mais antigo, com número, data e situação. Para ver os itens, use ver_pedido." |
| campo `data` | campo `desde`: "data no formato AAAA-MM-DD" |

## Desenho

- **Poucas e diferentes.** Se duas pessoas discordam sobre qual usar, o modelo também erra.
- **No tamanho da tarefa**, não da API. Uma `remarcar_consulta` vence três chamadas encadeadas.
- **Campos fechados.** Lista de valores em vez de texto livre. Recuse campo que não existe.
- **Nomes que o modelo consegue repetir.** Prefira nome ou código curto a um identificador de 36 letras.
- **Resultado curto.** Devolva o que decide o próximo passo, com limite e um jeito de pedir mais. Resultado de ferramenta costuma ser o que mais enche o contexto.
- **Erro que ensina.** "Não existe o cliente 42. Use procurar_cliente pelo nome" resolve. "Erro 500" faz repetir.

## Conferência

O formato declarado orienta o modelo, mas não protege o programa. Antes de rodar:

- confira tipos, obrigatórios, limites e tamanho;
- resolva o caminho e confirme que ficou dentro da pasta permitida;
- use parâmetros no SQL, e lista de argumentos em vez de texto no terminal;
- confira a permissão com a conta da pessoa, nunca com um identificador que o modelo escreveu.

## Saída estruturada

Para receber JSON, use o modo de saída com formato do provedor, ou uma ferramenta cujo formato é a resposta. Mesmo assim confira: o formato garante o desenho, não a verdade. Dê ao modelo um jeito de dizer "não sei", como um campo que aceita vazio. Sem isso ele inventa.
