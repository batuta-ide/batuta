"""Um servidor MCP sem biblioteca de fora: dá ferramentas novas a qualquer agente que fale o protocolo.

A conversa é JSON, uma mensagem por linha, pela entrada e pela saída do programa.
Por isso nada pode ir para print: use sys.stderr para recados.
"""
import json
import sys

# Em 2026-07-28 o protocolo perdeu a sessão: cada pedido diz a versão que fala. Os editores mais antigos ainda
# começam por "initialize". Este servidor atende os dois.
NOVA = "2026-07-28"
ANTIGAS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"]
IO = "io.modelcontextprotocol/"
EU = {"name": "__NOME__", "version": "0.1.0"}
GUIA = "Atividades da equipe. Liste antes de concluir."
ATIVIDADES = {"1": {"titulo": "Escrever as provas", "feita": False}, "2": {"titulo": "Trocar as instruções", "feita": False}}


def listar_atividades(so_abertas=False):
    linhas = [f"{n}. {a['titulo']}{' (feita)' if a['feita'] else ''}" for n, a in ATIVIDADES.items() if not (so_abertas and a["feita"])]
    return "\n".join(linhas) or "nenhuma atividade"


def concluir_atividade(numero):
    if numero not in ATIVIDADES:
        raise ValueError(f"não existe a atividade {numero}")
    ATIVIDADES[numero]["feita"] = True
    return f"\"{ATIVIDADES[numero]['titulo']}\" concluída"


# name e description são lidos pelo modelo. annotations diz ao editor o que pede licença.
FERRAMENTAS = [
    ({"name": "listar_atividades", "description": "Lista as atividades com número, título e situação.", "annotations": {"readOnlyHint": True},
      "inputSchema": {"type": "object", "properties": {"so_abertas": {"type": "boolean", "description": "esconde as que já foram feitas"}}}}, listar_atividades),
    ({"name": "concluir_atividade", "description": "Marca uma atividade como feita. Use o número que apareceu em listar_atividades.", "annotations": {"readOnlyHint": False, "idempotentHint": True},
      "inputSchema": {"type": "object", "properties": {"numero": {"type": "string", "description": "o número da atividade"}}, "required": ["numero"]}}, concluir_atividade),
]


class Falha(Exception):
    def __init__(self, codigo, texto, dados=None):
        super().__init__(texto)
        self.codigo, self.dados = codigo, dados


def responde(metodo, dados):
    pedida = (dados.get("_meta") or {}).get(IO + "protocolVersion")
    if pedida and pedida != NOVA:
        raise Falha(-32022, "versão do protocolo não atendida", {"supported": [NOVA, *ANTIGAS], "requested": pedida})
    r = faz_pedido(metodo, dados)
    if not pedida:
        return r
    guarda = {"ttlMs": 60000, "cacheScope": "private"} if metodo in ("tools/list", "server/discover") else {}
    return {"resultType": "complete", **r, **guarda, "_meta": {IO + "serverInfo": EU}}


def faz_pedido(metodo, dados):
    if metodo == "server/discover":
        return {"supportedVersions": [NOVA, *ANTIGAS], "capabilities": {"tools": {}}, "instructions": GUIA}
    if metodo == "initialize":
        versao = dados.get("protocolVersion")
        return {"protocolVersion": versao if versao in ANTIGAS else ANTIGAS[0], "capabilities": {"tools": {}}, "serverInfo": EU, "instructions": GUIA}
    if metodo == "ping":
        return {}
    if metodo == "tools/list":
        return {"tools": [f for f, _ in FERRAMENTAS]}
    if metodo == "tools/call":
        achada = next(((f, faz) for f, faz in FERRAMENTAS if f["name"] == dados.get("name")), None)
        if achada is None:
            raise Falha(-32602, f"não existe a ferramenta {dados.get('name')}")
        f, faz = achada
        argumentos = dados.get("arguments") or {}
        # Erro da ferramenta é resposta, não falha do protocolo: assim o modelo lê e corrige
        try:
            formato = f["inputSchema"]
            falta = [k for k in formato.get("required", []) if k not in argumentos]
            sobra = [k for k in argumentos if k not in formato["properties"]]
            if falta or sobra:
                raise ValueError(f"confira os campos. Faltam: {falta or 'nenhum'}. Não existem: {sobra or 'nenhum'}")
            return {"content": [{"type": "text", "text": str(faz(**argumentos))}]}
        except Exception as e:
            return {"isError": True, "content": [{"type": "text", "text": str(e)}]}
    raise Falha(-32601, f"não conheço {metodo}")


def manda(**m):
    sys.stdout.write(json.dumps({"jsonrpc": "2.0", **m}, ensure_ascii=False) + "\n")
    sys.stdout.flush()


def principal():
    # No Windows a saída não nasce em UTF-8
    sys.stdin.reconfigure(encoding="utf-8")
    sys.stdout.reconfigure(encoding="utf-8", newline="\n")
    for linha in sys.stdin:
        if not linha.strip():
            continue
        try:
            m = json.loads(linha)
        except ValueError:
            manda(id=None, error={"code": -32700, "message": "isto não é JSON"})
            continue
        if "id" not in m:
            continue  # aviso, não espera resposta
        try:
            manda(id=m["id"], result=responde(m.get("method"), m.get("params") or {}))
        except Falha as e:
            manda(id=m["id"], error={"code": e.codigo, "message": str(e), **({"data": e.dados} if e.dados else {})})


if __name__ == "__main__":
    principal()
