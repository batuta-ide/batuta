<div align="center">

<img src="https://aft-lang.com.br/marca-256.png" width="120" alt="Aft" />

# Aft para VS Code

**Suporte completo à linguagem [Aft](https://aft-lang.com.br)** —
servidor de linguagem, Big-O no editor, custo de import, cobertura de
testes, painéis Vitrine, geradores DevOps, 83 comandos e 177 snippets.

[Documentação](https://aft-lang.com.br/docs) ·
[Exercícios](https://aft-lang.com.br/docs/exercicios) ·
[Download](https://aft-lang.com.br/download)

</div>

---

## O princípio: ela não reimplementa a linguagem

Toda análise — erro, complexidade, custo, formatação, autocompletar — é
feita pela **CLI**, e a extensão só desenha o resultado.

Não é preguiça: é a única forma de o editor, o terminal e o CI nunca
discordarem. Uma segunda implementação em TypeScript divergiria da
primeira no dia em que a linguagem ganhasse um nó novo, e você veria um
erro no editor que o `aft check` não confirma — ou, pior, o
contrário. **Há um teste que proíbe um lexer ou um parser aparecer
aqui.**

---

## Enquanto você escreve

### Erro sublinhado, a cada tecla

O servidor de linguagem (`aft lsp`) analisa a cada mudança, e
guarda a última análise boa — então autocompletar e hover continuam
funcionando **no meio de um erro de sintaxe**, que é justamente quando
você mais precisa deles.

O código do erro (`AFT0601`) vira link para a explicação, e há correção
rápida onde o analisador sabe o que fazer.

### Hover com exemplo que roda

Parar o mouse numa palavra reservada mostra o que ela faz **e três
linhas de código**. Dizer é metade — os 113 exemplos são executados por
um teste a cada mudança do repositório, porque um exemplo de
documentação que não compila ensina errado.

O mesmo vale para os mais de 90 módulos e as 231 funções embutidas: hover traz a
assinatura e o que a função faz, lido do próprio código.

### Big-O acima de cada ação

`O(n²)` aparece enquanto se escreve, com o motivo no hover — *"dois
laços aninhados, linhas 4 e 7"* — e a sugestão do que fazer. Configure o
limiar em `aft.complexidade.avisarAcimaDe`.

### Quanto cada `adopt` custa

Ao lado da linha: `Arcane.Math` traz 52 símbolos, e um programa que só
queria `sqrt` paga por todos. Use `adopt Arcane.Math.{sqrt}` e veja o
número cair.

---

## Rodar e medir

| | |
|---|---|
| `Ctrl+F5` | roda no terminal |
| `Ctrl+Shift+F5` | roda capturando tudo, com cronômetro |
| | `--debug`: tokens, AST e traceback completo |
| | repetir N vezes: média, **mediana e p95** |

A mediana e o p95 estão lá porque a média sozinha esconde a pausa do
coletor de lixo — uma execução em vinte que demora dez vezes mais
desaparece na média e aparece no p95.

E há `Observar e reexecutar ao salvar`, para quem itera.

---

## Depurar: F5

Clique na margem e aperte **F5**. Não é preciso escrever `launch.json`.

| No painel | O que se vê |
|---|---|
| **Variáveis** | o escopo onde você parou, do mais próximo ao global — vault e cluster abrem em árvore |
| **Pilha de chamadas** | quem chamou quem; clicar leva ao lugar certo do arquivo certo |
| **Console de depuração** | qualquer expressão Aft, avaliada **no quadro onde você parou** |
| `F11` · `F10` · `Shift+F11` | entrar · passar por cima · sair da ação |

```aft
// Pare na linha do 'yield' e escreva no console:
total * 2 + len(nome)
[n * n cycle n in itens]
```

Três coisas que ele faz e que não são óbvias:

- **Uma parada em comentário é movida** para a próxima linha
  executável, e o painel mostra onde ficou. Uma parada que nunca
  dispara, mostrada acesa, é o pior dos dois mundos. A pergunta "o que
  é linha executável" é respondida pelo mesmo módulo que a cobertura
  usa — duas definições divergiriam.
- **As 228 embutidas não aparecem** no painel de variáveis. Elas vivem
  no escopo global, e despejá-las enterra as três variáveis que você
  parou para ver.
- **Avaliar usa o quadro escolhido**, e não o global: é justamente para
  as variáveis locais que a diferença importa.

O adaptador é `aft dap`, um processo que fala **Debug Adapter
Protocol** no stdio — o mesmo protocolo que qualquer editor moderno
fala. A extensão só diz ao VS Code qual processo iniciar; a máquina de
depuração mora na linguagem, e por isso serve Neovim, Helix e Emacs
também.

Para depurar onde não há interface gráfica — por `ssh`, num container —
o comando **Depurar no terminal** roda `aft debug`, que é passo a
passo em texto.

---

## Os 83 comandos

Abra a paleta (`Ctrl+Shift+P`) e digite **Aft**.

**Novidades da 1.2.0** · abra **Aft: Novidades da 1.2.0** para ver
tudo num menu.

| Comando | Para quê |
|---|---|
| **Adotar um módulo…** | procura entre 99 módulos pelo que cada um faz ("planilha", "bot") e escreve o `adopt` no lugar certo |
| **Rodar a seleção** | só o trecho marcado, com os `adopt` do arquivo |
| **Segurança** (arquivo ou projeto) | sublinha chave escrita no código, SQL concatenado e outros riscos, com a opção de silenciar a regra na linha |
| **Esta mudança quebra quem usa?** | compara o arquivo com o último commit e diz se a versão precisa subir |
| **Testes do projeto…** | todos, em paralelo, só os que falharam, os mais lentos, com cobertura ou com relatório para o CI |
| **Métricas de objetos** e **Diagrama de classes** | cheiros de SOLID e o desenho em Mermaid |
| **Onde este programa roda?** | servidor, navegador, WASI, função ou placa |
| **Como se escreve?** | a gramática, com exemplo aceito pelo parser |
| **Por dentro do compilador…** | percurso, HIR, MIR, SSA e LIR |
| **Quem adota quem** · **Pacotes da árvore e conflitos** | imports, ciclos e faixas incompatíveis |
| **Bot de Telegram…** | criar, conversar no terminal sem token, rodar, diagnosticar |
| **Versões da linguagem…** | ver, atualizar, instalar outra ao lado, fixar no projeto |
| **Publicar um pacote…** | empacotar, assinar, publicar e retirar uma versão |
| **Rodar um script do aft.toml…** · **Empacotar o programa** · **Por que este pacote está instalado?** | o dia a dia do projeto |

Alguns pedem o Aft 1.2.0. Se a versão instalada não tiver o
comando, a extensão avisa e oferece atualizar.

**Executar** — rodar · rodar e medir · rodar com `--debug` · medir N
execuções · depurar · observar e reexecutar · avaliar expressão ·
perfilar (tempo por ação) · medir desempenho (bench)

**Aprender** — **abrir a documentação do símbolo sob o cursor**
(`Shift+F1`) · **as 113 palavras da linguagem** (com o exemplo que roda,
e o botão de inserir) · **usar o tema de cores do Aft** ·
**idioma das mensagens** (português / inglês)

**Qualidade** — verificar erros · formatar · lint · corrigir o que dá ·
rodar os testes · rodar o Crucible · **cobertura** (quais linhas os
testes rodaram) · **cobertura mínima** (reprova abaixo de N%) · analisar
complexidade · tabela de referência do Big-O · *por que isto é assim?*

**Servidor** — **subir o servidor** (Kiln ou Vitrine, descobrindo a
entrada pelo `aft.toml` ou pelo arquivo aberto) · **parar** ·
**reiniciar** · **abrir no navegador**. O servidor ganha terminal
próprio e um indicador na barra de status: o terminal do `run` é
reaproveitado entre execuções, e um servidor morando nele seria morto
pela próxima execução sem avisar.

**Converter** — **este arquivo**, **a seleção** ou **uma pasta inteira**
de Python, JavaScript ou TypeScript para Aft. O resultado abre ao
lado, e a notificação conta quantos `TODO(converter)` ficaram — uma
tradução com doze buracos anunciada como "pronta" ensina a confiar no
que não devia. Converter a seleção não grava arquivo nenhum.

**Vitrine** — subir o painel recarregando ao salvar · *por que não
sobe?* (o diagnóstico, da causa mais provável para a menos)

**DevOps** — **gerar artefatos** (Dockerfile, compose, CI, Kubernetes,
Helm, Terraform, nginx, Prometheus, SBOM, segredos) · *o que falta para
subir?*

**Projeto** — novo projeto (os modelos vêm da própria CLI) ·
inventário · gerar documentação · ver o `aft.toml` · limpar caches

**Pacotes** — instalar dependências · acrescentar · procurar no registro
· instalados · desatualizados · árvore de dependências

**Bancos** — nova conexão · testar · atualizar · remover · inserir o
código no editor

**Entender** — explicar um código de erro · todos os 219 códigos · ver
os tokens · ver a árvore sintática · abrir o REPL · abrir a documentação
· reiniciar o servidor de linguagem

---

## O painel lateral

Um ícone do Aft na barra de atividades, com duas árvores:

**Conexões** — seus bancos, testados pelo `Arcane.Forge`, o mesmo módulo
que o seu código usa. **A senha vai para o cofre do sistema**, nunca
para o `settings.json` — que costuma acabar num repositório.

**Ferramentas** — nove grupos, a um clique: Executar, Qualidade,
Vitrine, Telegram, DevOps, Complexidade, Pacotes, Inspecionar e Projeto.

A árvore é **estática** de propósito: nada nela consulta o disco nem
roda processo ao abrir. Um painel que trava enquanto o editor carrega é
pior que um painel ausente. E o que precisa de um `.aft` aberto fica
**apagado** em vez de sumir — um item que desaparece parece defeito, um
item apagado ensina quando ele serve.

---

## Atalhos

| | |
|---|---|
| `Ctrl+F5` | rodar |
| `Ctrl+Shift+F5` | rodar e medir |
| `Ctrl+Alt+O` | analisar complexidade |
| `Ctrl+Alt+T` | rodar os testes deste arquivo |
| `Ctrl+Alt+Enter` | rodar só a seleção |
| `Ctrl+Alt+A` | adotar um módulo |
| `Shift+F1` | abrir a documentação do símbolo sob o cursor |

No macOS, `Cmd` no lugar de `Ctrl`.

---

## 177 snippets

Cobrem a linguagem inteira: `action`, `blueprint` com visibilidade e
sobrecarga de operadores, `record`, `enum`, `trait`, `match`/`point`,
pipelines, `stream action`, rotas do Kiln, suítes do Crucible e modelos
do Forge.

E o que a linguagem ganhou desde a primeira versão da extensão:

| Digite | Sai |
|---|---|
| `type` · `typeu` · `opaque` | tipo com regra (`where`), união de literais e tipo opaco |
| `tupla` · `conjunto` · `dec` | `Tuple<A, B>`, o literal `{1, 2}` e o decimal exato `19.99d` |
| `cyclekv` · `cyclelabel` | laço sobre chave e valor; `halt fora` com rótulo |
| `defer` · `parallel` · `parallelp` · `async` | limpeza na saída; threads; processos; `async`/`await` |
| `promises` · `invariant` · `overload` · `bpgen` | contrato, invariante, sobrecarga e blueprint genérico |
| `adoptraiz` · `adoptall` · `relayfrom` | `adopt @/…`, `adopt * from`, fachada com `relay {…} from` |
| `resultado` · `quadro` | a falha como valor; `>> onde`/`agrupar`/`resumir`/`ordenar` |

Os que chegaram com a 1.2.0:

| Digite | Sai |
|---|---|
| `resto` · `recordinv` · `genericofuncao` | parâmetro do resto, `record` com invariante, itens conferidos pelo tipo |
| `kseguro` · `khttps` · `ksessoes` · `kproxy` · `kwsgi` · `kcors` · `ktest` | Kiln: cabeçalhos e CSRF, certificado automático, sessão que dura, proxy, WSGI, CORS, teste de rota |
| `tgbot` · `tgconversa` · `tgbanco` | bot de Telegram, conversa em etapas, memória no banco |
| `assinar` · `fichaacesso` · `passkey` · `openid` · `csp` · `auditarsite` · `certificado` · `dependencias` | assinatura, token, chave de acesso, login com Google, política de conteúdo e auditorias |
| `cfuzz` · `cidaevolta` · `cequivale` · `ccarga` · `cpares` · `couro` | testes que procuram o erro sozinhos |
| `fnuvem` · `vsoma` · `env` · `permitir` · `principal` · `adoptmod` | banco na nuvem, contador atômico, ambiente, silenciar regra |

Os que economizam mais tempo:

| Digite | Sai |
|---|---|
| `vitrine` | um painel completo — título, filtro, métricas, gráfico |
| `vcache` | `mark @V.cache` — obrigatório num painel, que roda inteiro a cada clique |
| `vform` | um formulário, cujos valores só chegam no envio |
| `vteste` | testar uma página sem navegador |
| `kupload` | receber arquivo, com as três recusas de segurança |
| `ksse` | uma resposta que não termina (o servidor empurra) |
| `kws` | WebSocket com sala |
| `btrans` | a operação inteira, ou nenhuma |
| `bupsert` | insere ou atualiza, sem duplicar |
| `bincr` | a baixa de estoque **no banco**, não na memória |
| `bagg` | relatório agrupado, sem escrever SQL |
| `bpag` | listagem paginada, com total e número de páginas |
| `bbusca` | busca textual FTS5 — `LIKE %x%` varre a tabela inteira |
| `bmig` | uma migração, com ida e volta |
| `snapshot` | instantâneo, para o que é grande demais para escrever à mão |
| `cbanco` | um teste que grava e não é visto pelo seguinte |

Digite o começo e `Tab`.

**Há um teste que compila os 177.** Um snippet que não compila é pior
que um snippet ausente: ele ensina sintaxe errada, e quem o usa
acredita.

---

## Tarefas e aft.toml

Cada `[scripts]` do `aft.toml` aparece em **Terminal, Executar tarefa**,
junto de conferir, testar, formatar e varrer a segurança. No
`tasks.json`:

```json
{ "type": "aft", "comando": "test", "argumentos": ["--paralelo"] }
```

No próprio `aft.toml` o editor completa as seções e as chaves, e depois
de `// aft: permitir` ele oferece o nome das regras.

---

## Três temas de cor

`Aft Escuro`, `Aft Claro` e `Aft Meia-noite`, na lista de temas do
VS Code ou pela paleta, em *usar o tema de cores do Aft*. O azul é a cor
principal, e cada família de palavra reservada tem a cor dela.

![Os três temas: Escuro, Claro e Meia-noite](https://raw.githubusercontent.com/estevam5s/aft-language/main/docs/temas.png)

Eles pintam a janela inteira (abas, busca, terminal, Git, depurador e
testes) e também servem para as outras linguagens.

Eles são **gerados da gramática**, e o gerador recusa rodar se um dos 49
escopos ficar sem cor. Um tema escrito à mão pinta o que o autor lembrou,
e o que ele esquece herda a cor do tema anterior: o sintoma é `record` e
`enum` saindo cinza no meio de código colorido — o mesmo defeito que a
gramática gerada existe para não ter.

Três escolhas que se notam ao usar:

- as **onze palavras do Kiln** têm cor própria. Elas são contextuais, e
  quem lê precisa ver num relance que aquele `route` é a palavra do
  framework e não o nome de uma variável — que continua permitido.
- o **pipeline** (`>>`) não tem a cor de `+`. É a sintaxe que mais
  distingue a linguagem, e ela merece o destaque.
- o **claro não é o escuro invertido**. O azul da marca dá contraste
  3,7:1 sobre preto, onde a WCAG pede 4,5:1; no escuro ele vira `#7DB0FF`. É a
  mesma decisão que a Vitrine já tinha tomado.

---

## A barra de status

Antes havia um botão de rodar, e mais nada — os 83 comandos viviam na
paleta, e **a paleta só serve a quem já sabe que o comando existe**.

Agora ela responde cinco perguntas que se fazem o tempo todo:

| item | pergunta |
|---|---|
| `🔥 Aft 1.0.0` | qual interpretador está sendo usado? |
| `▷` | rodar este arquivo |
| `✓ sem erros` / `⊗ 2 ⚠ 5` | este arquivo está limpo? |
| `📈 O(n²)` | a ação onde o cursor está custa quanto? |
| `🧪 12/12` | os testes passam? |

Três decisões:

**O item principal abre um menu, e não um comando.** Ele é o índice do
que a extensão faz — o lugar onde se *descobre*, que é o que a paleta
não é. São seis grupos: Rodar, Conferir, Testar, Entender, Projeto e
Ajuda.

**A complexidade é a da ação do cursor, e não do arquivo.** "Este
arquivo tem um O(n²) em algum lugar" não ajuda ninguém; "a ação onde
você está é O(n²)" muda o que se escreve na linha seguinte.

**O fundo vermelho é só para erro.** Um aviso que pinta a barra de
vermelho ensina a ignorar o vermelho.

A dica do item principal mostra o **caminho do interpretador**. Ela
resolve a dúvida mais cara da extensão: por que o editor discorda do
terminal — quase sempre uma instalação velha no PATH.

---

## Os testes no painel do editor

O `aft test` já existia e já era bom. O que faltava era ele
aparecer **onde se olha**: o painel de testes, com o triângulo ao lado
de cada `trial` e o erro na linha que falhou.

**Um item por `trial`, e não por arquivo.** "1 de 2 falhou" sem dizer
qual não serve para nada.

**A descoberta é por leitura, e não por execução.** Um painel que
precisa rodar a suíte para saber o que existe não serve: rodar é o que
se quer decidir *depois* de ver a lista.

**Um processo por arquivo.** O corredor do Aft já roda o arquivo
inteiro, e subir um processo por teste custaria mais que os testes.

Um arquivo sem nenhum `trial` não vira item — um painel com trinta
arquivos vazios esconde os que importam.

---

## Configuração

| opção | padrão | |
|---|---|---|
| `aft.caminho` | `""` | onde está o executável, se não estiver no PATH |
| `aft.idioma` | `automatico` | idioma das mensagens (`pt` ou `en`) — vale para o sublinhado E para o terminal |
| `aft.verificar` | `true` | sublinhar erros |
| `aft.seguranca.aoSalvar` | `true` | procurar segredo e risco a cada vez que o arquivo é salvo |
| `aft.servidor.ativo` | `true` | o servidor de linguagem |
| `aft.servidor.log` | `""` | `verbose` para depurar o próprio LSP |
| `aft.complexidade.mostrar` | `true` | Big-O acima das ações |
| `aft.servidor.porta` | `8000` | a porta em que o servidor sobe |
| `aft.servidor.host` | `127.0.0.1` | onde ele escuta — dentro de um container use `0.0.0.0`, senão o log diz "no ar" e o navegador não recebe nada |
| `aft.servidor.abrirNavegador` | `true` | abrir o navegador depois de subir |
| `aft.complexidade.avisarAcimaDe` | `O(n log n)` | a partir de onde marcar |
| `aft.custoDeImport` | `true` | tamanho ao lado do `adopt` |
| `aft.formatarAoSalvar` | `false` | `aft fmt` ao salvar |
| `aft.barra.principal` | `true` | o item que abre o menu com tudo |
| `aft.barra.diagnosticos` | `true` | quantos erros e avisos há no arquivo |
| `aft.barra.complexidade` | `true` | o custo da ação onde o cursor está |
| `aft.barra.rodar` | `true` | o botão de rodar |
| `aft.barra.testes` | `true` | o resultado da última execução |

Uma barra cheia é uma barra que ninguém lê — desligue o que não usar.

---

## Instalação

A extensão precisa do `aft` no PATH:

```bash
# macOS e Linux
curl -fsSL https://aft-lang.com.br/instalar.sh | sh

# Windows
irm https://aft-lang.com.br/instalar.ps1 | iex

# ou, com Python 3.10+
pip install aft-language
```

Há também um **instalador gráfico para Windows** e executáveis que não
precisam de Python, em
[aft-lang.com.br/download](https://aft-lang.com.br/download).

Se o executável estiver em outro lugar, aponte em `aft.caminho`.

> **Uma instalação antiga no PATH produz erros que não existem.** Se
> algo não fizer sentido, rode `aft --version` no terminal e
> confira que é a versão que você espera.

---

## Se algo não funcionar

**"O projeto não foi criado"** — a mensagem agora traz o motivo real, e
o botão *Ver a saída completa* abre o que a CLI imprimiu.

**Sem autocompletar** — o painel de saída (canal `Aft`) diz se o
servidor subiu. `Aft: Reiniciar o servidor de linguagem` costuma
resolver.

**Sem Big-O** — ele só aparece em ações; um arquivo só de código de topo
não tem o que medir.

---

## O que ela não faz

- **Não formata enquanto você digita.** `aft.formatarAoSalvar`
  liga a formatação ao salvar, e ela é desligada por padrão: formatador
  que reorganiza no meio da frase atrapalha mais que ajuda.
- **Não renomeia através de arquivos.** O `rename` do servidor vale
  dentro de um arquivo; o `adopt` cruzando módulos ainda é manual.
- **Não tem refatorações automáticas** além das correções rápidas que o
  analisador sabe provar.
- **Não depura mais de uma thread por vez.** A linguagem tem `thread` e
  `parallel`, mas o depurador sombreia `execute` no interpretador
  inteiro: apresentar N threads sem poder pará-las uma a uma seria uma
  interface que promete o que não cumpre.
- **Não tem breakpoint condicional** nem watchpoint. Parar e avaliar no
  console cobre o caso; a condição ainda é um `given` com `out`.

---

MIT · [Código-fonte](https://github.com/estevam5s/aft) ·
[Reportar um problema](https://github.com/estevam5s/aft/issues)
