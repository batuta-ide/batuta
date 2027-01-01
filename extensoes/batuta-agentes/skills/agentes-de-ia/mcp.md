# MCP

Protocolo aberto para dar ferramentas, dados e textos prontos a qualquer agente. Escreva um servidor quando mais de um programa vai usar as mesmas ferramentas. Para um agente só, uma função no código basta.

Especificação: https://modelcontextprotocol.io/specification/latest

## Peças

| Peça | Quem decide usar |
|---|---|
| Ferramentas (`tools`) | o modelo |
| Recursos (`resources`) | o programa ou a pessoa |
| Textos prontos (`prompts`) | a pessoa |

## Transporte

- **stdio**: o editor abre o programa e conversa por linhas de JSON. Para uso no próprio computador. Recado vai para a saída de erro, porque a saída padrão é do protocolo.
- **HTTP (Streamable HTTP)**: um endereço que recebe POST. Para serviços na internet. O antigo HTTP+SSE está marcado para sair.

## Duas gerações

| | Até 2025-11-25 | Desde 2026-07-28 |
|---|---|---|
| Começo | `initialize` e `notifications/initialized` | não há aperto de mão |
| Versão | combinada uma vez | em cada pedido, em `_meta["io.modelcontextprotocol/protocolVersion"]` |
| Sessão no HTTP | cabeçalho `Mcp-Session-Id` | não existe. Quem precisa de estado devolve um código e o recebe de volta como campo |
| Descobrir | resposta do `initialize` | `server/discover`, obrigatório no servidor |
| Resultado | livre | leva `resultType`; listas levam `ttlMs` e `cacheScope` |
| Pedir algo à pessoa | o servidor manda um pedido | o resultado volta com `resultType: "input_required"` e o cliente repete com a resposta |
| Cabeçalhos no HTTP | `MCP-Protocol-Version` | mais `Mcp-Method` e, em chamadas, `Mcp-Name` |
| Versão não atendida | varia | erro `-32022` com a lista das que atende |

Enquanto houver programas das duas gerações, atenda as duas: pedido com a versão em `_meta` segue o jeito novo, `initialize` segue o antigo. Os modelos de **Novo agente de IA** já fazem isso. Raízes, amostragem e registro pelo protocolo (`roots`, `sampling`, `logging`) estão marcados para sair: não comece nada novo com eles.

Em projeto de verdade, prefira a biblioteca oficial da sua linguagem e confira que versões ela atende.

## Um bom servidor

- De três a quinze ferramentas, com nome, explicação e formato claros. Veja `ferramentas.md`.
- `annotations` honestas: `readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`. Elas orientam a tela, não protegem nada.
- Falha da ferramenta volta como resultado com `isError: true`, para o modelo corrigir. Erro do protocolo é só para pedido malformado ou nome que não existe.
- Lista de ferramentas sempre na mesma ordem, para o cache valer.
- `instructions` com duas ou três frases: por onde começar e o que não fazer.

## Login e segurança

- Serviço com conta usa OAuth 2.1 com PKCE. O servidor confere que o token foi emitido para ele, e nunca repassa esse token a outro serviço.
- No HTTP, confira o cabeçalho `Origin` e limite pedidos por endereço.
- Servidor local escuta só em `127.0.0.1`.
- Ao instalar um servidor de outra pessoa: fixe a versão, leia o que ele pede e dê só a chave necessária. A explicação de uma ferramenta também entra no contexto e pode trazer uma ordem escondida.

## Testar

Converse com ele por linhas, sem editor nenhum:

```sh
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{"_meta":{"io.modelcontextprotocol/protocolVersion":"2026-07-28","io.modelcontextprotocol/clientCapabilities":{}}}}' | node servidor.mjs
```

Depois ligue em `.batuta/mcp.json` e peça uma tarefa que precise dele.
