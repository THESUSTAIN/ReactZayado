import React, { useCallback, useEffect, useRef, useState } from "react";
import { KeyRound, Server, Database, ShieldCheck, ShieldAlert, Loader2, Pencil, X, Copy, Trash2, CheckCircle2, CircleDashed, AlertTriangle, Info } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPut, errorMessage } from "@/lib/api";

// Admin › Paramètres › Configuration des SSO.
// Le serveur décide de tout : source des identifiants (USER_BD_SSO_KEYS, jamais modifiable ici), états, refus des
// méthodes désactivées. Cette page n'affiche JAMAIS un secret : seulement « renseigné / absent ». Les valeurs saisies
// partent au serveur (chiffrées là-bas avec FERNET_KEY) puis sont effacées du formulaire.

const Carte = ({ children, className = "", ...p }) => (
  <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`} {...p}>{children}</section>
);
const CHAMP = "w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-offwhite placeholder:text-offwhite/35 focus:border-[#DEC2A3]/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";
const BOUTON = "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const APPS = [["marketplace", "Marketplace"], ["app", "Zayado App"]];
const dateFr = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : null);

function Pastille({ ton = "neutre", children, titre, testid }) {
  const tons = {
    ok: "bg-emerald-500/15 text-emerald-300",
    alerte: "bg-amber-500/15 text-amber-200",
    neutre: "bg-white/10 text-offwhite/60",
  };
  return (
    <span title={titre} data-testid={testid} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-semibold ${tons[ton]}`}>
      {children}
    </span>
  );
}

/** Interrupteur accessible : bleu Zayado (ON) / gris (OFF). L'état affiché est toujours celui confirmé par le serveur. */
function Interrupteur({ actif, enCours, onChange, libelle, testid }) {
  return (
    <button type="button" role="switch" aria-checked={actif} aria-label={libelle} aria-busy={enCours} disabled={enCours}
            onClick={onChange} data-testid={testid}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DEC2A3] disabled:cursor-wait ${actif ? "border-[#6f8fd1]/60 bg-[#294174]" : "border-white/15 bg-white/15"}`}>
      <span className={`inline-flex h-5 w-5 transform items-center justify-center rounded-full bg-white shadow transition-transform ${actif ? "translate-x-5" : "translate-x-0.5"}`}>
        {enCours ? <Loader2 size={12} className="animate-spin text-[#294174]" /> : null}
      </span>
    </button>
  );
}

function Source({ config }) {
  const base = config.source === "base";
  const options = [
    { id: "env", icone: <Server size={16} />, titre: "Variables d'environnement (Railway / serveur)", texte: "Identifiants lus dans GOOGLE_CLIENT_ID, MICROSOFT_CLIENT_SECRET… Consultables ici en état seulement." },
    { id: "base", icone: <Database size={16} />, titre: "Base de données (Dashboard Admin)", texte: "Identifiants saisis ici, secrets chiffrés avec FERNET_KEY, pris en compte sans redéploiement." },
  ];
  return (
    <Carte data-testid="sso-source">
      <p className="flex items-center gap-2 text-sm font-semibold"><KeyRound size={16} />Source des identifiants OAuth</p>
      <p className="mt-1 text-xs text-offwhite/55">
        Choisie sur le serveur par <code className="rounded bg-white/10 px-1">{config.variable_source}</code> ({base ? "true" : "false ou absente"}) : elle ne se change jamais depuis cette page.
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="Source des identifiants">
        {options.map((o) => {
          const actif = config.source === o.id;
          return (
            <div key={o.id} role="radio" aria-checked={actif} aria-disabled="true" data-testid={`sso-source-${o.id}`}
                 className={`rounded-xl border p-4 ${actif ? "border-[#DEC2A3]/70 bg-[#DEC2A3]/[0.07]" : "border-white/10 opacity-60"}`}>
              <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                <span className="flex items-center gap-2">{o.icone}{o.titre}</span>
                {actif ? <Pastille ton="ok">Mode actif</Pastille> : null}
              </p>
              <p className="mt-1 text-xs text-offwhite/55">{o.texte}</p>
            </div>
          );
        })}
      </div>
      {base ? (
        <p data-testid="sso-chiffrement" className={`mt-4 flex items-start gap-2 rounded-lg p-3 text-xs ${config.chiffrement.operationnel ? "bg-emerald-500/10 text-emerald-300" : "bg-red-500/10 text-red-300"}`}>
          {config.chiffrement.operationnel ? <ShieldCheck size={15} className="shrink-0" /> : <ShieldAlert size={15} className="shrink-0" />}
          {config.chiffrement.operationnel
            ? "Chiffrement opérationnel (FERNET_KEY) : les secrets enregistrés sont chiffrés en base."
            : `Chiffrement non opérationnel : ${config.chiffrement.message} Aucun secret ne peut être enregistré ni lu depuis la base ; ajoutez une FERNET_KEY valide sur le serveur (elle n'est jamais générée automatiquement).`}
        </p>
      ) : null}
    </Carte>
  );
}

function Legende() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-offwhite/60" data-testid="sso-legende">
      <span><Pastille ton="ok">Configuré</Pastille> identifiants présents et lisibles</span>
      <span><Pastille ton="ok">Activé</Pastille> interrupteur sur ON pour l'application</span>
      <span><Pastille ton="ok">Opérationnel</Pastille> configuré, activé et proposé par l'écran de connexion</span>
    </p>
  );
}

function EtatApplication({ etat }) {
  if (etat.operationnel) return <Pastille ton="ok"><CheckCircle2 size={11} />Opérationnel</Pastille>;
  return (
    <Pastille ton={etat.active ? "alerte" : "neutre"} titre={etat.raisons.join(" ")}>
      {etat.active ? <AlertTriangle size={11} /> : <CircleDashed size={11} />}
      {etat.active ? "Non opérationnel" : "Désactivé"}
    </Pastille>
  );
}

function Copier({ texte }) {
  return (
    <button type="button" aria-label="Copier l'adresse" className="rounded p-1 text-offwhite/60 hover:bg-white/10 hover:text-offwhite"
            onClick={() => navigator.clipboard?.writeText(texte).then(() => toast.success("Adresse copiée."), () => toast.error("Copie impossible."))}>
      <Copy size={13} />
    </button>
  );
}

/** Valeurs de départ du formulaire : champs publics préremplis, secrets toujours vides. */
const valeursInitiales = (methode) => Object.fromEntries(methode.champs.filter((c) => !c.secret).map((c) => [c.id, c.valeur || ""]));

function Edition({ methode, config, onFermer, onMaj, allerEmails }) {
  const [valeurs, setValeurs] = useState(() => valeursInitiales(methode));
  const [envoi, setEnvoi] = useState(false);
  const premier = useRef(null);
  const base = config.source === "base";
  const saisie = methode.saisie_possible;

  useEffect(() => {
    premier.current?.focus();
    const echap = (e) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", echap);
    return () => window.removeEventListener("keydown", echap);
  }, [onFermer]);

  async function enregistrer(e) {
    e.preventDefault();
    // Secret : envoyé seulement s'il est saisi. Champ public : envoyé s'il a changé (vidé = retour à la valeur par défaut).
    const envoyees = Object.fromEntries(methode.champs
      .filter((c) => (c.secret ? (valeurs[c.id] || "").trim() : (valeurs[c.id] ?? "").trim() !== (c.valeur || "")))
      .map((c) => [c.id, (valeurs[c.id] || "").trim()]));
    if (!Object.keys(envoyees).length) { toast.message("Aucune modification à enregistrer."); return; }
    setEnvoi(true);
    try {
      const maj = await apiPut(`/admin/sso/${methode.id}/identifiants`, { valeurs: envoyees });
      onMaj(maj);
      const nouvelle = maj.methodes?.find((m) => m.id === methode.id);
      setValeurs(nouvelle ? valeursInitiales(nouvelle) : {});   // jamais de secret gardé dans le formulaire
      toast.success("Identifiants enregistrés (secrets chiffrés côté serveur).");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setEnvoi(false);
    }
  }

  async function effacer() {
    if (!window.confirm(`Effacer tous les identifiants enregistrés pour ${methode.libelle} ? La méthode ne sera plus opérationnelle.`)) return;
    setEnvoi(true);
    try {
      onMaj(await apiDelete(`/admin/sso/${methode.id}/identifiants`));
      toast.success("Identifiants effacés.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setEnvoi(false);
    }
  }

  const identifiantsChamps = methode.champs.filter((c) => c.groupe !== "retour");
  const retours = methode.champs.filter((c) => c.groupe === "retour");
  const champ = (c, i) => (
    <div key={c.id}>
      <label htmlFor={`sso-${methode.id}-${c.id}`} className="flex items-center justify-between gap-2 text-xs font-medium text-offwhite/80">
        <span>{c.libelle}{c.requis ? "" : " (facultatif)"}</span>
        <Pastille ton={c.configure ? "ok" : "neutre"}>{c.configure ? (c.secret ? "Secret enregistré" : "Renseigné") : "Absent"}</Pastille>
      </label>
      {saisie ? (
        <input id={`sso-${methode.id}-${c.id}`} ref={i === 0 ? premier : undefined} className={`${CHAMP} mt-1`}
               type={c.secret ? "password" : "text"} autoComplete={c.secret ? "new-password" : "off"} spellCheck={false}
               value={valeurs[c.id] ?? ""} onChange={(e) => setValeurs((v) => ({ ...v, [c.id]: e.target.value }))}
               placeholder={c.secret ? (c.configure ? "•••••••• enregistré — laisser vide pour conserver" : "Saisir le secret") : ""}
               data-testid={`sso-champ-${methode.id}-${c.id}`} />
      ) : (
        <p className="mt-1 break-all rounded-lg border border-white/5 bg-white/5 px-3 py-2 font-mono text-xs text-offwhite/70">
          {c.secret ? (c.configure ? "••••••••" : "—") : (c.valeur || "—")}
          {c.variable ? <span className="ml-2 font-sans text-offwhite/45">({c.variable})</span> : null}
        </p>
      )}
    </div>
  );
  const retour = (c) => {
    const effective = (saisie ? (valeurs[c.id] || "").trim() : c.valeur) || c.defaut || "";
    return (
      <div key={c.id} className="rounded-lg bg-white/5 p-3" data-testid={`sso-retour-${methode.id}-${c.id}`}>
        <label htmlFor={`sso-${methode.id}-${c.id}`} className="flex items-center justify-between gap-2 text-xs font-medium text-offwhite/80">
          <span><span className="mr-1 text-offwhite/50">{c.application === "app" ? "Zayado App" : "Marketplace"} ·</span>{c.libelle.replace("Adresse de retour — ", "")}</span>
          <Pastille ton={c.configure ? "ok" : "neutre"}>{c.configure ? "Personnalisée" : "Par défaut"}</Pastille>
        </label>
        {saisie ? (
          <input id={`sso-${methode.id}-${c.id}`} className={`${CHAMP} mt-1 font-mono text-xs`} type="url" inputMode="url" autoComplete="off" spellCheck={false}
                 value={valeurs[c.id] ?? ""} onChange={(e) => setValeurs((v) => ({ ...v, [c.id]: e.target.value }))}
                 placeholder={c.defaut ? `Par défaut : ${c.defaut}` : "https://…"} data-testid={`sso-champ-${methode.id}-${c.id}`} />
        ) : null}
        <div className="mt-1 flex items-center justify-between gap-2 text-xs">
          <code className="min-w-0 break-all text-offwhite/70">{effective || "— adresse publique inconnue : à saisir"}</code>
          {effective ? <Copier texte={effective} /> : null}
        </div>
        {c.variable ? <p className="mt-1 text-[11px] text-offwhite/45">Variable : {c.variable}{c.configure ? "" : " (absente : adresse calculée)"}</p> : null}
      </div>
    );
  };
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onMouseDown={(e) => { if (e.target === e.currentTarget) onFermer(); }}>
      <aside role="dialog" aria-modal="true" aria-labelledby="sso-edition-titre" data-testid={`sso-edition-${methode.id}`}
             className="h-full w-full max-w-lg overflow-y-auto border-l border-white/10 bg-navy-900 p-6 text-offwhite shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="sso-edition-titre" className="font-serif text-xl font-bold">{methode.libelle}</h2>
            <p className="mt-1 text-xs text-offwhite/55">{methode.maj_le ? `Modifié le ${dateFr(methode.maj_le)}${methode.maj_par ? ` par ${methode.maj_par}` : ""}` : "Jamais modifié depuis l'administration."}</p>
          </div>
          <button type="button" onClick={onFermer} aria-label="Fermer" className="rounded-lg p-1.5 hover:bg-white/10"><X size={18} /></button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          {APPS.map(([a, nom]) => {
            const e = methode.applications[a];
            return (
              <div key={a} className="rounded-xl border border-white/10 p-3 text-xs">
                <p className="font-semibold">{nom}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  <Pastille ton={methode.configure ? "ok" : "neutre"}>{methode.configure ? "Configuré" : "Non configuré"}</Pastille>
                  <Pastille ton={e.active ? "ok" : "neutre"}>{e.active ? "Activé" : "Désactivé"}</Pastille>
                  <EtatApplication etat={e} />
                </div>
                {e.raisons.length ? <ul className="mt-2 list-disc space-y-0.5 pl-4 text-offwhite/60">{e.raisons.map((r) => <li key={r}>{r}</li>)}</ul> : null}
              </div>
            );
          })}
        </div>

        {methode.id === "lien_magique" ? (
          <button type="button" data-testid="sso-vers-email"
                  onClick={() => { onFermer(); allerEmails?.(); }}
                  className={`${BOUTON} mt-5 w-full justify-center bg-[#DEC2A3] text-[#11223f]`}>
            Configurer les e-mails (fournisseur, templates, durée du lien)
          </button>
        ) : null}
        {!methode.identifiants_requis ? (
          <p className="mt-5 flex items-start gap-2 rounded-lg bg-white/5 p-3 text-sm text-offwhite/75">
            <Info size={16} className="mt-0.5 shrink-0" />
            Cette méthode n'utilise pas d'identifiants OAuth : elle s'active ou se désactive par application avec les interrupteurs.
            {methode.id === "lien_magique" ? " Elle utilise le fournisseur d'e-mails commun aux deux applications." : ""}
          </p>
        ) : (
          <form className="mt-5 space-y-4" onSubmit={enregistrer} data-testid={`sso-formulaire-${methode.id}`}>
            {methode.erreur ? <p className="rounded-lg bg-red-500/10 p-3 text-xs text-red-300">{methode.erreur}</p> : null}
            {!base ? (
              <p className="rounded-lg bg-white/5 p-3 text-xs text-offwhite/70">
                Mode variables d'environnement : les identifiants se modifient dans les variables Railway / serveur. Seuls leur présence et les champs non secrets sont affichés.
              </p>
            ) : !config.chiffrement.operationnel ? (
              <p className="rounded-lg bg-red-500/10 p-3 text-xs text-red-300">Saisie bloquée : {config.chiffrement.message}</p>
            ) : null}
            {identifiantsChamps.map(champ)}
            {retours.length ? (
              <div className="space-y-2 pt-2" data-testid={`sso-retours-${methode.id}`}>
                <p className="text-xs font-semibold text-offwhite/80">Adresses de retour à déclarer chez le fournisseur</p>
                <p className="text-[11px] text-offwhite/55">
                  {saisie ? "Modifiables : laissez vide pour l'adresse calculée. Le serveur utilise exactement l'adresse affichée, à l'autorisation comme à l'échange du code."
                          : "Modifiables dans les variables indiquées (mode variables d'environnement)."}
                </p>
                {retours.map(retour)}
              </div>
            ) : null}
            {saisie ? (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button type="submit" disabled={envoi} className={`${BOUTON} bg-[#DEC2A3] text-[#11223f]`} data-testid={`sso-enregistrer-${methode.id}`}>
                  {envoi ? <Loader2 size={15} className="animate-spin" /> : null}Enregistrer
                </button>
                {methode.configure || methode.champs.some((c) => c.configure) ? (
                  <button type="button" disabled={envoi} onClick={effacer} className={`${BOUTON} bg-white/10 text-offwhite`}><Trash2 size={15} />Effacer</button>
                ) : null}
              </div>
            ) : null}
          </form>
        )}

      </aside>
    </div>
  );
}

export default function AdminSso({ allerA }) {
  const [config, setConfig] = useState(null);
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState("");
  const [edition, setEdition] = useState(null);
  const fermer = useCallback(() => setEdition(null), []);

  const charger = useCallback(() => apiGet("/admin/sso/config").then((c) => { setConfig(c); setErreur(""); })
    .catch((e) => setErreur(errorMessage(e))), []);
  useEffect(() => { charger(); }, [charger]);
  const allerEmails = useCallback(() => allerA?.("emails"), [allerA]);

  async function basculer(m, application) {
    const actif = !m.applications[application].active;
    const nomApp = APPS.find(([a]) => a === application)[1];
    if (!actif && !window.confirm(`Désactiver « ${m.libelle} » pour ${nomApp} ? Le serveur refusera aussitôt toute connexion par cette méthode sur ${nomApp} (l'autre application n'est pas touchée).`)) return;
    setEnCours(`${m.id}:${application}`);
    try {
      setConfig(await apiPut(`/admin/sso/${m.id}/activation`, { application, actif }));
      toast.success(`${m.libelle} ${actif ? "activé" : "désactivé"} pour ${nomApp}.`);
    } catch (e) {
      toast.error(errorMessage(e));
      await charger();   // l'état affiché reste celui du serveur
    } finally {
      setEnCours("");
    }
  }

  if (erreur && !config) {
    return <Carte><p className="text-sm text-red-300">{erreur}</p><button type="button" onClick={charger} className={`${BOUTON} mt-3 bg-white/10`}>Réessayer</button></Carte>;
  }
  if (!config) return <Loader2 className="animate-spin" size={20} aria-label="Chargement" />;

  const enEdition = edition ? config.methodes.find((m) => m.id === edition) : null;
  return (
    <div className="space-y-5" data-testid="admin-sso">
      <Source config={config} />
      <Carte className="overflow-x-auto">
        <Legende />
        <table className="mt-4 w-full min-w-[640px] text-left text-sm" data-testid="sso-tableau">
          <thead className="text-xs text-offwhite/55">
            <tr>
              <th className="py-2 font-medium">Méthode de connexion</th>
              {APPS.map(([a, nom]) => <th key={a} className="py-2 font-medium">{nom}</th>)}
              <th className="py-2 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody>
            {config.methodes.map((m) => (
              <tr key={m.id} className="border-t border-white/5 align-top" data-testid={`sso-ligne-${m.id}`}>
                <td className="py-3 pr-3">
                  <p className="font-semibold">{m.libelle}</p>
                  <div className="mt-1">
                    {m.identifiants_requis
                      ? <Pastille ton={m.configure ? "ok" : "neutre"} titre={m.erreur || undefined}>{m.configure ? "Configuré" : "Non configuré"}</Pastille>
                      : <Pastille ton="ok">Sans identifiants</Pastille>}
                  </div>
                </td>
                {APPS.map(([a, nom]) => {
                  const e = m.applications[a];
                  return (
                    <td key={a} className="py-3 pr-3">
                      <div className="flex items-center gap-2">
                        <Interrupteur actif={e.active} enCours={enCours === `${m.id}:${a}`} onChange={() => basculer(m, a)}
                                      libelle={`${m.libelle} sur ${nom}`} testid={`sso-switch-${m.id}-${a}`} />
                        <span className="text-xs text-offwhite/60">{e.active ? "ON" : "OFF"}</span>
                      </div>
                      <div className="mt-1.5"><EtatApplication etat={e} /></div>
                    </td>
                  );
                })}
                <td className="py-3 text-right">
                  <button type="button" onClick={() => setEdition(m.id)} className={`${BOUTON} bg-white/10 text-offwhite`} data-testid={`sso-editer-${m.id}`}>
                    <Pencil size={14} />Éditer
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-4 text-xs text-offwhite/50">
          Zayado Admin et Zayado Entreprise utilisent l'écran de connexion de Zayado App. Une application garde toujours au moins une méthode opérationnelle.
        </p>
      </Carte>
      <Carte id="email-fournisseur" className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">Fournisseur d'e-mails et templates</p>
          <p className="mt-1 text-xs text-offwhite/55">Le lien magique utilise le fournisseur commun et le template propre à chaque application : Admin › Paramètres › Configuration des e-mails.</p>
        </div>
        <button type="button" onClick={allerEmails} className={`${BOUTON} bg-[#DEC2A3] text-[#11223f]`} data-testid="sso-ouvrir-emails">Ouvrir la configuration des e-mails</button>
      </Carte>
      {enEdition ? <Edition methode={enEdition} config={config} onFermer={fermer} onMaj={setConfig} allerEmails={allerEmails} /> : null}
    </div>
  );
}
