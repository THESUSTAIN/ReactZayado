import { Suspense, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { MenuEntreprise } from "@/layout/MenuEntreprise";
import { clePro, itemsPro, useModulesPro } from "@/layout/menuPro";
import { useThemePro } from "@/lib/themePro";
import { chargerEspaceEntreprise, sectionsVisibles } from "@/lib/sectionsEntreprise";
import GlobalChat from "@/composants/kairos/GlobalChat";
import { versApp } from "@/session/session";
import { EcranSession } from "@/layout/EcranSession";

/**
 * Mise en page des fonctionnalités Pro dans l'application Entreprise : le menu de l'entreprise (sections de
 * « Ton entreprise » + groupe « Espace Pro »), la page à droite, l'assistant (chat) comme dans le reste de l'app.
 * Sans espace Pro pour ce compte : explication, et lien vers les versions de Zayado Standard & Pro.
 */
export function CoqueEntreprise({ children, copilote = false }) {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [theme] = useThemePro();
  const modules = useModulesPro();
  const [sections, setSections] = useState([]);
  const [nomOrg, setNomOrg] = useState("");

  useEffect(() => {
    chargerEspaceEntreprise().then((e) => {
      setSections(sectionsVisibles(e));
      setNomOrg(e?.moi?.org?.nom || "");
    }).catch(() => {});
  }, []);
  // Thème nuit du Copilote (plan d'action) : posé sur <html>, comme dans Zayado Standard & Pro.
  useEffect(() => {
    if (!copilote) return undefined;
    document.documentElement.classList.add("copilote");
    return () => document.documentElement.classList.remove("copilote");
  }, [copilote]);

  const items = [
    ...sections.map((s) => ({ key: `ent:${s.key}`, groupe: "Ton entreprise", label: s.libelle, icon: <s.Icon size={16} /> })),
    ...itemsPro(modules),
  ];
  const choisir = (k) => {
    if (k.startsWith("pro:")) navigate(k.slice(4));
    else navigate(`/?vue=${k.slice(4)}`);
  };

  let contenu = children;
  if (modules === null) {
    contenu = (
      <EcranSession titre="L'espace Pro n'est pas ouvert pour ce compte" testid="entreprise-sans-pro" integre>
        <p>Les fonctionnalités Pro de l'entreprise (plan d'action, idées, sources, processus, agents, chatbot) s'ouvrent
          quand le titulaire de l'organisation les active. Tes versions personnelles restent dans Zayado.</p>
        <a href={versApp(pathname + search)} className="mt-4 inline-flex rounded-full bg-[#DEC2A3] px-5 py-2 text-sm font-semibold text-[#11223f]" data-testid="entreprise-vers-app">
          Ouvrir ma version personnelle
        </a>
      </EcranSession>
    );
  }

  return (
    <div className={`min-h-screen text-offwhite ${theme === "clair" ? "pro-clair pro-cours" : "pro-sombre"}`} data-testid="entreprise-coque">
      <MenuEntreprise
        titre="Mon entreprise"
        sousTitre={nomOrg || "Zayado — espace équipe"}
        items={items}
        actif={clePro(pathname, search)}
        onChange={choisir}
        retour={{ href: versApp("/"), label: "Retour au Copilote" }}
      />
      <div className="min-w-0 lg:pl-[288px]">
        {modules === undefined ? null : contenu}
      </div>
      <Suspense fallback={null}><GlobalChat /></Suspense>
    </div>
  );
}
