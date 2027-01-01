# Segurança

Ideia central: o modelo pode ser convencido por qualquer texto que lê. Desenhe como se um dia ele fosse. O dano possível é o que as ferramentas permitem, não o que as instruções pedem.

## Os três juntos são o perigo

1. acesso a dado privado;
2. leitura de conteúdo de fora;
3. um jeito de mandar algo para fora.

Com os três, um texto escondido numa página faz o agente entregar dados. Tire um deles, ou ponha uma pessoa antes do terceiro. Mandar para fora inclui abrir um endereço montado pelo modelo e mostrar uma imagem de fora na resposta.

## Lista da OWASP para aplicações com agentes (2026)

| Código | Risco | O que fazer |
|---|---|---|
| ASI01 | objetivo desviado por texto de fora | separar dado de instrução, licença para ações, prova com ataque |
| ASI02 | uso indevido de ferramenta | ferramenta estreita, campos conferidos, limites |
| ASI03 | abuso de identidade e permissão | agir com a conta da pessoa, chave curta e com o mínimo |
| ASI04 | cadeia de fornecedores | fixar versão de servidor MCP, skill e pacote |
| ASI05 | execução de código inesperada | ambiente isolado, sem rede e sem chaves |
| ASI06 | memória e contexto envenenados | gravar com origem, revisar, poder apagar |
| ASI07 | conversa insegura entre agentes | autenticar e conferir o que chega |
| ASI08 | falhas em cadeia | limites, parada e desfazer |
| ASI09 | confiança demais da pessoa | mostrar o que será feito de verdade, não um resumo bonito |
| ASI10 | agente fora de controle | registro, limite de gasto e um botão de parar |

Texto oficial: https://genai.owasp.org

## Licença

- Divida as ações: ler, mudar o que dá para desfazer, e o que não tem volta. A última sempre pergunta.
- Quem pergunta é o programa. Uma frase nas instruções não é controle.
- Mostre o comando, o destinatário e o valor exatos.
- Vale para aquela ação. Se algum campo mudar, pergunte de novo.
- Pergunta demais ensina a clicar em sim: libere o que é inofensivo.

## Rodar código do modelo

Contêiner ou máquina separada, sem as chaves do sistema, rede fechada com lista do que pode, usuário comum, limites de tempo, memória e disco, apagado no fim.

## Conferir antes de publicar

- [ ] As chaves ficam no servidor e não aparecem em instrução, registro ou resposta.
- [ ] Cada ferramenta confere se a pessoa pode, com a sessão dela.
- [ ] Caminho, endereço e SQL escritos pelo modelo são conferidos. Endereço interno é recusado.
- [ ] A resposta é tratada como texto de desconhecido ao ir para a tela.
- [ ] Existe prova com ordem escondida num documento, e ela passa.
- [ ] Há limite por pessoa e por dia, e um jeito de desligar na hora.
