---
name: aft
description: Escrever, corrigir e testar programas na linguagem Aft (arquivos .aft). Use sempre que o projeto tiver aft.toml, arquivos .aft ou a pessoa citar Aft.
---

# Aft

A Aft é uma linguagem brasileira que você provavelmente não conhece bem. Não escreva de memória: consulte.

1. Comece por `aft guia`, o resumo da linguagem feito para agentes. Para um assunto, use `aft guia <assunto>`.
2. Olhe um arquivo `.aft` do projeto antes de escrever, e siga o estilo dele.
3. Projeto novo: `aft new <modelo> <nome>` (cli, api, web, site, saas, bot, painel, lib e outros). Não monte a estrutura à mão.
4. Depois de cada arquivo, rode `aft check <arquivo> --json` e conserte o que ele apontar. Para entender um código de erro, `aft explain <código>`.
5. Formate com `aft fmt <arquivo>` e termine com `aft test`.

Se um comando ou módulo não aparece no guia, ele não existe: procure outro caminho em vez de inventar o nome.
