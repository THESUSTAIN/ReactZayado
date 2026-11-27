import { useEffect, useState } from "react";
import { Bot, CheckSquare, FileSearch, Lightbulb, MessageSquareText, Repeat } from "lucide-react";
import { chargerEspace } from "@/lib/espace";

/**
 * Fonctionnalités Pro de l'application Entreprise : celles des modules ouverts par le titulaire de l'organisation
 * (même règle que l'espace Pro de Zayado Standard & Pro, lue sur /api/espace/moi). Chaque entrée garde son adresse
 * d'origine (/app/actions, /app/ideas…), servie ici par la version Entreprise de la page.
 */
export const PAGES_PRO = [
  { module: "actions", chemin: "/app/actions", label: "Plan d'action", Icon: CheckSquare },
  { module: "actions", chemin: "/app/ideas", label: "Idées", Icon: Lightbulb },
  { module: "actions", chemin: "/app/sources", label: "Sources", Icon: FileSearch },
  { module: "actions", chemin: "/app/actions?tab=processus", label: "Processus", Icon: Repeat },
  { module: "agents", chemin: "/app/agents", label: "Agents", Icon: Bot },
  { module: "agents", chemin: "/app/chatbot-b2b", label: "Chatbot B2B", Icon: MessageSquareText },
];

/** État de l'espace Pro : undefined = chargement, null = aucun espace Pro, sinon la liste des modules ouverts. */
export function useModulesPro() {
  const [modules, setModules] = useState(undefined);
  useEffect(() => {
    let vivant = true;
    chargerEspace().then((e) => vivant && setModules(e?.entreprise ? e.entreprise.modules || [] : null)).catch(() => vivant && setModules(null));
    return () => { vivant = false; };
  }, []);
  return modules;
}

/** Entrées du menu Entreprise pour le groupe « Espace Pro ». */
export function itemsPro(modules) {
  return (modules || [])
    .flatMap((m) => PAGES_PRO.filter((p) => p.module === m))
    .map((p) => ({ key: `pro:${p.chemin}`, groupe: "Espace Pro", label: p.label, icon: <p.Icon size={16} /> }));
}

/** Clé de menu de la page Pro affichée (onglet Processus du plan compris). */
export function clePro(pathname, search) {
  if (pathname === "/app/actions" && new URLSearchParams(search).get("tab") === "processus") return "pro:/app/actions?tab=processus";
  if (pathname === "/app/processus") return "pro:/app/actions?tab=processus";
  return `pro:${pathname}`;
}
