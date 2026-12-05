"""Faux fournisseur Google OIDC (local, tests uniquement) : /auth, /token, /certs. Vérifie PKCE (S256)."""
import base64, hashlib, json, secrets, time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlencode, urlsplit

import jwt
from cryptography.hazmat.primitives.asymmetric import rsa

CLE = rsa.generate_private_key(public_exponent=65537, key_size=2048)
JWK = json.loads(jwt.algorithms.RSAAlgorithm.to_jwk(CLE.public_key())); JWK.update(kid="k1", alg="RS256", use="sig")
CODES = {}


def personne():
    try:
        return json.load(open("/tmp/faux_google.json"))
    except Exception:
        return {"email": "anne.google@exemple.test", "sub": "g-anne", "given_name": "Anne"}


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, code, d):
        b = json.dumps(d).encode()
        self.send_response(code); self.send_header("Content-Type", "application/json"); self.send_header("Content-Length", str(len(b))); self.end_headers(); self.wfile.write(b)

    def do_GET(self):
        u = urlsplit(self.path); q = {k: v[0] for k, v in parse_qs(u.query).items()}
        if u.path == "/certs":
            return self._json(200, {"keys": [JWK]})
        if u.path == "/auth":
            code = secrets.token_urlsafe(16)
            CODES[code] = {**q, "personne": personne()}
            self.send_response(302); self.send_header("Location", q["redirect_uri"] + "?" + urlencode({"code": code, "state": q["state"]})); self.end_headers()
            return
        self._json(404, {})

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0); d = {k: v[0] for k, v in parse_qs(self.rfile.read(n).decode()).items()}
        c = CODES.pop(d.get("code"), None)
        defi = base64.urlsafe_b64encode(hashlib.sha256(d.get("code_verifier", "").encode()).digest()).rstrip(b"=").decode()
        if not c or defi != c["code_challenge"] or d.get("redirect_uri") != c["redirect_uri"]:
            return self._json(400, {"error": "invalid_grant"})
        p = c["personne"]; t = int(time.time())
        idt = jwt.encode({"iss": "https://accounts.google.com", "aud": c["client_id"], "sub": p["sub"], "email": p["email"],
                          "email_verified": True, "given_name": p.get("given_name", ""), "iat": t, "exp": t + 300, "nonce": c["nonce"]},
                         CLE, algorithm="RS256", headers={"kid": "k1"})
        self._json(200, {"id_token": idt, "access_token": "x"})


HTTPServer(("127.0.0.1", 8099), H).serve_forever()
