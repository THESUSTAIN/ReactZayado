import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Toaster } from "@/layout/Notifications";
import Administration from "@/pages/Administration";
import { GardeAdmin } from "@/session/GardeAdmin";
import { RetourTransfert } from "@/session/RetourTransfert";
import { allerSeConnecter } from "@/session/session";

/** Ancienne adresse (/admin?…) : même écran, à la racine de ce domaine. */
function VersRacine() {
  const { search, hash } = useLocation();
  return <Navigate to={"/" + search + hash} replace />;
}

/** Pas de page de connexion ici : /login renvoie vers la connexion commune. */
function VersConnexion() {
  allerSeConnecter("/");
  return null;
}

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/auth/retour" element={<RetourTransfert />} />
        <Route path="/login" element={<VersConnexion />} />
        <Route path="/admin" element={<VersRacine />} />
        <Route path="/" element={<GardeAdmin><Administration /></GardeAdmin>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      <Toaster mobileOffset={{ bottom: "calc(84px + env(safe-area-inset-bottom))" }} toastOptions={{ className: "zy-toast" }} />
    </>
  );
}
