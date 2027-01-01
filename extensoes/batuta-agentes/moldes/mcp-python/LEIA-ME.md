# __NOME__

Um servidor MCP: dá ferramentas novas aos agentes da Batuta, da ttyai, do Claude e de outros programas que falam o protocolo. Só usa o Python, sem instalar nada.

## Usar na Batuta

O arquivo `.batuta/mcp.json` já aponta para este servidor. A Batuta pergunta antes de ligar. Depois, peça: "liste as atividades e conclua a primeira".

## Testar

```sh
python3 -m unittest -v teste_servidor
```

## Mudar para o seu caso

1. Em `servidor.py`, troque as duas ferramentas de exemplo pelas suas.
2. Escreva a descrição pensando em quem vai ler: o modelo. Quando usar, o que volta.
3. Marque `readOnlyHint` com verdade: o editor decide por ela o que pede licença.
4. Chave de serviço entra pelo ambiente, nunca no código.
5. Nada de recado na saída padrão: ela é do protocolo.
