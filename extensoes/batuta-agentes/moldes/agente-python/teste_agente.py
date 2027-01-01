"""Testes sem modelo e sem internet: um modelo de mentira devolve o que mandarmos.

    python -m unittest -v teste_agente
"""
import json
import os
import tempfile
import unittest

os.environ["TRILHA"] = os.path.join(tempfile.mkdtemp(), "trilha.jsonl")

import agente
from ferramentas import executa


def pede(nome, **argumentos):
    return {"tool_calls": [{"id": f"c{nome}", "type": "function", "function": {"name": nome, "arguments": json.dumps(argumentos)}}]}


def roteiro(*falas):
    """Um modelo que segue um roteiro e guarda o que recebeu."""
    fila, vistas = list(falas), []

    def modelo(mensagens, _ferramentas):
        vistas.append(list(mensagens))
        return (fila.pop(0) if len(fila) > 1 else fila[0]), {"prompt_tokens": 10, "completion_tokens": 5}

    modelo.vistas = vistas
    return modelo


class Laco(unittest.TestCase):
    def test_usa_a_ferramenta_e_responde(self):
        m = roteiro(pede("contar_palavras", arquivo="exemplo.md"), {"content": "Está em exemplo.md."})
        self.assertEqual(agente.responde("quantas palavras?", m), "Está em exemplo.md.")
        self.assertEqual(m.vistas[1][-1]["role"], "tool")
        self.assertTrue(m.vistas[1][-1]["content"].isdigit())

    def test_erro_volta_para_o_modelo(self):
        m = roteiro(pede("ler", arquivo="nao-existe.md"), {"content": "Não achei."})
        agente.responde("leia", m)
        self.assertIn("ERRO", m.vistas[1][-1]["content"])

    def test_para_sozinho(self):
        self.assertIn("Parei depois de", agente.responde("ande em círculos", roteiro(pede("listar"))))


class Ferramentas(unittest.TestCase):
    def test_nao_sai_da_pasta(self):
        self.assertIn("ERRO", executa("ler", json.dumps({"arquivo": "../agente.py"})))

    def test_confere_os_campos(self):
        self.assertIn("Faltam", executa("ler", "{}"))
        self.assertIn("Não existem", executa("listar", '{"x": 1}'))
        self.assertIn("ERRO", executa("ler", "isto não é json"))


if __name__ == "__main__":
    unittest.main()
