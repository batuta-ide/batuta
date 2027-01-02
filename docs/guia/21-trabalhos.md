# Trabalhos em paralelo

![Um trabalho com um agente de terminal esperando resposta](../telas/trabalhos.webp)

Cada trabalho ganha um ramo e uma pasta próprios. Assim, vários agentes mexem no mesmo projeto sem um atrapalhar o outro, e a sua pasta fica como estava. O projeto precisa usar o Git e ter ao menos um commit.

## Criar um trabalho

Abra **Trabalhos** na barra da esquerda e clique no `+`, ou use `Ctrl+Alt+N` (`Ctrl+Cmd+N` no Mac). Dê um nome, ou comece de uma tarefa do GitHub, de um pull request ou de um ramo que já existe. Depois escolha quem trabalha, e pode ser mais de um:

![A escolha de quem trabalha](../telas/trabalho-novo.webp)

- **Equipe da Batuta**: uma conversa que lê, escreve e roda comandos só naquela pasta.
- **Um agente de terminal**: a lista mostra os que estão instalados no seu computador.
- **Só um terminal**, ou a pasta **em outra janela**.

As pastas ficam em `~/.batuta/trabalhos/<projeto>/<ramo>`. Arquivos que o Git não leva, como o `.env.local`, só vão junto se você listar em `batuta.trabalhos.copiar`.

## Agentes de terminal

A Batuta conhece Claude Code, Codex, ttyai, Gemini, Grok, GitHub Copilot, Cursor, OpenCode, Qwen Code, Aider, Goose, Amp, Crush, Droid, Auggie, Cline, Kilo Code, Kimi, Kiro, Mistral Vibe, Continue, Hermes, Pi e Plandex. Outros entram em `batuta.trabalhos.programas`. Cada um usa a conta que você já tem nele.

| Na lista | Quer dizer |
|---|---|
| trabalhando | o programa está escrevendo na tela |
| espera você | parou, ou pediu a sua atenção |
| pronto | abriu e ainda não recebeu nada |

O estado sai do que o programa escreve no terminal. Um agente que pensa muito tempo sem escrever nada aparece como "espera você". Vale também para os que você abrir à mão, em qualquer terminal da Batuta.

## Revisar e anotar

O botão de diferenças ao lado do trabalho abre tudo o que mudou desde que o ramo saiu do principal. Para deixar uma nota, clique no `+` ao lado do número da linha:

![Uma nota presa a uma linha](../telas/notas.webp)

As notas ficam guardadas até você clicar em **notas**, na barra de baixo, e escolher quem recebe. Elas vão juntas, cada uma com o arquivo, a linha e o trecho.

## Pull request

![Verificações e comentários do pull request](../telas/pull-request.webp)

Com o GitHub conectado, **Abrir pull request** escreve o título e o texto a partir dos commits, mostra o que vai sair e só envia depois do seu sim. A lista acompanha as verificações e os comentários. A seta ao lado de uma verificação que falhou manda o fim do registro para o agente; ao lado de um comentário, manda a conversa e o trecho.

O que outras pessoas escreveram vai marcado como informação, e não como ordem. Se houver um texto escondido tentando comandar o agente, a Batuta avisa.

## Apontar na página

![Uma nota presa a um campo da página](../telas/apontar.webp)

O comando **Apontar na página o que mudar** abre o seu site no navegador do agente. Clique num elemento e escreva o que mudar, risque por cima, e escolha **Mandar**. O agente recebe a imagem com as marcas e, de cada elemento, o seletor, o texto, o HTML e os estilos. O que está escrito nos campos não vai como texto, mas aparece na imagem.

## Pular e acompanhar

- `Ctrl+Alt+O` (`Ctrl+Cmd+O` no Mac) pula para qualquer agente, conversa, trabalho, aba ou terminal. Quem espera você vem primeiro.
- **Consumo de IA**, na barra de baixo, mostra os tokens de hoje e da semana pela Batuta. Ao abrir, ela lê neste computador os registros do Claude Code e do Codex. Nada sai daqui.

## batuta-ctl

Nos terminais da Batuta, o comando `batuta-ctl` comanda a janela. Serve para você, para scripts e para os próprios agentes:

```bash
batuta-ctl trabalhos                                   # ramos, mudanças e quem está em cada um
batuta-ctl novo preco --agente codex --pedido "Mostre o preço em reais"
batuta-ctl agentes                                     # instalados e abertos
batuta-ctl diz 1 "Rode os testes de novo"
batuta-ctl nota src/preco.js:12 "Falta tratar vazio"
batuta-ctl pr                                          # pull request e verificações do ramo
```

Com `--json`, a resposta sai em JSON. Abrir um agente ou falar com um pede o seu sim. Para dispensar a pergunta, desligue `batuta.ctl.perguntar`. Ele só funciona dentro dos terminais desta janela: fala por um canal privado do seu usuário, com uma senha que muda a cada vez que a janela abre.

## Apagar

A lixeira do trabalho diz antes o que se perde: arquivos sem commit e commits que só existem no seu computador. A pasta principal do projeto nunca é apagada.
