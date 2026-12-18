import { lazy, Suspense, useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "@/layout/Notifications";
import { lireJeton } from "@zayado/noyau-api";
import { GardeEntreprise } from "@/session/GardeEntreprise";
import { RetourTransfert } from "@/session/RetourTransfert";
import { GardeMaintenance } from "@/session/GardeMaintenance";
import { allerSeConnecter, versApp } from "@/session/session";
import { CoqueEntreprise } from "@/layout/CoqueEntreprise";
import { KairosProvider } from "@/contexte/KairosContext";
import { I18nProvider } from "@/i18n";

const Entreprise = lazy(() => import("@/pages/Entreprise"));
const EntrepriseRejoindre = lazy(() => import("@/pages/EntrepriseRejoindre"));
const PlanAction = lazy(() => import("@/pages/pro/PlanAction"));
const Ideas = lazy(() => import("@/pages/pro/Ideas"));
const Sources = lazy(() => import("@/pages/pro/Sources"));
const Processus = lazy(() => import("@/pages/pro/Processus"));
const Agents = lazy(() => import("@/pages/pro/Agents"));
const ChatbotB2B = lazy(() => import("@/pages/pro/ChatbotB2B"));
const GlobalChat = lazy(() => import("@/composants/kairos/GlobalChat"));
const AccesGate = lazy(() => import("@/composants/kairos/AccesGate"));

/** Mêmes fournisseurs et même thème que l'espace entreprise d'origine. */
function Zy({ children }: { children: ReactNode }) {
  return (
    <I18nProvider>
      <KairosProvider>
        <div className="zy-root zy-app min-h-screen text-offwhite">
          <Suspense fallback={<div className="p-10 text-sm text-offwhite/60" data-testid="zy-chargement">Chargement…</div>}>{children}</Suspense>
        </div>
      </KairosProvider>
    </I18nProvider>
  );
}

/** Page privée de l'application Entreprise : session vérifiée par le backend. */
const Prive = ({ children }: { children: ReactNode }) => <GardeEntreprise><Zy>{children}</Zy></GardeEntreprise>;
/** Fonctionnalité Pro : menu et mise en page de l'application Entreprise. */
const Pro = ({ children, copilote = false }: { children: ReactNode; copilote?: boolean }) => (
  <Prive><CoqueEntreprise copilote={copilote}>{children}</CoqueEntreprise></Prive>
);

/** Pages de Zayado Standard & Pro (compte, réglages, vision…) : ouvertes sur app.zayado.net. */
function VersApp() {
  const { pathname, search, hash } = useLocation();
  useEffect(() => { window.location.replace(versApp(pathname + search + hash)); }, [pathname, search, hash]);
  return null;
}

/** Anciennes adresses (/entreprise…, /app/entreprise…) et alias du plan (/plan-action) : mêmes paramètres. */
function Vers({ to, retirer }: { to: string; retirer?: RegExp }) {
  const { pathname, search, hash } = useLocation();
  return <Navigate to={(retirer ? pathname.replace(retirer, to) : to) + search + hash} replace />;
}

/** Pas de page de connexion ici : connexion commune, puis retour sur la page demandée (?next=…, invitation comprise). */
function VersConnexion() {
  const { search } = useLocation();
  useEffect(() => { allerSeConnecter(new URLSearchParams(search).get("next") || "/"); }, [search]);
  return null;
}

/** Garde d'accès par offre et espace Pro (copie de celle du tableau de bord), dès qu'une session existe ici. */
function GardeAcces() {
  if (!lireJeton()) return null;
  return <Suspense fallback={null}><AccesGate /></Suspense>;
}

export default function App() {
  return (
    <>
      <GardeAcces />
      <GardeMaintenance>
      <Routes>
        <Route path="/auth/retour" element={<RetourTransfert />} />
        <Route path="/login" element={<VersConnexion />} />
        {/* Ton entreprise : la racine du domaine (entreprise.zayado.net/?vue=…) */}
        <Route path="/" element={<Prive><Entreprise /><Suspense fallback={null}><GlobalChat /></Suspense></Prive>} />
        <Route path="/rejoindre" element={<Zy><EntrepriseRejoindre /></Zy>} />
        {/* Anciennes adresses (liens d'e-mails, notifications, onglets Teams, renvois depuis app.zayado.net) */}
        <Route path="/entreprise" element={<Vers to="/" />} />
        <Route path="/entreprise/rejoindre" element={<Vers to="/rejoindre" />} />
        <Route path="/entreprise/sheetflow/*" element={<Navigate to="/?vue=bases" replace />} />
        <Route path="/app/entreprise/*" element={<Vers to="/" />} />
        {/* Espace Pro : versions Entreprise des fonctionnalités Pro (les versions personnelles restent sur app.zayado.net) */}
        <Route path="/app/actions" element={<Pro copilote><PlanAction /></Pro>} />
        <Route path="/plan-action" element={<Vers to="/app/actions" />} />
        <Route path="/app/ideas" element={<Pro><Ideas /></Pro>} />
        <Route path="/app/sources" element={<Pro><Sources /></Pro>} />
        <Route path="/app/processus" element={<Pro><Processus /></Pro>} />
        <Route path="/app/agents" element={<Pro><Agents /></Pro>} />
        <Route path="/app/chatbot-b2b" element={<Pro><ChatbotB2B /></Pro>} />
        <Route path="*" element={<VersApp />} />
      </Routes>
      </GardeMaintenance>
      <Toaster mobileOffset={{ bottom: "calc(84px + env(safe-area-inset-bottom))" }} toastOptions={{ className: "zy-toast" }} />
    </>
  );
}
