# Produção

## Custo

Gasto = passos × tamanho do contexto. O contexto é reenviado a cada passo, então cortar um passo ou um resultado enorme vale mais que trocar palavras.

1. Meça por tarefa concluída, não por pedido.
2. Aproveite o cache (veja `contexto.md`).
3. Use um modelo menor no que as provas mostram que ele faz bem: classificar, extrair, resumir.
4. O que pode esperar vai em lote, que costuma custar menos.
5. Limite por pessoa, por dia e no total, com aviso antes de chegar lá.

## Velocidade

Mostre a resposta aos poucos, rode leituras juntas, corte passos e peça respostas curtas. Ligue o raciocínio longo só onde as provas melhoram com ele.

## Trabalho demorado

Não prenda um agente a um pedido HTTP. Crie uma tarefa na fila, devolva o número e avise quando terminar. Guarde o estado a cada passo para continuar depois de uma queda. Cada ação com efeito leva uma chave, e refazer não duplica.

## Falhas do provedor

Espera que dobra, limite de tentativas, outro modelo de reserva **que também passou nas provas**, e uma mensagem honesta quando nada responde. Nomes que apontam para "o mais novo" mudam sozinhos: fixe a versão.

## Acompanhar

Um rastro por conversa, com um trecho por chamada de modelo e de ferramenta. O OpenTelemetry tem nomes combinados para isso (`gen_ai.*`).

| Olhe | Avise quando |
|---|---|
| tarefas concluídas | cair |
| passos por tarefa | subir |
| falhas por ferramenta | uma delas passar do normal |
| gasto por tarefa e por pessoa | passar do limite |
| recusas e correções da pessoa | subir |

Leia dez conversas por semana. É ali que aparecem os próximos casos de prova.

## Mudar com calma

Instruções, ferramentas e modelo ficam no Git com versão. A mudança passa pelas provas, vai para uma parte pequena das pessoas e tem volta pronta.

## LGPD

Diga que é uma IA. Mande ao provedor só o necessário e tire o que identifica a pessoa quando não fizer falta. Leia o que o provedor guarda e por quanto tempo. Dê prazo ao registro e um jeito de apagar. Decisão automática que afeta alguém precisa poder ser revista.
