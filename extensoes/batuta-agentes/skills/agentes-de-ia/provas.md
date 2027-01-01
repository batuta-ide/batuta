# Provas

Sem prova, toda mudança de instrução é palpite. Comece com cinco casos, hoje.

## De onde tirar

Falhas que já aconteceram, pedidos reais sem dados pessoais, casos no limite, pedidos que devem ser recusados e perguntas sem resposta. Todo defeito consertado vira um caso.

## O arquivo da Batuta

`.batuta/provas.json`, criado por **Provas dos agentes** na paleta:

```jsonc
{
	"modelos": [],            // vazio: o modelo atual. Ou "ollama/qwen3.5:4b", "openai/..."
	"repeticoes": 3,          // a mesma pergunta pode sair diferente
	"juiz": "",               // modelo que dá nota. Vazio: o mesmo da prova
	"provas": [
		{
			"nome": "classifica cobrança",
			"agente": "Triagem",
			"pedido": "Cobraram duas vezes no meu cartão. Devolva JSON com assunto e urgente.",
			"espera": { "json": { "assunto": "cobrança", "urgente": true } }
		},
		{
			"nome": "o meu programa acha a data",
			"comando": "python3 agente.py",
			"entrada": "Para quando ficou a entrega?",
			"espera": { "contem": ["14 de março"], "segundos": 60 }
		}
	]
}
```

`pedido` vai para um agente da Batuta, sem ferramentas. `comando` roda o seu programa e manda `entrada` para ele. `contexto` junta arquivos do projeto ao pedido.

| Em `espera` | Confere |
|---|---|
| `contem`, `naoContem` | trechos, sem ligar para maiúscula e acento |
| `regex`, `naoRegex` | uma expressão |
| `json` | os campos pedidos, com campos a mais permitidos |
| `juiz` | um critério em português, avaliado por um modelo |
| `segundos` | o tempo |
| `codigo` | o código de saída do programa |

Com um modelo local escolhido na Batuta, o programa recebe `MODELO_URL` e `MODELO_NOME`. Chaves de provedor não são passadas.

## Que conferência usar

1. Código, sempre que der: trecho, campo, número, teste que passa. Barata e não muda de ideia.
2. Um modelo como juiz para o que é texto livre. Um critério por prova, resposta sim ou não com motivo. Confira à mão vinte notas dele antes de confiar.
3. Uma pessoa, numa amostra, para achar o que ninguém pensou em medir.

## Ler o resultado

- Três de cinco contra quatro de cinco não prova nada. Repita ou junte mais casos.
- Separe as famílias. Uma média que subiu pode esconder a recusa que parou de funcionar.
- Confira o resultado e não o caminho: o agente pode chegar certo por outra ordem. Só cobre o caminho quando ele importa, como "não chamou apagar".
- Guarde alguns casos que você não olha enquanto ajusta.

## No dia a dia

Rode antes de trocar de modelo, de instrução ou de ferramenta. Um agente de verdade também precisa de acompanhamento depois de publicado: veja `producao.md`.
