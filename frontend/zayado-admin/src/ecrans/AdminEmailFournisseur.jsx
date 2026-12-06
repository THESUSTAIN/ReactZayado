import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Mail, Server, Database, ShieldCheck, ShieldAlert, Loader2, Send, Trash2, CheckCircle2, AlertTriangle, Save, PlugZap } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, apiPut, errorMessage } from "@/lib/api";

// Admin › Paramètres › E-mails › Fournisseur (global).
// UNE configuration globale du serveur, utilisée par Zayado App ET la Marketplace (liens magiques, vérification
// d'adresse, invitations…). Les interrupteurs « Lien magique » restent par application (Configuration des SSO) ;
// paramètres d'expédition et templates sont propres à chaque application (onglets Marketplace / Zayado App).
// Aucun secret n'est jamais affiché : seulement « renseigné / absent ». Source : USER_BD_EMAIL_KEYS (serveur, false par défaut).

const CHAMP = "w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-offwhite placeholder:text-offwhite/35 focus:border-[#DEC2A3]/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";
const BOUTON = "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const AUTO = "automatique";
const dateFr = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : null);

const Pastille = ({ ok, children }) => (
  <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${ok ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-offwhite/60"}`}>{children}</span>
);

const initiales = (mode) => Object.fromEntries((mode?.champs || []).filter((c) => !c.secret).map((c) => [c.id, c.valeur || ""]));

export default function AdminEmailFournisseur({ onChange }) {
  const [config, setConfig] = useState(null);
  const [erreur, setErreur] = useState("");
  const [fournisseur, setFournisseur] = useState(AUTO);
  const [mode, setMode] = useState("");
  const [valeurs, setValeurs] = useState({});
  const [envoi, setEnvoi] = useState("");
  const [destTest, setDestTest] = useState("");

  const appliquer = useCallback((c, garderChoix = false) => {
    setConfig(c);
    setErreur("");
    if (!garderChoix) {
      setFournisseur(c.selection.fournisseur);
      setMode(c.selection.mode || "");
    }
    onChange?.(c);
  }, [onChange]);

  const charger = useCallback(() => apiGet("/admin/email/config").then((c) => appliquer(c)).catch((e) => setErreur(errorMessage(e))), [appliquer]);
  useEffect(() => { charger(); }, [charger]);

  const f = useMemo(() => config?.fournisseurs.find((x) => x.id === fournisseur) || null, [config, fournisseur]);
  const modesDispo = f ? Object.keys(f.modes) : [];
  const modeActuel = f ? (f.modes[mode] ? mode : modesDispo[0]) : "";
  const m = f ? f.modes[modeActuel] : null;
  // Champs publics préremplis à chaque changement de fournisseur / mode ; secrets toujours vides.
  useEffect(() => { setValeurs(initiales(m)); }, [m]);

  if (erreur && !config) return <p className="text-sm text-red-300">{erreur}</p>;
  if (!config) return <Loader2 className="animate-spin" size={18} aria-label="Chargement" />;

  const base = config.source === "base";
  const saisie = config.saisie_possible;
  const actif = config.selection.fournisseur === fournisseur && (fournisseur === AUTO || config.selection.mode === modeActuel);
  const libelleActuel = config.selection.fournisseur === AUTO ? "Automatique (Brevo, puis relais e-mail)"
    : `${config.fournisseurs.find((x) => x.id === config.selection.fournisseur)?.libelle} (${config.selection.mode === "api" ? "API" : "SMTP"})`;

  async function action(nom, appel, succes) {
    setEnvoi(nom);
    try {
      const r = await appel();
      if (r?.fournisseurs) appliquer(r, nom !== "utiliser");
      toast.success(typeof succes === "function" ? succes(r) : succes);
      return r;
    } catch (e) {
      toast.error(e instanceof Error && !e.response ? e.message : errorMessage(e));
      return null;
    } finally {
      setEnvoi("");
    }
  }

  async function enregistrer(e) {
    e.preventDefault();
    const envoyees = Object.fromEntries((m?.champs || [])
      .filter((c) => (c.secret ? (valeurs[c.id] || "").trim() : (valeurs[c.id] ?? "").trim() !== (c.valeur || "")))
      .map((c) => [c.id, (valeurs[c.id] || "").trim()]));
    if (!Object.keys(envoyees).length) { toast.message("Aucune modification à enregistrer."); return; }
    await action("enregistrer", () => apiPut(`/admin/email/${fournisseur}/identifiants`, { valeurs: envoyees }),
      "Identifiants enregistrés (secrets chiffrés côté serveur).");
  }

  const utiliser = () => action("utiliser", () => apiPut("/admin/email/selection", { fournisseur, mode: fournisseur === AUTO ? "" : modeActuel }),
    "Fournisseur d'e-mails appliqué à Zayado App et à la Marketplace.");
  const verifier = () => action("verifier", () => apiPost("/admin/email/verifier", { fournisseur, mode: modeActuel }).then((r) => {
    appliquer(r.config, true);
    if (!r.ok) throw new Error(r.message);
    return r;
  }), (r) => r.message);
  const tester = () => action("tester", () => apiPost("/admin/email/tester", { destinataire: destTest.trim() }), (r) => `E-mail d'essai envoyé à ${r.destinataire}.`);
  const effacer = () => window.confirm(`Effacer les identifiants enregistrés pour ${f.libelle} ?`)
    && action("effacer", () => apiDelete(`/admin/email/${fournisseur}/identifiants`), "Identifiants effacés.");

  return (
    <div data-testid="email-fournisseur">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold"><Mail size={16} />Configuration des fournisseurs d'e-mails</p>
          <p className="mt-1 text-xs text-offwhite/55">Sélectionner et configurer le service utilisé par les applications. Un seul service pour Zayado App et la Marketplace : les identifiants ne se saisissent qu'une fois.</p>
        </div>
        <div className="text-right text-xs">
          <p className="text-offwhite/55">Service actif</p>
          <p className="font-semibold" data-testid="email-actif">{libelleActuel}</p>
          <div className="mt-1">{config.operationnel
            ? <Pastille ok><CheckCircle2 size={11} />Opérationnel</Pastille>
            : <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-semibold text-amber-200"><AlertTriangle size={11} />Non opérationnel</span>}</div>
        </div>
      </div>
      {config.raisons.length ? <ul className="mt-3 list-disc space-y-0.5 rounded-lg bg-amber-500/10 p-3 pl-7 text-xs text-amber-200">{config.raisons.map((r) => <li key={r}>{r}</li>)}</ul> : null}

      <p className="mt-4 flex items-start gap-2 rounded-lg bg-white/5 p-3 text-xs text-offwhite/70" data-testid="email-source">
        {base ? <Database size={15} className="shrink-0" /> : <Server size={15} className="shrink-0" />}
        <span>
          Identifiants : {base ? "base de données (saisis ici, secrets chiffrés avec FERNET_KEY)" : "variables d'environnement Railway / serveur (consultables ici en état seulement)"}.
          Choisi sur le serveur par <code className="rounded bg-white/10 px-1">{config.variable_source}</code> ({base ? "true" : "false ou absente"}), jamais depuis cette page.
          Le choix du fournisseur, lui, se fait ici dans les deux cas.
        </span>
      </p>
      {base ? (
        <p className={`mt-2 flex items-start gap-2 rounded-lg p-3 text-xs ${config.chiffrement.operationnel ? "bg-emerald-500/10 text-emerald-300" : "bg-red-500/10 text-red-300"}`}>
          {config.chiffrement.operationnel ? <ShieldCheck size={15} className="shrink-0" /> : <ShieldAlert size={15} className="shrink-0" />}
          {config.chiffrement.operationnel ? "Chiffrement opérationnel (FERNET_KEY)." : `Saisie bloquée : ${config.chiffrement.message} FERNET_KEY n'est jamais générée automatiquement.`}
        </p>
      ) : null}

      <form className="mt-5 space-y-4" onSubmit={enregistrer}>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block text-xs font-medium text-offwhite/80">
            Fournisseur
            <select className={`${CHAMP} mt-1`} value={fournisseur} onChange={(e) => { setFournisseur(e.target.value); setMode(""); }} data-testid="email-select-fournisseur">
              <option value={AUTO} disabled={!config.automatique_possible}>Automatique (comportement actuel : Brevo, puis relais)</option>
              {config.fournisseurs.map((x) => <option key={x.id} value={x.id}>{x.libelle}</option>)}
            </select>
          </label>
          {f ? (
            <fieldset>
              <legend className="text-xs font-medium text-offwhite/80">Méthode de connexion</legend>
              <div className="mt-2 flex gap-4" role="radiogroup">
                {["smtp", "api"].map((x) => (
                  <label key={x} className={`flex items-center gap-2 text-sm ${f.modes[x] ? "" : "opacity-40"}`}>
                    <input type="radio" name="email-mode" value={x} checked={modeActuel === x} disabled={!f.modes[x]}
                           onChange={() => setMode(x)} data-testid={`email-mode-${x}`} />
                    {x === "api" ? "API" : "SMTP"}{f.modes[x] ? "" : " (non proposé)"}
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
        </div>

        {f && m ? (
          <div className="space-y-3 rounded-xl border border-white/10 p-4" data-testid={`email-champs-${fournisseur}-${modeActuel}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold">{modeActuel === "api" ? "Configuration API" : "Paramètres SMTP"} — {f.libelle}</p>
              <Pastille ok={m.configure}>{m.configure ? "Configuré" : "Non configuré"}</Pastille>
            </div>
            {m.verification ? (
              <p className={`flex items-start gap-2 rounded-lg p-2 text-xs ${m.verification.ok ? "bg-emerald-500/10 text-emerald-300" : "bg-red-500/10 text-red-300"}`} data-testid="email-statut-connexion">
                {m.verification.ok ? <CheckCircle2 size={14} className="shrink-0" /> : <AlertTriangle size={14} className="shrink-0" />}
                <span>Statut de connexion : {m.verification.message} <span className="opacity-70">({dateFr(m.verification.le)})</span></span>
              </p>
            ) : (m.configure ? <p className="text-[11px] text-offwhite/50">Connexion pas encore vérifiée : utilisez « Vérifier la connexion ».</p> : null)}
            {m.serveur ? <p className="text-[11px] text-offwhite/55">Serveur SMTP du fournisseur : <code>{m.serveur}</code> (fixé, rien à saisir)</p> : null}
            {f.erreur ? <p className="rounded-lg bg-red-500/10 p-2 text-xs text-red-300">{f.erreur}</p> : null}
            {m.champs.map((c) => (
              <div key={c.id}>
                <label htmlFor={`email-${c.id}`} className="flex items-center justify-between gap-2 text-xs font-medium text-offwhite/80">
                  <span>{c.libelle}{c.requis ? "" : " (facultatif)"}</span>
                  <Pastille ok={c.configure}>{c.configure ? (c.secret ? "Secret enregistré" : "Renseigné") : "Absent"}</Pastille>
                </label>
                {saisie ? (
                  <input id={`email-${c.id}`} className={`${CHAMP} mt-1`} type={c.secret ? "password" : "text"} spellCheck={false}
                         autoComplete={c.secret ? "new-password" : "off"} value={valeurs[c.id] ?? ""}
                         onChange={(e) => setValeurs((v) => ({ ...v, [c.id]: e.target.value }))}
                         placeholder={c.secret ? (c.configure ? "•••••••• enregistré — laisser vide pour conserver" : "Saisir le secret") : ""}
                         data-testid={`email-champ-${c.id}`} />
                ) : (
                  <p className="mt-1 break-all rounded-lg border border-white/5 bg-white/5 px-3 py-2 font-mono text-xs text-offwhite/70">
                    {c.secret ? (c.configure ? "••••••••" : "—") : (c.valeur || "—")}
                    {c.variable ? <span className="ml-2 font-sans text-offwhite/45">({c.variable})</span> : null}
                  </p>
                )}
              </div>
            ))}
            {f.maj_le ? <p className="text-[11px] text-offwhite/45">Modifié le {dateFr(f.maj_le)}{f.maj_par ? ` par ${f.maj_par}` : ""}</p> : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          {saisie && f ? (
            <button type="submit" disabled={!!envoi} className={`${BOUTON} bg-white/10 text-offwhite`} data-testid="email-enregistrer">
              {envoi === "enregistrer" ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}Enregistrer les identifiants
            </button>
          ) : null}
          <button type="button" onClick={utiliser} disabled={!!envoi || actif || (f && !m?.configure)}
                  className={`${BOUTON} bg-[#DEC2A3] text-[#11223f]`} data-testid="email-utiliser"
                  title={f && !m?.configure ? "Renseignez d'abord les identifiants de ce fournisseur." : undefined}>
            {envoi === "utiliser" ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
            {actif ? "Fournisseur utilisé" : "Utiliser ce fournisseur"}
          </button>
          {f ? (
            <button type="button" onClick={verifier} disabled={!!envoi || !m?.configure} className={`${BOUTON} bg-white/10 text-offwhite`} data-testid="email-verifier"
                    title="Teste la connexion et les identifiants, sans envoyer d'e-mail.">
              {envoi === "verifier" ? <Loader2 size={15} className="animate-spin" /> : <PlugZap size={15} />}Vérifier la connexion
            </button>
          ) : null}
          <input type="email" className={`${CHAMP.replace("w-full", "w-64")}`} value={destTest} onChange={(e) => setDestTest(e.target.value)}
                 placeholder="Destinataire de test (facultatif)" aria-label="Destinataire de test (facultatif)" data-testid="email-destinataire-test" />
          <button type="button" onClick={tester} disabled={!!envoi || !config.operationnel} className={`${BOUTON} bg-white/10 text-offwhite`} data-testid="email-tester">
            {envoi === "tester" ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}Envoyer un e-mail d'essai
          </button>
          {saisie && f && !(config.selection.fournisseur === fournisseur) && Object.values(f.modes).some((x) => x.champs.some((c) => c.configure)) ? (
            <button type="button" onClick={effacer} disabled={!!envoi} className={`${BOUTON} bg-white/10 text-offwhite`}><Trash2 size={15} />Effacer</button>
          ) : null}
        </div>
        <p className="text-[11px] text-offwhite/50">
          L'e-mail d'essai part avec le service actif vers le destinataire de test indiqué, ou à défaut vers votre adresse d'administrateur. Les liens magiques s'activent séparément pour la Marketplace et pour Zayado App (Configuration des SSO) ; chaque application a ses propres paramètres d'expédition et templates.
          {config.selection.maj_le ? ` Service choisi le ${dateFr(config.selection.maj_le)}${config.selection.maj_par ? ` par ${config.selection.maj_par}` : ""}.` : ""}
        </p>
      </form>
    </div>
  );
}
