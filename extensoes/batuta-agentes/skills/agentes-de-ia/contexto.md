# Contexto

O modelo só sabe o que está no pedido. O trabalho é pôr o que decide a resposta, e nada além.

## Instruções

Ordem que funciona: quem é e para quem trabalha, o que fazer, como trabalhar, o que nunca fazer, formato da resposta, um ou dois exemplos.

- Comece curto. Some uma regra quando uma prova falhar, e escreva o motivo dela.
- Diga o que fazer no lugar do que evitar: "responda só com o que está nos documentos" funciona melhor que "não invente".
- Separe instrução de dado com marcas claras, como `<documento>...</documento>`.
- Exemplos pesam mais que regras. Ponha os que mostram o caso difícil.
- Regra que não muda nenhuma prova pode sair.

## Cache

Os provedores cobram menos pelo começo repetido do pedido. Para aproveitar:

- deixe fixo o que vem primeiro: ferramentas, instruções, documentos;
- mantenha a mesma ordem das ferramentas durante a conversa;
- ponha data, hora e dados da pessoa no fim, na mensagem;
- só acrescente mensagens. Reescrever uma antiga joga fora o cache dali em diante.

## Quando enche

1. Corte na entrada: resultado de ferramenta com limite, arquivo por trecho.
2. Guarde fora e deixe um endereço: "salvo em relatorio.csv, 400 linhas".
3. Resuma a parte antiga quando passar de um limite. O resumo guarda o pedido original, as decisões, os arquivos mexidos, o que foi conferido, o que falta e o que a pessoa recusou.
4. Passe a investigação para outro agente, que devolve só a conclusão.

Contexto grande não é contexto bom: com muito texto, o modelo acha menos o que importa.

## Memória entre conversas

| Tipo | Onde guardar |
|---|---|
| Regras do projeto | arquivo no Git, como `.batuta/regras.md` |
| Preferências da pessoa | tabela por pessoa, com jeito de ver e apagar |
| Fatos aprendidos | uma linha por fato, com data e origem |
| O que aconteceu | histórico com busca, não dentro do pedido |

Memória envelhece: guarde a data e confira antes de usar. Não guarde senha nem dado sensível, e não grave na memória uma ordem que veio de um conteúdo de fora.
