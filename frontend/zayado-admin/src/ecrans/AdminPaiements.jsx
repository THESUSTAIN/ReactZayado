import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, AlertTriangle, Loader2, KeyRound, Server, Database, ShieldCheck, ShieldAlert, PlugZap, Power, Copy, Trash2, Info, X } from "lucide-react";
import { SiStripe } from "@icons-pack/react-simple-icons";
import { toast } from "sonner";
import { fetchPaiementsConfig, enregistrerClesPaiement, effacerClesPaiement, testerPaiement, activerPaiement } from "@/lib/kairosApi";

// Admin › Paramètres › Configuration des paiements.
// Le serveur décide de tout : source des clés (USER_BD_PAIEMENT_KEYS), validité, activation.
// Cette page n'affiche JAMAIS une clé : seulement « renseignée / absente ». Les valeurs saisies
// partent au serveur (chiffrées là-bas avec FERNET_KEY) puis sont effacées du formulaire.

const Carte = ({ children, className = "", ...p }) => (
  <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`} {...p}>{children}</section>
);
const CHAMP = "w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-sm text-offwhite placeholder:text-offwhite/35 focus:border-[#DEC2A3]/60 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50";
const BOUTON = "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";

const dateFr = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : null);

function Logo({ id }) {
  if (id === "stripe") {
    return <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#635BFF] text-white"><SiStripe size={20} /></span>;
  }
  return <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-[13px] font-black tracking-tight text-black">mollie</span>;
}

function Pastille({ ok, children, testid }) {
  return (
    <span data-testid={testid} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${ok ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-offwhite/60"}`}>
      {children}
    </span>
  );
}

function SourceCles({ config }) {
  const base = config.source === "base";
  const options = [
    { id: "railway", icone: <Server size={16} />, titre: "Variables d'environnement Railway", texte: "Clés gérées dans les variables du service (MOLLIE_API_KEY, STRIPE_…)." },
    { id: "base", icone: <Database size={16} />, titre: "Base de données (Dashboard Admin)", texte: "Clés saisies ici, chiffrées avec FERNET_KEY, déchiffrées par le serveur au moment du paiement." },
  ];
  return (
    <Carte data-testid="paiements-source">
      <p className="flex items-center gap-2 text-sm font-semibold"><KeyRound size={16} />Source des clés API</p>
      <p className="mt-1 text-xs text-offwhite/55">
        Choisie sur le serveur par la variable <code className="rounded bg-white/10 px-1">{config.variable_source}</code> ({base ? "true" : "false ou absente"}) — elle ne se change pas depuis cette page.
      </p>
      <div className="mt-4 grid gap-3 md:grid-cols-2" role="radiogroup" aria-label="Source des clés API">
        {options.map((o) => {
          const actif = config.source === o.id;
          return (
            <div key={o.id} role="radio" aria-checked={actif} aria-disabled="true" data-testid={`paiements-source-${o.id}`}
                 className={`rounded-xl border p-4 ${actif ? "border-[#DEC2A3]/70 bg-[#DEC2A3]/[0.07]" : "border-white/10 opacity-60"}`}>
              <p className="flex items-center justify-between gap-2 text-sm font-semibold">
                <span className="flex items-center gap-2">{o.icone}{o.titre}</span>
                {actif ? <Pastille ok>Mode actif</Pastille> : null}
              </p>
              <p className="mt-1 text-xs text-offwhite/55">{o.texte}</p>
            </div>
          );
        })}
      </div>
      {base ? (
        <p data-testid="paiements-chiffrement" className={`mt-4 flex items-start gap-2 rounded-lg p-3 text-xs ${config.chiffrement.operationnel ? "bg-emerald-500/10 text-emerald-300" : "bg-red-500/10 text-red-300"}`}>
          {config.chiffrement.operationnel ? <ShieldCheck size={15} className="shrink-0" /> : <ShieldAlert size={15} className="shrink-0" />}
          {config.chiffrement.operationnel
            ? "Chiffrement opérationnel (FERNET_KEY) : les clés enregistrées sont chiffrées en base."
            : `Chiffrement non opérationnel : ${config.chiffrement.message} Aucune clé ne peut être enregistrée ni utilisée depuis la base.`}
        </p>
      ) : null}
    </Carte>
  );
}

function ChampsCles({ p, source, valeurs, setValeurs, mode, setMode }) {
  if (source === "railway") {
    return (
      <ul className="space-y-1.5 text-xs" data-testid={`paiements-${p.id}-variables`}>
        {p.champs.map((c) => (
          <li key={c.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/5 bg-white/5 px-3 py-2">
            <span className="min-w-0"><span className="block font-medium">{c.libelle}{c.requis ? "" : " (facultatif)"}</span>
              <code className="text-[11px] text-offwhite/45">{c.variable}</code></span>
            {c.configure ? <Pastille ok><CheckCircle2 size={12} />définie</Pastille> : <Pastille>absente</Pastille>}
          </li>
        ))}
      </ul>
    );
  }
  const desactive = !p.saisie_possible;
  return (
    <div className="space-y-3" data-testid={`paiements-${p.id}-formulaire`}>
      {p.champs.map((c) => (
        <label key={c.id} className="block">
          <span className="mb-1 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wide text-offwhite/45">
            <span>{c.libelle}{c.requis ? "" : " (facultatif)"}</span>
            {c.configure ? <span className="normal-case tracking-normal text-emerald-300">enregistrée</span> : null}
          </span>
          <input type="password" autoComplete="new-password" spellCheck={false} disabled={desactive}
                 value={valeurs[c.id] || ""} onChange={(e) => setValeurs((v) => ({ ...v, [c.id]: e.target.value }))}
                 placeholder={c.configure ? "•••••••• (laisser vide pour conserver)" : "Non renseignée"}
                 className={CHAMP} data-testid={`paiements-${p.id}-champ-${c.id}`} />
        </label>
      ))}
      <div>
        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-offwhite/45">Mode</span>
        <div className="flex gap-2" role="radiogroup" aria-label={`Mode ${p.libelle}`}>
          {[["test", "Mode Test"], ["production", "Mode Production"]].map(([id, lib]) => (
            <button key={id} type="button" role="radio" aria-checked={mode === id} disabled={desactive} onClick={() => setMode(id)}
                    data-testid={`paiements-${p.id}-mode-${id}`}
                    className={`${BOUTON} border ${mode === id ? "border-[#DEC2A3]/70 bg-[#DEC2A3]/10" : "border-white/10"}`}>{lib}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

function CartePrestataire({ p, config, occupe, agir, demanderActivation }) {
  const [valeurs, setValeurs] = useState({});
  const [mode, setMode] = useState(p.mode || "test");
  useEffect(() => { setMode(p.mode || "test"); }, [p.mode]);
  const base = config.source === "base";
  const saisies = Object.values(valeurs).some((v) => v && v.trim());
  const statut = p.erreur ? { ok: false, texte: "Erreur" } : p.complet ? { ok: true, texte: "Configuré" } : p.configure ? { ok: false, texte: "Incomplet" } : { ok: false, texte: "Non configuré" };
  const t = p.dernier_test;

  const enregistrer = () => agir(`cles-${p.id}`, async () => {
    const r = await enregistrerClesPaiement(p.id, valeurs, mode);
    setValeurs({});   // jamais conservées côté navigateur
    toast.success(`Clés ${p.libelle} enregistrées et chiffrées.`);
    return r;
  });
  const effacer = () => {
    if (!window.confirm(`Effacer les clés ${p.libelle} enregistrées en base ?`)) return;
    agir(`effacer-${p.id}`, async () => { const r = await effacerClesPaiement(p.id); toast.success("Clés effacées."); return r; });
  };
  const tester = () => agir(`test-${p.id}`, async () => {
    const r = await testerPaiement(p.id);
    if (r.resultat.ok) toast.success(r.resultat.message); else toast.error(r.resultat.message);
    return r.config;
  });

  return (
    <Carte className={p.actif ? "border-[#DEC2A3]/60 ring-1 ring-[#DEC2A3]/30" : ""} data-testid={`paiements-carte-${p.id}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <Logo id={p.id} />
          <div>
            <p className="text-lg font-semibold">{p.libelle}</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {p.actif ? <Pastille ok testid={`paiements-${p.id}-actif`}><Power size={11} />Actif</Pastille> : <Pastille testid={`paiements-${p.id}-inactif`}>Inactif</Pastille>}
              <Pastille ok={statut.ok}>{statut.texte}</Pastille>
              {p.mode ? <Pastille ok={p.mode === "production"}>{p.mode === "production" ? "Production" : "Test"}</Pastille> : null}
            </div>
          </div>
        </div>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
        <div><dt className="text-offwhite/45">Dernière modification</dt>
          <dd>{p.maj_le ? `${dateFr(p.maj_le)}${p.maj_par ? ` · ${p.maj_par}` : ""}` : base ? "—" : "Variables Railway"}</dd></div>
        <div><dt className="text-offwhite/45">Dernier test de connexion</dt>
          <dd data-testid={`paiements-${p.id}-test`}>
            {t ? <span className={t.ok && t.a_jour ? "text-emerald-300" : "text-amber-300"}>
              {t.ok ? (t.a_jour ? "Réussi" : "Réussi, clés modifiées depuis") : "Échec"} · {dateFr(t.le)}</span> : "Jamais testé"}
          </dd></div>
      </dl>
      {t && !t.ok ? <p className="mt-2 text-xs text-red-300">{t.message}</p> : null}
      {p.erreur ? <p className="mt-2 flex items-start gap-2 text-xs text-red-300"><AlertTriangle size={14} className="shrink-0" />{p.erreur}</p> : null}

      <div className="mt-4">
        <ChampsCles p={p} source={config.source} valeurs={valeurs} setValeurs={setValeurs} mode={mode} setMode={setMode} />
      </div>

      <div className="mt-4 rounded-lg border border-white/10 bg-white/[0.04] p-3 text-xs">
        <p className="text-offwhite/45">Adresse du webhook {p.id === "stripe" ? "(à déclarer dans Stripe › Développeurs › Webhooks)" : "(transmise automatiquement à Mollie)"}</p>
        <p className="mt-1 flex items-center gap-2"><code className="min-w-0 truncate">{p.webhook_url}</code>
          <button type="button" className="shrink-0 text-offwhite/60 hover:text-offwhite" aria-label="Copier l'adresse du webhook"
                  onClick={() => navigator.clipboard?.writeText(p.webhook_url).then(() => toast.success("Adresse copiée."))}><Copy size={13} /></button></p>
        {p.id === "stripe" ? <p className="mt-1 text-offwhite/45">Événements : checkout.session.*, payment_intent.succeeded / payment_failed, invoice.paid / payment_failed.</p> : null}
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {base ? (
          <button type="button" onClick={enregistrer} disabled={!p.saisie_possible || (!saisies && (mode === p.mode || !p.configure)) || occupe === `cles-${p.id}`}
                  className={`${BOUTON} bg-[#DEC2A3] text-black hover:bg-[#e8d3bb]`} data-testid={`paiements-${p.id}-enregistrer`}>
            {occupe === `cles-${p.id}` ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}Enregistrer
          </button>
        ) : null}
        <button type="button" onClick={tester} disabled={!!occupe} className={`${BOUTON} border border-white/15 hover:border-white/40`} data-testid={`paiements-${p.id}-tester`}>
          {occupe === `test-${p.id}` ? <Loader2 size={15} className="animate-spin" /> : <PlugZap size={15} />}Tester la connexion
        </button>
        {!p.actif ? (
          <button type="button" onClick={() => demanderActivation(p)} disabled={!p.activable || !!occupe}
                  className={`${BOUTON} border border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/10`} data-testid={`paiements-${p.id}-activer`}>
            <Power size={15} />Activer
          </button>
        ) : null}
        {base && !p.actif && p.configure ? (
          <button type="button" onClick={effacer} disabled={!!occupe} className={`${BOUTON} text-red-300 hover:bg-red-500/10`} data-testid={`paiements-${p.id}-effacer`}>
            <Trash2 size={15} />Effacer les clés
          </button>
        ) : null}
      </div>
      {!p.actif && !p.activable && p.raisons?.length ? (
        <ul className="mt-3 space-y-1 text-xs text-amber-300" data-testid={`paiements-${p.id}-raisons`}>
          {p.raisons.map((r) => <li key={r} className="flex items-start gap-1.5"><Info size={12} className="mt-0.5 shrink-0" />{r}</li>)}
        </ul>
      ) : null}
      {p.actif ? <p className="mt-3 text-xs text-offwhite/50">Pour désactiver {p.libelle}, activez l'autre fournisseur : un seul est actif à la fois.</p> : null}
    </Carte>
  );
}

function Confirmation({ cible, actuel, onAnnuler, onConfirmer, occupe }) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-labelledby="paiements-confirmation-titre" data-testid="paiements-confirmation">
      <div className="w-full max-w-md rounded-2xl border border-white/15 bg-navy-900 p-6 text-offwhite shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <p id="paiements-confirmation-titre" className="text-lg font-semibold">Passer de {actuel.libelle} à {cible.libelle} ?</p>
          <button type="button" onClick={onAnnuler} aria-label="Fermer" className="text-offwhite/50 hover:text-offwhite"><X size={18} /></button>
        </div>
        <ul className="mt-3 space-y-2 text-sm text-offwhite/75">
          <li>Tous les <strong>nouveaux</strong> paiements passeront par {cible.libelle} dès la confirmation (abonnements, produits et services, tunnel Zayado, rendez-vous).</li>
          <li>Les paiements en attente et les prélèvements en cours restent chez {actuel.libelle} jusqu'à leur terme.</li>
          <li>Les tunnels des créateurs gardent le compte qu'ils ont connecté.</li>
          {cible.mode === "test" ? <li className="text-amber-300">Attention : {cible.libelle} est en mode Test — aucun vrai paiement ne sera encaissé.</li> : null}
        </ul>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onAnnuler} className={`${BOUTON} border border-white/15`}>Annuler</button>
          <button type="button" onClick={onConfirmer} disabled={occupe} className={`${BOUTON} bg-[#DEC2A3] text-black`} data-testid="paiements-confirmer">
            {occupe ? <Loader2 size={15} className="animate-spin" /> : <Power size={15} />}Activer {cible.libelle}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminPaiements() {
  const [config, setConfig] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [occupe, setOccupe] = useState(null);
  const [cible, setCible] = useState(null);

  const charger = useCallback(() => {
    fetchPaiementsConfig().then((c) => { setConfig(c); setErreur(null); }).catch((e) => setErreur(e?.message || "Accès refusé ou erreur serveur."));
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const agir = async (cle, action) => {
    setOccupe(cle);
    try {
      const c = await action();
      if (c?.prestataires) setConfig(c); else charger();
    } catch (e) {
      toast.error(e?.message || "Action refusée.");
      charger();
    } finally {
      setOccupe(null);
    }
  };

  const confirmer = () => agir("activer", async () => {
    const c = await activerPaiement(cible.id, config.selection.version);
    toast.success(`${cible.libelle} est maintenant le fournisseur de paiement actif.`);
    setCible(null);
    return c;
  });

  if (erreur) return <Carte><p className="flex items-center gap-2 text-sm text-red-300"><AlertTriangle size={16} />{erreur}</p></Carte>;
  if (!config) return <p className="flex items-center gap-2 text-sm opacity-70"><Loader2 size={16} className="animate-spin" />Chargement…</p>;

  const actif = config.prestataires.find((p) => p.actif);
  return (
    <div className="space-y-5" data-testid="admin-paiements">
      <Carte className="border-[#DEC2A3]/40" data-testid="paiements-fournisseur-actif">
        <p className="text-xs uppercase tracking-wide text-offwhite/45">Fournisseur de paiement actif</p>
        <p className="mt-1 flex items-center gap-3 text-xl font-semibold">
          <Logo id={actif.id} />{actif.libelle}
          {!actif.complet ? <Pastille>configuration incomplète</Pastille> : null}
        </p>
        <p className="mt-2 text-xs text-offwhite/55">
          Tous les nouveaux paiements passent par {actif.libelle}.
          {config.selection.maj_le ? ` Choisi le ${dateFr(config.selection.maj_le)}${config.selection.maj_par ? ` par ${config.selection.maj_par}` : ""}.` : " Fournisseur par défaut."}
        </p>
        {!actif.complet ? <p className="mt-2 flex items-start gap-2 text-xs text-red-300"><AlertTriangle size={14} className="shrink-0" />Les clés de {actif.libelle} manquent dans la source active : les paiements sont refusés tant qu'elles ne sont pas renseignées.</p> : null}
      </Carte>

      <SourceCles config={config} />

      <div className="grid gap-5 xl:grid-cols-2">
        {config.prestataires.map((p) => (
          <CartePrestataire key={p.id} p={p} config={config} occupe={occupe} agir={agir} demanderActivation={setCible} />
        ))}
      </div>

      {cible ? <Confirmation cible={cible} actuel={actif} occupe={occupe === "activer"} onAnnuler={() => setCible(null)} onConfirmer={confirmer} /> : null}
    </div>
  );
}
