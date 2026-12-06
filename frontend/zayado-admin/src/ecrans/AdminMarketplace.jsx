import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck, ShieldOff, Store, ExternalLink, Loader2, History, ShoppingBag, Users, Search, X, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { ouvrirEspace } from "@zayado/noyau-session";
import { apiGet, apiPost, apiPut, errorMessage } from "@/lib/api";
import { BoutiquesMarketplace, CategoriesMarketplace, MessagerieMarketplace } from "@/ecrans/AdminMarketplaceOffre";

// Admin › Espaces › Marketplace : utilisateurs (identité, profils CLIENT / VENDEUR / ADMIN, boutique, activité),
// demandes vendeurs, administrateurs, commandes et journal.
// Le rôle ADMIN Marketplace n'est jamais automatique : un AUTRE administrateur Marketplace l'accorde ou le retire,
// à un administrateur Zayado seulement ; personne ne retire son propre rôle ni le dernier administrateur.
// Le serveur vérifie tout et journalise chaque décision ; cette page n'affiche que ce qu'il autorise.

const Carte = ({ children, className = "", ...p }) => (
  <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`} {...p}>{children}</section>
);
const BOUTON = "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const dateFr = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" }) : "—");
const STATUTS = { demande: "Demandes", actif: "Actifs", suspendu: "Suspendus", refuse: "Refusés", revoque: "Révoqués" };
const ACTIONS = {
  demande: [["valider", "Valider"], ["refuser", "Refuser"]],
  refuse: [["valider", "Valider"]],
  actif: [["suspendre", "Suspendre"], ["revoquer", "Révoquer"]],
  suspendu: [["reactiver", "Réactiver"], ["revoquer", "Révoquer"]],
  revoque: [["attribuer", "Réattribuer"]],
};
const LIBELLES_DECISION = {
  valider: "Valider la demande", refuser: "Refuser la demande", suspendre: "Suspendre la boutique", reactiver: "Réactiver la boutique",
  attribuer: "Attribuer le profil VENDEUR", revoquer: "Révoquer le profil VENDEUR",
};
const MOTIF_REQUIS = ["refuser", "suspendre", "revoquer"];
const STATUT_VENDEUR = {
  aucun: "Pas vendeur", demande: "Demande en attente", actif: "Vendeur actif", refuse: "Demande refusée",
  suspendu: "Boutique suspendue", revoque: "Profil vendeur révoqué",
};
const FILTRES = [
  ["tous", "Tous"], ["client", "Clients"], ["client_retire", "Accès client retiré"], ["vendeur", "Vendeurs actifs"],
  ["vendeur_demande", "Demandes vendeur"], ["vendeur_suspendu", "Vendeurs suspendus / révoqués"], ["admin", "Administrateurs"],
];

function Administrateurs({ onChange }) {
  const [items, setItems] = useState(null);
  const [regles, setRegles] = useState({});
  const [envoi, setEnvoi] = useState("");
  const charger = useCallback(() => apiGet("/admin/marketplace/administrateurs")
    .then((d) => { setItems(d.items); setRegles({ nombre: d.nombre_admins, amorcage: d.amorcage, gerer: d.je_peux_gerer }); })
    .catch((e) => toast.error(errorMessage(e))), []);
  useEffect(() => { charger(); }, [charger]);

  async function basculer(a) {
    if (a.admin_marketplace && !window.confirm(`Retirer le rôle administrateur Marketplace de ${a.email} ? (journalisé)`)) return;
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
        Seuls les administrateurs Zayado peuvent recevoir ce rôle, accordé ou retiré par un autre administrateur Marketplace. Il n'est jamais
        automatique, ne change aucun droit dans l'App, et le dernier administrateur ne peut pas être retiré.
      </p>
      {regles.amorcage ? (
        <p className="mt-2 rounded-lg bg-amber-500/10 p-2 text-xs text-amber-200" data-testid="admin-mp-amorcage">
          Aucun administrateur Marketplace pour l'instant : en tant qu'administrateur Zayado, vous pouvez accorder le premier rôle (journalisé).
        </p>
      ) : null}
      {!items ? <Loader2 className="mt-4 animate-spin" size={18} /> : (
        <ul className="mt-4 divide-y divide-white/5">
          {items.map((a) => {
            const raison = !regles.gerer ? "Réservé aux administrateurs de la Marketplace."
              : a.moi && !regles.amorcage ? "Un autre administrateur de la Marketplace doit faire ce changement."
              : a.admin_marketplace && regles.nombre <= 1 ? "Dernier administrateur de la Marketplace." : "";
            return (
            <li key={a.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span>{a.email}{a.moi ? <span className="ml-2 text-xs text-offwhite/50">(vous)</span> : null}</span>
              <span className="flex items-center gap-3">
                <span className={`text-xs ${a.admin_marketplace ? "text-emerald-300" : "text-offwhite/50"}`}>
                  {a.admin_marketplace ? `Administrateur Marketplace depuis le ${dateFr(a.accorde_le)}` : "Pas d'accès Marketplace"}
                </span>
                <button type="button" disabled={envoi === a.user_id || Boolean(raison)} title={raison || undefined} onClick={() => basculer(a)} data-testid={`admin-mp-basculer-${a.email}`}
                        className={`${BOUTON} ${a.admin_marketplace ? "bg-white/10 text-offwhite" : "bg-[#DEC2A3] text-[#11223f]"}`}>
                  {a.admin_marketplace ? <><ShieldOff size={14} />Retirer</> : <><ShieldCheck size={14} />Accorder</>}
                </button>
              </span>
            </li>
            );
          })}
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
    if (MOTIF_REQUIS.includes(decision)) {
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
                            className={`${BOUTON} ${["valider", "reactiver", "attribuer"].includes(d) ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-offwhite"}`}>{libelle}</button>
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

const Oui = ({ ok, children }) => (
  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${ok ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-offwhite/50"}`}>{children}</span>
);

function FicheUtilisateur({ uid, onFermer, onChange }) {
  const [f, setF] = useState(null);
  const [envoi, setEnvoi] = useState(false);
  const charger = useCallback(() => apiGet(`/admin/marketplace/utilisateurs/${uid}`).then(setF)
    .catch((e) => { toast.error(errorMessage(e)); onFermer(); }), [uid, onFermer]);
  useEffect(() => { charger(); }, [charger]);
  useEffect(() => {
    const echap = (e) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", echap);
    return () => window.removeEventListener("keydown", echap);
  }, [onFermer]);

  async function agir(appel, succes) {
    setEnvoi(true);
    try {
      await appel();
      toast.success(succes);
      await charger();
      onChange();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setEnvoi(false);
    }
  }

  function vendeur(decision) {
    let motif = "";
    if (MOTIF_REQUIS.includes(decision)) {
      motif = window.prompt(`${LIBELLES_DECISION[decision]} — motif (communiqué au compte, journalisé) :`) || "";
      if (!motif.trim()) return;
    } else if (!window.confirm(`${LIBELLES_DECISION[decision]} pour ${f.identite.email} ?`)) return;
    agir(() => apiPost(`/admin/marketplace/vendeurs/${uid}/decision`, { decision, motif }), "Décision enregistrée.");
  }

  function client() {
    const retirer = f.actions.client === "retirer";
    let motif = "";
    if (retirer) {
      motif = window.prompt("Motif du retrait de l'accès client (journalisé) :") || "";
      if (!motif.trim()) return;
    }
    agir(() => apiPut(`/admin/marketplace/clients/${uid}`, { actif: !retirer, motif }), retirer ? "Accès client retiré." : "Accès client rétabli.");
  }

  function admin() {
    const accorder = f.actions.admin.action === "accorder";
    if (!window.confirm(`${accorder ? "Accorder" : "Retirer"} le rôle administrateur Marketplace ${accorder ? "à" : "de"} ${f.identite.email} ?`)) return;
    agir(() => apiPut(`/admin/marketplace/administrateurs/${uid}`, { admin: accorder }), accorder ? "Rôle administrateur accordé." : "Rôle administrateur retiré.");
  }

  const b = f?.boutique || {};
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onMouseDown={(e) => { if (e.target === e.currentTarget) onFermer(); }}>
      <aside role="dialog" aria-modal="true" aria-label="Fiche utilisateur Marketplace" data-testid="admin-mp-fiche"
             className="h-full w-full max-w-xl overflow-y-auto border-l border-white/10 bg-navy-900 p-6 text-offwhite shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <h2 className="min-w-0 break-all font-serif text-xl font-bold">{f ? f.identite.email : "…"}</h2>
          <button type="button" onClick={onFermer} aria-label="Fermer" className="rounded-lg p-1.5 hover:bg-white/10"><X size={18} /></button>
        </div>
        {!f ? <Loader2 className="mt-6 animate-spin" size={20} /> : (
          <div className="mt-5 space-y-5 text-sm">
            <section>
              <p className="text-xs font-semibold uppercase tracking-wide text-offwhite/50">Identité Zayado</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Oui ok={!f.identite.bloque}>{f.identite.bloque ? "Compte suspendu" : "Compte actif"}</Oui>
                <Oui ok={f.identite.email_verifie}>{f.identite.email_verifie ? "E-mail vérifié" : "E-mail non vérifié"}</Oui>
                <Oui ok>Zayado App (rôle {f.identite.role_app})</Oui>
                <Oui ok={f.identite.applications.admin}>Zayado Admin</Oui>
                <Oui ok={f.identite.applications.entreprise}>Zayado Entreprise</Oui>
              </div>
              <p className="mt-2 text-xs text-offwhite/55">
                Compte créé le {dateFr(f.identite.cree_le)} · dernière activité {dateFr(f.identite.derniere_connexion)}
                {f.identite.identites_externes.length ? ` · connexions reliées : ${f.identite.identites_externes.map((x) => x.fournisseur).join(", ")}` : ""}
              </p>
              {f.identite.bloque && f.identite.bloque_motif ? <p className="mt-1 text-xs text-amber-300">Suspension : {f.identite.bloque_motif}</p> : null}
            </section>

            <section className="rounded-xl border border-white/10 p-4">
              <p className="flex items-center justify-between gap-2 font-semibold">CLIENT <Oui ok={f.profils.client}>{f.profils.client ? "Actif" : "Accès retiré"}</Oui></p>
              <p className="mt-1 text-xs text-offwhite/55">Attribué automatiquement{f.client.depuis ? ` depuis le ${dateFr(f.client.depuis)}` : ""}{f.client.origine ? ` (${f.client.origine})` : ""}.
                {" "}{f.activite.commandes} commande{f.activite.commandes > 1 ? "s" : ""} payée{f.activite.commandes > 1 ? "s" : ""}{f.activite.derniere_commande ? `, la dernière le ${dateFr(f.activite.derniere_commande)}` : ""}.</p>
              {f.actions.client ? (
                <button type="button" disabled={envoi} onClick={client} className={`${BOUTON} mt-3 ${f.actions.client === "retirer" ? "bg-white/10 text-offwhite" : "bg-emerald-500/20 text-emerald-300"}`} data-testid="admin-mp-fiche-client">
                  {f.actions.client === "retirer" ? "Retirer l'accès client" : "Rétablir l'accès client"}
                </button>
              ) : null}
            </section>

            <section className="rounded-xl border border-white/10 p-4">
              <p className="flex items-center justify-between gap-2 font-semibold">VENDEUR <Oui ok={f.profils.vendeur === "actif"}>{STATUT_VENDEUR[f.profils.vendeur] || f.profils.vendeur}</Oui></p>
              <p className="mt-1 text-xs text-offwhite/55">
                {b.nom_boutique ? `Boutique « ${b.nom_boutique} »` : "Aucune boutique renseignée"} · {f.activite.produits} produit{f.activite.produits > 1 ? "s" : ""} · {f.activite.ventes} vente{f.activite.ventes > 1 ? "s" : ""} payée{f.activite.ventes > 1 ? "s" : ""}
                {f.vendeur.decide_le ? ` · décision du ${dateFr(f.vendeur.decide_le)}${f.vendeur.decide_par ? ` par ${f.vendeur.decide_par}` : ""}` : ""}
              </p>
              {f.vendeur.motif ? <p className="mt-1 text-xs text-amber-300">Motif : {f.vendeur.motif}</p> : null}
              {f.vendeur.acces_automatique ? <p className="mt-1 text-xs text-offwhite/55">Administrateur Zayado : garde toujours l'accès à l'espace vendeur.</p> : null}
              {b.nom_boutique ? (
                <p className="mt-2 text-xs text-offwhite/65">{[b.email_contact, b.telephone, b.siret && `SIRET ${b.siret}`, [b.adresse, b.code_postal, b.ville].filter(Boolean).join(" "), b.site].filter(Boolean).join(" · ")}</p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                {f.actions.vendeur.map((d) => (
                  <button key={d} type="button" disabled={envoi} onClick={() => vendeur(d)} data-testid={`admin-mp-fiche-vendeur-${d}`}
                          className={`${BOUTON} ${["valider", "reactiver", "attribuer"].includes(d) ? "bg-emerald-500/20 text-emerald-300" : "bg-white/10 text-offwhite"}`}>{LIBELLES_DECISION[d]}</button>
                ))}
              </div>
            </section>

            <section className="rounded-xl border border-white/10 p-4">
              <p className="flex items-center justify-between gap-2 font-semibold">ADMIN Marketplace <Oui ok={f.profils.admin}>{f.profils.admin ? "Administrateur" : "Non"}</Oui></p>
              {f.profils.admin && f.admin.accorde_le ? <p className="mt-1 text-xs text-offwhite/55">Accordé le {dateFr(f.admin.accorde_le)}{f.admin.accorde_par ? ` par ${f.admin.accorde_par}` : ""}.</p> : null}
              {f.actions.admin.action ? (
                <button type="button" disabled={envoi} onClick={admin} data-testid="admin-mp-fiche-admin"
                        className={`${BOUTON} mt-3 ${f.actions.admin.action === "accorder" ? "bg-[#DEC2A3] text-[#11223f]" : "bg-white/10 text-offwhite"}`}>
                  {f.actions.admin.action === "accorder" ? <><ShieldCheck size={14} />Accorder le rôle</> : <><ShieldOff size={14} />Retirer le rôle</>}
                </button>
              ) : <p className="mt-2 text-xs text-offwhite/50">{f.actions.admin.raison}</p>}
            </section>

            <section>
              <p className="text-xs font-semibold uppercase tracking-wide text-offwhite/50">Historique des droits</p>
              {f.journal.length === 0 ? <p className="mt-2 text-xs text-offwhite/55">Aucune décision enregistrée.</p> : (
                <ul className="mt-2 space-y-1 text-xs text-offwhite/70">
                  {f.journal.map((j) => <li key={j.id}>{dateFr(j.le)} · {j.auteur} · {j.action}{j.detail ? ` — ${j.detail}` : ""}</li>)}
                </ul>
              )}
            </section>
            <p className="text-xs text-offwhite/45">Retirer un profil Marketplace ne supprime jamais le compte Zayado et ne change aucun droit dans les autres applications.</p>
          </div>
        )}
      </aside>
    </div>
  );
}

function Utilisateurs({ onChange }) {
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState("tous");
  const [page, setPage] = useState(1);
  const [res, setRes] = useState(null);
  const [fiche, setFiche] = useState(null);
  const [recherche, setRecherche] = useState("");
  const charger = useCallback(() => {
    setRes(null);
    return apiGet(`/admin/marketplace/utilisateurs?q=${encodeURIComponent(recherche)}&profil=${filtre}&page=${page}`)
      .then(setRes).catch((e) => { setRes({ items: [], total: 0, page: 1, par_page: 50 }); toast.error(errorMessage(e)); });
  }, [recherche, filtre, page]);
  useEffect(() => { charger(); }, [charger]);
  const fermer = useCallback(() => setFiche(null), []);
  const pages = res ? Math.max(1, Math.ceil(res.total / res.par_page)) : 1;

  return (
    <Carte data-testid="admin-mp-utilisateurs">
      <p className="flex items-center gap-2 text-sm font-semibold"><Users size={16} />Utilisateurs de la Marketplace</p>
      <p className="mt-1 text-xs text-offwhite/55">
        Une seule identité Zayado par personne ; ses profils CLIENT, VENDEUR et ADMIN se gèrent ici. Une recherche par e-mail trouve aussi les comptes Zayado qui ne sont pas encore venus sur la Marketplace.
      </p>
      <form className="mt-3 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setRecherche(q.trim()); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher par e-mail" aria-label="Rechercher par e-mail"
               className="w-full max-w-xs rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-sm" data-testid="admin-mp-utilisateurs-recherche" />
        <button type="submit" className={`${BOUTON} bg-white/10 text-offwhite`}><Search size={14} />Rechercher</button>
      </form>
      <div className="mt-3 flex flex-wrap gap-2" role="tablist" aria-label="Filtrer par profil">
        {FILTRES.map(([k, v]) => (
          <button key={k} type="button" role="tab" aria-selected={filtre === k} onClick={() => { setFiltre(k); setPage(1); }}
                  className={`${BOUTON} ${filtre === k ? "bg-[#DEC2A3] text-[#11223f]" : "bg-white/5 text-offwhite/70"}`}>{v}</button>
        ))}
      </div>
      {!res ? <Loader2 className="mt-4 animate-spin" size={18} /> : res.items.length === 0 ? (
        <p className="mt-4 text-sm text-offwhite/55">Aucun compte trouvé.</p>
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead className="text-offwhite/50">
                <tr><th className="py-1.5">Compte</th><th>Client</th><th>Vendeur</th><th>Admin</th><th>Activité</th><th /></tr>
              </thead>
              <tbody>
                {res.items.map((u) => (
                  <tr key={u.user_id} className="border-t border-white/5" data-testid={`admin-mp-utilisateur-${u.email}`}>
                    <td className="py-2 pr-2">
                      <p className="font-medium text-offwhite">{u.email}</p>
                      <p className="text-offwhite/45">App : {u.role_app}{u.bloque ? " · compte suspendu" : ""}{u.boutique ? ` · ${u.boutique}` : ""}</p>
                    </td>
                    <td><Oui ok={u.profils.client}>{u.profils.client ? "Actif" : "Retiré"}</Oui></td>
                    <td><Oui ok={u.profils.vendeur === "actif"}>{STATUT_VENDEUR[u.profils.vendeur] || u.profils.vendeur}</Oui></td>
                    <td><Oui ok={u.profils.admin}>{u.profils.admin ? "Oui" : "Non"}</Oui></td>
                    <td className="text-offwhite/60">{u.activite.commandes} cmd · {u.activite.produits} prod · {u.activite.ventes} ventes</td>
                    <td className="text-right">
                      <button type="button" onClick={() => setFiche(u.user_id)} className={`${BOUTON} bg-white/10 text-offwhite`} data-testid={`admin-mp-ouvrir-${u.email}`}>Gérer</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs text-offwhite/55">
            <span>{res.total} compte{res.total > 1 ? "s" : ""}</span>
            <span className="flex items-center gap-2">
              <button type="button" aria-label="Page précédente" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className={`${BOUTON} bg-white/5 px-2`}><ChevronLeft size={14} /></button>
              Page {page} / {pages}
              <button type="button" aria-label="Page suivante" disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className={`${BOUTON} bg-white/5 px-2`}><ChevronRight size={14} /></button>
            </span>
          </div>
        </>
      )}
      {fiche ? <FicheUtilisateur uid={fiche} onFermer={fermer} onChange={() => { charger(); onChange(); }} /> : null}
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
          {etat ? (admin ? "Vous êtes administrateur de la Marketplace." : "Vous n'avez pas l'autorisation Marketplace : un autre administrateur de la Marketplace doit vous l'accorder (journalisé).") : "…"}
        </p>
        <button type="button" onClick={ouvrir} className={`${BOUTON} bg-[#294174] text-white`} data-testid="admin-acces-marketplace">
          <ExternalLink size={14} />Accéder à la Marketplace
        </button>
      </div>
      <Administrateurs onChange={() => setVersion((v) => v + 1)} />
      {admin ? (
        <>
          <Utilisateurs onChange={() => setVersion((v) => v + 1)} />
          <Vendeurs />
          <CategoriesMarketplace />
          <BoutiquesMarketplace />
          <MessagerieMarketplace />
          <Commandes />
          <Journal version={version} />
        </>
      ) : null}
    </div>
  );
}
