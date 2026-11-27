/* oxlint-disable react/only-export-components -- module partagé des pages Connexion / Inscription : composants, hooks et constantes */
// Éléments communs aux deux pages d'authentification : Connexion (/login) et Création de compte (/inscription).
// Repris tels quels de l'ancienne page Login (comportement identique) : carrousel, boutons Google / Microsoft /
// TheSustain, consentement, redirection après connexion (enter), retour de la fenêtre Teams.
import { accueilPro, chargerEspace, oublierEspace, setEspace } from "@/zy/lib/espace";
import { lireInvitation, urlRejoindre } from "@/zy/lib/invitationEquipe";
import { oublierAbonnement } from "@/zy/lib/acces";
import React, { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Loader2, ShieldCheck, Server, Lock, HeartHandshake } from "lucide-react";
import { GlassCard } from "@/zy/components/kairos/GlassCard";
import { useMarque, logoApp } from "@/zy/lib/marque";
import { oauthStart, setToken, fetchState, getToken, fetchLoginCarousel, mediaUrl, fetchMoi, fetchAbonnement } from "@/zy/lib/kairosApi";

// Zayado ouvert dans un onglet Microsoft Teams (ou toute iframe) : les pages de
// connexion Google / Microsoft refusent l'affichage en iframe, on les ouvre donc
// dans une fenêtre, qui renvoie le jeton à l'onglet puis se ferme.
export const DANS_TEAMS = (() => {
  try {
    if (new URLSearchParams(window.location.search).get("teams") === "1") sessionStorage.setItem("zayado_teams", "1");
    return window.self !== window.top || sessionStorage.getItem("zayado_teams") === "1";
  } catch { return true; }
})();

export const PREVIEW = typeof window !== "undefined" && /(localhost|127\.0\.0\.1)/i.test(window.location.hostname);

export const OAUTH_LABELS = { google: "Google", microsoft: "Microsoft", thesustain: "TheSustain" };

export function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34.6 6.1 29.6 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 19 13 24 13c3 0 5.8 1.1 7.9 3l5.7-5.7C34.6 6.1 29.6 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.5 0 10.4-2.1 14.1-5.5l-6.5-5.5C29.6 34.9 26.9 36 24 36c-5.2 0-9.6-3.3-11.2-8l-6.6 5.1C9.6 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.5l6.5 5.5C41.4 36.8 44 31 44 24c0-1.3-.1-2.3-.4-3.5z" /></svg>
  );
}
export function MicrosoftIcon() {
  return (<svg width="16" height="16" viewBox="0 0 23 23" aria-hidden><path fill="#f35325" d="M1 1h10v10H1z" /><path fill="#81bc06" d="M12 1h10v10H12z" /><path fill="#05a6f0" d="M1 12h10v10H1z" /><path fill="#ffba08" d="M12 12h10v10H12z" /></svg>);
}

// Carrousel de présentation (panneau gauche) — images de marque validées.
const SLIDES_LOGIN = [
  { img: "https://images.unsplash.com/photo-1526916027372-0c0852cef5d3?crop=entropy&cs=srgb&fm=jpg&ixid=M3w3NTY2NzV8MHwxfHNlYXJjaHw0fHxtZWRpdGF0aW9uJTIwZW50cmVwcmVuZXVyJTIwY2FsbSUyMGZvY3VzJTIwcmVmbGVjdGlvbnxlbnwwfHx8fDE3OTA0NzUwOTd8MA&ixlib=rb-4.1.0&q=85",
    titre: "Pilote ton activité avec clarté", texte: "Priorités, chiffre d'affaires et décisions — rassemblés au même endroit, chaque matin." },
  { img: "https://images.unsplash.com/photo-1781905136236-b6fbd49a45e8?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODl8MHwxfHNlYXJjaHwzfHxwZWFjZWZ1bCUyMG5hdHVyZSUyMHNhbmN0dWFyeSUyMHNlcmVuZSUyMGxhbmRzY2FwZXxlbnwwfHx8fDE3OTA0NzUwOTd8MA&ixlib=rb-4.1.0&q=85",
    titre: "Ton bien-être d'abord", texte: "Un copilote qui s'adapte à ton énergie réelle, jamais l'inverse." },
  { img: "https://images.unsplash.com/photo-1786294972879-8c8511aa0ab6?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NTYxODl8MHwxfHNlYXJjaHw0fHxwZWFjZWZ1bCUyMG5hdHVyZSUyMHNhbmN0dWFyeSUyMHNlcmVuZSUyMGxhbmRzY2FwZXxlbnwwfHx8fDE3OTA0NzUwOTd8MA&ixlib=rb-4.1.0&q=85",
    titre: "Entreprends avec sens", texte: "Vision, valeurs et équilibre — ta vie ne tient pas dans un tableur." },
];

// Bandeau mobile : 1re slide de la config admin (image ou vidéo), repli local sinon.
function BanniereMobile() {
  const [slide, setSlide] = useState(null);
  useEffect(() => {
    fetchLoginCarousel()
      .then((d) => { if (Array.isArray(d?.slides) && d.slides.length) setSlide(d.slides[0]); })
      .catch(() => {});
  }, []);
  const src = slide ? mediaUrl(slide.src) : SLIDES_LOGIN[0].img;
  const titre = slide?.titre || "Entreprendre avec sens, clarté et équilibre.";
  return (
    <div className="relative mb-4 h-36 overflow-hidden rounded-3xl lg:hidden" data-testid="login-carousel-mobile">
      {slide?.type === "video"
        ? <video src={src} autoPlay muted loop playsInline aria-hidden className="h-full w-full object-cover" />
        : <img src={src} alt="" aria-hidden className="h-full w-full object-cover" />}
      <div className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(13,24,56,0.25), rgba(13,24,56,0.75))" }} />
      <p className="absolute bottom-3 left-4 right-4 font-display text-lg font-bold text-white">{titre}</p>
    </div>
  );
}

// Voile selon le réglage admin (léger / moyen / fort).
const VOILES = {
  leger: "linear-gradient(180deg, rgba(13,24,56,0.35) 0%, rgba(13,24,56,0.12) 40%, rgba(13,24,56,0.62) 100%)",
  moyen: "linear-gradient(180deg, rgba(13,24,56,0.55) 0%, rgba(13,24,56,0.22) 40%, rgba(13,24,56,0.85) 100%)",
  fort: "linear-gradient(180deg, rgba(13,24,56,0.72) 0%, rgba(13,24,56,0.45) 40%, rgba(13,24,56,0.93) 100%)",
};

function CarouselLogin({ logo = true }) {
  const [i, setI] = useState(0);
  const marque = useMarque();
  // Slides pilotées par l'admin (Contenu → Carrousel login) ; repli local si l'API ne répond pas.
  const [slides, setSlides] = useState(SLIDES_LOGIN);
  useEffect(() => {
    fetchLoginCarousel()
      .then((d) => { if (Array.isArray(d?.slides) && d.slides.length) setSlides(d.slides); })
      .catch(() => {});
  }, []);
  useEffect(() => {
    const t = setInterval(() => setI((v) => (v + 1) % slides.length), 5000);
    return () => clearInterval(t);
  }, [slides.length]);
  const s = slides[i % slides.length];
  const st = s.style || {};
  const centre = st.position === "centre";
  return (
    <div className="relative hidden w-[46%] shrink-0 overflow-hidden lg:block" data-testid="login-carousel">
      {slides.map((sl, idx) => (
        sl.type === "video" ? (
          <video key={idx} src={mediaUrl(sl.src)} autoPlay muted loop playsInline aria-hidden
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${idx === i % slides.length ? "opacity-100" : "opacity-0"}`} />
        ) : (
          <img key={idx} src={mediaUrl(sl.src || sl.img)} alt="" aria-hidden onError={(e) => { e.currentTarget.style.visibility = "hidden"; }}
            className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 ${idx === i % slides.length ? "opacity-100" : "opacity-0"}`} />
        )
      ))}
      <div className="absolute inset-0" style={{ background: VOILES[st.voile] || VOILES.moyen }} />
      {logo ? <img src={logoApp(marque, "/logo-app.png")} alt="" aria-hidden onError={(e) => { e.currentTarget.style.display = "none"; }} className="absolute left-8 top-8 h-10 w-auto object-contain" /> : null}
      <div className={`absolute inset-x-8 ${centre ? "top-1/2 -translate-y-1/2" : "bottom-10"}`}>
        <p className={`font-display font-bold text-white ${st.taille === "grand" ? "text-4xl xl:text-5xl" : "text-3xl xl:text-4xl"}`} data-testid="login-carousel-titre">{s.titre}</p>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-white/85" data-testid="login-carousel-texte">{s.description || s.texte}</p>
        <div className="mt-6 flex gap-2">
          {slides.map((_, idx) => (
            <button key={idx} onClick={() => setI(idx)} aria-label={`Présentation ${idx + 1}`} data-testid={`login-carousel-dot-${idx}`}
              className={`h-1.5 rounded-full transition-all ${idx === i % slides.length ? "w-8 bg-[#DEC2A3]" : "w-3 bg-white/40 hover:bg-white/60"}`} />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Mise en page commune : voile de redirection OAuth, carrousel à gauche, carte à droite, pied de confiance. */
export function CadreAuth({ redirecting, children, testid = "login-card", carte = true, banniereMobile = true, pied = true, largeur = "max-w-md", logoCarrousel = true }) {
  return (
    <div className="zayado-blue flex min-h-screen">
      {redirecting && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-navy-900/80 backdrop-blur-sm" data-testid="login-oauth-overlay">
          <Loader2 size={32} className="animate-spin text-gold" />
          <p className="text-sm text-offwhite/80">Redirection vers {redirecting}…</p>
        </div>
      )}
      {/* Panneau gauche : présentation en carrousel (desktop) */}
      <CarouselLogin logo={logoCarrousel} />
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className={`w-full ${largeur}`}>
          {/* Bandeau image compact (mobile : le carrousel latéral est masqué) */}
          {banniereMobile ? <BanniereMobile /> : null}
          {carte ? <GlassCard data-testid={testid}>{children}</GlassCard> : <div data-testid={testid}>{children}</div>}
          {pied ? <div className="mt-5 flex flex-wrap items-center justify-center gap-4 text-[11px] text-offwhite/50" data-testid="login-trust-footer">
            <span className="inline-flex items-center gap-1.5"><ShieldCheck size={12} className="text-gold" /> Connexion chiffrée</span>
            <span className="inline-flex items-center gap-1.5"><Server size={12} /> Hébergement Europe</span>
            <span className="inline-flex items-center gap-1.5"><Lock size={12} /> HTTPS</span>
          </div> : null}
        </motion.div>
      </div>
    </div>
  );
}

/** En-tête de carte : logo, mention, titre de la page et phrase d'accroche. */
export function EnteteAuth({ titre, texte, children }) {
  const marque = useMarque();
  return (
    <div className="mb-6 text-center">
      <img src={logoApp(marque, "/logo-app.png")} alt={marque.nom_marque} className="mx-auto mb-3 h-12 w-auto object-contain" />
      <p className="mt-1 text-[11px] uppercase tracking-[0.25em] text-gold">ESPACE PRIVÉ</p>
      {titre ? <h1 className="mt-3 font-display text-2xl font-bold text-offwhite">{titre}</h1> : null}
      <p className={`${titre ? "mt-2" : "mt-4"} text-sm text-offwhite/70`}>{texte}</p>
      {children}
    </div>
  );
}

/** Consentement confidentialité — requis avant toute connexion ou création de compte. */
export function CaseConsentement({ consent, setConsent, testid = "login-consent" }) {
  return (
    <label className="mb-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/12 bg-white/[0.03] px-3 py-2.5" data-testid={testid}>
      <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)}
        data-testid={`${testid}-checkbox`}
        className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer accent-[#DEC2A3]" />
      <span className="text-[12.5px] leading-relaxed text-offwhite/70">
        J'ai lu et j'accepte la{" "}
        <a href="/legal/confidentialite" target="_blank" rel="noreferrer" data-testid={`${testid}-link`}
          className="font-semibold text-gold hover:underline">politique de confidentialité</a>{" "}et les{" "}
        <a href="/legal/cgu" target="_blank" rel="noreferrer" className="font-semibold text-gold hover:underline">conditions d'utilisation</a>.
      </span>
    </label>
  );
}

export function useConsentement() {
  const [consent, setConsent] = useState(false);
  const exigerConsent = () => {
    if (!consent) { toast.error("Merci d'accepter la politique de confidentialité pour continuer."); return false; }
    return true;
  };
  return { consent, setConsent, exigerConsent };
}

/** Boutons Google / Microsoft / TheSustain. `verbe` : « Continuer avec » (connexion) ou « S'inscrire avec ». */
export function BoutonsSociaux({ doOauth, thesustainDispo, prefixeTestid = "login", inscription = false }) {
  return (
    <>
      <div className="grid grid-cols-2 gap-2.5">
        <button onClick={() => doOauth("google", "Google")} data-testid={`${prefixeTestid}-google-btn`}
          className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm font-semibold text-offwhite transition hover:bg-white/10">
          <GoogleIcon /> Google
        </button>
        <button onClick={() => doOauth("microsoft", "Microsoft")} data-testid={`${prefixeTestid}-microsoft-btn`}
          className="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm font-semibold text-offwhite transition hover:bg-white/10">
          <MicrosoftIcon /> Microsoft
        </button>
      </div>
      {/* SSO TheSustain (partenaire) : bouton prêt — actif dès que les accès OAuth sont branchés */}
      <button onClick={() => doOauth("thesustain", "TheSustain")} data-testid={`${prefixeTestid}-thesustain-btn`}
        className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2.5 text-sm font-semibold text-gold transition hover:bg-gold/20">
        <HeartHandshake size={17} /> {inscription ? "S'inscrire avec TheSustain" : "Continuer avec TheSustain"}
        {!thesustainDispo && <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-offwhite/60">bientôt</span>}
      </button>
    </>
  );
}

export function Separateur({ texte }) {
  return (
    <div className="my-4 flex items-center gap-3 text-[11px] uppercase tracking-[0.2em] text-offwhite/40">
      <span className="h-px flex-1 bg-white/10" /> {texte} <span className="h-px flex-1 bg-white/10" />
    </div>
  );
}

/** Paramètres à conserver quand on passe d'une page à l'autre (redirection après connexion, e-mail d'invitation, parrainage, Teams). */
export function suiteRequete(email) {
  const actuels = new URLSearchParams(window.location.search);
  const garde = new URLSearchParams();
  for (const k of ["next", "ref", "teams"]) if (actuels.get(k)) garde.set(k, actuels.get(k));
  const mail = (email || actuels.get("email") || "").trim();
  if (mail) garde.set("email", mail);
  const s = garde.toString();
  return s ? `?${s}` : "";
}

/** Redirection après connexion ou inscription : même logique pour les deux pages. */
export function useEntrer() {
  const navigate = useNavigate();
  return useCallback(async () => {
    // Corrigé : partait toujours vers /app, même pour un tout nouvel
    // utilisateur — qui ne voyait donc jamais l'onboarding (ni le choix
    // d'offre à la fin). Vérifie le vrai statut avant de rediriger.
    oublierAbonnement();  // état d'accès d'un éventuel compte précédent : on repart d'une lecture neuve
    const requested = new URLSearchParams(window.location.search).get("next");
    // Invité d'une équipe « Ton entreprise » : après Microsoft/Google l'adresse perd son « ?next= »,
    // l'invitation mémorisée ramène la personne sur la page Rejoindre.
    const next = requested && requested.startsWith("/") && !requested.startsWith("//") && !requested.startsWith("/login") && !requested.startsWith("/inscription")
      ? requested : (lireInvitation() ? urlRejoindre(lireInvitation()) : null);
    try {
      const d = await fetchState();
      // /state renvoie « onboarded » à la racine (pas dans profile) : l'ancien test
      // lisait toujours undefined et renvoyait vers l'onboarding à chaque connexion.
      if (next) { navigate(next); return; }
      // Salarié d'une équipe « Ton entreprise » sans offre : directement son espace équipe, jamais l'onboarding ni le paiement.
      const aboSalarie = await fetchAbonnement().catch(() => null);
      if (aboSalarie?.salarie && aboSalarie.acces !== "actif") { navigate("/entreprise", { replace: true }); return; }
      if (aboSalarie?.invitation && !aboSalarie.salarie) { navigate(`/entreprise/rejoindre?token=${encodeURIComponent(aboSalarie.invitation)}`, { replace: true }); return; }
      // Collègue rattaché à une entreprise sans accès perso : directement l'espace de l'entreprise.
      oublierEspace();
      const esp = await chargerEspace().catch(() => null);
      if (esp?.entreprise && !esp.perso) { setEspace("pro"); navigate(accueilPro(esp.entreprise.modules)); return; }
      if (!(d?.onboarded ?? d?.profile?.onboarded)) { navigate("/onboarding"); return; }
      // Après connexion : directement le cockpit (là où est la valeur). Les autres espaces se trouvent
      // dans les onglets du haut et dans « Mon compte ». Un vendeur sans offre payante (essentielle = gratuite) arrive dans son espace vendeur.
      const [moi, abo] = await Promise.all([fetchMoi().catch(() => ({})), fetchAbonnement().catch(() => ({}))]);
      const vendeurSeul = moi?.role === "vendeur" && (abo?.acces !== "actif" || !abo?.plan || abo.plan === "essentielle");
      navigate(vendeurSeul ? "/espace-vendeur" : "/");
    } catch {
      navigate(next || "/onboarding");
    }
  }, [navigate]);
}

/** Connexion / inscription Google, Microsoft, TheSustain. Le fournisseur revient TOUJOURS sur /login
 *  (adresse de retour déclarée chez Google et Microsoft), qui échange le code puis appelle enter(). */
export function useConnexionSociale({ exigerConsent, enter, vous = false }) {
  const [redirecting, setRedirecting] = useState(null);

  // Fenêtre de connexion (Teams) : le jeton revient par message ou par le stockage partagé.
  useEffect(() => {
    if (!DANS_TEAMS) return undefined;
    const recu = (e) => {
      if (e.origin !== window.location.origin || e.data?.type !== "zayado-token" || !e.data.token) return;
      setToken(e.data.token); toast.success("Connexion réussie."); enter();
    };
    window.addEventListener("message", recu);
    return () => window.removeEventListener("message", recu);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const doOauth = async (provider, label) => {
    if (!exigerConsent()) return;
    setRedirecting(label);
    try {
      const res = await oauthStart(provider, `${window.location.origin}/login`);
      if (res?.configured && res.authorization_url) {
        try { localStorage.setItem("zayado_oauth_state", new URL(res.authorization_url).searchParams.get("state") || ""); } catch { /* */ }
        if (DANS_TEAMS) {
          const w = window.open(res.authorization_url, "zayado-auth", "width=520,height=720");
          if (!w) { toast.error(vous ? "Autorisez les fenêtres pop-up, ou connectez-vous avec votre e-mail et votre mot de passe." : "Autorise les fenêtres pop-up, ou connecte-toi avec ton e-mail et ton mot de passe."); return; }
          const t = setInterval(() => {
            if (getToken()) { clearInterval(t); enter(); } else if (w.closed) { clearInterval(t); }
          }, 800);
          return;
        }
        window.location.href = res.authorization_url;
        return;
      }
      // Plus de repli sur le compte démo : sans clés OAuth, on n'ouvre
      // AUCUN compte (avant, le clic menait à l'onboarding sans connexion).
      toast.error(vous ? `La connexion ${label} n'est pas encore disponible. Utilisez votre adresse e-mail.` : `La connexion ${label} n'est pas encore disponible. Utilise ton email.`);
    } catch {
      toast.error(`Connexion ${label} indisponible pour l'instant.`);
    } finally {
      setRedirecting(null);
    }
  };

  return { redirecting, doOauth };
}

export const CHAMP_AUTH = "w-full rounded-xl border border-white/12 bg-white/8 py-3 pl-9 pr-3 text-sm text-offwhite placeholder:text-offwhite/40 focus:border-gold/40 focus:outline-none focus:ring-1 focus:ring-gold/30";
