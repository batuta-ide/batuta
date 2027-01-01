# Vários agentes

Divida quando as partes são independentes, quando a leitura é grande e a conclusão é pequena, ou quando uma parte precisa de outras permissões. Não divida para imitar um organograma: cada passagem perde informação e multiplica o gasto.

| Forma | Serve para | Cuidado |
|---|---|---|
| Um coordena, vários executam | pesquisa, revisão por assunto | a tarefa precisa ir completa, porque quem recebe não leu a conversa |
| Linha de montagem | etapas fixas | confira a saída de cada etapa antes da próxima |
| Quem faz e quem confere | código, texto longo | quem confere precisa de critério e de poder rodar a prova |
| Passar a conversa adiante | atendimento por assunto | leve um resumo e evite ir e voltar |

## A tarefa de cada um

Objetivo em uma frase, o que já se sabe, onde procurar, o que não fazer, o formato da resposta e quando parar. Se você não entenderia a tarefa lendo só isso, ele também não.

## Dois ao mesmo tempo no mesmo projeto

- Leitura em paralelo é livre.
- Escrita, cada um com os seus arquivos ou na sua cópia (na Batuta, **Trabalhar numa cópia separada**).
- Um só junta e roda os testes no fim.

## Limites

Um nível de divisão só: quem foi chamado não chama outros. Limite de quantos rodam juntos, e de gasto do conjunto. Quando um falha, o coordenador recebe o motivo e decide. Os outros continuam.

## Entre programas diferentes

- **MCP** liga um agente a ferramentas.
- **ACP** liga um editor a um agente de programação.
- **A2A** liga agentes de sistemas diferentes.

O que chega de outro agente é dado de fora, mesmo quando ele é seu. Confira antes de agir.

## Na Batuta

O agente principal tem a ferramenta `delegate`. Os agentes do projeto ficam em `.batuta/agentes.json`: dê a cada um uma descrição de quando chamar e só as ferramentas de que precisa.
