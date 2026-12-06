"use client";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "~/espace-pro/lib/toast";
import { Archive, CalendarClock, Check, Loader2, MessageCircle, Plus, Search, Send, Star, Store, Tag, Trash2, Users, X } from "lucide-react";
import { GlassCard } from "~/espace-pro/composants/GlassCard";
import { call } from "~/espace-pro/lib/api";

/* Espace vendeur — offre Marketplace (2026-12-06) : boutiques (0 à N), clients du vendeur, messagerie directe.
   Toutes les règles (propriété des boutiques, option payante, confidentialité des clients) sont appliquées par le serveur. */

const CHAMP = "w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm text-offwhite outline-none focus:border-gold/50";
const BTN = "rounded-xl px-3 py-2 text-xs font-semibold transition disabled:opacity-60";
const euros = (n) => `${Number(n || 0).toFixed(2).replace(".", ",")} €`;
const date = (iso) => (iso ? new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }) : "—");
const heure = (iso) => (iso ? new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");

function erreur(e) {
  toast.error(e.message, e.erreurs && e.erreurs.length ? { description: e.erreurs.join(" · ") } : undefined);
}

export const MODALITES = { en_ligne: "En ligne (visio, téléphone)", sur_place: "Sur place (chez le vendeur)", domicile: "À domicile (chez le client)" };

// ═══════════════ Boutiques ═══════════════
const BOUTIQUE_VIDE = { nom: "", description: "", email_contact: "", telephone: "", site: "", logo: "" };
const STATUT_BOUTIQUE = { active: ["Active", "bg-emerald-400/15 text-emerald-300"], suspendue: ["Suspendue par Zayado", "bg-rose-400/15 text-rose-300"], archivee: ["Archivée", "bg-white/10 text-offwhite/60"] };

export function BoutiquesVendeur({ onChange }) {
  const [items, setItems] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const charger = useCallback(() => call("/vendeur/boutiques").then((r) => setItems(r.items)).catch(erreur), []);
  useEffect(() => { charger(); }, [charger]);
  const agir = async (fn, ok) => {
    setBusy(true);
    try { await fn(); if (ok) toast.success(ok); await charger(); onChange && onChange(); } catch (e) { erreur(e); } finally { setBusy(false); }
  };
  const enregistrer = () => agir(async () => {
    const corps = { ...BOUTIQUE_VIDE, ...form };
    delete corps.id;
    if (form.id) await call(`/vendeur/boutiques/${form.id}`, "PUT", corps);
    else await call("/vendeur/boutiques", "POST", corps);
    setForm(null);
  }, "Boutique enregistrée");

  if (!items) return <Loader2 className="animate-spin text-gold" />;
  return (
    <div className="space-y-3" data-testid="vendeur-boutiques">
      <GlassCard className="space-y-1">
        <p className="flex items-center gap-2 text-sm font-semibold text-offwhite"><Store size={15} className="text-gold" /> Mes boutiques</p>
        <p className="text-xs text-offwhite/60">Une boutique regroupe des produits et des services sous un même nom. Vous pouvez en avoir plusieurs (par exemple une par univers). La boutique principale reçoit les fiches pour lesquelles aucune boutique n'est choisie.</p>
      </GlassCard>
      {!form && <button onClick={() => setForm({ ...BOUTIQUE_VIDE })} className={`${BTN} inline-flex items-center gap-1.5 bg-gold text-navy-900`} data-testid="boutique-nouvelle"><Plus size={14} /> Nouvelle boutique</button>}
      {form && (
        <GlassCard className="space-y-3" data-testid="boutique-form">
          <div className="grid gap-3 sm:grid-cols-2">
            {[["nom", "Nom de la boutique *"], ["email_contact", "E-mail de contact"], ["telephone", "Téléphone"], ["site", "Site web (https://…)"]].map(([k, l]) => (
              <div key={k}><label className="mb-1 block text-[11px] text-offwhite/70">{l}</label>
                <input className={CHAMP} value={form[k] || ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} data-testid={`boutique-${k}`} /></div>
            ))}
            <div className="sm:col-span-2"><label className="mb-1 block text-[11px] text-offwhite/70">Présentation</label>
              <textarea rows={3} className={CHAMP} value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          </div>
          <div className="flex gap-2">
            <button disabled={busy || (form.nom || "").trim().length < 2} onClick={enregistrer} className={`${BTN} bg-gold text-navy-900`} data-testid="boutique-enregistrer">Enregistrer</button>
            <button onClick={() => setForm(null)} className={`${BTN} border border-white/15 text-offwhite/80`}>Annuler</button>
          </div>
        </GlassCard>
      )}
      {items.length === 0 && !form && <p className="text-sm text-offwhite/55">Aucune boutique pour l'instant. Créez-en une pour mettre vos produits et services en vente.</p>}
      {items.map((b) => {
        const [label, cls] = STATUT_BOUTIQUE[b.statut] || STATUT_BOUTIQUE.active;
        return (
          <GlassCard key={b.id} className="space-y-2" data-testid="boutique-carte">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-offwhite">{b.nom}</p>
              {b.principale && <span className="inline-flex items-center gap-1 rounded-full bg-gold/15 px-2.5 py-0.5 text-[10px] font-semibold text-gold"><Star size={10} /> Principale</span>}
              <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${cls}`}>{label}</span>
              <span className="ml-auto text-xs text-offwhite/60">{b.fiches.total} fiche(s) · {b.fiches.en_ligne} en ligne</span>
            </div>
            {b.description && <p className="text-xs text-offwhite/60">{b.description}</p>}
            <p className="text-[11px] text-offwhite/45">Adresse publique : /store/{b.slug}</p>
            <div className="flex flex-wrap gap-2">
              {b.statut !== "suspendue" && <button className={`${BTN} border border-white/15 text-offwhite/80`} onClick={() => setForm({ ...b })}>Modifier</button>}
              {b.statut === "active" && !b.principale && <button disabled={busy} className={`${BTN} border border-white/15 text-offwhite/80`} onClick={() => agir(() => call(`/vendeur/boutiques/${b.id}/principale`, "POST"), "Boutique principale changée")}><Star size={12} className="mr-1 inline" />Rendre principale</button>}
              {b.statut === "active" && !b.principale && <button disabled={busy} className={`${BTN} border border-white/15 text-offwhite/80`}
                onClick={() => window.confirm(`Archiver « ${b.nom} » ? Ses fiches en ligne repasseront en brouillon (rien n'est supprimé).`) && agir(() => call(`/vendeur/boutiques/${b.id}/archiver`, "POST"), "Boutique archivée")}><Archive size={12} className="mr-1 inline" />Archiver</button>}
              {b.statut === "archivee" && <button disabled={busy} className={`${BTN} border border-white/15 text-offwhite/80`} onClick={() => agir(() => call(`/vendeur/boutiques/${b.id}/reactiver`, "POST"), "Boutique réactivée")}>Réactiver</button>}
            </div>
          </GlassCard>
        );
      })}
    </div>
  );
}

// ═══════════════ Clients du vendeur ═══════════════
export function ClientsVendeur({ onEcrire }) {
  const [liste, setListe] = useState(null);
  const [q, setQ] = useState("");
  const [etiquette, setEtiquette] = useState("");
  const [fiche, setFiche] = useState(null);
  const [note, setNote] = useState({ note: "", etiquettes: "" });
  const charger = useCallback(() => {
    const p = new URLSearchParams();
    if (q.trim()) p.set("q", q.trim());
    if (etiquette) p.set("etiquette", etiquette);
    return call(`/vendeur/clients?${p}`).then(setListe).catch(erreur);
  }, [q, etiquette]);
  useEffect(() => { const t = setTimeout(charger, 250); return () => clearTimeout(t); }, [charger]);
  const ouvrir = async (id) => {
    try {
      const c = await call(`/vendeur/clients/${id}`);
      setFiche(c);
      setNote({ note: c.note || "", etiquettes: (c.etiquettes || []).join(", ") });
    } catch (e) { erreur(e); }
  };
  const enregistrerNote = async () => {
    try {
      await call(`/vendeur/clients/${fiche.id}/note`, "PUT", { note: note.note, etiquettes: note.etiquettes.split(",").map((s) => s.trim()).filter(Boolean) });
      toast.success("Note enregistrée");
      await ouvrir(fiche.id); await charger();
    } catch (e) { erreur(e); }
  };

  if (!liste) return <Loader2 className="animate-spin text-gold" />;
  if (fiche) {
    return (
      <div className="space-y-3" data-testid="vendeur-client-fiche">
        <button onClick={() => setFiche(null)} className="text-[13px] font-medium text-offwhite/70 hover:text-offwhite">← Tous mes clients</button>
        <GlassCard className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-lg font-semibold text-offwhite">{fiche.nom}</p>
            <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${fiche.statut === "client" ? "bg-emerald-400/15 text-emerald-300" : "bg-sky-400/15 text-sky-300"}`}>{fiche.statut === "client" ? "Client" : "Prospect (a écrit, pas encore acheté)"}</span>
            {fiche.ville && <span className="text-xs text-offwhite/60">{fiche.ville}</span>}
          </div>
          <p className="text-sm text-offwhite/80">{fiche.commandes} commande(s) · {euros(fiche.total)} · dernière le {date(fiche.derniere_commande)}</p>
          {fiche.messagerie
            ? <button onClick={() => onEcrire && onEcrire(fiche)} className={`${BTN} inline-flex items-center gap-1.5 bg-gold text-navy-900`} disabled={!fiche.conversation_id} title={fiche.conversation_id ? "" : "Le client doit vous écrire en premier depuis la Marketplace."}><MessageCircle size={13} /> {fiche.conversation_id ? "Ouvrir la conversation" : "Aucune conversation pour l'instant"}</button>
            : <p className="text-[11px] text-offwhite/50">Pour échanger avec vos clients, activez la messagerie directe (onglet Messages).</p>}
        </GlassCard>
        <GlassCard className="space-y-2">
          <p className="text-sm font-semibold text-offwhite">Note privée</p>
          <textarea rows={3} className={CHAMP} value={note.note} onChange={(e) => setNote({ ...note, note: e.target.value })} placeholder="Visible par vous seul" data-testid="client-note" />
          <input className={CHAMP} value={note.etiquettes} onChange={(e) => setNote({ ...note, etiquettes: e.target.value })} placeholder="Étiquettes, séparées par des virgules (ex. VIP, B2B)" />
          <button onClick={enregistrerNote} className={`${BTN} bg-gold text-navy-900`}>Enregistrer</button>
        </GlassCard>
        <GlassCard className="space-y-2">
          <p className="text-sm font-semibold text-offwhite">Achats</p>
          {(fiche.achats || []).length === 0 && <p className="text-xs text-offwhite/55">Aucun achat pour l'instant.</p>}
          {(fiche.achats || []).map((a, i) => (
            <div key={i} className="flex flex-wrap items-center gap-2 border-t border-white/5 pt-2 text-xs text-offwhite/80">
              <span className="font-semibold">N° {a.commande}</span><span>{a.quantite} × {a.titre}</span>
              <span className="text-offwhite/50">{a.boutique}</span><span className="ml-auto">{euros(a.total)} · {date(a.payee_le)}</span>
            </div>
          ))}
        </GlassCard>
      </div>
    );
  }
  return (
    <div className="space-y-3" data-testid="vendeur-clients">
      <GlassCard className="space-y-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-offwhite"><Users size={15} className="text-gold" /> Mes clients</p>
        <p className="text-xs text-offwhite/60">Les personnes qui ont acheté dans vos boutiques, et celles qui vous ont écrit. Pour protéger leur vie privée, leur e-mail n'est pas affiché : l'adresse de livraison reste dans chaque commande.</p>
        <div className="grid gap-2 text-center sm:grid-cols-2">
          <div className="rounded-xl bg-white/5 p-3"><p className="text-xl font-bold text-gold">{liste.total}</p><p className="text-[11px] text-offwhite/60">clients et prospects</p></div>
          <div className="rounded-xl bg-white/5 p-3"><p className="text-xl font-bold text-gold">{euros(liste.chiffre)}</p><p className="text-[11px] text-offwhite/60">ventes payées</p></div>
        </div>
      </GlassCard>
      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1"><Search size={14} className="absolute left-3 top-2.5 text-offwhite/40" />
          <input className={`${CHAMP} pl-8`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Rechercher un client, une ville, une note…" data-testid="clients-recherche" /></div>
        {liste.etiquettes.length > 0 && (
          <select className={`${CHAMP} w-auto`} value={etiquette} onChange={(e) => setEtiquette(e.target.value)}>
            <option value="" className="bg-navy-800">Toutes les étiquettes</option>
            {liste.etiquettes.map((e) => <option key={e} value={e} className="bg-navy-800">{e}</option>)}
          </select>
        )}
      </div>
      {liste.items.length === 0 && <p className="text-sm text-offwhite/55">Aucun client pour l'instant : ils apparaîtront ici après leur premier achat ou leur premier message.</p>}
      {liste.items.map((c) => (
        <button key={c.id} onClick={() => ouvrir(c.id)} className="block w-full text-left" data-testid="client-ligne">
          <GlassCard className="flex flex-wrap items-center gap-2 !p-4 hover:border-gold/40">
            <p className="font-semibold text-offwhite">{c.nom}</p>
            {c.statut === "prospect" && <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-semibold text-sky-300">Prospect</span>}
            {c.etiquettes.map((e) => <span key={e} className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-offwhite/70"><Tag size={9} />{e}</span>)}
            <span className="text-xs text-offwhite/50">{c.ville}</span>
            <span className="ml-auto text-xs text-offwhite/70">{c.commandes} commande(s) · {euros(c.total)}</span>
          </GlassCard>
        </button>
      ))}
    </div>
  );
}

// ═══════════════ Messagerie directe (option payante) ═══════════════
function OptionMessagerie({ option, onDemande }) {
  const [busy, setBusy] = useState(false);
  const demander = async () => {
    setBusy(true);
    try { await call("/vendeur/options/chat/demander", "POST"); toast.success("Demande envoyée à l'équipe Zayado"); onDemande(); } catch (e) { erreur(e); } finally { setBusy(false); }
  };
  if (option.actif) {
    return <p className="text-xs text-emerald-300"><Check size={12} className="mr-1 inline" />Messagerie directe active{option.jusqu_au ? ` jusqu'au ${date(option.jusqu_au)}` : ""} : vos clients peuvent vous écrire depuis vos fiches et vos boutiques.</p>;
  }
  return (
    <GlassCard gold className="space-y-2" data-testid="option-messagerie">
      <p className="text-sm font-semibold text-offwhite">Messagerie directe avec vos clients</p>
      <p className="text-xs text-offwhite/70">Un bouton « Contacter le vendeur » apparaît sur vos fiches et vos boutiques ; vous répondez ici. C'est un service payant de la Marketplace, activé par l'équipe Zayado.</p>
      {option.statut === "demande"
        ? <p className="text-xs text-amber-300">Demande envoyée le {date(option.demande_le)} : l'équipe Zayado revient vers vous.</p>
        : <button disabled={busy} onClick={demander} className={`${BTN} bg-gold text-navy-900`} data-testid="option-messagerie-demander">Demander l'activation</button>}
      {option.statut === "inactif" && option.motif && <p className="text-[11px] text-offwhite/50">{option.motif}</p>}
    </GlassCard>
  );
}

export function Conversation({ id, onRetour, titre }) {
  const [data, setData] = useState(null);
  const [texte, setTexte] = useState("");
  const [busy, setBusy] = useState(false);
  const bas = useRef(null);
  const lire = useCallback(() => call(`/marketplace/conversations/${id}/messages`).then(setData).catch(erreur), [id]);
  useEffect(() => { lire(); const t = setInterval(lire, 5000); return () => clearInterval(t); }, [lire]);
  useEffect(() => { bas.current && bas.current.scrollIntoView({ block: "end" }); }, [data && data.items.length]);
  const envoyer = async () => {
    if (!texte.trim()) return;
    setBusy(true);
    try { await call(`/marketplace/conversations/${id}/messages`, "POST", { texte }); setTexte(""); await lire(); } catch (e) { erreur(e); } finally { setBusy(false); }
  };
  if (!data) return <Loader2 className="animate-spin text-gold" />;
  const c = data.conversation;
  return (
    <div className="space-y-3" data-testid="conversation">
      <button onClick={onRetour} className="text-[13px] font-medium text-offwhite/70 hover:text-offwhite">← Toutes les conversations</button>
      <GlassCard className="space-y-3">
        <div><p className="font-semibold text-offwhite">{titre || c.client?.nom}</p><p className="text-xs text-offwhite/55">{c.sujet}{c.boutique ? ` · ${c.boutique.nom}` : ""}</p></div>
        <div className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
          {data.items.map((m) => (
            <div key={m.id} className={`flex ${m.moi ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-sm ${m.moi ? "bg-gold text-navy-900" : "bg-white/10 text-offwhite"}`}>
                {m.texte}<p className={`mt-1 text-[10px] ${m.moi ? "text-navy-900/60" : "text-offwhite/45"}`}>{heure(m.cree_le)}</p>
              </div>
            </div>
          ))}
          <div ref={bas} />
        </div>
        {c.ouverte ? (
          <div className="flex gap-2">
            <textarea rows={2} maxLength={2000} className={CHAMP} value={texte} onChange={(e) => setTexte(e.target.value)} placeholder="Votre réponse…" data-testid="conversation-texte"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); envoyer(); } }} />
            <button disabled={busy || !texte.trim()} onClick={envoyer} className={`${BTN} self-end bg-gold text-navy-900`} data-testid="conversation-envoyer"><Send size={14} /></button>
          </div>
        ) : <p className="text-xs text-offwhite/55">La messagerie directe n'est pas active : l'historique reste lisible, mais l'envoi est fermé.</p>}
      </GlassCard>
    </div>
  );
}

export function MessagerieVendeur({ ouvrirId, onOuvert }) {
  const [liste, setListe] = useState(null);
  const [option, setOption] = useState(null);
  const [ouverte, setOuverte] = useState(ouvrirId || null);
  const charger = useCallback(async () => {
    try {
      const [l, o] = await Promise.all([call("/vendeur/conversations"), call("/vendeur/options")]);
      setListe(l); setOption(o.chat);
    } catch (e) { erreur(e); }
  }, []);
  useEffect(() => { charger(); }, [charger]);
  useEffect(() => { if (ouvrirId) { setOuverte(ouvrirId); onOuvert && onOuvert(); } }, [ouvrirId, onOuvert]);
  if (ouverte) return <Conversation id={ouverte} onRetour={() => { setOuverte(null); charger(); }} />;
  if (!liste || !option) return <Loader2 className="animate-spin text-gold" />;
  return (
    <div className="space-y-3" data-testid="vendeur-messages">
      <OptionMessagerie option={option} onDemande={charger} />
      {liste.items.length === 0 && <p className="text-sm text-offwhite/55">Aucune conversation pour l'instant.</p>}
      {liste.items.map((c) => (
        <button key={c.id} onClick={() => setOuverte(c.id)} className="block w-full text-left" data-testid="conversation-ligne">
          <GlassCard className="!p-4 hover:border-gold/40">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-offwhite">{c.client?.nom}</p>
              <span className="text-xs text-offwhite/50">{c.sujet}{c.boutique ? ` · ${c.boutique.nom}` : ""}</span>
              {c.non_lus > 0 && <span className="rounded-full bg-gold px-2 py-0.5 text-[10px] font-bold text-navy-900">{c.non_lus}</span>}
              <span className="ml-auto text-[11px] text-offwhite/45">{heure(c.maj_le)}</span>
            </div>
            <p className="mt-1 truncate text-xs text-offwhite/60">{c.dernier_extrait}</p>
          </GlassCard>
        </button>
      ))}
    </div>
  );
}

// ═══════════════ Rendez-vous (2026-12-06) ═══════════════
// Le vendeur règle ses horaires de la semaine et ses absences ; le serveur en déduit les créneaux proposés aux clients
// (durée du service, délai de prévenance, horizon). Un créneau n'est pris qu'une fois la commande payée.
const JOURS_FR = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"];
const STATUT_RDV = {
  confirme: ["Confirmé", "bg-emerald-400/15 text-emerald-300"],
  en_attente: ["En attente de paiement", "bg-amber-400/15 text-amber-300"],
  annule: ["Annulé", "bg-rose-400/15 text-rose-300"],
  realise: ["Réalisé", "bg-sky-400/15 text-sky-300"],
};
const ABSENCE_VIDE = { du: "", au: "", motif: "" };

export function AgendaVendeur() {
  const [agenda, setAgenda] = useState(null);
  const [plages, setPlages] = useState([]);
  const [modifie, setModifie] = useState(false);
  const [absence, setAbsence] = useState(ABSENCE_VIDE);
  const [periode, setPeriode] = useState("avenir");
  const [rdv, setRdv] = useState(null);
  const [busy, setBusy] = useState(false);

  const chargerAgenda = useCallback(() => call("/vendeur/agenda").then((r) => { setAgenda(r); setPlages(r.disponibilites); setModifie(false); }).catch(erreur), []);
  const chargerRdv = useCallback(() => { setRdv(null); return call(`/vendeur/rendez-vous?periode=${periode}`).then((r) => setRdv(r.items)).catch(erreur); }, [periode]);
  useEffect(() => { chargerAgenda(); }, [chargerAgenda]);
  useEffect(() => { chargerRdv(); }, [chargerRdv]);

  const agir = async (fn, ok) => {
    setBusy(true);
    try { await fn(); if (ok) toast.success(ok); } catch (e) { erreur(e); } finally { setBusy(false); }
  };
  const changer = (i, champ, v) => { setPlages(plages.map((p, k) => (k === i ? { ...p, [champ]: v } : p))); setModifie(true); };
  const ajouterPlage = (jour) => { setPlages([...plages, { jour, debut: "09:00", fin: "12:00" }]); setModifie(true); };
  const retirerPlage = (i) => { setPlages(plages.filter((_, k) => k !== i)); setModifie(true); };
  const enregistrerPlages = () => agir(async () => {
    const r = await call("/vendeur/agenda/disponibilites", "PUT", { items: plages.map((p) => ({ jour: Number(p.jour), debut: p.debut, fin: p.fin })) });
    setAgenda(r); setPlages(r.disponibilites); setModifie(false);
  }, "Horaires enregistrés");
  const ajouterAbsence = () => agir(async () => {
    // Journées entières, heure locale du navigateur (le serveur stocke en UTC).
    const debut = new Date(`${absence.du}T00:00:00`); const fin = new Date(`${absence.au || absence.du}T23:59:59`);
    await call("/vendeur/agenda/absences", "POST", { debut: debut.toISOString(), fin: fin.toISOString(), motif: absence.motif });
    setAbsence(ABSENCE_VIDE); await chargerAgenda();
  }, "Absence ajoutée");
  const supprimerAbsence = (a) => agir(async () => { await call(`/vendeur/agenda/absences/${a.id}`, "DELETE"); await chargerAgenda(); }, "Absence supprimée");
  const annuler = (r) => {
    const motif = window.prompt("Motif de l'annulation (envoyé au client) :", "");
    if (motif === null) return;
    if (!motif.trim()) { toast.error("Le motif est obligatoire : il est envoyé au client."); return; }
    agir(async () => { await call(`/vendeur/rendez-vous/${r.id}/annuler`, "POST", { motif }); await chargerRdv(); }, "Rendez-vous annulé, le client est prévenu");
  };
  const realise = (r) => agir(async () => { await call(`/vendeur/rendez-vous/${r.id}/realise`, "POST"); await chargerRdv(); }, "Rendez-vous marqué réalisé");

  if (!agenda) return <Loader2 className="animate-spin text-gold" />;
  return (
    <div className="space-y-3" data-testid="vendeur-agenda">
      <GlassCard className="space-y-1">
        <p className="flex items-center gap-2 text-sm font-semibold text-offwhite"><CalendarClock size={15} className="text-gold" /> Rendez-vous</p>
        <p className="text-xs text-offwhite/60">Indiquez vos horaires de la semaine et vos absences. Pour chaque service où la « prise de rendez-vous en ligne » est cochée, vos clients choisissent un créneau libre sur la fiche ; il est confirmé dès que la commande est payée. Heures du fuseau {agenda.fuseau}.</p>
      </GlassCard>

      <GlassCard className="space-y-2" data-testid="agenda-horaires">
        <p className="text-sm font-semibold text-offwhite">Mes horaires de la semaine</p>
        {JOURS_FR.map((nom, jour) => {
          const duJour = plages.map((p, i) => [p, i]).filter(([p]) => Number(p.jour) === jour);
          return (
            <div key={jour} className="flex flex-wrap items-center gap-2 border-t border-white/5 pt-2 text-xs">
              <span className="w-20 font-semibold text-offwhite/80">{nom}</span>
              {duJour.length === 0 && <span className="text-offwhite/40">Fermé</span>}
              {duJour.map(([p, i]) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1">
                  <input type="time" step={900} className="bg-transparent text-offwhite outline-none" value={p.debut} onChange={(e) => changer(i, "debut", e.target.value)} data-testid="agenda-plage-debut" />
                  <span>–</span>
                  <input type="time" step={900} className="bg-transparent text-offwhite outline-none" value={p.fin} onChange={(e) => changer(i, "fin", e.target.value)} data-testid="agenda-plage-fin" />
                  <button onClick={() => retirerPlage(i)} className="ml-1 text-rose-300" aria-label="Retirer la plage"><X size={12} /></button>
                </span>
              ))}
              <button onClick={() => ajouterPlage(jour)} className="inline-flex items-center gap-1 text-gold" data-testid={`agenda-ajouter-${jour}`}><Plus size={12} /> plage</button>
            </div>
          );
        })}
        <button disabled={busy || !modifie} onClick={enregistrerPlages} className={`${BTN} bg-gold text-navy-900`} data-testid="agenda-enregistrer">Enregistrer mes horaires</button>
      </GlassCard>

      <GlassCard className="space-y-2" data-testid="agenda-absences">
        <p className="text-sm font-semibold text-offwhite">Absences et congés</p>
        <div className="flex flex-wrap items-end gap-2 text-xs">
          <label>Du<br /><input type="date" className={`${CHAMP} w-40`} value={absence.du} onChange={(e) => setAbsence({ ...absence, du: e.target.value })} data-testid="absence-du" /></label>
          <label>Au (inclus)<br /><input type="date" className={`${CHAMP} w-40`} value={absence.au} min={absence.du} onChange={(e) => setAbsence({ ...absence, au: e.target.value })} data-testid="absence-au" /></label>
          <label className="min-w-[12rem] flex-1">Motif (privé)<br /><input className={CHAMP} maxLength={200} value={absence.motif} onChange={(e) => setAbsence({ ...absence, motif: e.target.value })} /></label>
          <button disabled={busy || !absence.du} onClick={ajouterAbsence} className={`${BTN} bg-gold text-navy-900`} data-testid="absence-ajouter">Ajouter</button>
        </div>
        {agenda.absences.length === 0 ? <p className="text-xs text-offwhite/45">Aucune absence à venir.</p> : agenda.absences.map((a) => (
          <div key={a.id} className="flex items-center gap-2 border-t border-white/5 pt-1.5 text-xs" data-testid="absence-ligne">
            <span>{date(a.debut)} → {date(a.fin)}</span><span className="text-offwhite/50">{a.motif}</span>
            <button onClick={() => supprimerAbsence(a)} className="ml-auto text-rose-300" aria-label="Supprimer l'absence"><Trash2 size={13} /></button>
          </div>
        ))}
      </GlassCard>

      <GlassCard className="space-y-2" data-testid="agenda-rendez-vous">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-offwhite">Mes rendez-vous</p>
          <span className="ml-auto flex gap-1">
            {[["avenir", "À venir"], ["passes", "Passés"]].map(([k, l]) => (
              <button key={k} onClick={() => setPeriode(k)} className={`${BTN} ${periode === k ? "bg-gold text-navy-900" : "border border-white/15 text-offwhite"}`}>{l}</button>
            ))}
          </span>
        </div>
        {!rdv ? <Loader2 className="animate-spin text-gold" /> : rdv.length === 0 ? <p className="text-xs text-offwhite/45">{periode === "avenir" ? "Aucun rendez-vous à venir." : "Aucun rendez-vous passé."}</p> : rdv.map((r) => {
          const [lib, cls] = STATUT_RDV[r.statut] || [r.statut, "bg-white/10"];
          return (
            <div key={r.id} className="flex flex-wrap items-center gap-2 border-t border-white/5 pt-2 text-xs" data-testid="agenda-rdv">
              <span className="font-semibold text-offwhite">{r.debut_local}</span>
              <span>{r.titre}</span>
              <span className="text-offwhite/60">· {r.client_nom} · {MODALITES[r.modalite] || r.modalite}</span>
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${cls}`}>{lib}</span>
              {r.note_client && <span className="w-full text-offwhite/50">« {r.note_client} »</span>}
              {r.statut === "annule" && r.motif_annulation && <span className="w-full text-offwhite/45">Annulé par {r.annule_par === "vendeur" ? "vous" : "le client"} : {r.motif_annulation}</span>}
              <span className="ml-auto flex gap-1">
                {r.statut === "confirme" && new Date(r.debut) <= new Date() && <button disabled={busy} onClick={() => realise(r)} className={`${BTN} border border-white/15 text-offwhite`}><Check size={12} className="inline" /> Réalisé</button>}
                {["confirme", "en_attente"].includes(r.statut) && new Date(r.fin) >= new Date() && <button disabled={busy} onClick={() => annuler(r)} className={`${BTN} border border-rose-400/30 text-rose-300`} data-testid="agenda-rdv-annuler">Annuler</button>}
              </span>
            </div>
          );
        })}
      </GlassCard>
    </div>
  );
}
