// Espace Perso / Pro (entreprise) : un seul compte, deux espaces.
// L'espace choisi est mémorisé sur cet appareil et envoyé au backend (en-tête X-Zayado-Espace),
// qui ne l'applique qu'aux modules autorisés par le titulaire.
const CLE = "zayado_espace";
const RH_URL = process.env.REACT_APP_RH_URL || "https://rh.zayado.net";

// Application Entreprise : toujours l'espace Pro de l'organisation quand le compte en a un (détecté par /espace/moi),
// sans bascule perso/pro ni mémoire sur l'appareil. Les versions personnelles restent dans Zayado Standard & Pro.
let _pro = false;
export const getEspace = () => (_pro ? "pro" : "perso");
export const enPro = () => _pro;
export const setEspace = (v) => { _pro = v === "pro"; };

// Pages de l'app ouvertes en espace Pro, par module, et l'entrée du menu correspondante.
export const PAGES_MODULE = {
  actions: { pages: ["/app/actions", "/app/ideas", "/app/sources", "/app/processus"], menu: "actions", accueil: "/app/actions" },
  agents: { pages: ["/app/agents", "/app/chatbot-b2b"], menu: "agent", accueil: "/app/agents" },
  rh: { pages: [], menu: null, accueil: null, externe: RH_URL },
};
export const RH = RH_URL;

export const pagesPro = (modules = []) => modules.flatMap((m) => PAGES_MODULE[m]?.pages || []);
export const menusPro = (modules = []) => modules.map((m) => PAGES_MODULE[m]?.menu).filter(Boolean);
export const accueilPro = (modules = []) => modules.map((m) => PAGES_MODULE[m]?.accueil).find(Boolean) || "/compte";

let cache = { t: 0, data: null, promesse: null };
export function chargerEspace() {
  if (cache.data && Date.now() - cache.t < 60_000) return Promise.resolve(cache.data);
  if (cache.promesse) return cache.promesse;
  const API = `${process.env.REACT_APP_BACKEND_URL || ""}/api`;
  // Corrigé : sans le jeton, /espace/moi répondait toujours 401 (espace Pro jamais détecté).
  let token = null;
  try { token = localStorage.getItem("kairos_access_token"); } catch { /* stockage indisponible */ }
  const headers = { "x-zayado-espace": "perso", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  cache.promesse = fetch(`${API}/espace/moi`, { headers })
    .then((r) => (r.ok ? r.json() : { entreprise: null, perso: true }))
    .then((d) => {
      // Entreprise : tout membre d'une organisation Pro y travaille dans l'espace de l'organisation.
      if (d.entreprise && !enPro()) setEspace("pro");
      // Plus rattaché à une entreprise : retour à l'espace perso.
      if (!d.entreprise && enPro()) setEspace("perso");
      cache = { t: Date.now(), data: d, promesse: null };
      return d;
    })
    .catch(() => { cache.promesse = null; return { entreprise: null, perso: true }; });
  return cache.promesse;
}
export const oublierEspace = () => { cache = { t: 0, data: null, promesse: null }; };

// Bascule : on recharge l'app pour repartir sur des données propres à l'espace.
export function basculerEspace(v, destination) {
  setEspace(v);
  oublierEspace();
  window.location.assign(destination || (v === "pro" ? "/app/actions" : "/app"));
}
