---
name: depurar
description: Achar a causa de um erro, travamento ou resultado errado e corrigir.
---

# Depurar

1. Reproduza primeiro. Rode o comando ou o teste que mostra o problema e guarde a mensagem exata.
2. Leia a pilha até a primeira linha que é do projeto. Abra esse arquivo e quem chama.
3. Escreva uma hipótese que explique tudo que se viu, e o que a derrubaria. Faça o teste mais barato que decide.
4. Achou a causa? Corrija nela, não no sintoma. Não acrescente um `try` que só esconde o erro.
5. Rode de novo o que falhava e os testes da parte mexida. Tire os registros temporários.

Se duas hipóteses seguidas caírem, pare e releia o código do começo, sem supor nada. Termine dizendo a causa em uma frase.
