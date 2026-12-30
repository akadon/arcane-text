"""Optional local CPU GLiNER2.5 sidecar for Arcane Text v3.0 (127.0.0.1:8788).

Install (optional):
  pip install fastapi uvicorn gliner2

Run:
  python tools/gliner-sidecar.py
"""

from http.server import BaseHTTPRequestHandler, HTTPServer
import json
import os

CLOSED_RPG_ONTOLOGY = [
    "NPC",
    "Location",
    "Item",
    "Faction",
    "Contract_Clause",
    "Clue",
    "Injury",
    "Posture_Cue",
]

CLOSED_RELATIONS = [
    "gave_item",
    "owes_debt",
    "witnessed",
    "located_at",
    "hostile_to",
]

_MODEL = None


def get_model():
    global _MODEL
    if _MODEL is not None:
        return _MODEL
    try:
        from gliner2 import GLiNER2  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "gliner2 package is not installed. Run: pip install gliner2"
        ) from exc
    model_id = os.environ.get("ARCANE_GLINER_MODEL", "fastino/gliner2.5-base-v1")
    _MODEL = GLiNER2.from_pretrained(model_id)
    return _MODEL


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, payload: dict):
        raw = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        if self.path == "/health":
            self._send(200, {"ok": True, "ontology": CLOSED_RPG_ONTOLOGY})
            return
        self._send(404, {"error": "not_found"})

    def do_POST(self):
        if self.path != "/extract":
            self._send(404, {"error": "not_found"})
            return
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0 or length > 65536:
            self._send(400, {"error": "invalid_payload_size"})
            return
        body = json.loads(self.rfile.read(length).decode("utf-8"))
        text = str(body.get("text") or "").strip()
        labels = body.get("labels") or CLOSED_RPG_ONTOLOGY
        if not text:
            self._send(200, {"entities": [], "relations": []})
            return
        try:
            model = get_model()
            entities = model.extract_entities(text, labels)
            relations = model.extract_relations(text, CLOSED_RELATIONS) if hasattr(model, "extract_relations") else []
            self._send(200, {"entities": entities, "relations": relations})
        except Exception as err:
            self._send(503, {"error": str(err)})


def main():
    port = int(os.environ.get("ARCANE_GLINER_PORT", "8788"))
    server = HTTPServer(("127.0.0.1", port), Handler)
    print(f"Arcane Text GLiNER2.5 sidecar listening on http://127.0.0.1:{port}")
    server.serve_forever()


if __name__ == "__main__":
    main()
