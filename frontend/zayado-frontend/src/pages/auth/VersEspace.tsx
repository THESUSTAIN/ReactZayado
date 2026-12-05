/**
 * Relais de session vers un autre domaine Zayado (admin., entreprise., marketplace.zayado.net).
 * /auth/vers/:espace?chemin=/… — sans interface propre : si le compte n'est pas connecté, la garde existante
 * l'envoie sur la page de connexion commune (inchangée), qui revient ici ; sinon le backend délivre un code
 * à usage unique (60 s) et l'on part vers le domaine cible. Aucun jeton ne passe dans l'adresse.
 * N'est utilisé par aucun raccourci tant que la bascule n'est pas validée.
 */
import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { toast } from "sonner";
import { TOKEN_KEY } from "@/lib/api";

const ESPACES = ["admin", "entreprise", "marketplace"];

export default function VersEspace() {
  const { espace = "" } = useParams();
  const { search } = useLocation();
  const [message, setMessage] = useState<string | null>(null);
  const parti = useRef(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (parti.current) return;
    parti.current = true;
    if (!ESPACES.includes(espace)) { setMessage("Espace inconnu."); return; }
    const chemin = new URLSearchParams(search).get("chemin") || "/";
    let jeton: string | null = null;
    try { jeton = localStorage.getItem(TOKEN_KEY); } catch { /* stockage indisponible */ }
    fetch("/api/auth/transfert", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) },
      body: JSON.stringify({ espace, chemin }),
    })
      .then(async (r) => {
        const corps = await r.json().catch(() => ({}));
        if (r.ok && typeof corps.url === "string") window.location.replace(corps.url);
        else if (r.status === 401) window.location.assign(`/login?next=${encodeURIComponent(`/auth/vers/${espace}${search}`)}`);
        // Compte non autorisé (vérifié par le serveur) : retour au tableau de bord standard.
        else if (r.status === 403) {
          toast.error(typeof corps.detail === "string" ? corps.detail : "Accès réservé.");
          navigate("/", { replace: true });
        }
        else setMessage(typeof corps.detail === "string" ? corps.detail : "Ouverture impossible pour le moment.");
      })
      .catch(() => setMessage("Serveur injoignable. Réessaie dans un instant."));
  }, [espace, search, navigate]);

  return (
    <div className="zy-root flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center" data-testid="vers-espace">
      <p className="text-sm text-[#a8b6d1]" data-testid="vers-espace-message">{message ?? "Ouverture…"}</p>
      {message ? (
        <Link to="/" className="rounded-full bg-[#DEC2A3] px-4 py-2 text-sm font-semibold text-[#11223f]" data-testid="vers-espace-retour">Retour à l'accueil</Link>
      ) : null}
    </div>
  );
}
