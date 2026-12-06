// Page de CONNEXION (/login) — réservée aux personnes qui ont déjà un compte.
// La création de compte (et l'acceptation des conditions) est sur /inscription (Inscription.jsx).
// Cette page reste l'adresse de retour de Google / Microsoft / TheSustain et du lien magique :
// elle échange le code ou le jeton reçu, puis redirige comme avant (useEntrer).
import React, { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Eye, EyeOff, Mail, MailCheck, HeartHandshake } from "lucide-react";
import { fetchConnexionOptions, demanderLien, oauthEchange, verifierLien, setToken, connexionMdp } from "@/zy/lib/kairosApi";
import { lireInvitation, urlRejoindre } from "@/zy/lib/invitationEquipe";
import { useMarque, logoApp } from "@/zy/lib/marque";
import {
  DANS_TEAMS, OAUTH_LABELS, CadreAuth, GoogleIcon, MicrosoftIcon, useEntrer, useConnexionSociale, suiteRequete,
} from "@/zy/features/auth/communAuth";

const EMAIL_VALIDE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
// Connexion : aucune case d'acceptation (elle est sur la page de création de compte).
const SANS_CONSENTEMENT = () => true;

const LIBELLE = "mb-1.5 block text-[13px] font-medium text-offwhite/80";
const CHAMP = "h-12 w-full rounded-xl border bg-white/[0.06] px-4 text-[15px] text-offwhite placeholder:text-offwhite/35 transition-colors focus:outline-none focus:ring-2 focus:ring-gold/35 disabled:opacity-60";
const BORD = (erreur) => (erreur ? "border-red-300/70 focus:border-red-300" : "border-white/15 hover:border-white/25 focus:border-gold/60");
const BOUTON_PRINCIPAL = "btn-gold h-12 w-full rounded-xl text-[15px] disabled:cursor-not-allowed disabled:opacity-70";
const BOUTON_SECONDAIRE = "flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] text-sm font-medium text-offwhite transition-colors hover:border-white/30 hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40";
const LIEN = "font-medium text-gold underline-offset-4 hover:underline focus:outline-none focus-visible:underline";
const ALERTE = "rounded-xl border border-red-300/30 bg-red-500/10 px-4 py-3 text-[13.5px] text-red-200";

function Erreur({ id, children }) {
  return children ? <p id={id} role="alert" className="mt-1.5 text-[13px] text-red-300">{children}</p> : null;
}

export default function Login() {
  const navigate = useNavigate();
  const marque = useMarque();
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [voirMdp, setVoirMdp] = useState(false);
  // "mdp" : e-mail + mot de passe (méthode principale) ; "lien" : lien de connexion par e-mail (lien magique).
  const [mode, setMode] = useState("mdp");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [lienDirect, setLienDirect] = useState(null);
  const [dureeLien, setDureeLien] = useState(15);
  const [erreurs, setErreurs] = useState({});
  const [options, setOptions] = useState({ thesustain: false });
  const [, setVerification] = useState(false);   // retour Google / Microsoft ou lien magique en cours de vérification
  const champEmail = useRef(null);

  // Méthodes activées pour Zayado App dans Admin › Configuration des SSO (le serveur refuse les autres).
  // Tant que la réponse n'est pas arrivée, rien n'est masqué.
  const methodes = options.methodes || {};
  const propose = (m) => methodes[m] !== false;
  const sociaux = ["google", "microsoft", "thesustain"].filter((m) => (m === "thesustain" ? options.thesustain : propose(m)));
  useEffect(() => {
    if (options.methodes && !propose("mot_de_passe") && propose("lien_magique")) setMode("lien");
  }, [options.methodes]); // eslint-disable-line react-hooks/exhaustive-deps

  const enter = useEntrer();
  const { redirecting, doOauth } = useConnexionSociale({ exigerConsent: SANS_CONSENTEMENT, enter, vous: true });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    // Anciens liens d'invitation (/login?inscription=1&email=…) : ils ouvrent la page de création de compte.
    if (params.get("inscription") === "1" && !params.get("code") && !params.get("token")) {
      params.delete("inscription");
      const s = params.toString();
      navigate(`/inscription${s ? `?${s}` : ""}`, { replace: true });
      return;
    }
    fetchConnexionOptions().then(setOptions).catch(() => {});
    if (params.get("email")) setEmail(params.get("email"));
    if (params.get("erreur")) {
      toast.error("Connexion impossible. Veuillez réessayer.");
      window.history.replaceState({}, "", "/login");
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Retour OAuth : le backend redirige ici avec #access_token=... (jamais en query, pour rester hors des journaux serveur).
  useEffect(() => {
    const m = (window.location.hash || "").match(/access_token=([^&]+)/);
    if (m) {
      setToken(decodeURIComponent(m[1]));
      window.history.replaceState({}, "", "/login");
      toast.success("Connexion réussie.");
      enter();
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Retour Google / Microsoft / TheSustain : /login?code=…&state=google_… (redirect_uri = cette page).
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state") || "";
    const oauthErr = params.get("error") || params.get("erreur");
    if (oauthErr && !code) {
      window.history.replaceState({}, "", "/login");
      toast.error("Connexion annulée ou refusée. Réessayez, ou utilisez votre adresse e-mail.");
      return;
    }
    if (!code) return;
    const provider = state.startsWith("microsoft") ? "microsoft" : state.startsWith("thesustain") ? "thesustain" : state.startsWith("google") ? "google" : null;
    if (!provider) return;
    // Anti-CSRF : le « state » revenu doit être celui que CE navigateur a envoyé.
    let attendu = null;
    try { attendu = localStorage.getItem("zayado_oauth_state"); localStorage.removeItem("zayado_oauth_state"); } catch { /* stockage indisponible */ }
    if (attendu && attendu !== state) {
      window.history.replaceState({}, "", "/login");
      toast.error("Retour de connexion invalide. Relancez la connexion.");
      return;
    }
    setVerification(true);
    window.history.replaceState({}, "", "/login");
    oauthEchange(provider, code, `${window.location.origin}/login`, state)
      .then((rep) => {
        setToken(rep.access_token);
        // Fenêtre ouverte depuis l'onglet Teams : on renvoie le jeton puis on se ferme.
        if (window.name === "zayado-auth" && window.opener) {
          try { window.opener.postMessage({ type: "zayado-token", token: rep.access_token }, window.location.origin); } catch { /* opener coupé */ }
          window.close();
          return;
        }
        toast.success("Connexion réussie."); enter();
      })
      .catch(() => {
        setVerification(false);
        toast.error(`Connexion ${OAUTH_LABELS[provider] || provider} impossible. Réessayez, ou utilisez votre adresse e-mail.`);
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Lien magique : /login?token=xxx — vérifié une seule fois au chargement.
  useEffect(() => {
    const token = new URLSearchParams(window.location.search).get("token");
    if (!token) return;
    setVerification(true);
    verifierLien(token)
      .then((rep) => { setToken(rep.access_token); enter(); })
      .catch(() => {
        setVerification(false);
        window.history.replaceState({}, "", "/login");
        toast.error("Ce lien est invalide ou a expiré. Demandez-en un nouveau.");
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const changerMode = (m) => {
    setMode(m); setSent(false); setErreurs({});
    setTimeout(() => champEmail.current?.focus(), 0);
  };

  // Connexion e-mail + mot de passe (mêmes règles qu'avant : e-mail valide, 8 caractères minimum).
  const seConnecter = async (e) => {
    e.preventDefault();
    const err = {};
    if (!EMAIL_VALIDE.test(email.trim())) err.email = "Saisissez une adresse e-mail valide.";
    if (!motDePasse) err.mdp = "Saisissez votre mot de passe.";
    else if (motDePasse.length < 8) err.mdp = "Le mot de passe contient au moins 8 caractères.";
    setErreurs(err);
    if (Object.keys(err).length) return;
    setSending(true);
    try {
      await connexionMdp(email, motDePasse);
      toast.success("Connexion réussie.");
      enter();
    } catch (ex) {
      setErreurs({ general: ex.message || "Connexion impossible pour le moment." });
    }
    setSending(false);
  };

  // Lien de connexion par e-mail (lien magique) — c'est aussi le recours en cas de mot de passe oublié.
  const envoyerLien = async (e) => {
    e.preventDefault();
    if (!EMAIL_VALIDE.test(email.trim())) { setErreurs({ email: "Saisissez une adresse e-mail valide." }); return; }
    setErreurs({});
    setSending(true);
    try {
      // Où aller après la connexion : survit à l'ouverture du lien dans une autre appli/navigateur (invitation d'équipe).
      const nx = new URLSearchParams(window.location.search).get("next");
      const suite = nx && nx.startsWith("/") && !nx.startsWith("//") ? nx : (lireInvitation() ? urlRejoindre(lireInvitation()) : undefined);
      const r = await demanderLien(email, window.location.origin, suite);
      setSent(true);
      if (r.duree_minutes) setDureeLien(r.duree_minutes);
      if (r.lien_direct) setLienDirect(r.lien_direct);
    } catch {
      setErreurs({ general: "Impossible d'envoyer le lien pour le moment. Veuillez réessayer." });
    }
    setSending(false);
  };

  const champEmailJsx = (testid) => (
    <div>
      <label htmlFor="login-email-champ" className={LIBELLE}>Adresse e-mail</label>
      <input id="login-email-champ" ref={champEmail} type="email" inputMode="email" autoComplete="email"
        value={email} onChange={(e) => { setEmail(e.target.value); setErreurs((x) => ({ ...x, email: null, general: null })); }}
        placeholder="nom@entreprise.com" aria-invalid={!!erreurs.email} aria-describedby={erreurs.email ? "login-email-erreur" : undefined}
        data-testid={testid} className={`${CHAMP} ${BORD(erreurs.email)}`} />
      <Erreur id="login-email-erreur">{erreurs.email}</Erreur>
    </div>
  );

  return (
    <CadreAuth redirecting={redirecting} carte={false} banniereMobile={false} pied={false} largeur="max-w-[400px]" logoCarrousel={false} testid="login-page">
      {/* 1. Identité */}
      <img src={logoApp(marque, "/logo-app.png")} alt={marque.nom_marque || "Zayado"} onError={(e) => { e.currentTarget.style.display = "none"; }}
        className="mb-8 h-11 w-auto object-contain" />

      {/* 2-3. Titre et sous-titre */}
      <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight text-offwhite sm:text-[30px]" data-testid="login-titre">
        {mode === "lien" ? "Recevoir un lien de connexion" : "Connectez-vous à votre espace"}
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-offwhite/65">
        {mode === "lien"
          ? "Nous vous envoyons un lien sécurisé, à usage unique, pour vous connecter sans mot de passe."
          : "Heureux de vous revoir. Saisissez vos identifiants pour continuer."}
      </p>
      {DANS_TEAMS && mode === "mdp" ? (
        <p className="mt-4 rounded-xl border border-white/12 bg-white/[0.04] px-4 py-3 text-[13px] text-offwhite/75" data-testid="login-teams">
          Depuis Microsoft Teams, Google et Microsoft s'ouvrent dans une petite fenêtre.
        </p>
      ) : null}

      <div className="mt-8" data-testid="login-card">
        {mode === "mdp" && !propose("mot_de_passe") ? (
          <p className="rounded-xl border border-white/12 bg-white/[0.04] px-4 py-3 text-[14px] text-offwhite/75" data-testid="login-mdp-indisponible">
            La connexion par mot de passe n'est pas proposée pour le moment. Utilisez un des moyens ci-dessous.
          </p>
        ) : mode === "mdp" ? (
          /* 4-6. Formulaire principal : e-mail + mot de passe */
          <form onSubmit={seConnecter} noValidate className="space-y-5" data-testid="login-mdp-form">
            {champEmailJsx("login-mdp-email")}
            <div>
              <label htmlFor="login-mdp-champ" className={LIBELLE}>Mot de passe</label>
              <div className="relative">
                <input id="login-mdp-champ" type={voirMdp ? "text" : "password"} autoComplete="current-password"
                  value={motDePasse} onChange={(e) => { setMotDePasse(e.target.value); setErreurs((x) => ({ ...x, mdp: null, general: null })); }}
                  placeholder="Votre mot de passe" aria-invalid={!!erreurs.mdp} aria-describedby={erreurs.mdp ? "login-mdp-erreur" : undefined}
                  data-testid="login-mdp-password" className={`${CHAMP} ${BORD(erreurs.mdp)} pr-12`} />
                <button type="button" onClick={() => setVoirMdp((v) => !v)} aria-label={voirMdp ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  aria-pressed={voirMdp} data-testid="login-mdp-toggle-visibility"
                  className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-offwhite/55 transition-colors hover:bg-white/[0.06] hover:text-offwhite focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40">
                  {voirMdp ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                </button>
              </div>
              <Erreur id="login-mdp-erreur">{erreurs.mdp}</Erreur>
              {propose("lien_magique") ? (
                <div className="mt-2 text-right">
                  <button type="button" onClick={() => changerMode("lien")} className={`text-[13px] ${LIEN}`} data-testid="login-mdp-oublie">
                    Mot de passe oublié ?
                  </button>
                </div>
              ) : null}
            </div>
            {erreurs.general ? <div role="alert" className={ALERTE} data-testid="login-erreur">{erreurs.general}</div> : null}
            <button type="submit" disabled={sending} aria-busy={sending} className={BOUTON_PRINCIPAL} data-testid="login-mdp-submit">
              {sending ? <><Loader2 className="h-4 w-4 animate-spin" /> Connexion…</> : "Se connecter"}
            </button>
          </form>
        ) : sent ? (
          /* Lien envoyé */
          <div className="space-y-5" data-testid="login-sent">
            <div className="flex gap-3 rounded-xl border border-gold/25 bg-gold/[0.07] px-4 py-4 text-[14px] leading-relaxed text-offwhite/85">
              <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-gold" />
              <p>Si un compte est associé à <span className="font-semibold text-offwhite">{email}</span>, un lien de connexion vient de lui être envoyé. Il expire dans {dureeLien} minutes.</p>
            </div>
            {lienDirect ? <a href={lienDirect} className={BOUTON_SECONDAIRE} data-testid="login-lien-direct">Ouvrir le lien de connexion</a> : null}
            <button type="button" onClick={() => setSent(false)} className={`text-[13.5px] ${LIEN}`} data-testid="login-resend-btn">
              Utiliser une autre adresse
            </button>
          </div>
        ) : (
          /* Demande de lien de connexion */
          <form onSubmit={envoyerLien} noValidate className="space-y-5" data-testid="login-lien-form">
            {champEmailJsx("login-email")}
            {erreurs.general ? <div role="alert" className={ALERTE} data-testid="login-erreur">{erreurs.general}</div> : null}
            <button type="submit" disabled={sending} aria-busy={sending} className={BOUTON_PRINCIPAL} data-testid="login-submit">
              {sending ? <><Loader2 className="h-4 w-4 animate-spin" /> Envoi…</> : "Envoyer le lien"}
            </button>
          </form>
        )}

        {mode === "lien" && propose("mot_de_passe") ? (
          <button type="button" onClick={() => changerMode("mdp")} className="mt-5 inline-flex items-center gap-1.5 text-[13.5px] text-offwhite/70 transition-colors hover:text-offwhite" data-testid="login-mode-mdp">
            <ArrowLeft className="h-4 w-4" /> Se connecter avec un mot de passe
          </button>
        ) : (
          <>
            {/* 7-8. Méthodes secondaires */}
            <div className="my-7 flex items-center gap-3 text-[13px] text-offwhite/45" aria-hidden>
              <span className="h-px flex-1 bg-white/10" /> Ou continuer avec <span className="h-px flex-1 bg-white/10" />
            </div>
            {sociaux.length ? (
            <div className={`grid gap-3 ${sociaux.length === 3 ? "grid-cols-1 sm:grid-cols-3" : sociaux.length === 2 ? "grid-cols-2" : "grid-cols-1"}`}>
              {propose("google") ? (
              <button type="button" onClick={() => doOauth("google", "Google")} className={BOUTON_SECONDAIRE} data-testid="login-google-btn">
                <GoogleIcon /> <span>Google</span>
              </button>
              ) : null}
              {propose("microsoft") ? (
              <button type="button" onClick={() => doOauth("microsoft", "Microsoft")} className={BOUTON_SECONDAIRE} data-testid="login-microsoft-btn">
                <MicrosoftIcon /> <span>Microsoft</span>
              </button>
              ) : null}
              {options.thesustain ? (
                <button type="button" onClick={() => doOauth("thesustain", "TheSustain")} className={BOUTON_SECONDAIRE} data-testid="login-thesustain-btn">
                  <HeartHandshake className="h-[18px] w-[18px] text-gold" /> <span>TheSustain</span>
                </button>
              ) : null}
            </div>
            ) : null}
            {propose("lien_magique") && mode !== "lien" ? (
            <button type="button" onClick={() => changerMode("lien")} className={`${BOUTON_SECONDAIRE} mt-3 text-offwhite/85`} data-testid="login-mode-lien">
              <Mail className="h-[18px] w-[18px] text-gold" /> Recevoir un lien de connexion par e-mail
            </button>
            ) : null}
          </>
        )}

        {/* 9. Création de compte */}
        <p className="mt-9 text-center text-[14px] text-offwhite/65" data-testid="login-vers-inscription">
          Vous n'avez pas encore de compte ?{" "}
          <Link to={`/inscription${suiteRequete(email)}`} className={LIEN} data-testid="login-mdp-switch-mode">Créer un compte</Link>
        </p>
      </div>
    </CadreAuth>
  );
}
