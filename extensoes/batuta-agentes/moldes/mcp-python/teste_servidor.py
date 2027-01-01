"""Conversa com o servidor de verdade, como um editor faria. Rode com: python -m unittest -v teste_servidor"""
import json
import subprocess
import sys
import unittest
from pathlib import Path


class Servidor(unittest.TestCase):
    def setUp(self):
        self.p = subprocess.Popen([sys.executable, str(Path(__file__).with_name("servidor.py"))], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8")
        self.id = 0

    def tearDown(self):
        self.p.kill()
        self.p.communicate()

    def pede(self, metodo, **dados):
        self.id += 1
        self.p.stdin.write(json.dumps({"jsonrpc": "2.0", "id": self.id, "method": metodo, "params": dados}) + "\n")
        self.p.stdin.flush()
        r = json.loads(self.p.stdout.readline())
        self.assertEqual(r["id"], self.id)
        return r

    def test_conversa(self):
        self.assertEqual(self.pede("initialize", protocolVersion="2025-06-18")["result"]["protocolVersion"], "2025-06-18")
        self.assertEqual(len(self.pede("tools/list")["result"]["tools"]), 2)
        self.pede("tools/call", name="concluir_atividade", arguments={"numero": "1"})
        abertas = self.pede("tools/call", name="listar_atividades", arguments={"so_abertas": True})["result"]["content"][0]["text"]
        self.assertFalse(abertas.startswith("1."))
        self.assertTrue(self.pede("tools/call", name="concluir_atividade", arguments={})["result"]["isError"])
        self.assertEqual(self.pede("inventado")["error"]["code"], -32601)

    def test_jeito_novo(self):
        """Sem aperto de mão: a versão vai em cada pedido."""
        def nova(v):
            return {"_meta": {"io.modelcontextprotocol/protocolVersion": v, "io.modelcontextprotocol/clientCapabilities": {}}}
        self.assertIn("2026-07-28", self.pede("server/discover", **nova("2026-07-28"))["result"]["supportedVersions"])
        self.assertEqual(self.pede("tools/list", **nova("2026-07-28"))["result"]["resultType"], "complete")
        self.assertEqual(self.pede("tools/list", **nova("1900-01-01"))["error"]["code"], -32022)


if __name__ == "__main__":
    unittest.main()
