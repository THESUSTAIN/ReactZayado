import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ShieldOff, Store, ExternalLink, Loader2, History, ShoppingBag, Users, Search } from "lucide-react";
import { toast } from "sonner";
import { ouvrirEspace } from "@zayado/noyau-session";
import { apiGet, apiPost, apiPut, errorMessage } from "@/lib/api";

// Admin › Espaces › Marketplace.
// Le rôle ADMIN Marketplace n'est jamais automatique : un administrateur central l'accorde explicitement
// (à lui-même ou à un autre administrateur central). Le serveur vérifie tout et journalise chaque décision.

const Carte = ({ children, className = "", ...p }) => (
  <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`} {...p}>{children}</section>
);
const BOUTON = "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const dateFr = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—");
const STATUTS = { demande: "Demandes", actif: "Actifs", suspendu: "Suspendus", refuse: "Refusés" };
const ACTIONS = {
  demande: [["valider", "Valider"], ["refuser", "Refuser"]],
  refuse: [["valider", "Valider"]],
  actif: [["suspendre", "Suspendre"]],
  suspendu: [["reactiver", "Réactiver"]],
};

function Administrateurs({ onChange }) {
  const [items, setItems] = useState(null);
  const [envoi, setEnvoi] = useState("");
  const charger = useCallback(() => apiGet("/admin/marketplace/administrateurs").then((d) => setItems(d.items)).catch((e) => toast.error(errorMessage(e))), []);
  useEffect(() => { charger(); }, [charger]);

  async function basculer(a) {
    setEnvoi(a.user_id);
    try {
      await apiPut(`/admin/marketplace/administrateurs/${a.user_id}`, { admin: !a.admin_marketplace });
      toast.success(a.admin_marketplace ? "Rôle administrateur Marketplace retiré." : "Rôle administrateur Marketplace accordé.");
      await charger();
      onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setEnvoi("");
    }
  }

  return (
    <Carte data-testid="admin-mp-administrateurs">
      <p className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} />Administrateurs de la Marketplace</p>
      <p className="mt-1 text-xs text-offwhite/55">
        Seuls les administrateurs Zayado peuvent recevoir ce rôle. Il n'est jamais attribué automatiquement et ne change aucun droit dans l'App.
      </p>
      {!items ? <Loader2 className="mt-4 animate-spin" size={18} /> : (
        <ul className="mt-4 divide-y divide-white/5">
          {items.map((a) => (
            <li key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{a.email}{a.moi ? <span className="ml-2 text-xs text-offwhite/50">(vous)</span> : null}</span>
              <span className="flex items-center gap-3">
                <span className={`text-xs ${a.admin_marketplace ? "text-emerald-300" : "text-offwhite/50"}`}>
                  {a.admin_marketplace ? `Administrateur Marketplace depuis le ${dateFr(a.accorde_le)}` : "Pas d'accès Marketplace"}
                </span>
                <button type="button" disabled={envoi === a.user_id} onClick={() => basculer(a)} data-testid={`admin-mp-basculer-${a.email}`}
                        className={`${BOUTON} ${a.admin_marketplace ? "bg-white/10 text-offwhite" : "bg-[#DEC2A3] text-[#11223f]"}`}>
                  {a.admin_marketplace ? <><ShieldOff size={14} />Retirer</> : <><ShieldCheck size={14} />Accorder</>}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Carte>
  );
}

function Vendeurs() {
  const [statut, setStatut] = useState("demande");
  const [items, setItems] = useState(null);
  const [envoi, setEnvoi] = useState("");
  const charger = useCallback(() => {
    setItems(null);
    return apiGet(`/admin/marketplace/vendeurs?statut=${statut}`).then((d) => setItems(d.items)).catch((e) => { setItems([]); toast.error(errorMessage(e)); });
  }, [statut]);
  useEffect(() => { charger(); }, [charger]);

  async function decider(v, decision) {
    let motif = "";
    if (decision === "refuser" || decision === "suspendre") {
      motif = window.prompt("Motif (communiqué au vendeur) :") || "";
      if (!motif.trim()) return;
    }
    setEnvoi(v.user_id);
    try {
      await apiPost(`/admin/marketplace/vendeurs/${v.user_id}/decision`, { decision, motif });
      toast.success("Décision enregistrée.");
      await charger();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setEnvoi("");
    }
  }

  return (
    <Carte data-testid="admin-mp-vendeurs">
      <p className="flex items-center gap-2 text-sm font-semibold"><Store size={16} />Vendeurs de la Marketplace</p>
      <div className="mt-3 flex flex-wrap gap-2" role="tablist">
        {Object.entries(STATUTS).map(([k, v]) => (
          <button key={k} type="button" role="tab" aria-selected={statut === k} onClick={() => setStatut(k)}
                  className={`${BOUTON} ${statut === k ? "bg-[#DEC2A3] text-[#11223f]" : "bg-white/5 text-offwhite/70"}`}>{v}</button>
        ))}
      </div>
      {!items ? <Loader2 className="mt-4 animate-spin" size={18} /> : items.length === 0 ? (
        <p className="mt-4 text-sm text-offwhite/55">Aucun vendeur dans cette liste.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {items.map((v) => (
            <li key={v.user_id} className="rounded-xl border border-white/10 p-4 text-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">{v.boutique.nom_boutique || "(boutique sans nom)"}</p>
                  <p className="text-xs text-offwhite/55">{v.email} · demande du {dateFr(v.demande_le)}</p>
                </div>
                <span className="flex gap-2">
                  {(ACTIONS[v.statut] || []).map(([d, libelle]) => (
                    <button key={d} type="button" disabled={envoi === v.user_id} onClick={() => decider(v, d)}
                            className={`${BOUTON} ${d === "valider" || d === "reactiver" ? "bg-emerald-500/20 text-emerald-200" : "bg-white/10 text-offwhite"}`}>{libelle}</button>
                  ))}
                </span>
              </div>
              {v.boutique.description ? <p className="mt-2 text-offwhite/75">{v.boutique.description}</p> : null}
              <p className="mt-2 text-xs text-offwhite/55">
                {[v.boutique.email_contact, v.boutique.telephone, v.boutique.siret && `SIRET ${v.boutique.siret}`,
                  [v.boutique.adresse, v.boutique.code_postal, v.boutique.ville].filter(Boolean).join(" "), v.boutique.site].filter(Boolean).join(" · ")}
              </p>
              {v.motif ? <p className="mt-1 text-xs text-amber-300">Motif : {v.motif}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </Carte>
  );
}

function Clients({ onChange }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState(null);
  const [envoi, setEnvoi] = useState("");
  const charger = useCallback((terme = "") => {
    setItems(null);
    return apiGet(`/admin/marketplace/clients?q=${encodeURIComponent(terme)}`)
      .then((d) => setItems(d.items)).catch((e) => { setItems([]); toast.error(errorMessage(e)); });
  }, []);
  useEffect(() => { charger(""); }, [charger]);

  async function basculer(c) {
    let motif = "";
    if (c.client_actif) {
      motif = window.prompt("Motif du retrait de l'accès client (journalisé) :") || "";
      if (!motif.trim()) return;
    }
    setEnvoi(c.user_id);
    try {
      await apiPut(`/admin/marketplace/clients/${c.user_id}`, { actif: !c.client_actif, motif });
      toast.success(c.client_actif ? "Accès client retiré." : "Accès client rétabli.");
      await charger(q);
      onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setEnvoi("");
    }
  }

  return (
    <Carte data-testid="admin-mp-clients">
      <p className="flex items-center gap-2 text-sm font-semibold"><Users size={16} />Clients de la Marketplace</p>
      <p className="mt-1 text-xs text-offwhite/55">
        Retirer l'accès client empêche d'acheter sur la Marketplace. Le compte Zayado, ses droits dans l'App et sa boutique ne changent pas.
      </p>
      <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); charger(q); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher par e-mail"
               className="w-full max-w-xs rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm" data-testid="admin-mp-clients-recherche" />
        <button type="submit" className={`${BOUTON} bg-white/10 text-offwhite`}><Search size={14} />Rechercher</button>
      </form>
      {!items ? <Loader2 className="mt-4 animate-spin" size={18} /> : items.length === 0 ? (
        <p className="mt-4 text-sm text-offwhite/55">{q ? "Aucun compte trouvé." : "Aucun accès client retiré."}</p>
      ) : (
        <ul className="mt-4 divide-y divide-white/5">
          {items.map((c) => (
            <li key={c.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{c.email}<span className="ml-2 text-xs text-offwhite/50">vendeur : {c.vendeur}</span></span>
              <span className="flex items-center gap-3">
                <span className={`text-xs ${c.client_actif ? "text-emerald-300" : "text-amber-300"}`}>{c.client_actif ? "Accès client actif" : "Accès client retiré"}</span>
                <button type="button" disabled={envoi === c.user_id} onClick={() => basculer(c)}
                        className={`${BOUTON} ${c.client_actif ? "bg-white/10 text-offwhite" : "bg-emerald-500/20 text-emerald-200"}`}>
                  {c.client_actif ? "Retirer l'accès" : "Rétablir"}
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </Carte>
  );
}

function Commandes() {
  const [items, setItems] = useState(null);
  useEffect(() => { apiGet("/admin/marketplace/commandes").then((d) => setItems(d.items)).catch((e) => { setItems([]); toast.error(errorMessage(e)); }); }, []);
  return (
    <Carte data-testid="admin-mp-commandes">
      <p className="flex items-center gap-2 text-sm font-semibold"><ShoppingBag size={16} />Commandes de la Marketplace</p>
      {!items ? <Loader2 className="mt-4 animate-spin" size={18} /> : items.length === 0 ? (
        <p className="mt-4 text-sm text-offwhite/55">Aucune commande.</p>
      ) : (
        <table className="mt-4 w-full text-left text-xs">
          <thead className="text-offwhite/50"><tr><th className="py-1">N°</th><th>Date</th><th>Client</th><th>Statut</th><th className="text-right">Total</th></tr></thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className="border-t border-white/5">
                <td className="py-1.5 font-mono">{c.numero}</td><td>{dateFr(c.creee_le)}</td><td>{c.email}</td><td>{c.statut_libelle || c.statut}</td>
                <td className="text-right">{Number(c.montant || 0).toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Carte>
  );
}

function Journal({ version }) {
  const [items, setItems] = useState([]);
  useEffect(() => { apiGet("/admin/marketplace/journal").then((d) => setItems(d.items)).catch(() => setItems([])); }, [version]);
  return (
    <Carte data-testid="admin-mp-journal">
      <p className="flex items-center gap-2 text-sm font-semibold"><History size={16} />Journal des décisions</p>
      {items.length === 0 ? <p className="mt-3 text-sm text-offwhite/55">Aucune décision enregistrée.</p> : (
        <ul className="mt-3 space-y-1 text-xs text-offwhite/70">
          {items.map((j) => <li key={j.id}>{dateFr(j.le)} · {j.auteur} · {j.action} · {j.cible}{j.detail ? ` — ${j.detail}` : ""}</li>)}
        </ul>
      )}
    </Carte>
  );
}

export default function AdminMarketplace() {
  const [etat, setEtat] = useState(null);
  const [version, setVersion] = useState(0);
  const charger = useCallback(() => apiGet("/marketplace/moi").then(setEtat).catch((e) => toast.error(errorMessage(e))), []);
  useEffect(() => { charger(); }, [charger, version]);

  async function ouvrir() {
    try {
      window.location.assign(await ouvrirEspace("marketplace", "/"));
    } catch (e) {
      toast.error(e instanceof Error && e.message ? e.message : "La Marketplace n'est pas encore ouverte.");
    }
  }

  const admin = etat?.profils?.admin;
  return (
    <div className="mt-6 space-y-5" data-testid="admin-marketplace">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-offwhite/60">
          {etat ? (admin ? "Vous êtes administrateur de la Marketplace." : "Vous n'avez pas encore l'autorisation Marketplace : accordez-la ci-dessous (journalisé).") : "…"}
        </p>
        <button type="button" onClick={ouvrir} className={`${BOUTON} bg-[#294174] text-white`} data-testid="admin-acces-marketplace">
          <ExternalLink size={14} />Accéder à la Marketplace
        </button>
      </div>
      <Administrateurs onChange={() => setVersion((v) => v + 1)} />
      {admin ? (
        <>
          <Vendeurs />
          <Clients onChange={() => setVersion((v) => v + 1)} />
          <Commandes />
          <Journal version={version} />
        </>
      ) : null}
    </div>
  );
}
