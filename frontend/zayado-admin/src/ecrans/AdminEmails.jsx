import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Mail, ShoppingBag, LayoutDashboard, ScrollText, Loader2, Save, Send, Copy, Trash2, Upload, RotateCcw, Monitor, Smartphone,
  Bold, Italic, Heading2, Link2, List, Plus, ArrowLeft, CheckCircle2, AlertTriangle, KeyRound, RefreshCw,
} from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, apiPut, errorMessage } from "@/lib/api";
import AdminEmailFournisseur from "./AdminEmailFournisseur";

// Admin › Paramètres › Configuration des e-mails — trois espaces :
//   1. Fournisseur (global) : identifiants saisis UNE fois, partagés par les deux applications ;
//   2. Marketplace Email Settings ; 3. Zayado App Email Settings — chacun : Paramètres + Email Templates.
// Isolation : chaque appel porte l'application dans l'adresse ; le serveur refuse (404) un template de l'autre espace.
// + Journal des envois (application, type, destinataire, fournisseur, statut — jamais de secret ni de jeton).

const Carte = ({ children, className = "", ...p }) => (
  <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`} {...p}>{children}</section>
);
const CHAMP = "w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-offwhite placeholder:text-offwhite/35 focus:border-[#DEC2A3]/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";
const BOUTON = "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const PRINCIPAL = `${BOUTON} bg-[#DEC2A3] text-[#11223f]`;
const SECONDAIRE = `${BOUTON} bg-white/10 text-offwhite`;
const dateFr = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—");
const APPS = { marketplace: "Marketplace", app: "Zayado App" };

const Onglets = ({ items, actif, onChange, testid }) => (
  <div className="flex flex-wrap gap-1 rounded-xl bg-white/5 p-1" role="tablist" data-testid={testid}>
    {items.map(([k, libelle, Icone]) => (
      <button key={k} type="button" role="tab" aria-selected={actif === k} onClick={() => onChange(k)} data-testid={`${testid}-${k}`}
              className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold ${actif === k ? "bg-[#DEC2A3] text-[#11223f]" : "text-offwhite/70 hover:bg-white/10"}`}>
        {Icone ? <Icone size={15} /> : null}{libelle}
      </button>
    ))}
  </div>
);

const Pastille = ({ ton = "neutre", children }) => {
  const c = { ok: "bg-emerald-500/15 text-emerald-300", alerte: "bg-amber-500/15 text-amber-200", ko: "bg-red-500/15 text-red-300", neutre: "bg-white/10 text-offwhite/60" }[ton];
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${c}`}>{children}</span>;
};

export default function AdminEmails({ allerA }) {
  const [espace, setEspace] = useState(() => {
    const e = new URLSearchParams(window.location.search).get("espace");
    return ["fournisseur", "marketplace", "app", "journal"].includes(e) ? e : "fournisseur";
  });
  return (
    <div className="space-y-5" data-testid="admin-emails">
      <Onglets testid="emails-espace" actif={espace} onChange={setEspace} items={[
        ["fournisseur", "Fournisseur (global)", Mail],
        ["marketplace", "Marketplace Email Settings", ShoppingBag],
        ["app", "Zayado App Email Settings", LayoutDashboard],
        ["journal", "Journal des envois", ScrollText],
      ]} />
      {espace === "fournisseur" ? <Carte><AdminEmailFournisseur /></Carte> : null}
      {espace === "marketplace" || espace === "app" ? <EspaceApplication key={espace} application={espace} allerA={allerA} /> : null}
      {espace === "journal" ? <Journal /> : null}
    </div>
  );
}

// ───────────────────────── Espace d'une application ─────────────────────────

function EspaceApplication({ application, allerA }) {
  const [onglet, setOnglet] = useState("parametres");
  return (
    <div className="space-y-4" data-testid={`emails-app-${application}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-offwhite/60">Paramètres et templates propres à <b className="text-offwhite">{APPS[application]}</b> — jamais partagés avec {APPS[application === "app" ? "marketplace" : "app"]}. Seuls les identifiants du fournisseur sont communs.</p>
        <Onglets testid={`emails-${application}-onglet`} actif={onglet} onChange={setOnglet} items={[["parametres", "Paramètres"], ["templates", "Email Templates"]]} />
      </div>
      {onglet === "parametres" ? <Parametres application={application} allerA={allerA} /> : <Templates application={application} />}
    </div>
  );
}

function Parametres({ application, allerA }) {
  const [p, setP] = useState(null);
  const [lien, setLien] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    apiGet(`/admin/email/apps/${application}/parametres`).then(setP).catch((e) => setErreur(errorMessage(e)));
    apiGet("/admin/sso/config").then((c) => setLien(c.methodes.find((m) => m.id === "lien_magique")?.applications?.[application] || null)).catch(() => {});
  }, [application]);

  if (erreur) return <Carte><p className="text-sm text-red-300">{erreur}</p></Carte>;
  if (!p) return <Loader2 className="animate-spin" size={18} aria-label="Chargement" />;
  const maj = (k) => (e) => setP((x) => ({ ...x, [k]: e.target.value }));

  async function enregistrer(e) {
    e.preventDefault();
    setEnvoi(true);
    try {
      setP(await apiPut(`/admin/email/apps/${application}/parametres`, {
        expediteur_nom: p.expediteur_nom, expediteur_email: p.expediteur_email, repondre_a: p.repondre_a,
        langue_defaut: p.langue_defaut, lien_magique_minutes: Number(p.lien_magique_minutes) || 0, logo_url: p.logo_url,
      }));
      toast.success(`Paramètres de ${APPS[application]} enregistrés.`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setEnvoi(false);
    }
  }

  const Champ = ({ id, libelle, aide, ...rest }) => (
    <label className="block text-xs font-medium text-offwhite/80">
      {libelle}
      <input className={`${CHAMP} mt-1`} value={p[id] ?? ""} onChange={maj(id)} data-testid={`emails-param-${id}`} {...rest} />
      {aide ? <span className="mt-1 block text-[11px] font-normal text-offwhite/45">{aide}</span> : null}
    </label>
  );

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Carte className="lg:col-span-2">
        <form onSubmit={enregistrer} className="space-y-4">
          <p className="text-sm font-semibold">Paramètres d'expédition — {APPS[application]}</p>
          <div className="grid gap-4 md:grid-cols-2">
            {Champ({ id: "expediteur_nom", libelle: "Nom d'expéditeur", placeholder: "Par défaut : celui du fournisseur", aide: "Affiché dans la boîte de réception." })}
            {Champ({ id: "expediteur_email", libelle: "Adresse d'expédition", type: "email", placeholder: "Par défaut : celle du fournisseur", aide: "Doit être autorisée chez le fournisseur (domaine vérifié)." })}
            {Champ({ id: "repondre_a", libelle: "Adresse de réponse (Reply-To)", type: "email", placeholder: "Facultatif" })}
            <label className="block text-xs font-medium text-offwhite/80">
              Langue par défaut des templates
              <select className={`${CHAMP} mt-1`} value={p.langue_defaut} onChange={maj("langue_defaut")} data-testid="emails-param-langue_defaut">
                {Object.entries(p.langues).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            {Champ({ id: "lien_magique_minutes", libelle: "Durée de validité du lien magique (minutes)", type: "number", min: p.duree_min, max: p.duree_max,
                     aide: `Entre ${p.duree_min} et ${p.duree_max} minutes. Jeton unique, aléatoire (256 bits), à usage unique.` })}
            {Champ({ id: "logo_url", libelle: "Logo des e-mails (https://)", placeholder: "Par défaut : logo de la marque" })}
          </div>
          <div className="flex items-center gap-3">
            <button type="submit" disabled={envoi} className={PRINCIPAL} data-testid="emails-param-enregistrer">
              {envoi ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}Enregistrer
            </button>
            {p.maj_le ? <span className="text-[11px] text-offwhite/45">Modifié le {dateFr(p.maj_le)}</span> : null}
          </div>
        </form>
      </Carte>
      <Carte>
        <p className="flex items-center gap-2 text-sm font-semibold"><KeyRound size={15} />{application === "app" ? "Zayado App" : "Marketplace"} Magic Link Enabled</p>
        {lien ? (
          <div className="mt-3 space-y-2 text-xs" data-testid="emails-lien-magique-etat">
            <div className="flex flex-wrap gap-1">
              <Pastille ton={lien.active ? "ok" : "neutre"}>{lien.active ? "Activé" : "Désactivé"}</Pastille>
              <Pastille ton={lien.operationnel ? "ok" : "alerte"}>{lien.operationnel ? "Opérationnel" : "Non opérationnel"}</Pastille>
            </div>
            {lien.raisons?.length ? <ul className="list-disc space-y-0.5 pl-4 text-offwhite/60">{lien.raisons.map((r) => <li key={r}>{r}</li>)}</ul> : null}
          </div>
        ) : <p className="mt-3 text-xs text-offwhite/50">État indisponible.</p>}
        <p className="mt-3 text-xs text-offwhite/55">L'interrupteur reste dans la Configuration des SSO (inchangé), indépendant pour chaque application. Le lien envoyé utilise le template « lien_magique » de {APPS[application]} et la durée ci-contre.</p>
        <button type="button" onClick={() => allerA?.("sso")} className={`${SECONDAIRE} mt-3`}>Ouvrir la Configuration des SSO</button>
      </Carte>
    </div>
  );
}

// ───────────────────────── Templates ─────────────────────────

function Templates({ application }) {
  const [liste, setListe] = useState(null);
  const [ouvert, setOuvert] = useState(null);
  const [nouveau, setNouveau] = useState(null);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(() => apiGet(`/admin/email/apps/${application}/modeles`).then((l) => { setListe(l); setErreur(""); })
    .catch((e) => setErreur(errorMessage(e))), [application]);
  useEffect(() => { charger(); }, [charger]);

  async function creer(cle, langue, nom = "") {
    try {
      const m = await apiPost(`/admin/email/apps/${application}/modeles`, { cle, langue, nom });
      toast.success("Template créé (brouillon). Publiez-le pour qu'il soit envoyé.");
      setNouveau(null);
      await charger();
      setOuvert(m.id);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  if (erreur) return <Carte><p className="text-sm text-red-300">{erreur}</p></Carte>;
  if (!liste) return <Loader2 className="animate-spin" size={18} aria-label="Chargement" />;
  if (ouvert) return <Editeur application={application} id={ouvert} liste={liste} onRetour={() => { setOuvert(null); charger(); }} onOuvrir={setOuvert} />;

  return (
    <Carte data-testid={`emails-templates-${application}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Email Templates — {APPS[application]}</p>
          <p className="mt-1 text-xs text-offwhite/55">Seule la version publiée est envoyée. Sans template publié, le texte d'origine s'applique.</p>
        </div>
        <button type="button" className={PRINCIPAL} onClick={() => setNouveau({ cle: Object.keys(liste.types)[0] || "", langue: "fr", nom: "" })} data-testid="emails-nouveau">
          <Plus size={15} />Nouveau template
        </button>
      </div>
      {nouveau ? (
        <div className="mt-4 grid gap-3 rounded-xl border border-white/10 p-4 md:grid-cols-4">
          <label className="text-xs font-medium text-offwhite/80 md:col-span-2">Type / identifiant
            <input className={`${CHAMP} mt-1`} list={`types-${application}`} value={nouveau.cle} onChange={(e) => setNouveau((n) => ({ ...n, cle: e.target.value }))} data-testid="emails-nouveau-cle" />
            <datalist id={`types-${application}`}>{Object.entries(liste.types).map(([k, t]) => <option key={k} value={k}>{t.libelle}</option>)}</datalist>
            <span className="mt-1 block text-[11px] font-normal text-offwhite/45">Types envoyés par l'application : {Object.keys(liste.types).join(", ")}. Un autre identifiant crée un template de réserve.</span>
          </label>
          <label className="text-xs font-medium text-offwhite/80">Langue
            <select className={`${CHAMP} mt-1`} value={nouveau.langue} onChange={(e) => setNouveau((n) => ({ ...n, langue: e.target.value }))}>
              {Object.entries(liste.langues).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <div className="flex items-end gap-2">
            <button type="button" className={PRINCIPAL} onClick={() => creer(nouveau.cle.trim(), nouveau.langue)} data-testid="emails-nouveau-creer">Créer</button>
            <button type="button" className={SECONDAIRE} onClick={() => setNouveau(null)}>Annuler</button>
          </div>
        </div>
      ) : null}
      <table className="mt-4 w-full text-left text-sm" data-testid={`emails-liste-${application}`}>
        <thead className="text-xs text-offwhite/55">
          <tr><th className="py-2 font-medium">Template</th><th className="py-2 font-medium">Langue</th><th className="py-2 font-medium">Statut</th><th className="py-2 font-medium">Modifié</th><th /></tr>
        </thead>
        <tbody>
          {liste.modeles.map((m) => (
            <tr key={m.id || `${m.cle}-${m.langue}`} className="border-t border-white/5">
              <td className="py-2.5 pr-3"><p className="font-semibold">{m.nom}</p><code className="text-[11px] text-offwhite/50">{m.cle}</code></td>
              <td className="py-2.5 pr-3 uppercase">{m.langue}</td>
              <td className="py-2.5 pr-3">
                {m.par_defaut ? <Pastille>Texte d'origine</Pastille>
                  : m.version_publiee ? <Pastille ton="ok">Publié · v{m.version_publiee}</Pastille> : <Pastille ton="alerte">Brouillon</Pastille>}
                {!m.type_connu ? <span className="ml-1"><Pastille>Non envoyé par le code</Pastille></span> : null}
              </td>
              <td className="py-2.5 pr-3 text-xs text-offwhite/55">{m.maj_le ? dateFr(m.maj_le) : "—"}</td>
              <td className="py-2.5 text-right">
                {m.par_defaut
                  ? <button type="button" className={SECONDAIRE} onClick={() => creer(m.cle, m.langue)} data-testid={`emails-personnaliser-${m.cle}-${m.langue}`}>Personnaliser</button>
                  : <button type="button" className={SECONDAIRE} onClick={() => setOuvert(m.id)} data-testid={`emails-ouvrir-${m.cle}-${m.langue}`}>Éditer</button>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Carte>
  );
}

function inserer(el, texte, valeur, setValeur) {
  if (!el) { setValeur(`${valeur}${texte}`); return; }
  const debut = el.selectionStart ?? valeur.length;
  const fin = el.selectionEnd ?? valeur.length;
  setValeur(valeur.slice(0, debut) + texte + valeur.slice(fin));
  requestAnimationFrame(() => { el.focus(); el.setSelectionRange(debut + texte.length, debut + texte.length); });
}

function Editeur({ application, id, liste, onRetour, onOuvrir }) {
  const [m, setM] = useState(null);
  const [brouillon, setBrouillon] = useState(null);
  const [mode, setMode] = useState("visuel");
  const [appareil, setAppareil] = useState("desktop");
  const [apercu, setApercu] = useState(null);
  const [envoi, setEnvoi] = useState("");
  const [copie, setCopie] = useState("");
  const [destTest, setDestTest] = useState("");
  const visuel = useRef(null);
  const zoneHtml = useRef(null);
  const zoneTexte = useRef(null);
  const zoneSujet = useRef(null);
  const dernierChamp = useRef("corps");

  const appliquer = useCallback((d) => {
    setM(d);
    setBrouillon({ nom: d.nom, sujet: d.sujet, html: d.html, texte: d.texte, envelopper: d.envelopper });
    setMode(d.editeur || "visuel");
  }, []);
  useEffect(() => { apiGet(`/admin/email/apps/${application}/modeles/${id}`).then(appliquer).catch((e) => toast.error(errorMessage(e))); }, [application, id, appliquer]);

  // L'éditeur visuel n'est réécrit que lorsqu'on y entre (sinon le curseur sauterait à chaque frappe).
  useEffect(() => {
    if (mode === "visuel" && visuel.current && brouillon) visuel.current.innerHTML = brouillon.html;
  }, [mode, m]); // eslint-disable-line react-hooks/exhaustive-deps

  // Aperçu rendu par le serveur (enveloppe réelle, variables d'exemple), 400 ms après la dernière frappe.
  useEffect(() => {
    if (!brouillon || !m) return undefined;
    const t = setTimeout(() => {
      apiPost(`/admin/email/apps/${application}/apercu`, { cle: m.cle, sujet: brouillon.sujet, html: brouillon.html, texte: brouillon.texte, envelopper: brouillon.envelopper })
        .then(setApercu).catch(() => {});
    }, 400);
    return () => clearTimeout(t);
  }, [brouillon, m, application]);

  const modifie = useMemo(() => !!(m && brouillon) && (brouillon.nom !== m.nom || brouillon.sujet !== m.sujet || brouillon.html !== m.html
    || brouillon.texte !== m.texte || brouillon.envelopper !== m.envelopper), [m, brouillon]);

  if (!m || !brouillon) return <Loader2 className="animate-spin" size={18} aria-label="Chargement" />;
  const maj = (k, v) => setBrouillon((b) => ({ ...b, [k]: v }));
  const url = `/admin/email/apps/${application}/modeles/${m.id}`;

  async function action(nom, appel, succes) {
    setEnvoi(nom);
    try {
      const r = await appel();
      if (r?.id && r.application === application && r.id === m.id) appliquer(r);
      if (succes) toast.success(typeof succes === "function" ? succes(r) : succes);
      return r;
    } catch (e) {
      toast.error(errorMessage(e));
      return null;
    } finally {
      setEnvoi("");
    }
  }
  const enregistrer = () => action("enregistrer", () => apiPut(url, { ...brouillon, editeur: mode }), "Brouillon enregistré.");
  async function publier() {
    if (modifie && !(await enregistrer())) return;
    const note = window.prompt("Note de version (facultatif) :", "") ?? null;
    if (note === null) return;
    await action("publier", () => apiPost(`${url}/publier`, { note }), (r) => `Version ${r.version_publiee} publiée : elle est désormais envoyée par ${APPS[application]}.`);
  }
  const tester = async () => {
    if (modifie && !(await enregistrer())) return;
    await action("tester", () => apiPost(`${url}/tester`, { version: "brouillon", destinataire: destTest.trim() }), (r) => `E-mail d'essai envoyé à ${r.destinataire}.`);
  };
  const restaurer = (numero, publierAussi) => {
    if (!window.confirm(publierAussi ? `Republier la version ${numero} ? Elle sera envoyée dès maintenant.` : `Recopier la version ${numero} dans le brouillon ? Le brouillon actuel sera remplacé.`)) return;
    action("restaurer", () => apiPost(`${url}/restaurer`, { numero, publier: publierAussi }), publierAussi ? `Version ${numero} republiée.` : `Version ${numero} recopiée dans le brouillon.`);
  };
  async function dupliquer() {
    const [cible, langue] = copie.split("|");
    const r = await action("dupliquer", () => apiPost(`${url}/dupliquer`, cible === "langue" ? { langue } : {}), "Copie créée (brouillon).");
    if (r?.id) { setCopie(""); onOuvrir(r.id); }
  }
  async function supprimer() {
    if (!window.confirm(`Supprimer le template « ${m.nom} » (${m.langue}) et son historique ?${m.type_connu ? " Le texte d'origine sera de nouveau envoyé." : ""}`)) return;
    const r = await action("supprimer", () => apiDelete(url), "Template supprimé.");
    if (r) onRetour();
  }

  function variable(v) {
    const jeton = `{{${v}}}`;
    if (dernierChamp.current === "sujet") { inserer(zoneSujet.current, jeton, brouillon.sujet, (x) => maj("sujet", x)); return; }
    if (mode === "visuel") {
      visuel.current?.focus();
      document.execCommand("insertText", false, jeton);
      maj("html", visuel.current?.innerHTML || "");
    } else if (mode === "html") inserer(zoneHtml.current, jeton, brouillon.html, (x) => maj("html", x));
    else inserer(zoneTexte.current, jeton, brouillon.texte, (x) => maj("texte", x));
  }
  function commande(c, valeur) {
    visuel.current?.focus();
    document.execCommand(c, false, valeur);
    maj("html", visuel.current?.innerHTML || "");
  }
  const lien = () => {
    const adresse = window.prompt("Adresse du lien (https://… ou {{lien}}) :", "{{lien}}");
    if (adresse) commande("createLink", adresse);
  };

  const langues = liste.langues;
  const autresLangues = Object.keys(langues).filter((l) => l !== m.langue);
  const largeur = appareil === "mobile" ? 375 : 680;

  return (
    <div className="space-y-4" data-testid="emails-editeur">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={SECONDAIRE} onClick={() => (!modifie || window.confirm("Quitter sans enregistrer le brouillon ?")) && onRetour()}><ArrowLeft size={15} />Templates</button>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <code className="rounded bg-white/10 px-2 py-1">{APPS[application]} · {m.cle} · {langues[m.langue] || m.langue}</code>
          {m.version_publiee ? <Pastille ton="ok">Publié · v{m.version_publiee}</Pastille> : <Pastille ton="alerte">Jamais publié</Pastille>}
          {m.brouillon_modifie || modifie ? <Pastille ton="alerte">Brouillon non publié</Pastille> : null}
        </div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Carte className="space-y-3">
          <label className="block text-xs font-medium text-offwhite/80">Nom
            <input className={`${CHAMP} mt-1`} value={brouillon.nom} onChange={(e) => maj("nom", e.target.value)} />
          </label>
          <label className="block text-xs font-medium text-offwhite/80">Objet
            <input ref={zoneSujet} className={`${CHAMP} mt-1`} value={brouillon.sujet} onFocus={() => { dernierChamp.current = "sujet"; }}
                   onChange={(e) => maj("sujet", e.target.value)} data-testid="emails-sujet" />
          </label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Onglets testid="emails-mode" actif={mode} onChange={(k) => { dernierChamp.current = "corps"; setMode(k); }}
                     items={[["visuel", "Éditeur visuel"], ["html", "HTML"], ["texte", "Texte brut"]]} />
            <label className="flex items-center gap-2 text-xs text-offwhite/70">
              <input type="checkbox" checked={brouillon.envelopper} onChange={(e) => maj("envelopper", e.target.checked)} />Cadre Zayado (logo et pied de page)
            </label>
          </div>
          {mode === "visuel" ? (
            <div>
              <div className="mb-1 flex flex-wrap gap-1">
                {[[Bold, "bold", "Gras"], [Italic, "italic", "Italique"], [List, "insertUnorderedList", "Liste"]].map(([I, c, t]) => (
                  <button key={c} type="button" title={t} className="rounded-md bg-white/10 p-1.5" onMouseDown={(e) => e.preventDefault()} onClick={() => commande(c)}><I size={14} /></button>
                ))}
                <button type="button" title="Titre" className="rounded-md bg-white/10 p-1.5" onMouseDown={(e) => e.preventDefault()} onClick={() => commande("formatBlock", "h2")}><Heading2 size={14} /></button>
                <button type="button" title="Paragraphe" className="rounded-md bg-white/10 px-2 text-xs" onMouseDown={(e) => e.preventDefault()} onClick={() => commande("formatBlock", "p")}>¶</button>
                <button type="button" title="Lien" className="rounded-md bg-white/10 p-1.5" onMouseDown={(e) => e.preventDefault()} onClick={lien}><Link2 size={14} /></button>
              </div>
              <div ref={visuel} contentEditable suppressContentEditableWarning data-testid="emails-visuel"
                   onFocus={() => { dernierChamp.current = "corps"; }}
                   onInput={(e) => maj("html", e.currentTarget.innerHTML)}
                   className="min-h-[260px] rounded-lg border border-white/10 bg-white p-4 text-sm leading-relaxed text-[#0B1F3A] focus:outline-none [&_a]:text-[#294174] [&_a]:underline [&_h2]:text-lg [&_h2]:font-bold [&_p]:my-2 [&_ul]:list-disc [&_ul]:pl-5" />
            </div>
          ) : null}
          {mode === "html" ? (
            <textarea ref={zoneHtml} className={`${CHAMP} min-h-[300px] font-mono text-xs`} spellCheck={false} value={brouillon.html}
                      onFocus={() => { dernierChamp.current = "corps"; }} onChange={(e) => maj("html", e.target.value)} data-testid="emails-html" />
          ) : null}
          {mode === "texte" ? (
            <div>
              <textarea ref={zoneTexte} className={`${CHAMP} min-h-[260px] font-mono text-xs`} value={brouillon.texte}
                        onFocus={() => { dernierChamp.current = "corps"; }} onChange={(e) => maj("texte", e.target.value)}
                        placeholder="Vide = version texte générée automatiquement depuis le HTML." data-testid="emails-texte" />
              <p className="mt-1 text-[11px] text-offwhite/45">Version texte brut envoyée avec le HTML (lecteurs sans HTML, filtres anti-spam).</p>
            </div>
          ) : null}

          <div>
            <p className="text-xs font-medium text-offwhite/80">Variables dynamiques <span className="font-normal text-offwhite/45">(clic = insertion à l'endroit du curseur)</span></p>
            <div className="mt-1 flex flex-wrap gap-1" data-testid="emails-variables">
              {Object.entries(m.variables).map(([v, desc]) => (
                <button key={v} type="button" title={desc} onMouseDown={(e) => e.preventDefault()} onClick={() => variable(v)}
                        className={`rounded-md px-2 py-1 font-mono text-[11px] ${m.obligatoires.includes(v) ? "bg-[#DEC2A3] text-[#11223f]" : "bg-white/10 text-offwhite/80"}`}>
                  {`{{${v}}}`}{m.obligatoires.includes(v) ? " *" : ""}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2 border-t border-white/10 pt-3">
            <button type="button" className={SECONDAIRE} disabled={!!envoi || !modifie} onClick={enregistrer} data-testid="emails-enregistrer">
              {envoi === "enregistrer" ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}Enregistrer le brouillon
            </button>
            <button type="button" className={PRINCIPAL} disabled={!!envoi} onClick={publier} data-testid="emails-publier">
              {envoi === "publier" ? <Loader2 size={15} className="animate-spin" /> : <Upload size={15} />}Publier
            </button>
            <button type="button" className={SECONDAIRE} disabled={!!envoi} onClick={tester} data-testid="emails-tester">
              {envoi === "tester" ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}Envoyer un e-mail de test
            </button>
            <button type="button" className={SECONDAIRE} disabled={!!envoi} onClick={supprimer}><Trash2 size={15} />Supprimer</button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input type="email" className={`${CHAMP.replace("w-full", "w-auto")} max-w-xs`} value={destTest} onChange={(e) => setDestTest(e.target.value)}
                   placeholder="Destinataire de test (facultatif)" aria-label="Destinataire de test (facultatif)" data-testid="emails-destinataire-test"
                   title="Vide : l'e-mail de test part vers votre adresse d'administrateur." />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select className={`${CHAMP.replace("w-full", "w-auto")} max-w-xs`} value={copie} onChange={(e) => setCopie(e.target.value)} data-testid="emails-copie">
              <option value="">Dupliquer…</option>
              <option value="copie|">Copie dans {APPS[application]} ({m.cle}_copie)</option>
              {autresLangues.map((l) => <option key={l} value={`langue|${l}`}>Version {langues[l]}</option>)}
            </select>
            <button type="button" className={SECONDAIRE} disabled={!copie || !!envoi} onClick={dupliquer}><Copy size={15} />Dupliquer</button>
          </div>
        </Carte>

        <Carte className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">Aperçu du rendu</p>
            <Onglets testid="emails-appareil" actif={appareil} onChange={setAppareil} items={[["desktop", "Desktop", Monitor], ["mobile", "Mobile", Smartphone]]} />
          </div>
          {apercu ? (
            <>
              <p className="rounded-lg bg-white/5 px-3 py-2 text-xs"><span className="text-offwhite/50">Objet : </span><b data-testid="emails-apercu-sujet">{apercu.sujet}</b></p>
              {apercu.avertissements?.length ? (
                <ul className="space-y-1 rounded-lg bg-amber-500/10 p-3 text-xs text-amber-200" data-testid="emails-avertissements">
                  {apercu.avertissements.map((a) => <li key={a} className="flex gap-2"><AlertTriangle size={13} className="mt-0.5 shrink-0" />{a}</li>)}
                </ul>
              ) : <p className="flex items-center gap-2 text-xs text-emerald-300"><CheckCircle2 size={13} />Template valide (variables, lien obligatoire, règles de sécurité).</p>}
              <div className="flex justify-center overflow-x-auto rounded-xl bg-[#e9edf5] p-3">
                <iframe title="Aperçu de l'e-mail" sandbox="" srcDoc={apercu.html} style={{ width: largeur, maxWidth: "100%" }}
                        className="h-[520px] rounded-lg border-0 bg-white" data-testid="emails-apercu" />
              </div>
              <details className="text-xs text-offwhite/70">
                <summary className="cursor-pointer">Version texte brut</summary>
                <pre className="mt-2 whitespace-pre-wrap rounded-lg bg-black/30 p-3 font-mono text-[11px]">{apercu.texte}</pre>
              </details>
              <p className="text-[11px] text-offwhite/45">Les variables sont remplacées par des valeurs d'exemple.</p>
            </>
          ) : <Loader2 className="animate-spin" size={18} aria-label="Aperçu en cours" />}
        </Carte>
      </div>

      <Carte>
        <p className="text-sm font-semibold">Historique des versions</p>
        {m.versions.length ? (
          <table className="mt-3 w-full text-left text-sm" data-testid="emails-versions">
            <thead className="text-xs text-offwhite/55"><tr><th className="py-2 font-medium">Version</th><th className="py-2 font-medium">Objet</th><th className="py-2 font-medium">Publiée</th><th className="py-2 font-medium">Note</th><th /></tr></thead>
            <tbody>
              {m.versions.map((v) => (
                <tr key={v.numero} className="border-t border-white/5">
                  <td className="py-2 pr-3">v{v.numero} {v.publiee ? <Pastille ton="ok">Envoyée</Pastille> : null}</td>
                  <td className="py-2 pr-3 text-xs">{v.sujet}</td>
                  <td className="py-2 pr-3 text-xs text-offwhite/55">{dateFr(v.publie_le)}{v.publie_par ? ` · ${v.publie_par}` : ""}</td>
                  <td className="py-2 pr-3 text-xs text-offwhite/70">{v.note || "—"}</td>
                  <td className="py-2 text-right">
                    <div className="flex justify-end gap-1">
                      <button type="button" className={SECONDAIRE} disabled={!!envoi} onClick={() => restaurer(v.numero, false)} title="Recopier dans le brouillon"><RotateCcw size={14} />Restaurer</button>
                      {!v.publiee ? <button type="button" className={SECONDAIRE} disabled={!!envoi} onClick={() => restaurer(v.numero, true)}><Upload size={14} />Republier</button> : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="mt-2 text-xs text-offwhite/55">Aucune version publiée : {m.type_connu ? "le texte d'origine est envoyé." : "ce template n'est pas encore utilisé."}</p>}
      </Carte>
    </div>
  );
}

// ───────────────────────── Journal ─────────────────────────

function Journal() {
  const [filtres, setFiltres] = useState({ application: "", statut: "" });
  const [envois, setEnvois] = useState(null);
  const [erreur, setErreur] = useState("");
  const charger = useCallback(() => {
    const q = new URLSearchParams(Object.entries(filtres).filter(([, v]) => v)).toString();
    apiGet(`/admin/email/journal${q ? `?${q}` : ""}`).then((r) => { setEnvois(r.envois); setErreur(""); }).catch((e) => setErreur(errorMessage(e)));
  }, [filtres]);
  useEffect(() => { charger(); }, [charger]);

  return (
    <Carte data-testid="emails-journal">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Journal des envois</p>
          <p className="mt-1 text-xs text-offwhite/55">Aucun mot de passe, clé API ni jeton de connexion n'est enregistré (les liens sont masqués).</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select className={CHAMP.replace("w-full", "w-auto")} value={filtres.application} onChange={(e) => setFiltres((f) => ({ ...f, application: e.target.value }))} data-testid="emails-journal-app">
            <option value="">Toutes les applications</option>
            {Object.entries(APPS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select className={CHAMP.replace("w-full", "w-auto")} value={filtres.statut} onChange={(e) => setFiltres((f) => ({ ...f, statut: e.target.value }))}>
            <option value="">Tous les statuts</option><option value="envoye">Envoyés</option><option value="echec">Échecs</option>
          </select>
          <button type="button" className={SECONDAIRE} onClick={charger}><RefreshCw size={14} />Actualiser</button>
        </div>
      </div>
      {erreur ? <p className="mt-3 text-sm text-red-300">{erreur}</p> : null}
      {!envois ? <Loader2 className="mt-3 animate-spin" size={18} /> : envois.length ? (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="text-offwhite/55"><tr>{["Date", "Application", "Type", "Destinataire", "Fournisseur", "Statut", "Identifiant du message", "Erreur"].map((h) => <th key={h} className="py-2 pr-3 font-medium">{h}</th>)}</tr></thead>
            <tbody>
              {envois.map((e) => (
                <tr key={e.id} className="border-t border-white/5 align-top">
                  <td className="py-2 pr-3 whitespace-nowrap">{dateFr(e.date)}</td>
                  <td className="py-2 pr-3">{APPS[e.application] || e.application}</td>
                  <td className="py-2 pr-3"><code>{e.type}</code></td>
                  <td className="py-2 pr-3 break-all">{e.destinataire}</td>
                  <td className="py-2 pr-3">{e.fournisseur || "—"}</td>
                  <td className="py-2 pr-3">{e.statut === "envoye" ? <Pastille ton="ok">Envoyé</Pastille> : <Pastille ton="ko">Échec</Pastille>}</td>
                  <td className="py-2 pr-3 break-all font-mono text-[11px] text-offwhite/60">{e.message_id || "—"}</td>
                  <td className="py-2 pr-3 text-red-300">{e.erreur || ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : <p className="mt-3 text-xs text-offwhite/55">Aucun envoi enregistré pour ces filtres.</p>}
    </Carte>
  );
}
