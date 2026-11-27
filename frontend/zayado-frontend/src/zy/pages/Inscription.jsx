// Page de CRÉATION DE COMPTE (/inscription) — même langage visuel que la page de connexion (/login).
// Fonctionnement inchangé : POST /api/auth/register (inscriptionMdp), mêmes règles (e-mail valide, 8 caractères,
// confirmation identique, acceptation obligatoire des conditions), même redirection après inscription (useEntrer).
// Google / Microsoft créent le compte à la première connexion : leur retour passe par /login, qui finit la connexion.
import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Loader2, Eye, EyeOff, Check, HeartHandshake } from "lucide-react";
import { fetchConnexionOptions, inscriptionMdp } from "@/zy/lib/kairosApi";
import { useMarque, logoApp } from "@/zy/lib/marque";
import {
  DANS_TEAMS, CadreAuth, GoogleIcon, MicrosoftIcon, useEntrer, useConnexionSociale, suiteRequete,
} from "@/zy/features/auth/communAuth";

const EMAIL_VALIDE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const MDP_MIN = 8;   // même règle que la connexion et que le serveur

// Mêmes styles que la page de connexion.
const LIBELLE = "mb-1.5 block text-[13px] font-medium text-offwhite/80";
const CHAMP = "h-12 w-full rounded-xl border bg-white/[0.06] px-4 text-[15px] text-offwhite placeholder:text-offwhite/35 transition-colors focus:outline-none focus:ring-2 focus:ring-gold/35 disabled:opacity-60";
const BORD = (erreur) => (erreur ? "border-red-300/70 focus:border-red-300" : "border-white/15 hover:border-white/25 focus:border-gold/60");
const BOUTON_PRINCIPAL = "btn-gold h-12 w-full rounded-xl text-[15px] disabled:cursor-not-allowed disabled:opacity-70";
const BOUTON_SECONDAIRE = "flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] text-sm font-medium text-offwhite transition-colors hover:border-white/30 hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40 disabled:cursor-not-allowed disabled:opacity-55 disabled:hover:border-white/15 disabled:hover:bg-white/[0.04]";
const LIEN = "font-medium text-gold underline-offset-4 hover:underline focus:outline-none focus-visible:underline";
const ALERTE = "rounded-xl border border-red-300/30 bg-red-500/10 px-4 py-3 text-[13.5px] text-red-200";

function Erreur({ id, children }) {
  return children ? <p id={id} role="alert" className="mt-1.5 text-[13px] text-red-300">{children}</p> : null;
}

/** Bouton « S'inscrire avec TheSustain ».
 *  Intégration prévue plus tard : tant que le serveur n'annonce pas TheSustain comme configuré
 *  (GET /api/connexion/options → thesustain: true), le bouton est affiché DÉSACTIVÉ, sans aucun appel.
 *  Dès que l'intégration est branchée côté serveur, il utilise le même parcours que Google / Microsoft. */
function BoutonTheSustain({ disponible, onClick }) {
  return (
    <button type="button" onClick={disponible ? onClick : undefined} disabled={!disponible} aria-disabled={!disponible}
      title={disponible ? undefined : "Bientôt disponible"} className={BOUTON_SECONDAIRE} data-testid="signup-thesustain-btn">
      <HeartHandshake className="h-[18px] w-[18px] text-gold" />
      <span>S'inscrire avec TheSustain</span>
      {!disponible ? <span className="text-[12px] font-normal text-offwhite/50">· bientôt disponible</span> : null}
    </button>
  );
}

export default function Inscription() {
  const marque = useMarque();
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [voirMdp, setVoirMdp] = useState(false);
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [essaye, setEssaye] = useState(false);       // erreurs de champ affichées après la 1re tentative
  const [erreur, setErreur] = useState(null);         // { texte, compteExiste } — réponse du serveur
  const [options, setOptions] = useState({ thesustain: false });
  const enter = useEntrer();

  // Acceptation obligatoire, aussi avant Google / Microsoft (comme avant la refonte).
  const exigerConsent = () => {
    if (!consent) {
      setEssaye(true);
      toast.error("Merci d'accepter la politique de confidentialité et les conditions d'utilisation pour continuer.");
      return false;
    }
    return true;
  };
  const { redirecting, doOauth } = useConnexionSociale({ exigerConsent, enter, vous: true });

  useEffect(() => {
    fetchConnexionOptions().then(setOptions).catch(() => {});
    // Lien d'invitation (équipe Zayado) : e-mail prérempli.
    const params = new URLSearchParams(window.location.search);
    if (params.get("email")) setEmail(params.get("email"));
  }, []);

  const verifs = useMemo(() => ({
    email: EMAIL_VALIDE.test(email.trim()),
    longueur: motDePasse.length >= MDP_MIN,
    identiques: confirmation.length > 0 && confirmation === motDePasse,
  }), [email, motDePasse, confirmation]);

  const erreurs = essaye ? {
    email: !verifs.email ? "Saisissez une adresse e-mail valide." : null,
    mdp: !verifs.longueur ? `Le mot de passe doit contenir au moins ${MDP_MIN} caractères.` : null,
    confirmation: !verifs.identiques ? (confirmation ? "Les deux mots de passe ne sont pas identiques." : "Confirmez votre mot de passe.") : null,
    consent: !consent ? "Vous devez accepter la politique de confidentialité et les conditions d'utilisation." : null,
  } : {};

  const creer = async (e) => {
    e.preventDefault();
    setEssaye(true);
    setErreur(null);
    if (!verifs.email || !verifs.longueur || !verifs.identiques || !consent) return;
    setSending(true);
    try {
      await inscriptionMdp(email, motDePasse);
      toast.success("Compte créé. Bienvenue !");
      enter();
    } catch (err) {
      const texte = err?.message || "Création du compte impossible pour le moment.";
      setErreur({ texte, compteExiste: /existe déjà/i.test(texte) });
    }
    setSending(false);
  };

  const versConnexion = `/login${suiteRequete(email)}`;

  return (
    <CadreAuth redirecting={redirecting} carte={false} banniereMobile={false} pied={false} largeur="max-w-[400px]" logoCarrousel={false} testid="signup-page">
      {/* Identité */}
      <img src={logoApp(marque, "/logo-app.png")} alt={marque.nom_marque || "Zayado"} onError={(e) => { e.currentTarget.style.display = "none"; }}
        className="mb-8 h-11 w-auto object-contain" />

      {/* Titre et sous-titre */}
      <h1 className="font-display text-[28px] font-bold leading-tight tracking-tight text-offwhite sm:text-[30px]" data-testid="signup-titre">
        Créez votre compte
      </h1>
      <p className="mt-2 text-[15px] leading-relaxed text-offwhite/65">
        Quelques secondes suffisent pour ouvrir votre espace privé Zayado.
      </p>
      {DANS_TEAMS ? (
        <p className="mt-4 rounded-xl border border-white/12 bg-white/[0.04] px-4 py-3 text-[13px] text-offwhite/75" data-testid="signup-teams">
          Depuis Microsoft Teams, Google et Microsoft s'ouvrent dans une petite fenêtre.
        </p>
      ) : null}

      <div className="mt-8" data-testid="signup-card">
        <form onSubmit={creer} noValidate className="space-y-5" data-testid="signup-form">
          {/* E-mail */}
          <div>
            <label htmlFor="signup-email-champ" className={LIBELLE}>Adresse e-mail</label>
            <input id="signup-email-champ" type="email" inputMode="email" autoComplete="email"
              value={email} onChange={(e) => { setEmail(e.target.value); setErreur(null); }}
              placeholder="nom@entreprise.com" aria-invalid={!!erreurs.email} aria-describedby={erreurs.email ? "signup-email-erreur" : undefined}
              data-testid="signup-email" className={`${CHAMP} ${BORD(erreurs.email)}`} />
            <Erreur id="signup-email-erreur">{erreurs.email}</Erreur>
          </div>

          {/* Mot de passe */}
          <div>
            <label htmlFor="signup-mdp-champ" className={LIBELLE}>Mot de passe</label>
            <div className="relative">
              <input id="signup-mdp-champ" type={voirMdp ? "text" : "password"} autoComplete="new-password"
                value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)}
                placeholder={`Au moins ${MDP_MIN} caractères`} aria-invalid={!!erreurs.mdp} aria-describedby="signup-regles"
                data-testid="signup-password" className={`${CHAMP} ${BORD(erreurs.mdp)} pr-12`} />
              <button type="button" onClick={() => setVoirMdp((v) => !v)} aria-label={voirMdp ? "Masquer les mots de passe" : "Afficher les mots de passe"}
                aria-pressed={voirMdp} data-testid="signup-toggle-visibility"
                className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-offwhite/55 transition-colors hover:bg-white/[0.06] hover:text-offwhite focus:outline-none focus-visible:ring-2 focus-visible:ring-gold/40">
                {voirMdp ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
              </button>
            </div>
            <Erreur id="signup-mdp-erreur">{erreurs.mdp}</Erreur>
          </div>

          {/* Confirmation */}
          <div>
            <label htmlFor="signup-confirmation-champ" className={LIBELLE}>Confirmer le mot de passe</label>
            <input id="signup-confirmation-champ" type={voirMdp ? "text" : "password"} autoComplete="new-password"
              value={confirmation} onChange={(e) => setConfirmation(e.target.value)}
              placeholder="Saisissez-le à nouveau" aria-invalid={!!erreurs.confirmation}
              aria-describedby={erreurs.confirmation ? "signup-confirmation-erreur" : undefined}
              data-testid="signup-password-confirm" className={`${CHAMP} ${BORD(erreurs.confirmation)}`} />
            <Erreur id="signup-confirmation-erreur">{erreurs.confirmation}</Erreur>
            {/* Règles, cochées pendant la saisie */}
            <ul id="signup-regles" className="mt-3 space-y-1.5 text-[13px]" data-testid="signup-regles">
              {[[verifs.longueur, `Au moins ${MDP_MIN} caractères`, "signup-regle-longueur"],
                [verifs.identiques, "Les deux mots de passe sont identiques", "signup-regle-identiques"]].map(([ok, texte, testid]) => (
                <li key={testid} className={`flex items-center gap-2 transition-colors ${ok ? "text-emerald-300" : "text-offwhite/50"}`} data-testid={testid}>
                  <span className={`grid h-4 w-4 place-items-center rounded-full border ${ok ? "border-emerald-300/70 bg-emerald-400/15" : "border-white/25"}`}>
                    {ok ? <Check className="h-3 w-3" /> : null}
                  </span>
                  {texte}
                </li>
              ))}
            </ul>
          </div>

          {/* Acceptation obligatoire des conditions */}
          <div>
            <label className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors ${erreurs.consent ? "border-red-300/50 bg-red-500/[0.06]" : "border-white/12 bg-white/[0.03] hover:border-white/20"}`}
              data-testid="signup-consent">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)}
                aria-invalid={!!erreurs.consent} aria-describedby={erreurs.consent ? "signup-consent-erreur" : undefined}
                data-testid="signup-consent-checkbox"
                className="mt-0.5 h-[18px] w-[18px] shrink-0 cursor-pointer rounded accent-[#DEC2A3]" />
              <span className="text-[13.5px] leading-relaxed text-offwhite/75">
                J'ai lu et j'accepte la{" "}
                <a href="/legal/confidentialite" target="_blank" rel="noreferrer" data-testid="signup-consent-link" className={LIEN}>politique de confidentialité</a>
                {" "}et les{" "}
                <a href="/legal/cgu" target="_blank" rel="noreferrer" className={LIEN}>conditions d'utilisation</a>.
              </span>
            </label>
            <Erreur id="signup-consent-erreur">{erreurs.consent}</Erreur>
          </div>

          {erreur ? (
            <div role="alert" className={ALERTE} data-testid="signup-erreur">
              {erreur.texte}
              {erreur.compteExiste ? <> <Link to={versConnexion} className={LIEN} data-testid="signup-erreur-connexion">Se connecter</Link></> : null}
            </div>
          ) : null}

          <button type="submit" disabled={sending} aria-busy={sending} className={BOUTON_PRINCIPAL} data-testid="signup-submit">
            {sending ? <><Loader2 className="h-4 w-4 animate-spin" /> Création du compte…</> : "Créer mon compte"}
          </button>
        </form>

        {/* Méthodes secondaires */}
        <div className="my-7 flex items-center gap-3 text-[13px] text-offwhite/45" aria-hidden>
          <span className="h-px flex-1 bg-white/10" /> Ou s'inscrire avec <span className="h-px flex-1 bg-white/10" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <button type="button" onClick={() => doOauth("google", "Google")} className={BOUTON_SECONDAIRE} data-testid="signup-google-btn">
            <GoogleIcon /> <span>Google</span>
          </button>
          <button type="button" onClick={() => doOauth("microsoft", "Microsoft")} className={BOUTON_SECONDAIRE} data-testid="signup-microsoft-btn">
            <MicrosoftIcon /> <span>Microsoft</span>
          </button>
        </div>
        <div className="mt-3">
          <BoutonTheSustain disponible={!!options.thesustain} onClick={() => doOauth("thesustain", "TheSustain")} />
        </div>

        {/* Vers la connexion */}
        <p className="mt-9 text-center text-[14px] text-offwhite/65" data-testid="signup-vers-connexion">
          Vous avez déjà un compte ?{" "}
          <Link to={versConnexion} className={LIEN} data-testid="signup-se-connecter">Se connecter</Link>
        </p>
      </div>
    </CadreAuth>
  );
}
