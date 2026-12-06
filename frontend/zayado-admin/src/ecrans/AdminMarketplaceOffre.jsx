import React, { useCallback, useEffect, useState } from "react";
import { FolderTree, Loader2, MessageCircle, Plus, Store } from "lucide-react";
import { toast } from "sonner";
import { apiDelete, apiGet, apiPost, apiPut, errorMessage } from "@/lib/api";

// Admin › Marketplace — offre (2026-12-06) : catégories des produits et services, boutiques des vendeurs,
// option payante « messagerie directe ». Réservé aux ADMIN Marketplace (vérifié par le serveur, journalisé).

const Carte = ({ children, className = "", ...p }) => (
  <section className={`rounded-2xl border border-white/10 bg-white/[0.03] p-5 ${className}`} {...p}>{children}</section>
);
const BOUTON = "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-40";
const CHAMP = "rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-offwhite outline-none focus:border-[#DEC2A3]/60";
const TYPES = { produit: "Produits", service: "Services", tous: "Produits et services" };
const dateFr = (iso) => (iso ? new Date(iso).toLocaleDateString("fr-FR") : "—");
const VIDE = { nom: "", type: "produit", parent_id: "", description: "", ordre: 0, actif: true };

export function CategoriesMarketplace() {
  const [items, setItems] = useState(null);
  const [form, setForm] = useState(null);
  const [filtre, setFiltre] = useState("tous");
  const charger = useCallback(() => apiGet("/admin/marketplace/categories").then((d) => setItems(d.items)).catch((e) => toast.error(errorMessage(e))), []);
  useEffect(() => { charger(); }, [charger]);
  // Filtre Produits / Services : une catégorie « tous » apparaît dans les deux.
  const garde = (c) => filtre === "tous" || c.type === filtre || c.type === "tous";
  const racines = (items || []).filter((c) => !c.parent_id);
  const enfants = (id) => (items || []).filter((c) => c.parent_id === id && garde(c));
  const visibles = racines.filter((c) => garde(c) || enfants(c.id).length > 0);
  const compte = (t) => (items || []).filter((c) => t === "tous" || c.type === t || c.type === "tous").length;

  async function enregistrer() {
    const corps = { ...form, parent_id: form.parent_id || null, ordre: Number(form.ordre) || 0 };
    delete corps.id; delete corps.slug; delete corps.nombre;
    try {
      if (form.id) await apiPut(`/admin/marketplace/categories/${form.id}`, corps);
      else await apiPost("/admin/marketplace/categories", corps);
      toast.success("Catégorie enregistrée");
      setForm(null); charger();
    } catch (e) { toast.error(errorMessage(e)); }
  }
  async function supprimer(c) {
    if (!window.confirm(`Supprimer « ${c.nom} » ? Si des fiches l'utilisent, elle sera seulement désactivée.`)) return;
    try {
      const r = await apiDelete(`/admin/marketplace/categories/${c.id}`);
      toast.success(r.supprimee ? "Catégorie supprimée" : "Catégorie utilisée : désactivée");
      charger();
    } catch (e) { toast.error(errorMessage(e)); }
  }

  const ligne = (c, niveau) => (
    <div key={c.id} className={`flex flex-wrap items-center gap-2 border-t border-white/5 py-1.5 text-xs ${c.actif ? "" : "opacity-50"}`} style={{ paddingLeft: niveau * 18 }} data-testid="admin-mp-categorie">
      <span className="font-semibold">{c.nom}</span>
      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{TYPES[c.type] || c.type}</span>
      {!c.actif && <span className="text-[10px]">désactivée</span>}
      <span className="text-offwhite/50">{c.nombre} fiche(s)</span>
      <span className="ml-auto flex gap-1">
        <button className={`${BOUTON} border border-white/15`} onClick={() => setForm({ ...VIDE, ...c, parent_id: c.parent_id || "" })}>Modifier</button>
        <button className={`${BOUTON} border border-rose-400/30 text-rose-300`} onClick={() => supprimer(c)}>Supprimer</button>
      </span>
    </div>
  );

  return (
    <Carte data-testid="admin-mp-categories">
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold"><FolderTree size={16} />Catégories des produits et services</p>
        {!form && <button className={`${BOUTON} ml-auto bg-[#294174] text-white`} onClick={() => setForm({ ...VIDE, type: filtre === "tous" ? "produit" : filtre })} data-testid="admin-mp-categorie-nouvelle"><Plus size={13} />Nouvelle catégorie</button>}
      </div>
      <div className="mt-3 flex gap-1" role="tablist" data-testid="admin-mp-categories-filtre">
        {[["tous", "Toutes"], ["produit", "Produits"], ["service", "Services"]].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={filtre === k} onClick={() => setFiltre(k)}
            className={`${BOUTON} ${filtre === k ? "bg-[#DEC2A3] text-[#0b1a3d]" : "border border-white/15"}`}>
            {l} <span className="opacity-60">{items ? compte(k) : ""}</span>
          </button>
        ))}
      </div>
      <p className="mt-1 text-xs text-offwhite/55">Deux niveaux au plus (catégorie, sous-catégorie). Les vendeurs choisissent parmi les catégories actives, selon le type de fiche.</p>
      {form && (
        <div className="mt-3 flex flex-wrap items-end gap-2 rounded-xl border border-white/10 p-3">
          <label className="text-[11px]">Nom<br /><input className={CHAMP} value={form.nom} onChange={(e) => setForm({ ...form, nom: e.target.value })} data-testid="admin-mp-categorie-nom" /></label>
          <label className="text-[11px]">Pour<br />
            <select className={CHAMP} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {Object.entries(TYPES).map(([k, l]) => <option key={k} value={k} className="bg-[#0b1a3d]">{l}</option>)}
            </select></label>
          <label className="text-[11px]">Catégorie parente<br />
            <select className={CHAMP} value={form.parent_id} onChange={(e) => setForm({ ...form, parent_id: e.target.value })}>
              <option value="" className="bg-[#0b1a3d]">Aucune (catégorie principale)</option>
              {racines.filter((c) => c.id !== form.id).map((c) => <option key={c.id} value={c.id} className="bg-[#0b1a3d]">{c.nom}</option>)}
            </select></label>
          <label className="text-[11px]">Description<br /><input className={`${CHAMP} w-56`} maxLength={500} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <label className="text-[11px]">Ordre<br /><input className={`${CHAMP} w-16`} inputMode="numeric" value={form.ordre} onChange={(e) => setForm({ ...form, ordre: e.target.value })} /></label>
          <label className="flex items-center gap-1.5 text-[11px]"><input type="checkbox" checked={form.actif} onChange={(e) => setForm({ ...form, actif: e.target.checked })} />Active</label>
          <button className={`${BOUTON} bg-[#DEC2A3] text-[#0b1a3d]`} disabled={form.nom.trim().length < 2} onClick={enregistrer} data-testid="admin-mp-categorie-enregistrer">Enregistrer</button>
          <button className={`${BOUTON} border border-white/15`} onClick={() => setForm(null)}>Annuler</button>
        </div>
      )}
      {!items ? <Loader2 className="mt-4 animate-spin" size={18} /> : (
        visibles.length === 0 ? <p className="mt-3 text-sm text-offwhite/55">Aucune catégorie pour ce type.</p>
          : <div className="mt-3">{visibles.map((c) => [ligne(c, 0), ...enfants(c.id).map((e) => ligne(e, 1))])}</div>
      )}
    </Carte>
  );
}

export function BoutiquesMarketplace() {
  const [items, setItems] = useState(null);
  const charger = useCallback(() => apiGet("/admin/marketplace/boutiques").then((d) => setItems(d.items)).catch((e) => toast.error(errorMessage(e))), []);
  useEffect(() => { charger(); }, [charger]);
  async function action(b, a) {
    if (a === "suspendre" && !window.confirm(`Suspendre « ${b.nom} » ? Ses fiches disparaissent de la vitrine (rien n'est supprimé).`)) return;
    try { await apiPost(`/admin/marketplace/boutiques/${b.id}/${a}`); toast.success(a === "suspendre" ? "Boutique suspendue" : "Boutique réactivée"); charger(); }
    catch (e) { toast.error(errorMessage(e)); }
  }
  return (
    <Carte data-testid="admin-mp-boutiques">
      <p className="flex items-center gap-2 text-sm font-semibold"><Store size={16} />Boutiques des vendeurs</p>
      <p className="mt-1 text-xs text-offwhite/55">Un vendeur peut avoir plusieurs boutiques. Une boutique d'avant apparaît ici après la première visite de son vendeur dans l'onglet Boutiques.</p>
      {!items ? <Loader2 className="mt-4 animate-spin" size={18} /> : items.length === 0 ? <p className="mt-3 text-sm text-offwhite/55">Aucune boutique enregistrée.</p> : (
        <table className="mt-3 w-full text-left text-xs">
          <thead className="text-offwhite/50"><tr><th className="py-1">Boutique</th><th>Vendeur</th><th>Statut</th><th /></tr></thead>
          <tbody>
            {items.map((b) => (
              <tr key={b.id} className="border-t border-white/5">
                <td className="py-1.5">{b.nom}{b.principale ? " ★" : ""}</td><td>{b.vendeur_email}</td><td>{b.statut}</td>
                <td className="text-right">
                  {b.statut === "active" && <button className={`${BOUTON} border border-rose-400/30 text-rose-300`} onClick={() => action(b, "suspendre")}>Suspendre</button>}
                  {b.statut === "suspendue" && <button className={`${BOUTON} border border-white/15`} onClick={() => action(b, "reactiver")}>Réactiver</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Carte>
  );
}

export function MessagerieMarketplace() {
  const [items, setItems] = useState(null);
  const charger = useCallback(() => apiGet("/admin/marketplace/options").then((d) => setItems(d.items)).catch((e) => toast.error(errorMessage(e))), []);
  useEffect(() => { charger(); }, [charger]);
  async function decider(o, statut) {
    let jusqu_au = null; let motif = "";
    if (statut === "actif") {
      const fin = window.prompt("Actif jusqu'au (JJ/MM/AAAA), vide = sans échéance :", "");
      if (fin === null) return;
      if (fin.trim()) {
        const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(fin.trim());
        if (!m) { toast.error("Date attendue au format JJ/MM/AAAA"); return; }
        jusqu_au = `${m[3]}-${m[2]}-${m[1]}T23:59:59+00:00`;
      }
    } else {
      motif = window.prompt("Motif (visible par le vendeur) :", "") || "";
    }
    try { await apiPut(`/admin/marketplace/vendeurs/${o.vendeur_id}/options/chat`, { statut, jusqu_au, motif }); toast.success(statut === "actif" ? "Messagerie activée" : "Messagerie désactivée"); charger(); }
    catch (e) { toast.error(errorMessage(e)); }
  }
  return (
    <Carte data-testid="admin-mp-messagerie">
      <p className="flex items-center gap-2 text-sm font-semibold"><MessageCircle size={16} />Messagerie directe (option payante)</p>
      <p className="mt-1 text-xs text-offwhite/55">Les vendeurs la demandent depuis leur espace. Le paiement n'est pas encore branché : l'activation se décide ici, avec une échéance facultative.</p>
      {!items ? <Loader2 className="mt-4 animate-spin" size={18} /> : items.length === 0 ? <p className="mt-3 text-sm text-offwhite/55">Aucune demande.</p> : (
        <table className="mt-3 w-full text-left text-xs">
          <thead className="text-offwhite/50"><tr><th className="py-1">Vendeur</th><th>Boutique</th><th>État</th><th>Échéance</th><th /></tr></thead>
          <tbody>
            {items.map((o) => (
              <tr key={o.vendeur_id} className="border-t border-white/5" data-testid="admin-mp-option">
                <td className="py-1.5">{o.vendeur_email}</td><td>{o.boutique}</td>
                <td>{o.actif ? "Active" : o.statut === "demande" ? `Demandée le ${dateFr(o.demande_le)}` : "Inactive"}</td>
                <td>{o.jusqu_au ? dateFr(o.jusqu_au) : "—"}</td>
                <td className="text-right">
                  {o.actif
                    ? <button className={`${BOUTON} border border-rose-400/30 text-rose-300`} onClick={() => decider(o, "inactif")}>Désactiver</button>
                    : <button className={`${BOUTON} bg-[#294174] text-white`} onClick={() => decider(o, "actif")} data-testid="admin-mp-option-activer">Activer</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Carte>
  );
}
