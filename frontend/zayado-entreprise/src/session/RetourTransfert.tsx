import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { recevoirTransfert } from "@zayado/noyau-session";
import { allerSeConnecter } from "@/session/session";
import { EcranSession } from "@/layout/EcranSession";

/** /auth/retour#code=…&suite=… : arrivée depuis app.zayado.net avec un code à usage unique. */
export function RetourTransfert() {
  const navigate = useNavigate();
  const [message, setMessage] = useState<string | null>(null);
  const fait = useRef(false); // StrictMode : l'effet ne doit consommer le code qu'une fois

  useEffect(() => {
    if (fait.current) return;
    fait.current = true;
    const hash = window.location.hash;
    recevoirTransfert(hash, () => window.history.replaceState(null, "", "/auth/retour")).then((r) => {
      if (r.statut === "ok") navigate(r.suite, { replace: true });
      else if (r.statut === "aucun") allerSeConnecter("/");
      else setMessage(r.message);
    });
  }, [navigate]);

  if (message) {
    return (
      <EcranSession titre="Connexion interrompue" testid="entreprise-transfert-refuse">
        <p>{message}</p>
        <button onClick={() => allerSeConnecter("/")} className="mt-4 inline-flex rounded-full bg-[#DEC2A3] px-5 py-2 text-sm font-semibold text-[#11223f]" data-testid="entreprise-reconnexion">
          Se reconnecter
        </button>
      </EcranSession>
    );
  }
  return <EcranSession titre="Ouverture de l'espace entreprise…" testid="entreprise-transfert" />;
}
