"""O que o agente pode fazer. Cada ferramenta tem nome, explicação, formato e função.

A explicação é lida pelo modelo: diga quando usar e o que volta. Poucas e claras vencem muitas e parecidas.
"""
import json
from pathlib import Path

RAIZ = (Path(__file__).parent / "notas").resolve()


def dentro(nome):
    """Só deixa sair o que está na pasta das notas. Quem escolhe o caminho é o modelo: não confie."""
    p = (RAIZ / nome).resolve()
    if not p.is_relative_to(RAIZ):
        raise ValueError("o caminho precisa ficar dentro de notas")
    return p


def listar():
    return "\n".join(sorted(str(p.relative_to(RAIZ)) for p in RAIZ.rglob("*") if p.is_file())) or "a pasta está vazia"


def ler(arquivo):
    p = dentro(arquivo)
    if not p.is_file():
        raise ValueError(f"não existe {arquivo}. Use listar para ver os nomes")
    return p.read_text(encoding="utf-8")


def procurar(texto):
    achados = []
    for p in sorted(RAIZ.rglob("*")):
        if p.is_file():
            for n, linha in enumerate(p.read_text(encoding="utf-8", errors="replace").splitlines(), 1):
                if texto.lower() in linha.lower():
                    achados.append(f"{p.relative_to(RAIZ)}:{n}: {linha.strip()}")
    return "\n".join(achados[:50]) or "nada encontrado"


def contar_palavras(arquivo):
    return str(len(ler(arquivo).split()))


def _texto(descricao):
    return {"type": "string", "description": descricao}


FERRAMENTAS = [
    {"name": "listar", "description": "Lista os arquivos de notas. Comece por aqui quando não souber o nome.",
     "parameters": {"type": "object", "properties": {}}, "faz": listar},
    {"name": "ler", "description": "Devolve o texto inteiro de um arquivo de notas.",
     "parameters": {"type": "object", "properties": {"arquivo": _texto("nome que apareceu em listar")}, "required": ["arquivo"]}, "faz": ler},
    {"name": "procurar", "description": "Procura um trecho em todas as notas e devolve arquivo, linha e texto.",
     "parameters": {"type": "object", "properties": {"texto": _texto("uma palavra ou trecho curto")}, "required": ["texto"]}, "faz": procurar},
    {"name": "contar_palavras", "description": "Conta as palavras de um arquivo. Use em vez de contar de cabeça.",
     "parameters": {"type": "object", "properties": {"arquivo": _texto("nome que apareceu em listar")}, "required": ["arquivo"]}, "faz": contar_palavras},
]


def executa(nome, argumentos):
    """Roda uma ferramenta. Nunca levanta erro: o modelo recebe o motivo e tenta de outro jeito."""
    f = next((x for x in FERRAMENTAS if x["name"] == nome), None)
    if f is None:
        return f"ERRO: não existe a ferramenta {nome}. As que existem: {', '.join(x['name'] for x in FERRAMENTAS)}"
    try:
        dados = json.loads(argumentos) if isinstance(argumentos, str) else argumentos
        formato = f["parameters"]
        falta = [k for k in formato.get("required", []) if not isinstance(dados.get(k), str) or not dados[k]]
        sobra = [k for k in dados if k not in formato["properties"]]
        if falta or sobra:
            return f"ERRO: confira os campos. Faltam: {falta or 'nenhum'}. Não existem: {sobra or 'nenhum'}"
        return str(f["faz"](**dados))
    except (ValueError, OSError, AttributeError) as e:
        return f"ERRO: {e}"
