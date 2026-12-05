/**
 * /auth/verifier-email#jeton=… : lien reçu par e-mail après une inscription par mot de passe.
 * Le jeton est dans le fragment (#), effacé de l'adresse avant l'appel (POST /api/auth/verification-email/confirmer :
 * usage unique, 48 h). Le lien confirme l'adresse du compte Zayado unique ; il n'ouvre pas de session.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

export default function VerifierEmail() {
  const [etat, setEtat] = useState<{ fini: boolean; email?: string; erreur?: string }>({ fini: false });
  const fait = useRef(false);

  useEffect(() => {
    if (fait.current) return;
    fait.current = true;
    const jeton = new URLSearchParams(window.location.hash.replace(/^#/, "")).get("jeton");
    window.history.replaceState(null, "", "/auth/verifier-email");
    if (!jeton) { setEtat({ fini: true, erreur: "Lien de confirmation incomplet. Ouvre le lien reçu par e-mail." }); return; }
    fetch("/api/auth/verification-email/confirmer", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jeton }),
      credentials: "same-origin",
    })
      .then(async (r) => {
        const corps = await r.json().catch(() => ({}));
        if (!r.ok) {
          setEtat({ fini: true, erreur: typeof corps.detail === "string" ? corps.detail : "Confirmation impossible." });
          return;
        }
        setEtat({ fini: true, email: corps.email });
      })
      .catch(() => setEtat({ fini: true, erreur: "Serveur injoignable. Réessaie dans un instant." }));
  }, []);

  return (
    <div className="zy-root flex min-h-screen flex-col items-center justify-center gap-4 px-6 text-center" data-testid="verifier-email">
      {!etat.fini ? (
        <p className="text-sm text-[#a8b6d1]">Confirmation de ton adresse e-mail…</p>
      ) : etat.erreur ? (
        <>
          <p className="text-sm text-[#a8b6d1]" role="alert">{etat.erreur}</p>
          <Link to="/compte" className="rounded-full bg-[#DEC2A3] px-4 py-2 text-sm font-semibold text-[#11223f]">Mon compte</Link>
        </>
      ) : (
        <>
          <p className="text-lg font-semibold text-white">Adresse confirmée</p>
          <p className="text-sm text-[#a8b6d1]">Merci, {etat.email} est confirmée pour l'App, la Marketplace et ton espace Entreprise.</p>
          <Link to="/" className="rounded-full bg-[#DEC2A3] px-4 py-2 text-sm font-semibold text-[#11223f]">Continuer</Link>
        </>
      )}
    </div>
  );
}
