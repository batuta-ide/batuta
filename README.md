<div align="center">

<img src="marca/batuta.svg" alt="Batuta" width="104" />

# Batuta

**O editor de código com uma equipe de agentes de IA.** A mesma interface do VS Code, as mesmas extensões e atalhos,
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

| Conversa | Código | Controle |
|---|---|---|
| Seis agentes prontos, que trabalham ao mesmo tempo | Edição no lugar com `Ctrl+I`, com Manter e Desfazer | Antes e depois de cada arquivo, um por um |
| Modos Agente, Planejar e Perguntar | Conserto de erro pela lâmpada do editor | Voltar a conversa e os arquivos a qualquer mensagem |
| Arquivos citados com `@`, imagens e saída do terminal | Completar enquanto digita (opcional) | Licença antes de comandos, segredos e publicações |
| Agentes seus, em `.batuta/agentes.json` | Mensagem de commit no estilo do repositório | Regras do projeto em um arquivo de texto |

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
| **6** agentes prontos, e quantos você criar | **13** ferramentas dos agentes, mais as do MCP |
| **10** provedores de IA prontos, **2** deles sem chave | **27** configurações próprias em JSON |
| **8** agentes ao mesmo tempo, no máximo | **0** servidores nossos entre você e a IA |

## Agentes

| Agente | O que faz |
|---|---|
| Regente | conduz: faz ou divide o trabalho |
| Explorador | lê e explica, sem mudar nada |
| Construtor | escreve código |
| Revisor | procura defeitos |
| Testador | escreve e roda testes |
| Documentador | escreve documentação |

<img src="docs/telas/equipe.webp" alt="Três agentes lendo o projeto ao mesmo tempo" />

## Segurança

- As chaves ficam no cofre do sistema e só vão para o endereço do provedor delas.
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
| [MCP](docs/guia/07-mcp.md) | [Provedores](docs/guia/08-provedores.md) |
| [Configurações](docs/guia/09-configuracoes.md) | [Atalhos](docs/guia/10-atalhos.md) |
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

**Preciso pagar?** A Batuta é gratuita. O provedor de IA cobra o uso na sua conta, e os modelos do seu computador não custam nada.

**Minhas extensões funcionam?** As que estão no [Open VSX](https://open-vsx.org), sim. A loja da Microsoft só pode ser usada pelos produtos dela.

**Funciona sem internet?** O editor, sim. Os agentes também, com um modelo local.

**Existe para iPhone?** O iOS não permite um editor completo com terminal. A versão web abre no Safari.

---

<div align="center">

Feita por [Estevam Souza](https://www.estevamsouza.com.br) · [Licença MIT](LICENSE)

</div>
