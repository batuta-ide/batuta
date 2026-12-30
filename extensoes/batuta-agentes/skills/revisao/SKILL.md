---
name: revisao
description: Revisar mudanças de código antes de um commit ou pull request, procurando defeitos reais.
---

# Revisão

1. Veja as mudanças com `git_diff`. Se não houver, pergunte o que revisar.
2. Para cada trecho mudado, leia a função inteira e quem a chama. O defeito costuma estar no que não mudou junto.
3. Procure, nesta ordem: resultado errado, perda de dados, falha de segurança, erro não tratado, corrida, lentidão visível.
4. Antes de apontar, prove: diga com que entrada acontece e o que sai errado. Sem isso, não aponte.
5. Não comente estilo, nomes ou gosto, a não ser que a pessoa peça.

Responda com a lista do mais grave ao menos grave, cada item com arquivo e linha, o que acontece e a correção. Se não achou nada, diga isso e o que você conferiu.
