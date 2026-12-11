"""Servidor local com o mesmo header de segurança (CSP) que o vercel.json manda, para testar o site gerado (dist/).
Uso: python3 scripts/servir.py dist 8000"""
import http.server, json, os, sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cfg = json.load(open(os.path.join(RAIZ, "vercel.json"), encoding="utf-8"))
CSP = next(h["value"] for bloco in cfg["headers"] if bloco["source"] == "/(.*)" for h in bloco["headers"] if h["key"] == "Content-Security-Policy")
CSP = CSP.replace(" upgrade-insecure-requests", "").replace("; frame-ancestors 'self' https://erickdeveloper.vercel.app", "")


class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Content-Security-Policy", CSP)
        super().end_headers()

    def log_message(self, *a):
        pass


os.chdir(sys.argv[1])
http.server.ThreadingHTTPServer(("127.0.0.1", int(sys.argv[2])), H).serve_forever()
