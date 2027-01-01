# Responder com base em documentos

Antes de montar uma busca por significado, veja se precisa:

| Situação | Caminho |
|---|---|
| Cabe no contexto | mande os documentos inteiros e use o cache |
| Código, registros, nomes exatos | busca por texto como ferramenta. O agente procura, lê e procura de novo |
| Muitos textos, perguntas com outras palavras | busca por significado junto com a por texto |
| Dados em tabela | ferramenta que consulta o banco, não texto picado |

## Montar

1. **Limpe**: tire menu, rodapé e repetição. Guarde título, seção, endereço e data.
2. **Divida** por seção ou parágrafo, de 200 a 800 palavras. Repita o título em cada pedaço: solto, "o prazo é de 30 dias" não diz prazo de quê.
3. **Guarde** o texto, a origem, a permissão e o vetor. O Postgres com `pgvector` basta para começar.
4. **Procure dos dois jeitos**, por palavra e por significado, e junte as listas pela posição de cada item.
5. **Reordene** os 30 a 50 melhores com um modelo de classificação e mande de 5 a 10.
6. **Responda** só com os trechos, citando a origem de cada afirmação. Sem trecho bom, diga que não achou.

Use o mesmo modelo de vetores nos documentos e nas perguntas. Trocou o modelo, refaça tudo.

## Permissão

Filtre por quem pergunta **dentro da consulta**, antes de montar o contexto. Pedir ao modelo para não contar não é controle de acesso.

## Medir em duas partes

- **Achou?** Para cada pergunta de prova, o trecho certo está entre os 10 primeiros?
- **Usou?** Com o trecho certo na mão, a resposta está correta e cita a fonte?

Se não achou, mexer nas instruções não resolve. Veja a divisão, os nomes e a busca por palavra.

## Erros comuns

Documento velho junto do novo, tabela que virou texto sem colunas, pedaço grande demais, pergunta curta procurada como veio ("e o prazo?") sem completar com a conversa.
