/**
 * Bandeau « Confirme ton adresse e-mail » (inscription par mot de passe, verification_email_ext).
 * L'App reste utilisable ; la Marketplace exige l'adresse confirmée pour acheter ou ouvrir une boutique.
 * Une seule lecture par session tant que l'adresse est confirmée (pas de requête à chaque page).
 */
import { useEffect, useState } from "react";
import { apiGet, apiPost, errorMessage } from "@/lib/api";

let confirmee = false;

export default function BandeauEmail() {
  const [etat, setEtat] = useState<{ email: string; verifie: boolean } | null>(null);
  const [message, setMessage] = useState("");
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    if (confirmee) return;
    apiGet<{ email: string; verifie: boolean }>("/auth/verification-email")
      .then((e) => { confirmee = e.verifie; setEtat(e); })
      .catch(() => setEtat(null));
  }, []);

  if (!etat || etat.verifie) return null;

  async function renvoyer() {
    setEnvoi(true);
    try {
      const r = await apiPost<{ envoye: boolean; lien_direct?: string }>("/auth/verification-email/envoyer", { espace: "app" });
      setMessage(r.envoye ? `Nouvel e-mail envoyé à ${etat?.email}.` : r.lien_direct ? `Développement local : ${r.lien_direct}` : "");
    } catch (e) {
      setMessage(errorMessage(e, "L'e-mail n'a pas pu être envoyé."));
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-center gap-3 border-b border-amber-300/30 bg-amber-300/10 px-4 py-2 text-center text-xs text-amber-100"
         role="status" data-testid="bandeau-email">
      <span>Confirme ton adresse <strong>{etat.email}</strong> avec le lien reçu par e-mail : il te faut une adresse confirmée pour acheter ou vendre sur la Marketplace.</span>
      <button type="button" onClick={renvoyer} disabled={envoi}
              className="rounded-full border border-amber-200/50 px-3 py-1 font-semibold disabled:opacity-50">
        {envoi ? "Envoi…" : "Renvoyer l'e-mail"}
      </button>
      {message ? <span className="w-full break-all">{message}</span> : null}
    </div>
  );
}
