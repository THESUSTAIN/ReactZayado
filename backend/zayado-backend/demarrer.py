"""Lance l'API (uvicorn) sur un seul socket IPv4 + IPv6, port $PORT (8001 par défaut).

Reprend à l'identique la commande de l'ancien Dockerfile (archives/deploiement-ancien/backend.Dockerfile) :
`uvicorn --host ::` n'écoutait qu'en IPv6, et le healthcheck Railway (IPv4) échouait.

Rôle du conteneur, fixé par l'environnement (même image) :
  api    : RUN_CRONS=0  RAPPELS_ABONNEMENT=0  VISION_WEEKLY_EMAIL=0   (sert les requêtes)
  worker : variables absentes ou à 1                                     (exécute les tâches de fond)
"""
import os
import socket

import uvicorn


def main() -> None:
    port = int(os.environ.get("PORT", "8001"))
    v6 = socket.has_ipv6 and os.path.exists("/proc/net/if_inet6")
    s = socket.socket(socket.AF_INET6 if v6 else socket.AF_INET)
    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    if v6:
        s.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
    s.bind(("::" if v6 else "0.0.0.0", port))
    print("Backend sur", "[::] IPv4+IPv6" if v6 else "0.0.0.0", port, flush=True)
    uvicorn.Server(uvicorn.Config("server:app", proxy_headers=True, forwarded_allow_ips="*")).run(sockets=[s])


if __name__ == "__main__":
    main()
