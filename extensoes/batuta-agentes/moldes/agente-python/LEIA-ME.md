# __NOME__

Um agente de IA que responde perguntas sobre a pasta `notas`. Só usa o Python, sem instalar nada.

## Rodar

```sh
python3 -m unittest -v teste_agente      # testes, sem modelo e sem internet
python3 agente.py "quem cuida dos testes?"
```

Por padrão ele procura o [Ollama](https://ollama.com) neste computador, sem chave. Para outro modelo, mude o ambiente:

| Variável | Exemplo |
|---|---|
| `MODELO_URL` | `https://api.openai.com/v1` ou o endereço do seu provedor |
| `MODELO_NOME` | o nome do modelo |
| `MODELO_CHAVE` | a chave. Nunca no código nem no Git |

## O que tem em cada arquivo

| Arquivo | Para quê |
|---|---|
| `agente.py` | o laço, os limites, as tentativas e a trilha |
| `ferramentas.py` | o que o agente pode fazer, e a conferência de cada pedido |
| `teste_agente.py` | um modelo de mentira prova o laço |
| `.batuta/provas.json` | perguntas com a resposta esperada. Na Batuta: **Rodar as provas dos agentes** |
| `trilha.jsonl` | o que aconteceu em cada passo |

## Mudar para o seu caso

1. Troque as ferramentas. Comece com duas ou três.
2. Reescreva as instruções: o que fazer, o que nunca fazer e quando dizer que não sabe.
3. Escreva cinco provas antes de mexer no texto das instruções, e rode a cada mudança.
4. Ferramenta que apaga, paga ou envia pede o sim de uma pessoa.
