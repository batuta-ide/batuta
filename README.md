<div align="center">

<img src="marca/batuta.svg" alt="Batuta" width="104" />

# Batuta

**O editor de código com uma equipe de agentes de IA.** Base no código aberto do VS Code, com desenho próprio, os mesmos atalhos e as extensões do Open VSX,
e ao lado uma equipe que lê, escreve, testa e revisa o seu projeto. Você rege.

[![Site](https://img.shields.io/badge/site-Batuta-101435?style=for-the-badge)](https://batuta.77-216-203-35.sslip.io)
[![Baixar](https://img.shields.io/badge/baixar-macOS_·_Windows_·_Linux_·_Arch-764DF0?style=for-the-badge&labelColor=101435)](https://github.com/estevam5s/batuta/releases/latest)
[![Licença](https://img.shields.io/badge/licença-MIT-FFC53D?style=for-the-badge&labelColor=101435)](LICENSE)

[O que faz](#o-que-faz) · [Baixar](#baixar) · [Em números](#em-números) · [Agentes](#agentes) · [Segurança](#segurança) ·
[Documentação](#documentação) · [Como é feita](#como-é-feita) · [Perguntas](#perguntas)

<img src="docs/telas/pronto.webp" alt="A Batuta depois de um conserto: três agentes leram o código, o Regente mudou o arquivo e rodou os testes" />

</div>

---

## O que faz

| Agentes | IA | Código | Controle |
|---|---|---|---|
| Doze prontos, que trabalham ao mesmo tempo, e os seus | Entre com a conta que você já tem: Claude, ChatGPT, Gemini, Grok | Edição no lugar com `Ctrl+I` | Antes e depois de cada arquivo |
| Terminal integrado, navegador e 92 integrações | Ou cole uma chave: 25 provedores na nuvem | Conserto de erro pela lâmpada | Voltar a conversa e os arquivos a qualquer mensagem |
| Comparar modelos na mesma tarefa | Ou baixe um modelo e use sem internet | Completar enquanto digita (opcional) | Licença antes de comandos, segredos e publicações |
| Automações e o Jarvis, com voz | Uma Central para cuidar de tudo isso | Mensagem de commit no estilo do repositório | Projetos e configurações guardados no seu GitHub |

<img src="docs/telas/modelos.webp" alt="A Central da Batuta procurando modelos para baixar" />

## Baixar

| Sistema | Arquivos |
|---|---|
| macOS (Apple e Intel) | `.dmg`, `.zip` |
| Windows (x64 e ARM) | instalador `.exe`, `.zip` |
| Debian, Ubuntu | `.deb` |
| Fedora, openSUSE | `.rpm` |
| Arch, Manjaro | `.pkg.tar.zst` e `PKGBUILD` |
| Qualquer Linux | `.AppImage`, `.tar.gz` |
| iPhone, iPad e navegador | [versão web](https://batuta.77-216-203-35.sslip.io/web/), sem terminal |

Os arquivos ficam nas [versões](https://github.com/estevam5s/batuta/releases/latest), com SHA-256. O macOS e o Windows
avisam na primeira abertura, porque a Batuta ainda não tem os certificados pagos: veja [como instalar](docs/guia/01-instalar.md).

## Em números

| | |
|---|---|
| **12** agentes e **10** skills prontos, e quantos você criar | **25** ferramentas dos agentes, mais as do MCP |
| **28** origens de IA prontas, **3** delas no seu computador | **58** configurações próprias em JSON |
| **92** integrações prontas e até **8** agentes ao mesmo tempo | **0** servidores nossos entre você e a IA |

## Agentes

| Agente | O que faz |
|---|---|
| Regente | conduz: faz ou divide o trabalho |
| Explorador | lê e explica, sem mudar nada |
| Construtor | escreve código |
| Revisor | procura defeitos |
| Testador | escreve e roda testes |
| Documentador | escreve documentação |
| Jarvis | acompanha enquanto você programa e conversa por voz |
| Arquiteto | desenha a solução antes do código |
| Depurador | reproduz o erro e prova o conserto |
| Guardião | procura falhas de segurança |
| Navegador | usa e testa sites de verdade |
| Engenheiro | cria e melhora agentes de IA |

<img src="docs/telas/equipe.webp" alt="Três agentes lendo o projeto ao mesmo tempo" />

## Por dentro da 1.2

| | |
|---|---|
| <img src="docs/telas/diferenca.webp" alt="Antes e depois de um arquivo mudado pelo agente" /> Antes e depois, com Manter e Desfazer | <img src="docs/telas/linha.webp" alt="Edição no lugar, com o trecho novo marcado" /> Edição no lugar com `Ctrl+I` |
| <img src="docs/telas/integracoes.webp" alt="Lista de integrações prontas" /> 92 integrações por assunto | <img src="docs/telas/automacoes.webp" alt="Modelos de automação" /> Automações em português |
| <img src="docs/telas/jarvis.webp" alt="A tela do Jarvis, com a nuvem de pontos" /> Jarvis | <img src="docs/telas/pronto-claro.webp" alt="Conversa pronta no tema claro" /> Tema claro |

## Segurança

- As chaves ficam no cofre do sistema e só vão para o endereço do provedor delas.
- Ao entrar com uma conta, quem pede a senha é o programa oficial da empresa. A Batuta não vê.
- Arquivos com senhas ficam fora do que vai para o GitHub.
- O código vai direto do seu computador para o provedor escolhido. Com Ollama ou LM Studio, não sai dele.
- Comandos perigosos e arquivos com segredos sempre pedem licença.
- Um projeto baixado não consegue dar permissão a si mesmo.

O que ainda exige o seu cuidado está escrito em [segurança](docs/guia/04-seguranca.md). Achou uma falha? Veja [SECURITY.md](SECURITY.md).

## Documentação

| | |
|---|---|
| [Instalar](docs/guia/01-instalar.md) | [Primeiros passos](docs/guia/02-comecar.md) |
| [Agentes](docs/guia/03-agentes.md) | [O que o agente pode](docs/guia/04-seguranca.md) |
| [IA no editor](docs/guia/05-editor.md) | [Regras do projeto](docs/guia/06-regras.md) |
| [Integrações e MCP](docs/guia/07-mcp.md) | [Provedores](docs/guia/08-provedores.md) |
| [Configurações](docs/guia/09-configuracoes.md) | [Atalhos](docs/guia/10-atalhos.md) |
| [Modelos no computador](docs/guia/12-modelos-locais.md) | [Skills e comandos](docs/guia/13-skills.md) |
| [Jarvis e voz](docs/guia/16-jarvis.md) | [Automações](docs/guia/17-automacoes.md) |
| [Navegador e computador](docs/guia/18-navegador.md) | [A ttyai no terminal](docs/guia/19-ttyai.md) |
| [Criar agentes de IA](docs/guia/20-agentes-de-ia.md) | |
| [GitHub](docs/guia/14-github.md) | [Aft](docs/guia/15-aft.md) |
| [Como é feita](docs/guia/11-desenvolver.md) | [Novidades](NOVIDADES.md) |

## Como é feita

A base é o [Code - OSS](https://github.com/microsoft/vscode), o código aberto do VS Code, montado com os scripts do
[VSCodium](https://github.com/VSCodium/vscodium). Os dois têm licença MIT. A montagem de todos os sistemas roda no
GitHub Actions deste repositório, à vista de todos.

```mermaid
flowchart LR
  A[Code - OSS] --> C[GitHub Actions]
  B[Scripts do VSCodium] --> C
  D[Agentes da Batuta] --> C
  E[Português e linguagem Aft] --> C
  C --> F[macOS · Windows · Linux · Arch · web]
```

A Batuta não é um produto da Microsoft nem do projeto VSCodium.

## Perguntas

**Preciso pagar?** A Batuta é gratuita. O uso da IA sai da conta ou da chave que você conectar, e os modelos do seu computador não custam nada.

**Minhas extensões funcionam?** As que estão no [Open VSX](https://open-vsx.org), sim. A loja da Microsoft só pode ser usada pelos produtos dela.

**Funciona sem internet?** O editor, sim. Os agentes também, com um modelo local.

**Existe para iPhone?** O iOS não permite um editor completo com terminal. A versão web abre no Safari.

---

<div align="center">

Feita por [Estevam Souza](https://www.estevamsouza.com.br) · [Licença MIT](LICENSE)

</div>
