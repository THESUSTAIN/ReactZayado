/**
 * /auth/retour#code=…&suite=… : arrivée sur l'App depuis un autre domaine Zayado (la Marketplace, par exemple)
 * avec un code à usage unique (60 s). Le code est dans le fragment (#), effacé de l'adresse avant tout appel,
 * puis échangé contre le jeton de l'App (POST /api/auth/transfert/echange : usage unique, délai, Origin, compte).
 * Le compte est le même : aucune ressaisie ; les gardes habituelles mènent ensuite à l'onboarding si besoin.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { TOKEN_KEY } from "@/lib/api";
import { queryClient } from "@/lib/queryClient";

function cheminSur(c: string | null): string {
  const v = (c || "/").trim();
  return v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v.slice(0, 500) : "/";
}

export default function RetourEspace() {
  const navigate = useNavigate();
  const [message, setMessage] = useState<string | null>(null);
  const fait = useRef(false);

  useEffect(() => {
    if (fait.current) return;
    fait.current = true;
    const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    window.history.replaceState(null, "", "/auth/retour");
    const code = params.get("code");
    const suite = cheminSur(params.get("suite"));
    if (!code) { navigate("/login", { replace: true }); return; }
    fetch("/api/auth/transfert/echange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
      credentials: "same-origin",
    })
      .then(async (r) => {
        const corps = await r.json().catch(() => ({}));
        if (!r.ok || !corps.access_token) {
          setMessage(typeof corps.detail === "string" ? corps.detail : "Connexion impossible.");
          return;
        }
        try { localStorage.setItem(TOKEN_KEY, corps.access_token); } catch { /* stockage indisponible */ }
        queryClient.clear();
        navigate(suite, { replace: true });
      })
      .catch(() => setMessage("Serveur injoignable. Réessaie dans un instant."));
  }, [navigate]);

  return (
    <div className="zy-root flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center" data-testid="retour-espace">
      <p className="text-sm text-[#a8b6d1]" data-testid="retour-espace-message">{message ?? "Connexion à ton compte Zayado…"}</p>
      {message ? (
        <Link to="/login" className="rounded-full bg-[#DEC2A3] px-4 py-2 text-sm font-semibold text-[#11223f]">Se connecter</Link>
      ) : null}
    </div>
  );
}
