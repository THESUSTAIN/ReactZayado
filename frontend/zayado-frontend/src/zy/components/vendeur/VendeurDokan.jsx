// Écrans admin des finances vendeurs (l'espace vendeur lui-même vit désormais dans la Marketplace : frontend/zayado-marketplace/src/espace-pro).
// Tous les montants viennent de /api/vendeur/* et /api/admin/vendeurs/* (rien d'estimé).
import React, { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Banknote, Check, Loader2, X } from "lucide-react";
import { GlassCard } from "@/zy/components/kairos/GlassCard";
import { call } from "@/zy/lib/part2Api";

const BTN = "rounded-xl px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-50";
const CHAMP_BASE = "rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-offwhite outline-none focus:border-gold";
const eur = (n) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(Number(n || 0));
const dateFR = (iso) => (iso ? new Date(iso).toLocaleDateString("fr-FR") : "—");
const erreur = (e) => toast.error(e?.message || "Action impossible");

const STATUT_REV = {
  demande: ["Demandé", "bg-sky-400/15 text-sky-500"],
  valide: ["Validé", "bg-amber-400/15 text-amber-500"],
  paye: ["Payé", "bg-emerald-400/15 text-emerald-500"],
  refuse: ["Refusé", "bg-rose-400/15 text-rose-500"],
};
// ---------- Admin : finances vendeurs ----------
export function AdminVendeursFinances() {
  const [f, setF] = useState(null);
  const [revs, setRevs] = useState([]);
  const [filtre, setFiltre] = useState("demande");
  const [taux, setTaux] = useState("");
  const [busy, setBusy] = useState(false);
  const charger = useCallback(async () => {
    try {
      const [d, r] = await Promise.all([call("/admin/vendeurs/finances"), call(`/admin/vendeurs/reversements?statut=${filtre}`)]);
      setF(d); setTaux(String(d.taux_defaut)); setRevs(r.items);
    } catch (e) { erreur(e); }
  }, [filtre]);
  useEffect(() => { charger(); }, [charger]);
  const agir = async (fn, ok) => { setBusy(true); try { await fn(); toast.success(ok); await charger(); } catch (e) { erreur(e); } finally { setBusy(false); } };
  const action = (r, a) => {
    let note = "";
    if (a === "refuser") { note = window.prompt("Motif du refus (visible par le vendeur) :") || ""; if (!note.trim()) return; }
    if (a === "payer" && !window.confirm(`Confirmer que le virement de ${eur(r.montant)} à ${r.titulaire} a bien été fait ?`)) return;
    agir(() => call(`/admin/vendeurs/reversements/${r.id}/${a}`, "POST", { note }), a === "payer" ? "Marqué payé" : a === "valider" ? "Reversement validé" : "Reversement refusé");
  };
  if (!f) return <Loader2 className="animate-spin text-gold" />;
  return (
    <div className="space-y-4" data-testid="admin-vendeurs-finances">
      <GlassCard className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold">Commission plateforme (taux global)</p>
        <input className={`${CHAMP_BASE} w-24`} inputMode="decimal" value={taux} onChange={(e) => setTaux(e.target.value)} data-testid="admin-commission-input" />
        <span className="text-sm">%</span>
        <button disabled={busy} className={`${BTN} bg-gold text-navy-900`} data-testid="admin-commission-enregistrer"
          onClick={() => agir(() => call("/admin/vendeurs/commission", "PUT", { taux: Number(taux.replace(",", ".")) }), "Taux global enregistré")}>Enregistrer</button>
        <span className="text-[11px] opacity-60">Appliqué à tous les vendeurs sans taux négocié.</span>
      </GlassCard>

      <div className="space-y-2">
        <p className="text-sm font-semibold">Vendeurs ({f.vendeurs.length})</p>
        {f.vendeurs.length === 0 ? <p className="text-sm opacity-60">Aucun compte vendeur.</p> : (
          <div className="overflow-x-auto rounded-2xl border border-white/10">
            <table className="w-full text-xs" data-testid="admin-vendeurs-table">
              <thead><tr className="text-left opacity-60">{["Vendeur", "Ventes", "CA", "Commission", "Net", "Reversé", "En cours", "Solde", "Taux"].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {f.vendeurs.map((v) => (
                  <tr key={v.user_id} className="border-t border-white/10">
                    <td className="px-3 py-2">{v.email}</td><td className="px-3 py-2">{v.ventes_nb}</td>
                    <td className="px-3 py-2">{eur(v.ca_brut)}</td><td className="px-3 py-2">{eur(v.commission_montant)}</td>
                    <td className="px-3 py-2">{eur(v.net)}</td><td className="px-3 py-2">{eur(v.reverse)}</td>
                    <td className="px-3 py-2">{eur(v.en_cours)}</td><td className="px-3 py-2 text-gold">{eur(v.solde_disponible)}</td>
                    <td className="px-3 py-2">
                      <button className="underline" data-testid={`admin-taux-vendeur-${v.user_id}`} onClick={() => {
                        const s = window.prompt(`Taux négocié pour ${v.email} (en %, vide = taux global) :`, v.commission_perso ? String(v.commission_taux) : "");
                        if (s === null) return;
                        agir(() => call(`/admin/vendeurs/${v.user_id}/commission`, "PUT", { taux: s.trim() === "" ? null : Number(s.replace(",", ".")) }), "Taux mis à jour");
                      }}>{v.commission_taux} %{v.commission_perso ? " (négocié)" : ""}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          {Object.entries(STATUT_REV).map(([k, [l]]) => (
            <button key={k} onClick={() => setFiltre(k)} data-testid={`admin-rev-filtre-${k}`} className={`${BTN} ${filtre === k ? "bg-gold text-navy-900" : "border border-white/15"}`}>{l}</button>
          ))}
        </div>
        {revs.length === 0 ? <p className="text-sm opacity-60">Aucun reversement « {STATUT_REV[filtre][0].toLowerCase()} ».</p> : revs.map((r) => (
          <GlassCard key={r.id} className="flex flex-wrap items-center gap-3" data-testid="admin-reversement-ligne">
            <span className="font-semibold text-gold">{eur(r.montant)}</span>
            <span className="text-xs opacity-75">{r.email} · demandé le {dateFR(r.demande_le)}</span>
            {r.iban ? <span className="rounded-lg bg-white/5 px-2 py-1 font-mono text-[11px]" data-testid="admin-reversement-iban">{r.titulaire} — {r.iban}</span> : <span className="text-xs opacity-60">{r.iban_masque}</span>}
            <div className="ml-auto flex gap-2">
              {r.statut === "demande" && <button disabled={busy} className={`${BTN} inline-flex items-center gap-1 bg-gold text-navy-900`} onClick={() => action(r, "valider")} data-testid="admin-rev-valider"><Check size={12} /> Valider</button>}
              {r.statut === "valide" && <button disabled={busy} className={`${BTN} inline-flex items-center gap-1 bg-emerald-400 text-navy-900`} onClick={() => action(r, "payer")} data-testid="admin-rev-payer"><Banknote size={12} /> Marquer payé</button>}
              {(r.statut === "demande" || r.statut === "valide") && <button disabled={busy} className={`${BTN} inline-flex items-center gap-1 border border-rose-400/30 text-rose-500`} onClick={() => action(r, "refuser")} data-testid="admin-rev-refuser"><X size={12} /> Refuser</button>}
            </div>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}

// Admin — paiements des tunnels des utilisateurs (GET /api/admin/paiements-tunnels) :
// commission Zayado, net à reverser (encaissement centralisé) et bouton « Marquer reversé ».
export function AdminPaiementsTunnels() {
  const [d, setD] = useState(null);
  const [busy, setBusy] = useState(false);
  const charger = useCallback(async () => {
    try { setD(await call("/admin/paiements-tunnels")); } catch (e) { erreur(e); }
  }, []);
  useEffect(() => { charger(); }, [charger]);
  const reverser = async (c) => {
    if (!window.confirm(`Confirmer le virement de ${eur(c.solde)} à ${c.titulaire || c.email} (${c.iban || "IBAN manquant"}) ?`)) return;
    setBusy(true);
    try { await call(`/admin/paiements-tunnels/${c.user_id}/reverser`, "POST"); toast.success("Marqué reversé"); await charger(); } catch (e) { erreur(e); } finally { setBusy(false); }
  };
  if (!d) return <Loader2 className="animate-spin text-gold" />;
  const t = d.totaux;
  return (
    <div className="space-y-4" data-testid="admin-paiements-tunnels">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Kpi testId="admin-tunnels-kpi-brut" label="Ventes des tunnels" valeur={eur(t.brut)} sous={`${t.ventes} paiement(s)`} />
        <Kpi testId="admin-tunnels-kpi-commission" label="Commission Zayado" valeur={eur(t.commission)} />
        <Kpi testId="admin-tunnels-kpi-a-reverser" label="Encaissé pour les créateurs" valeur={eur(t.a_reverser)} sous="encaissement centralisé" />
        <Kpi testId="admin-tunnels-kpi-solde" label="Reste à reverser" valeur={eur(t.solde)} />
      </div>
      <GlassCard className="overflow-x-auto">
        <table className="w-full text-xs text-offwhite">
          <thead><tr className="text-left opacity-60">{["Créateur", "Mollie", "Ventes", "Commission", "Net", "Reversé", "Solde", "IBAN", ""].map((h) => <th key={h} className="px-3 py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>
            {d.createurs.map((c) => (
              <tr key={c.user_id} className="border-t border-white/5" data-testid={`admin-tunnels-createur-${c.user_id}`}>
                <td className="px-3 py-2">{c.email || c.user_id}</td><td className="px-3 py-2">{c.connecte ? "Relié" : "—"}</td>
                <td className="px-3 py-2">{eur(c.brut)}</td><td className="px-3 py-2">{eur(c.commission)}</td><td className="px-3 py-2">{eur(c.net)}</td>
                <td className="px-3 py-2">{eur(c.reverse)}</td><td className="px-3 py-2 font-semibold text-gold">{eur(c.solde)}</td>
                <td className="px-3 py-2">{c.iban || "—"}</td>
                <td className="px-3 py-2">{c.solde > 0 ? <button disabled={busy} className={`${BTN} bg-gold text-navy-900`} onClick={() => reverser(c)} data-testid={`admin-tunnels-reverser-${c.user_id}`}><Banknote size={12} className="inline" /> Marquer reversé</button> : null}</td>
              </tr>
            ))}
            {!d.createurs.length ? <tr><td colSpan={9} className="px-3 py-4 text-center opacity-60">Aucune vente de tunnel pour l'instant.</td></tr> : null}
          </tbody>
        </table>
      </GlassCard>
    </div>
  );
}
