"""Import des contenus Shopify (pages, articles du Journal, images) dans le CMS de la Marketplace (2026-12-07).

Source : l'export Shopify déposé dans templete/theme_export__…/contenue (hors dépôt, ignoré par git) :
  • zayado-pages-contenus-*/pages.csv            76 pages (HTML, adresse, publication)
  • zayado-pages-contenus-*/theme/templates/*.json  textes et images des sections du thème (pages « constructeur »)
  • zayado-contenus-*-donnees/articles.json       articles du blog « Le Journal »
  • zayado-images-*/images, zayado-contenus-*-fichiers-*/fichiers   images du thème et fichiers de la boutique
  • theme/templates/blog.journal.json             rubriques du Journal (tag → libellé) = catégories du blog

Sorties (rien n'est écrit en base ici) :
  • frontend/zayado-marketplace/public/static/img/zayado/contenus/*   images servies par la vitrine (/static/…)
  • bases_de_donnees/schemas/migrations_manuelles/2026-12-07_marketplace_cms_contenus_shopify.sql
        données à importer à la main (Hostinger), rejouable, n'écrase jamais un contenu déjà rédigé
  • docs/marketplace/import_contenus_shopify.md   inventaire et rapport de correspondance
  • frontend/zayado-marketplace/src/zayado/cms/redirections-shopify.json   anciennes adresses → nouvelles

Contenu converti vers le balisage simple du CMS (## titre, - liste, [lien](url), ![image](url), **gras**) :
le CMS n'accepte pas de HTML et refuse à l'enregistrement les liens qui ne sont ni http(s) ni « /chemin »
(mailto:, tel:, #ancre → texte simple).

Usage : python bases_de_donnees/outils/import_contenus_shopify.py [dossier_contenue]
"""
import csv
import glob
import hashlib
import html
import json
import os
import re
import shutil
import sys
import unicodedata
import uuid
from datetime import datetime, timezone
from html.parser import HTMLParser

RACINE = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SOURCE_DEFAUT = os.path.join(RACINE, "templete",
                             "theme_export__zayado-net-zayado-v1-corrections-juridiques-02-12__03DEC2026-0850pm", "contenue")
DOSSIER_IMAGES = os.path.join(RACINE, "frontend", "zayado-marketplace", "public", "static", "img", "zayado", "contenus")
URL_IMAGES = "/static/img/zayado/contenus"
FICHIER_SQL = os.path.join(RACINE, "bases_de_donnees", "schemas", "migrations_manuelles",
                           "2026-12-07_marketplace_cms_contenus_shopify.sql")
FICHIER_RAPPORT = os.path.join(RACINE, "docs", "marketplace", "import_contenus_shopify.md")
FICHIER_REDIRECTIONS = os.path.join(RACINE, "frontend", "zayado-marketplace", "src", "zayado", "cms", "redirections-shopify.json")
BOUTIQUE_SHOPIFY = "https://zayado.net"
NS = uuid.UUID("6f1f3c52-1d0c-4d65-9a3e-2b8f6f0c7a11")   # identifiants stables : même import = mêmes id

# ═══════════════ Correspondances décidées (voir rapport) ═══════════════
# Page Shopify → modèle du thème qui porte ses textes (l'export ne donne pas le modèle de chaque page).
MODELE_DE_PAGE = {
    "contact": "z9-contact", "liens": "zayado-liens", "mentions-legales": "z9-mentions-legales",
    "reprendre-une-entreprise": "pilier-reprise", "transmettre-son-entreprise": "pilier-transmettre",
    "testez-votre-projet": "tunnel-z9-diagnostic", "racheter-l-entreprise-de-son-patron": "pilier-patron",
    "vendre-sur-zayado": "z8-vendre", "box-entreprise-devis": "zy5-equipe", "conditions-vendeurs": "z9-conditions-vendeurs",
    "atelier-reprise": "zy5-atelier", "rendez-vous-confirme": "tunnel-confirmation",
    "bienvenue-visionact": "tunnel-visionact-bienvenue", "diagnostic-resultat": "tunnel-z9-resultat-b",
    "reprise-video": "tunnel-z9-reprise-video", "reprise-video-regarder": "tunnel-video-regarder",
    "accompagnement-confirme": "tunnel-z9-accompagnement-confirme", "merci-7-verifications": "tunnel-z9-merci-7-verifications",
    "mon-plan-zayado": "tunnel-z9-mon-plan", "reserver-echange": "tunnel-z9-reserver-echange",
    "boutique-en-preparation": "boutique-en-preparation", "diagnostic-equilibre": "z8-diagnostic-equilibre",
    "esat-les-ateliers-de-jemmapes": "z8-vendeur", "un-complement": "z8-complement",
    "une-version-plus-simple": "z8-version-simple", "besoin-d-aide": "aide", "fidelite": "fidelite",
    "ceder-son-entreprise": "cedant", "notre-impact": "impact", "pub-cedant": "tunnel-pub-cedant",
    "pub-repreneur": "tunnel-pub-repreneur", "pub-creer-ou-reprendre": "tunnel-pub-indecis",
    "pub-createur": "tunnel-pub-createur", "tester-mon-projet": "z6-tester-mon-projet",
}
for _h in ("livraison-retours", "a-propos", "les-saisons", "pass-equipe", "thesustain", "presta-partenaires-thesustain",
           "analyse-et-recherche", "depot-confirme", "reprendre-avec-peu-d-apport", "financer-une-reprise",
           "creer-ou-reprendre", "trouver-une-entreprise-a-reprendre", "reprises-accompagnees", "faq-reprise",
           "repreneurs-accompagnes"):
    MODELE_DE_PAGE[_h] = "z6-" + _h
for _h in ("conditions-aide-au-financement", "conditions-services", "cgu-marketplace", "comment-fonctionne-zayado",
           "cookies", "faq", "formulaire-retractation", "resilier", "signaler-un-contenu", "suivre-ma-commande"):
    MODELE_DE_PAGE[_h] = "z9-" + _h

# Pages Shopify déjà présentes dans la Marketplace : on complète la page existante, on n'en crée pas une seconde.
PAGE_EXISTANTE = {   # adresse Shopify → page système du CMS (contenu éditable)
    "a-propos": "a-propos", "contact": "contact", "faq": "faq", "vendre-sur-zayado": "devenir-vendeur",
}
# Pages Shopify « applicatives » (espace client Shopify) : la Marketplace a déjà la vraie fonction → redirection.
PAGE_FONCTIONNELLE = {
    "favoris": "/account/wishlist", "mes-commandes": "/account/orders", "mon-espace": "/espace-client",
    "mon-credit": "/espace-client",
}
# Modèles du thème sans page dans l'export, mais dont l'adresse est utilisée par des liens du site : page créée.
MODELE_SANS_PAGE = {
    "pilier-visionact": ("visionact", "VisionAct, le copilote des dirigeants"),
    "z6-100-premiers-jours": ("100-premiers-jours", "Les 100 premiers jours d'un repreneur"),
    "z6-cercle-des-dirigeants": ("cercle-des-dirigeants", "Le Cercle des dirigeants"),
    "z6-conditions-depot-250": ("conditions-depot-250", "Conditions du dépôt de 250 €"),
    "z6-creer": ("creer", "Créer son entreprise sans s'épuiser"),
    "z6-deleguer": ("deleguer", "Déléguer : par quoi commencer"),
    "z6-diagnostic-cedant": ("diagnostic-cedant", "Diagnostic gratuit pour transmettre votre entreprise"),
    "z6-diagnostic-contrats-fournisseurs": ("diagnostic-contrats-fournisseurs", "Diagnostic des contrats et fournisseurs"),
    "z6-mon-equipe": ("mon-equipe", "Prendre soin de son équipe"),
    "z6-par-ou-commencer": ("par-ou-commencer", "Par où commencer ?"),
    "z6-prestataires-verifies": ("prestataires-verifies", "Prestataires vérifiés pour votre entreprise"),
    "z6-recuperer": ("recuperer", "Récupérer avant de s'épuiser"),
    "z6-tarifs-visionact": ("tarifs-visionact", "Tarifs VisionAct"),
    "z9-accompagnement-reprise": ("accompagnement-reprise", "Accompagnement jusqu'à la signature"),
    "z9-aide-au-financement": ("aide-au-financement", "Aide au financement"),
    "z9-avis-express-annonce": ("avis-express-annonce", "Avis express sur une annonce de reprise"),
    "z9-bilan-repreneur": ("bilan-repreneur", "Bilan repreneur"),
    "z9-evaluation-reprise": ("evaluation-reprise", "Évaluation de reprise d'entreprise"),
    "zy5-optimiser": ("optimiser-son-entreprise","Reprendre le contrôle de son entreprise"),
}
# Adresses Shopify sans page ni modèle : vers la page qui porte ce contenu.
ALIAS_PAGES = {"vision-act": "visionact", "diagnostic": "testez-votre-projet",
               # la lettre « Les Notes de la maison » = la rubrique du même nom dans le blog (articles « note »)
               "notes-de-la-maison": "/blog?categorie=notes-de-la-maison"}
# Premier segment des routes de la vitrine (= ADRESSES_RESERVEES de marketplace_cms_ext) : jamais une page du CMS.
ROUTES_VITRINE = {
    "account", "api", "auth", "blog", "category", "espace-admin", "espace-client", "espace-vendeur", "login",
    "page", "product", "search", "shop", "store", "stores", "vendor", "static", "_next", "favicon-ico",
    "robots-txt", "sitemap-xml", "admin", "app",
}
POLITIQUES = {
    "legal-notice": "/mentions-legales", "terms-of-service": "/cgu-marketplace",
    "refund-policy": "/livraison-retours", "shipping-policy": "/livraison-retours",
    "privacy-policy": "https://app.zayado.net/legal/confidentialite",
}

# ═══════════════ Outils ═══════════════

def ident(*parties) -> str:
    return str(uuid.uuid5(NS, ":".join(parties)))


def slugifier(texte: str) -> str:   # même règle que marketplace_offre_ext.slugifier
    t = unicodedata.normalize("NFKD", texte or "").encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", t).strip("-")


def charger_modele(dossier: str, nom: str):
    chemin = os.path.join(dossier, f"page.{nom}.json") if not nom.endswith(".json") else os.path.join(dossier, nom)
    if not os.path.isfile(chemin):
        return None
    t = open(chemin, encoding="utf-8").read()
    return json.loads(re.sub(r"^\s*/\*.*?\*/", "", t, flags=re.S))


class Contexte:
    """État partagé de l'import : images utilisées, liens réécrits, anomalies relevées."""

    def __init__(self, source: str):
        self.source = source
        self.images_locales = {}           # nom de fichier Shopify (sans préfixe numéroté) → chemin local
        for f in glob.glob(os.path.join(source, "**", "*"), recursive=True):
            if not os.path.isfile(f) or not re.search(r"\.(jpe?g|png|gif|webp|svg)$", f, re.I):
                continue
            nom = re.sub(r"^\d{3,4}-", "", os.path.basename(f))
            # priorité aux images du thème (noms d'origine), puis aux fichiers numérotés de la boutique
            if nom not in self.images_locales or "zayado-images-" in f:
                self.images_locales[nom] = f
        self.images = {}                   # nom → {"url", "source", "usages": set()}
        self.images_absentes = {}          # url distante → usages
        self.liens = {}                    # lien d'origine → lien réécrit
        self.liens_boutique = set()        # liens laissés vers la boutique Shopify (produits, collections, panier)
        self.liens_texte = set()           # liens rendus en texte (mailto, tel, ancres)
        self.pages_connues = set()         # adresses des pages créées / complétées (CMS)
        self.articles_connus = set()

    # ── images ──
    def image(self, ref: str, usage: str) -> str:
        """« shopify://shop_images/x.jpg », nom de fichier ou URL du CDN → adresse servie par la vitrine."""
        ref = (ref or "").strip()
        if not ref:
            return ""
        nom = ref.split("?")[0].rsplit("/", 1)[-1]
        local = self.images_locales.get(nom)
        if local is None:
            if ref.startswith("http"):
                self.images_absentes.setdefault(ref.split("?")[0], set()).add(usage)
                return ref.split("?")[0]
            self.images_absentes.setdefault(ref, set()).add(usage)
            return ""
        nom_sortie = slugifier(os.path.splitext(nom)[0])[:90] + os.path.splitext(nom)[1].lower().replace(".jpeg", ".jpg")
        info = self.images.setdefault(nom, {"url": f"{URL_IMAGES}/{nom_sortie}", "source": local, "fichier": nom_sortie,
                                            "usages": set()})
        info["usages"].add(usage)
        return info["url"]

    # ── liens ──
    def lien(self, url: str) -> str:
        """Adresse Shopify → adresse de la Marketplace. Vide = à afficher en texte (mailto, tel, ancre, javascript)."""
        u = html.unescape((url or "").strip())
        origine = u
        if not u or u.startswith("#") or re.match(r"^(mailto|tel|javascript|sms):", u, re.I):
            if u:
                self.liens_texte.add(u)
            return ""
        u = re.sub(r"^https?://(www\.)?zayado\.net(?=/|$)", "", u) or "/"
        u = re.sub(r"^shopify://pages/", "/pages/", u)
        u = re.sub(r"^shopify://products/", "/products/", u)
        u = re.sub(r"^shopify://collections/", "/collections/", u)
        u = re.sub(r"^shopify://blogs/", "/blogs/", u)
        if re.match(r"^https?://", u, re.I):
            out = u
        else:
            chemin, _, suite = u.partition("#")
            chemin, _, requete = chemin.partition("?")
            m = re.match(r"^/pages/([^/]+)/?$", chemin)
            if m:
                h = ALIAS_PAGES.get(m.group(1), m.group(1))
                if h.startswith("/"):
                    out = h
                elif h in PAGE_FONCTIONNELLE:
                    out = PAGE_FONCTIONNELLE[h]
                else:
                    out = f"/{PAGE_EXISTANTE.get(h, h)}"
                    if h == "contact" and requete:
                        out += "?" + requete
            elif chemin in ("/blogs/journal", "/blogs/journal/"):
                out = "/blog"
            elif re.match(r"^/blogs/journal/tagged/([^/]+)$", chemin):
                out = "/blog?tag=" + chemin.rsplit("/", 1)[1]
            elif re.match(r"^/blogs/journal/([^/]+)$", chemin):
                out = "/" + chemin.rsplit("/", 1)[1]
            elif re.match(r"^/policies/([^/]+)$", chemin):
                out = POLITIQUES.get(chemin.rsplit("/", 1)[1], "/mentions-legales")
            elif chemin in ("/account", "/account/"):
                out = "/espace-client"
            elif chemin == "/":
                out = "/"
            elif re.match(r"^/(products|collections|cart)(/|$)", chemin):
                # Produits, collections et panier restent sur la boutique Shopify (non importés dans la Marketplace).
                out = BOUTIQUE_SHOPIFY + chemin + (("?" + requete) if requete else "")
                self.liens_boutique.add(chemin)
            else:
                out = chemin + (("?" + requete) if requete else "")
        self.liens[origine] = out
        return out


# ═══════════════ HTML → balisage simple du CMS ═══════════════

class _VersBalisage(HTMLParser):
    BLOCS = {"p", "div", "section", "article", "details", "summary", "figure", "table", "tr"}

    def __init__(self, ctx: Contexte, usage: str):
        super().__init__(convert_charrefs=True)
        self.ctx, self.usage = ctx, usage
        self.lignes = []      # blocs terminés
        self.courant = []     # morceaux du bloc en cours
        self.prefixe = ""     # "## ", "### ", "- ", "> "
        self.listes = []      # pile ul / ol avec compteur
        self.lien = None      # [url, texte]
        self.gras = 0

    def _fin_bloc(self):
        texte = re.sub(r"[ \t\u00a0]+", " ", "".join(self.courant)).strip()
        texte = re.sub(r"\*\*\s*\*\*", "", texte).strip()
        if texte:
            self.lignes.append(self.prefixe + texte)
        self.courant, self.prefixe = [], ""

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("h1", "h2"):
            self._fin_bloc(); self.prefixe = "## "
        elif tag in ("h3", "h4", "h5", "h6"):
            self._fin_bloc(); self.prefixe = "### "
        elif tag == "summary":
            self._fin_bloc(); self.prefixe = "### "
        elif tag in self.BLOCS:
            self._fin_bloc()
        elif tag in ("ul", "ol"):
            self._fin_bloc(); self.listes.append([tag, 0])
        elif tag == "li":
            self._fin_bloc()
            if self.listes:
                self.listes[-1][1] += 1
                self.prefixe = "- " + (f"{self.listes[-1][1]}. " if self.listes[-1][0] == "ol" else "")
            else:
                self.prefixe = "- "
        elif tag == "blockquote":
            self._fin_bloc(); self.prefixe = "> "
        elif tag in ("strong", "b"):
            if not self.prefixe.startswith("#"):
                self.courant.append("**"); self.gras += 1
        elif tag in ("em", "i"):
            if not self.prefixe.startswith("#"):
                self.courant.append("*")
        elif tag == "br":
            self.courant.append(" ")
        elif tag == "a":
            self.lien = [a.get("href", ""), len(self.courant)]
        elif tag == "img":
            src = self.ctx.image(a.get("src", ""), self.usage)
            if src:
                self._fin_bloc()
                self.lignes.append(f"![{(a.get('alt') or '').strip()}]({src})")

    def handle_endtag(self, tag):
        if tag in ("h1", "h2", "h3", "h4", "h5", "h6", "summary", "li", "blockquote") or tag in self.BLOCS:
            self._fin_bloc()
        elif tag in ("ul", "ol"):
            self._fin_bloc()
            if self.listes:
                self.listes.pop()
        elif tag in ("strong", "b"):
            if self.gras:
                self.courant.append("**"); self.gras -= 1
        elif tag in ("em", "i"):
            if not self.prefixe.startswith("#"):
                self.courant.append("*")
        elif tag == "a" and self.lien:
            href, debut = self.lien
            self.lien = None
            texte = "".join(self.courant[debut:]).strip()
            cible = self.ctx.lien(href)
            if cible and texte:
                texte_net = texte.replace("**", "").replace("[", "(").replace("]", ")")
                self.courant[debut:] = [f"[{texte_net}]({cible})"]

    def handle_data(self, data):
        self.courant.append(data.replace("\n", " "))

    def resultat(self) -> str:
        self._fin_bloc()
        blocs = []
        for l in self.lignes:
            l = re.sub(r"\*\*(\s*)\*\*", r"\1", l)          # gras vide
            l = re.sub(r"(?<![*\w])\*(\s+)\*(?![*\w])", r"\1", l)   # italique vide entre deux espaces
            blocs.append(l)
        # listes : éléments consécutifs sans ligne vide ; autres blocs séparés par une ligne vide
        out = []
        for i, l in enumerate(blocs):
            if i and not (l.startswith("- ") and blocs[i - 1].startswith("- ")):
                out.append("")
            out.append(l)
        return "\n".join(out).strip()


def html_vers_balisage(h: str, ctx: Contexte, usage: str) -> str:
    if not (h or "").strip():
        return ""
    p = _VersBalisage(ctx, usage)
    p.feed(h)
    p.close()
    return p.resultat()


def texte_simple(h: str) -> str:
    t = re.sub(r"<[^>]+>", " ", h or "")
    return re.sub(r"\s+", " ", html.unescape(t)).strip()


# ═══════════════ Modèles du thème → balisage simple ═══════════════

TECHNIQUE = {
    "fond", "colonnes", "style", "classe", "mb", "pb", "pt", "gap", "largeur", "align", "couleur", "taille", "art",
    "balise", "css", "padding", "padding_top", "padding_bottom", "radius", "voile", "direction", "justifier", "aligner",
    "mobile", "colonnes_mobile", "marge_haut", "profils", "tag", "mail_tag", "lettre_tag", "cle", "delai", "etape",
    "etape_active", "mode", "vue", "youtube", "video_duree", "video_icone", "plein_mobile", "html", "evenement",
    "agenda_off", "show_tbd", "faq_seo", "centre", "en_avant", "bientot", "lettre", "douleurs_dabord", "produit",
    "collection", "profil_defaut", "champ1", "champ2", "champ3", "champs", "consentement", "accord", "merci", "ancre",
    "ariane1", "ariane1_lien", "ariane2", "ariane2_lien", "ariane_fin", "ariane_page", "statut", "sujet", "sujets",
    "email_exemple", "prenom_exemple", "profil_exemple", "g_retour", "page_suivante", "icone", "agenda", "fil_1",
    "fil_2", "fil_3", "attente", "mail_case", "rgpd", "numero", "date", "etat", "vendeur", "atelier_date",
    "lien_retour", "fenetre_bouton", "fenetre_titre", "fenetre_mot", "fenetre_texte", "form_titre", "form_texte",
    "credit_montant", "lien_oui", "lien_non", "bouton_oui", "bouton_non", "etape2", "non", "non_lien", "custom_liquid",
    "show_dividers", "layout", "id", "prix_nombre", "video_legende",
}
# Sections de l'espace client Shopify (données d'exemple, pas de contenu éditorial)
SECTIONS_IGNOREES = {"zy8-compte", "zayado-favoris", "main-404", "apps"}
# Sections dont le texte est écrit en dur dans le code Liquid (aucun réglage) : texte repris entre deux repères
# (début, fin), pour laisser de côté les formulaires et les écrans du quiz.
SECTIONS_TEXTE_FIXE = {
    "zy-impact": (None, None),
    "zy-diag-equilibre-score": ("Diagnostic d'équilibre · 3 minutes", "← Question précédente"),
    "zy8-tunnel-reprise": ("## Découvrez pourquoi", "### Entrez vos informations"),
}


def _est_url(v: str) -> bool:
    return bool(re.match(r"^(/|#|https?://|shopify://|mailto:|tel:)", (v or "").strip()))


def _inline(v: str, ctx: Contexte, usage: str) -> str:
    """Texte court d'un réglage (peut contenir <em>, <strong>, <br>) → texte en ligne."""
    if "<" in v:
        return html_vers_balisage(v, ctx, usage).replace("\n\n", " ").strip()
    return re.sub(r"\s+", " ", v).strip()


def _lien_md(libelle: str, url: str, ctx: Contexte) -> str:
    """Bouton du thème → lien. Ancre de formulaire ou adresse vide : bouton omis (il n'a pas de cible dans la
    Marketplace). E-mail / téléphone : libellé gardé en texte (il porte l'information)."""
    cible = ctx.lien(url)
    libelle = libelle.strip().replace("[", "(").replace("]", ")")
    if cible:
        return f"[{libelle}]({cible})"
    if re.match(r"^(mailto|tel):", (url or "").strip(), re.I):
        return libelle
    return ""


def _liste(valeur: str, ctx: Contexte, usage: str, faq: bool = False) -> list:
    """Lignes « A | B | /lien | C » (format des réglages du thème) → éléments de liste du CMS."""
    lignes = []
    for brute in valeur.replace("\r", "").split("\n"):
        brute = brute.strip()
        if not brute:
            continue
        parties = [p.strip() for p in brute.split("|")]
        urls = [p for p in parties if _est_url(p)]
        # « … | Voir le détail | /lien | oui » : le libellé du bouton (juste avant l'adresse) et les drapeaux oui/non
        # sont des réglages d'affichage, pas du texte.
        boutons = {i - 1 for i, p in enumerate(parties) if _est_url(p) and i >= 2}
        textes = [_inline(p, ctx, usage) for i, p in enumerate(parties)
                  if p and not _est_url(p) and i not in boutons and p.lower() not in ("oui", "non", "true", "false")]
        if faq and len(textes) >= 2:
            lignes.append(("faq", textes[0], " ".join(textes[1:])))
            continue
        if not textes:
            continue
        tete = textes[0]
        if urls:
            tete = _lien_md(tete, urls[0], ctx)
        if len(textes) >= 2:
            lignes.append(("li", f"**{tete}** : " + " · ".join(textes[1:]) if not urls else f"{tete} : " + " · ".join(textes[1:])))
        else:
            lignes.append(("li", tete))
    return lignes


ETIQUETTES = {"pilule", "surtitre", "sur_titre", "type", "role", "etiquette_vedette", "badge", "duree", "pour",
              "threshold", "credits", "validity", "rate", "maj", "carte_pilule", "final_pilule", "chemins_pilule",
              "conseil_pilule", "atelier_pilule", "douleurs_pilule", "pb_pilule"}
LISTES_FAQ = {"questions"}


class Rendu:
    def __init__(self, ctx: Contexte, usage: str, titre_page: str):
        self.ctx, self.usage, self.titre_page = ctx, usage, titre_page
        self.blocs = []
        self.inconnus = set()

    def ajouter(self, *blocs):
        for b in blocs:
            b = (b or "").strip()
            if b and (not self.blocs or self.blocs[-1] != b):
                self.blocs.append(b)

    def reglages(self, s: dict, type_bloc: str = ""):
        if not isinstance(s, dict):
            return
        # Blocs du constructeur de pages du thème (z-titre, z-surtitre) : leur texte est un titre ou une étiquette.
        if type_bloc in ("z-titre", "z-surtitre") and isinstance(s.get("texte"), str) and s["texte"].strip():
            t = _inline(s["texte"], self.ctx, self.usage).replace("*", "").strip()
            if type_bloc == "z-surtitre":
                self.ajouter(f"*{t}*")
            elif t.lower() != self.titre_page.strip().lower():
                self.ajouter(f"{'###' if s.get('balise') in ('h3', 'h4') else '##'} {t}")
            return
        cles = list(s.keys())
        faits = set()
        # titres composés : titre + mot (+ fin) ; x_titre + x_mot
        for k in cles:
            if k in faits or not isinstance(s.get(k), str):
                continue
            v = s[k].strip()
            if k in TECHNIQUE or k.endswith("_lien") and not v:
                faits.add(k)
                continue
            if not v:
                continue
            base = k[:-6] if k.endswith("_titre") else ("" if k in ("titre", "title") else None)
            if base is not None:
                mot_k = (base + "_mot") if base else "mot"
                fin_k = "titre_fin" if not base else None
                titre = _inline(v, self.ctx, self.usage)
                if isinstance(s.get(mot_k), str) and s[mot_k].strip():
                    titre = f"{titre} {s[mot_k].strip()}"
                    faits.add(mot_k)
                if not base and isinstance(s.get("fin"), str) and s["fin"].strip():
                    titre = titre + s["fin"].rstrip() if s["fin"].startswith(" ") else f"{titre} {s['fin'].strip()}"
                    faits.add("fin")
                if fin_k and isinstance(s.get(fin_k), str) and s[fin_k].strip():
                    titre = f"{titre} {s[fin_k].strip()}"
                    faits.add(fin_k)
                titre = titre.replace("**", "").replace("*", "")
                niveau = "##" if type_bloc in ("", "hero", "cta", "intro", "z-titre") or base else "###"
                if titre.strip().lower() != self.titre_page.strip().lower():
                    self.ajouter(f"{niveau} {titre}")
                faits.add(k)
                continue
            if k in ("mot", "fin", "titre_fin") or k.endswith("_mot"):
                continue
            if k == "question":
                rep = s.get("reponse", "")
                self.ajouter(f"### {_inline(v, self.ctx, self.usage)}",
                             html_vers_balisage(rep, self.ctx, self.usage) if "<" in rep else rep.strip())
                faits.update({"question", "reponse"})
                continue
            if k in ("nom", "name"):
                self.ajouter(f"### {_inline(v, self.ctx, self.usage)}")
                continue
            # images
            if v.startswith("shopify://shop_images/") or k in ("image_fichier",):
                url = self.ctx.image(v.replace("shopify://shop_images/", ""), self.usage)
                if url:
                    # Image d'illustration d'une section : son titre la suit déjà. La vitrine affiche le texte
                    # alternatif en légende : laissé vide pour ne pas répéter le titre sous chaque image.
                    self.ajouter(f"![]({url})")
                continue
            # boutons : libellé + adresse
            lien_k = None
            if k.startswith("bouton") or k.endswith(("_bouton", "_cta")) or k in ("libelle", "lien_libelle", "cta") \
                    or k.endswith("_libelle") or k == "reco_tout":
                for cand in (k.replace("bouton", "lien"), k.replace("_libelle", ""), k + "_lien", "bouton_lien", "lien",
                             k.replace("_bouton", "_lien"), k.replace("_cta", "_lien"), "cta_lien" if k == "cta" else ""):
                    if cand and cand != k and isinstance(s.get(cand), str) and s[cand].strip():
                        lien_k = cand
                        break
                if lien_k:
                    self.ajouter(_lien_md(_inline(v, self.ctx, self.usage), s[lien_k], self.ctx))
                    faits.add(lien_k)
                # bouton sans adresse (formulaire du thème) : rien à afficher
                continue
            if k == "liens" and "|" in v:
                items = _liste(v, self.ctx, self.usage)
                self.ajouter("\n".join(f"- {t[1]}" for t in items if t[0] == "li"))
                continue
            if k.startswith("lien") or k.endswith("_lien") or _est_url(v):
                continue
            if k in ETIQUETTES:
                self.ajouter(f"*{_inline(v, self.ctx, self.usage).replace('*', '')}*")
                continue
            if k in ("prix",):
                suffixe = s.get("prix_suffixe", "") or ""
                self.ajouter(f"**{v}{suffixe}**")
                faits.add("prix_suffixe")
                continue
            if k in ("citation",):
                self.ajouter(f"> {_inline(v, self.ctx, self.usage)}")
                continue
            if "<" in v and re.search(r"</?(p|ul|li|h\d|strong|em|br|a)\b", v):
                self.ajouter(html_vers_balisage(v, self.ctx, self.usage))
                continue
            if "\n" in v and ("|" in v or k in ("points", "puces", "perks", "suite", "preparer", "compris", "avant",
                                                 "apres", "garanties", "evite_liste", "obtenir_liste", "vous_liste",
                                                 "qui_oui", "pas_pour", "badges", "engagements", "elements", "puce", "puces")):
                items = _liste(v, self.ctx, self.usage, faq=k in LISTES_FAQ)
                lis = [f"- {t[1]}" for t in items if t[0] == "li"]
                if lis:
                    self.ajouter("\n".join(lis))
                for t in items:
                    if t[0] == "faq":
                        self.ajouter(f"### {t[1]}", t[2])
                continue
            if "|" in v and k in ("elements", "chiffres", "douleurs", "vous", "etapes", "infos", "offres", "forts",
                                  "portes", "situations", "chemins", "reco", "qui_non", "droite", "gauche",
                                  "modalites", "recap", "questions", "liens"):
                items = _liste(v, self.ctx, self.usage, faq=k in LISTES_FAQ)
                self.ajouter("\n".join(f"- {t[1]}" for t in items if t[0] == "li"))
                continue
            if "\n" in v:
                for para in re.split(r"\n+", v):
                    self.ajouter(_inline(para, self.ctx, self.usage))
                continue
            if len(v) >= 3:
                if k not in ("texte", "text", "intro", "mention", "note", "reponse", "aide", "source", "rassure",
                             "description", "chiffres_source", "vous_court", "adresse", "libelle") and not k.endswith(("_texte", "_note")):
                    self.inconnus.add(k)
                self.ajouter(_inline(v, self.ctx, self.usage))

    def blocs_de(self, conteneur: dict):
        blocs = conteneur.get("blocks") or {}
        ordre = conteneur.get("block_order") or list(blocs.keys())
        for bid in ordre:
            b = blocs.get(bid)
            if not b or b.get("disabled"):
                continue
            self.reglages(b.get("settings") or {}, b.get("type", ""))
            if b.get("blocks"):
                self.blocs_de(b)

    def modele(self, j: dict):
        sections = j.get("sections") or {}
        for sid in j.get("order") or list(sections.keys()):
            s = sections.get(sid)
            if not s or s.get("disabled") or s.get("type") in SECTIONS_IGNOREES:
                continue
            if s.get("type") == "custom-liquid":
                code = (s.get("settings") or {}).get("custom_liquid", "")
                code = re.sub(r"<style.*?</style>|<script.*?</script>|\{%.*?%\}|\{\{.*?\}\}", " ", code, flags=re.S)
                self.ajouter(html_vers_balisage(code, self.ctx, self.usage))
                continue
            avant = len(self.blocs)
            self.reglages(s.get("settings") or {}, "")
            self.blocs_de(s)
            if len(self.blocs) == avant and s.get("type") in SECTIONS_TEXTE_FIXE and self.dossier_sections:
                self.texte_fixe(s["type"])

    dossier_sections = ""

    def texte_fixe(self, type_section: str):
        chemin = os.path.join(self.dossier_sections, f"{type_section}.liquid")
        if not os.path.isfile(chemin):
            return
        code = open(chemin, encoding="utf-8").read()
        code = re.sub(r"(?s)\{%-?\s*(schema|style|stylesheet|javascript|comment)\s*-?%\}.*?\{%-?\s*end\1\s*-?%\}"
                      r"|<style.*?</style>|<script.*?</script>|<svg.*?</svg>|<form.*?</form>|<!--.*?-->", "", code)
        code = re.sub(r"(?s)\{%.*?%\}|\{\{.*?\}\}", " ", code)
        texte = html_vers_balisage(code, self.ctx, self.usage)
        debut, fin = SECTIONS_TEXTE_FIXE[type_section]
        if debut and debut in texte:
            texte = texte[texte.index(debut):]
        if fin and fin in texte:
            texte = texte[:texte.index(fin)]
        texte = re.sub(r"\*\*([^*]+)\*\*(?=\w)", r"**\1** ", texte)   # « **26 000**transmissions »
        # libellés des boutons du quiz / du lecteur vidéo (sans cible dans la Marketplace)
        texte = re.sub(r"(?m)^Regarder la vidéo gratuite \(45 s\)\n*|\s*Commencer mon diagnostic$", "", texte)
        self.ajouter(texte)

    def texte(self) -> str:
        return "\n\n".join(self.blocs).strip()


# ═══════════════ SQL ═══════════════

def sql_txt(v) -> str:
    if v is None:
        return "NULL"
    if isinstance(v, bool):
        return "1" if v else "0"
    if isinstance(v, (int, float)):
        return str(v)
    s = str(v).replace("\\", "\\\\").replace("'", "''").replace("\r", "").replace("\n", "\\n").replace("\x00", "")
    return f"'{s}'"


def sql_date(iso: str):
    if not iso:
        return None
    d = datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(timezone.utc)
    return d.strftime("%Y-%m-%d %H:%M:%S")


def seo_description(texte: str) -> str:
    t = re.sub(r"^\*[^*\n]+\*$", " ", texte, flags=re.M)        # étiquettes (*Tarifs*) : pas une phrase
    t = re.sub(r"!\[[^\]]*\]\([^)]*\)", " ", t)
    t = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", t)
    t = re.sub(r"^#+\s.*$", " ", t, flags=re.M)
    t = re.sub(r"[*>#]|^- ", " ", t, flags=re.M)
    t = re.sub(r"\s+", " ", t).strip()
    if len(t) <= 160:
        return t
    coupe = t[:157].rsplit(" ", 1)[0]
    return coupe.rstrip(" ,;:·") + "…"


# ═══════════════ Import ═══════════════

def principal(source: str) -> dict:
    ctx = Contexte(source)
    dossier_pages = glob.glob(os.path.join(source, "zayado-pages-contenus-*"))[0]
    dossier_modeles = os.path.join(dossier_pages, "theme", "templates")
    Rendu.dossier_sections = os.path.join(dossier_pages, "theme", "sections")
    donnees = glob.glob(os.path.join(source, "zayado-contenus-*-donnees"))[0]
    pages_csv = list(csv.DictReader(open(os.path.join(dossier_pages, "pages.csv"), encoding="utf-8-sig"), delimiter=";"))
    articles_src = json.load(open(os.path.join(donnees, "articles.json"), encoding="utf-8"))
    menus = json.load(open(os.path.join(donnees, "menus.json"), encoding="utf-8"))

    for r in pages_csv:
        h = r["URL de la page"].rstrip("/").rsplit("/", 1)[1]
        if h not in PAGE_FONCTIONNELLE:
            ctx.pages_connues.add(PAGE_EXISTANTE.get(h, h))
    for _, (slug, _) in MODELE_SANS_PAGE.items():
        ctx.pages_connues.add(slug)

    # ── Pages ──
    pages, inventaire_pages, inconnus = [], [], {}
    modeles_utilises = set()
    for r in pages_csv:
        h = r["URL de la page"].rstrip("/").rsplit("/", 1)[1]
        titre = r["Titre"].strip()
        publie = r["Publiée"].strip().lower() == "oui"
        ligne = {"shopify": f"/pages/{h}", "titre": titre, "publiee": publie, "html": len(r["Contenu HTML"]),
                 "modele": MODELE_DE_PAGE.get(h, ""), "images": []}
        if h in PAGE_FONCTIONNELLE:
            ligne.update({"cas": "fonctionnelle", "marketplace": PAGE_FONCTIONNELLE[h]})
            inventaire_pages.append(ligne)
            modeles_utilises.add(MODELE_DE_PAGE.get(h, ""))
            continue
        usage = f"page:{h}"
        rendu = Rendu(ctx, usage, titre)
        corps_html = html_vers_balisage(r["Contenu HTML"], ctx, usage)
        nom_modele = MODELE_DE_PAGE.get(h)
        j = charger_modele(dossier_modeles, nom_modele) if nom_modele else None
        if nom_modele:
            modeles_utilises.add(nom_modele)
        if j:
            rendu.modele(j)
        texte_modele = rendu.texte()
        # Le HTML de la page (texte saisi dans Shopify) puis les textes des sections du modèle.
        contenu = "\n\n".join(x for x in (corps_html, texte_modele) if x).strip()
        if rendu.inconnus:
            inconnus[h] = sorted(rendu.inconnus)
        slug = PAGE_EXISTANTE.get(h, h)
        pages.append({"id": ident("page", slug), "slug": slug, "titre": titre[:255], "contenu": contenu,
                      "seo_titre": titre[:255], "seo_description": seo_description(contenu),
                      "statut": "publie" if publie else "brouillon", "systeme": slug in PAGE_EXISTANTE.values(),
                      "publie_le": sql_date(r["Date de publication"]) if publie else None, "origine": f"/pages/{h}"})
        ligne.update({"cas": "existante" if h in PAGE_EXISTANTE else "nouvelle", "marketplace": f"/{slug}",
                      "caracteres": len(contenu)})
        inventaire_pages.append(ligne)

    # ── Modèles du thème sans page : pages créées (publiées si leur adresse est liée, sinon brouillon) ──
    modeles_orphelins = []
    for nom, (slug, titre) in MODELE_SANS_PAGE.items():
        j = charger_modele(dossier_modeles, nom)
        usage = f"page:{slug}"
        rendu = Rendu(ctx, usage, titre)
        rendu.modele(j)
        contenu = rendu.texte()
        modeles_utilises.add(nom)
        pages.append({"id": ident("page", slug), "slug": slug, "titre": titre, "contenu": contenu, "seo_titre": titre,
                      "seo_description": seo_description(contenu), "statut": None, "systeme": False,
                      "publie_le": None, "origine": f"modèle {nom}"})
        modeles_orphelins.append({"modele": nom, "slug": slug, "titre": titre, "caracteres": len(contenu)})

    # ── Catégories et articles du Journal ──
    journal = charger_modele(dossier_modeles, "blog.journal.json")
    rubriques = []
    for sec in journal["sections"].values():
        for bid in sec.get("block_order") or (sec.get("blocks") or {}).keys():
            b = sec["blocks"][bid]
            if b.get("type") == "rubrique" and b["settings"].get("tag"):
                rubriques.append(b["settings"])
    categories = [{"id": ident("categorie", r["tag"]), "slug": slugifier(r["libelle"]), "nom": r["libelle"],
                   "resume": r.get("texte", ""), "tag": r["tag"], "ordre": i * 10} for i, r in enumerate(rubriques, 1)]
    articles, inventaire_articles = [], []
    for a in articles_src:
        ctx.articles_connus.add(a["handle"])
    for a in articles_src:
        usage = f"article:{a['handle']}"
        contenu = html_vers_balisage(a["body"], ctx, usage)
        resume = texte_simple(a.get("summary") or "")
        image = ctx.image(a["image"]["url"], usage) if a.get("image") else ""
        tags = [t for t in a.get("tags") or []]
        cats = [c["id"] for c in categories if c["tag"] in tags]
        publie = bool(a.get("publishedAt"))
        articles.append({"id": ident("article", a["handle"]), "slug": a["handle"], "titre": a["title"].strip()[:255],
                         "resume": resume, "contenu": contenu, "image": image,
                         "image_origine": (a["image"]["url"].split("?")[0] if a.get("image") else ""),
                         "auteur": ((a.get("author") or {}).get("name") or "")[:120], "tags": ", ".join(tags)[:255],
                         "categorie_ids": cats, "seo_titre": a["title"].strip()[:255],
                         "seo_description": (resume or seo_description(contenu))[:500],
                         "statut": "publie" if publie else "brouillon", "publie_le": sql_date(a.get("publishedAt"))})
        inventaire_articles.append({"shopify": f"/blogs/journal/{a['handle']}", "titre": a["title"], "publie": publie,
                                    "image": image, "categories": [c["nom"] for c in categories if c["id"] in cats],
                                    "tags": tags, "caracteres": len(contenu)})

    # Liens des pages vers les modèles sans page : publiés si l'adresse est utilisée par un contenu publié ou un menu.
    def urls_menus(items):
        for i in items:
            yield i["url"]
            yield from urls_menus(i.get("items") or [])
    textes_publies = " ".join(p["contenu"] for p in pages if p["statut"] == "publie") + " " + \
        " ".join(a["contenu"] for a in articles if a["statut"] == "publie") + " " + \
        " ".join(ctx.lien(u) for m in menus for u in urls_menus(m["items"]))
    for p in pages:
        if p["statut"] is None:
            lie = re.search(rf"(^|[\s(])/{re.escape(p['slug'])}([\s)?#]|$)", textes_publies)
            p["statut"] = "publie" if lie else "brouillon"
            p["publie_le"] = "2026-12-05 12:00:00" if lie else None
            for o in modeles_orphelins:
                if o["slug"] == p["slug"]:
                    o["statut"] = p["statut"]

    # Liens internes cassés (vers une page ou un article qui n'existe pas dans le CMS)
    casses = {}
    for x in pages + articles:
        for u in re.findall(r"\]\((/[^)\s]*)\)", x["contenu"]):
            chemin = u.split("?")[0].split("#")[0]
            m = re.match(r"^/([^/]+)$", chemin)
            if m and m.group(1) not in ROUTES_VITRINE and m.group(1) not in {p["slug"] for p in pages} | ctx.articles_connus:
                casses.setdefault(u, set()).add(x["slug"])

    # ── Images : copie dans la vitrine ──
    os.makedirs(DOSSIER_IMAGES, exist_ok=True)
    for nom, info in ctx.images.items():
        dest = os.path.join(DOSSIER_IMAGES, info["fichier"])
        if not os.path.isfile(dest) or os.path.getsize(dest) != os.path.getsize(info["source"]):
            shutil.copyfile(info["source"], dest)

    # ── Redirections des anciennes adresses Shopify ──
    redirections = []
    for r in pages_csv:
        h = r["URL de la page"].rstrip("/").rsplit("/", 1)[1]
        redirections.append({"source": f"/pages/{h}", "destination": PAGE_FONCTIONNELLE.get(h) or f"/{PAGE_EXISTANTE.get(h, h)}"})
    for nom, (slug, _) in MODELE_SANS_PAGE.items():
        if not any(x["source"] == f"/pages/{slug}" for x in redirections):
            redirections.append({"source": f"/pages/{slug}", "destination": f"/{slug}"})
    for alias, cible in ALIAS_PAGES.items():
        redirections.append({"source": f"/pages/{alias}", "destination": cible if cible.startswith("/") else f"/{cible}"})
    redirections += [{"source": "/blogs/journal", "destination": "/blog"},
                     {"source": "/blogs/journal/tagged/:tag", "destination": "/blog?tag=:tag"},
                     {"source": "/blogs/journal/:slug", "destination": "/:slug"}]
    redirections += [{"source": f"/policies/{k}", "destination": v} for k, v in POLITIQUES.items()]
    os.makedirs(os.path.dirname(FICHIER_REDIRECTIONS), exist_ok=True)
    with open(FICHIER_REDIRECTIONS, "w", encoding="utf-8", newline="\n") as f:
        json.dump(redirections, f, ensure_ascii=False, indent=2)
        f.write("\n")

    ecrire_sql(pages, articles, categories)
    resultat = {"pages": pages, "articles": articles, "categories": categories, "ctx": ctx,
                "inventaire_pages": inventaire_pages, "inventaire_articles": inventaire_articles,
                "modeles_orphelins": modeles_orphelins, "inconnus": inconnus, "casses": casses,
                "modeles_non_utilises": sorted({f[5:-5] for f in os.listdir(dossier_modeles)
                                                if f.startswith("page.") and f != "page.json"} - modeles_utilises),
                "redirections": redirections, "source": source}
    ecrire_rapport(resultat)
    return resultat


def ecrire_sql(pages, articles, categories):
    maintenant = "UTC_TIMESTAMP()"
    L = []
    w = L.append
    w("-- " + "═" * 96)
    w("-- Données — Marketplace : contenus repris de la boutique Shopify zayado.net (pages, articles du Journal, images)")
    w("-- Date : 2026-12-07 · Base cible : MariaDB / MySQL (Hostinger, production)")
    w("-- Généré par bases_de_donnees/outils/import_contenus_shopify.py (ne pas modifier à la main : relancer l'outil).")
    w("--")
    w(f"-- Contenu : {len(categories)} catégories du blog, {len(articles)} articles, {len(pages)} pages "
      f"({sum(1 for p in pages if p['systeme'])} pages système complétées), 1 version « Import Shopify » par contenu.")
    w("-- Prérequis : 2026-12-07_marketplace_cms.sql (tables cms_*) puis 2026-12-07_marketplace_cms_adresses_seo.sql")
    w("-- (colonnes SEO / GEO, renseignées ici avec leurs valeurs vides : '', '', 1, '', '[]') déjà importés.")
    w("-- Images : servies par la vitrine (/static/img/zayado/contenus/…), livrées avec son build : rien à téléverser.")
    w("--")
    w("-- Rejouable sans risque : un contenu déjà présent (même adresse) n'est jamais écrasé. Les pages système")
    w("-- (à propos, contact, FAQ, devenir vendeur) ne sont complétées que si leur contenu est encore vide.")
    w("-- Avant : sauvegarde (phpMyAdmin › Exporter).")
    w("-- " + "═" * 96)
    w("")
    w("SET NAMES utf8mb4;")
    w("")
    w("-- ── Catégories du blog (rubriques du Journal Shopify)")
    for c in categories:
        w("INSERT IGNORE INTO cms_categories_articles (id, slug, nom, resume, image, ordre, cree_le, maj_le) VALUES "
          f"({sql_txt(c['id'])}, {sql_txt(c['slug'])}, {sql_txt(c['nom'])}, {sql_txt(c['resume'])}, '', {c['ordre']}, "
          f"{maintenant}, {maintenant});")
    w("")
    # Colonnes du bloc Référencement SEO / GEO (2026-12-07_marketplace_cms_adresses_seo.sql) : obligatoires en
    # production (NOT NULL sans valeur par défaut), donc toujours renseignées ; geo_faq = JSON valide.
    seo_cols = ", seo_mots_cles, seo_image, seo_indexer, geo_resume, geo_faq"
    seo_vals = ", '', '', 1, '', '[]'"
    w("-- ── Articles du blog")
    for a in articles:
        cols = "id, slug, titre, resume, contenu, image, auteur, tags, categorie_ids, seo_titre, seo_description, statut, publie_le, cree_le, maj_le, maj_par" + seo_cols
        cree = sql_txt(a["publie_le"]) if a["publie_le"] else maintenant
        vals = ", ".join([sql_txt(a["id"]), sql_txt(a["slug"]), sql_txt(a["titre"]), sql_txt(a["resume"]),
                          sql_txt(a["contenu"]), sql_txt(a["image"]), sql_txt(a["auteur"]), sql_txt(a["tags"]),
                          sql_txt(json.dumps(a["categorie_ids"])), sql_txt(a["seo_titre"]), sql_txt(a["seo_description"][:500]),
                          sql_txt(a["statut"]), sql_txt(a["publie_le"]), cree, maintenant, "NULL"]) + seo_vals
        w(f"INSERT IGNORE INTO cms_articles ({cols}) VALUES ({vals});")
    w("")
    # Couvertures d'abord servies depuis le CDN Shopify (import précédent) : désormais locales. Seule une
    # couverture encore égale à l'adresse du CDN est remplacée ; une image choisie depuis dans le CMS reste.
    cdn = [a for a in articles if a["image"].startswith("/") and a.get("image_origine", "").startswith("http")]
    if cdn:
        w("-- ── Couvertures d'articles téléchargées du CDN Shopify (servies par la vitrine)")
        for a in cdn:
            w(f"UPDATE cms_articles SET image = {sql_txt(a['image'])} WHERE id = {sql_txt(a['id'])} "
              f"AND image = {sql_txt(a['image_origine'])};")
        w("")
    w("-- ── Pages libres (nouvelles)")
    for p in pages:
        if p["systeme"]:
            continue
        cols = "id, slug, titre, contenu, seo_titre, seo_description, statut, systeme, editable, publie_le, cree_le, maj_le, maj_par" + seo_cols
        vals = ", ".join([sql_txt(p["id"]), sql_txt(p["slug"]), sql_txt(p["titre"]), sql_txt(p["contenu"]),
                          sql_txt(p["seo_titre"]), sql_txt(p["seo_description"]), sql_txt(p["statut"]), "0", "1",
                          sql_txt(p["publie_le"]), maintenant, maintenant, "NULL"]) + seo_vals
        w(f"INSERT IGNORE INTO cms_pages ({cols}) VALUES ({vals});")
    w("")
    w("-- ── Pages système déjà prévues par la Marketplace : contenu complété seulement s'il est encore vide")
    for p in pages:
        if not p["systeme"]:
            continue
        cols = "id, slug, titre, contenu, seo_titre, seo_description, statut, systeme, editable, publie_le, cree_le, maj_le, maj_par" + seo_cols
        vals = ", ".join([sql_txt(p["id"]), sql_txt(p["slug"]), sql_txt(p["titre"]), sql_txt(p["contenu"]),
                          sql_txt(p["seo_titre"]), sql_txt(p["seo_description"]), "'publie'", "1", "1",
                          sql_txt(p["publie_le"]), maintenant, maintenant, "NULL"]) + seo_vals
        w(f"INSERT INTO cms_pages ({cols}) VALUES ({vals})")
        w("  ON DUPLICATE KEY UPDATE")
        w("    titre = IF(TRIM(cms_pages.contenu) = '', VALUES(titre), cms_pages.titre),")
        w("    seo_titre = IF(TRIM(cms_pages.contenu) = '' AND cms_pages.seo_titre = '', VALUES(seo_titre), cms_pages.seo_titre),")
        w("    seo_description = IF(TRIM(cms_pages.contenu) = '' AND cms_pages.seo_description = '', VALUES(seo_description), cms_pages.seo_description),")
        w("    maj_le = IF(TRIM(cms_pages.contenu) = '', UTC_TIMESTAMP(), cms_pages.maj_le),")
        w("    contenu = IF(TRIM(cms_pages.contenu) = '', VALUES(contenu), cms_pages.contenu);")
    w("")
    w("-- ── Historique : une version « Import Shopify » restaurable pour chaque contenu importé")
    for a in articles:
        d = {k: a[k] for k in ("titre", "slug", "resume", "contenu", "image", "auteur", "tags", "categorie_ids",
                               "seo_titre", "seo_description")}
        w("INSERT IGNORE INTO cms_versions (id, type, cible_id, numero, donnees, note, auteur_id, cree_le) "
          f"SELECT {sql_txt(ident('version', a['id']))}, 'article', a.id, 1, {sql_txt(json.dumps(d, ensure_ascii=False))}, "
          f"'Import Shopify', NULL, {maintenant} FROM cms_articles a WHERE a.slug = {sql_txt(a['slug'])} "
          f"AND NOT EXISTS (SELECT 1 FROM cms_versions v WHERE v.type = 'article' AND v.cible_id = a.id);")
    for p in pages:
        d = {k: p[k] for k in ("titre", "slug", "contenu", "seo_titre", "seo_description")}
        w("INSERT IGNORE INTO cms_versions (id, type, cible_id, numero, donnees, note, auteur_id, cree_le) "
          f"SELECT {sql_txt(ident('version', p['id']))}, 'page', p.id, "
          f"(SELECT COALESCE(MAX(v.numero), 0) + 1 FROM cms_versions v WHERE v.type = 'page' AND v.cible_id = p.id), "
          f"{sql_txt(json.dumps(d, ensure_ascii=False))}, 'Import Shopify', NULL, {maintenant} FROM cms_pages p "
          f"WHERE p.slug = {sql_txt(p['slug'])} AND p.contenu = {sql_txt(p['contenu'])};")
    w("")
    w("-- ── Contrôle : nombre de contenus repris")
    w("SELECT (SELECT COUNT(*) FROM cms_categories_articles) AS categories, (SELECT COUNT(*) FROM cms_articles) AS articles,")
    w("       (SELECT COUNT(*) FROM cms_pages) AS pages, (SELECT COUNT(*) FROM cms_versions WHERE note = 'Import Shopify') AS versions_import;")
    os.makedirs(os.path.dirname(FICHIER_SQL), exist_ok=True)
    with open(FICHIER_SQL, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(L) + "\n")


def ecrire_rapport(r: dict):
    ctx = r["ctx"]
    ip, ia = r["inventaire_pages"], r["inventaire_articles"]
    L = []
    w = L.append
    w("# Import des contenus Shopify dans le CMS de la Marketplace")
    w("")
    w("Généré par `bases_de_donnees/outils/import_contenus_shopify.py` à partir de l'export Shopify du 5 décembre 2026 "
      "(dossier `templete/…/contenue`, hors dépôt). Données pour la production : "
      "`bases_de_donnees/schemas/migrations_manuelles/2026-12-07_marketplace_cms_contenus_shopify.sql`.")
    w("")
    w("## Synthèse")
    w("")
    w(f"- Pages Shopify détectées : **{len(ip)}** ({sum(1 for x in ip if x['publiee'])} publiées, "
      f"{sum(1 for x in ip if not x['publiee'])} non publiées).")
    w(f"- Pages existantes de la Marketplace complétées : **{sum(1 for x in ip if x['cas'] == 'existante')}** "
      f"({', '.join(x['marketplace'] for x in ip if x['cas'] == 'existante')}).")
    w(f"- Pages Shopify « espace client » redirigées vers la fonction existante : **{sum(1 for x in ip if x['cas'] == 'fonctionnelle')}** "
      f"({', '.join(x['shopify'] + ' → ' + x['marketplace'] for x in ip if x['cas'] == 'fonctionnelle')}).")
    w(f"- Nouvelles pages créées depuis les pages Shopify : **{sum(1 for x in ip if x['cas'] == 'nouvelle')}**.")
    w(f"- Pages créées depuis des modèles du thème sans page dans l'export : **{len(r['modeles_orphelins'])}** "
      f"({sum(1 for o in r['modeles_orphelins'] if o.get('statut') == 'publie')} publiées car liées depuis le site, "
      f"les autres en brouillon).")
    w(f"- Articles détectés : **{len(ia)}** — intégrés : **{len(r['articles'])}** "
      f"({sum(1 for a in ia if a['publie'])} publiés, {sum(1 for a in ia if not a['publie'])} en brouillon comme dans Shopify).")
    w(f"- Catégories du blog (rubriques du Journal) : **{len(r['categories'])}**.")
    w(f"- Images utilisées par les pages et articles, intégrées dans la vitrine : **{len(ctx.images)}** "
      f"(`frontend/zayado-marketplace/public/static/img/zayado/contenus`). "
      f"Images absentes de l'export : **{len(ctx.images_absentes)}**.")
    w("")
    w("## Pages")
    w("")
    w("| Adresse Shopify | Titre | Publiée | Cas | Adresse Marketplace | Modèle du thème | Caractères |")
    w("|---|---|---|---|---|---|---|")
    for x in ip:
        w(f"| {x['shopify']} | {x['titre']} | {'oui' if x['publiee'] else 'non'} | {x['cas']} | {x['marketplace']} | "
          f"{x['modele'] or '—'} | {x.get('caracteres', '—')} |")
    w("")
    w("## Pages créées depuis des modèles du thème sans page dans l'export")
    w("")
    w("Ces modèles portent des textes réels et leurs adresses sont citées par des liens du site ; "
      "l'export des pages ne les contient pas (pages supprimées ou remplacées dans Shopify). À relire.")
    w("")
    w("| Modèle | Adresse Marketplace | Titre donné | Statut | Caractères |")
    w("|---|---|---|---|---|")
    for o in r["modeles_orphelins"]:
        w(f"| {o['modele']} | /{o['slug']} | {o['titre']} | {o.get('statut', '')} | {o['caracteres']} |")
    w("")
    if r["modeles_non_utilises"]:
        w("Modèles du thème non repris (doublons ou outils interactifs sans texte) : "
          + ", ".join(f"`{m}`" for m in r["modeles_non_utilises"]) + ".")
        w("")
    w("## Articles")
    w("")
    w("| Adresse Shopify | Titre | Publié | Catégories | Image | Caractères |")
    w("|---|---|---|---|---|---|")
    for a in ia:
        img = "locale" if a["image"].startswith("/") else ("CDN Shopify (absente de l'export)" if a["image"] else "aucune")
        w(f"| {a['shopify']} | {a['titre']} | {'oui' if a['publie'] else 'non'} | {', '.join(a['categories']) or '—'} | {img} | {a['caracteres']} |")
    w("")
    w("## Images")
    w("")
    w("| Fichier dans la vitrine | Utilisée par |")
    w("|---|---|")
    for nom, info in sorted(ctx.images.items(), key=lambda kv: kv[1]["fichier"]):
        w(f"| {info['url']} | {', '.join(sorted(info['usages']))} |")
    w("")
    if ctx.images_absentes:
        w("### Images absentes de l'export")
        w("")
        w("| Adresse d'origine | Utilisée par |")
        w("|---|---|")
        for u, us in sorted(ctx.images_absentes.items()):
            w(f"| {u} | {', '.join(sorted(us))} |")
        w("")
    w("## Adresses")
    w("")
    w("- Pages : `/pages/{adresse}` (Shopify) → `/{adresse}` (Marketplace, à la racine), même adresse sauf : "
      + ", ".join(f"`/pages/{k}` → `/{v}`" for k, v in PAGE_EXISTANTE.items() if k != v)
      + ", " + ", ".join(f"`/pages/{k}` → `{v if v.startswith('/') else '/' + v}`" for k, v in ALIAS_PAGES.items()) + ".")
    w("- Articles : `/blogs/journal/{adresse}` → `/{adresse}` (à la racine) ; `/blogs/journal` → `/blog` ; "
      "`/blogs/journal/tagged/{tag}` → `/blog?tag={tag}`.")
    w("- Les anciennes adresses Shopify sont redirigées (308) par la vitrine : "
      "`frontend/zayado-marketplace/src/zayado/cms/redirections-shopify.json`, lu par `next.config.js`.")
    w(f"- Liens vers les produits, collections et panier Shopify laissés vers {BOUTIQUE_SHOPIFY} "
      f"(non importés dans la Marketplace) : {len(ctx.liens_boutique)} adresses : "
      + ", ".join(f"`{u}`" for u in sorted(ctx.liens_boutique)) + ".")
    w("- Liens e-mail, téléphone et ancres de formulaire convertis en texte (le CMS n'accepte que http(s) et /chemin) : "
      + ", ".join(f"`{u}`" for u in sorted(ctx.liens_texte)) + ".")
    if r["casses"]:
        w("- Liens internes sans contenu correspondant : "
          + "; ".join(f"`{u}` (dans {', '.join(sorted(s))})" for u, s in sorted(r["casses"].items())) + ".")
    else:
        w("- Liens internes vérifiés : tous mènent à une page ou un article importé, ou à une route existante.")
    w("")
    w("## Limites connues")
    w("")
    w("- Shopify n'exporte pas les champs SEO (meta title / description) des pages et articles : le titre SEO reprend "
      "le titre, la description reprend le résumé de l'article ou le début du texte de la page (160 caractères).")
    w("- Les formulaires, quiz et outils interactifs du thème (diagnostics, prise de rendez-vous, formulaires de contact, "
      "de rétractation et de signalement) ne sont pas des textes : seuls leurs textes sont repris. Les libellés des "
      "champs ne sont pas affichés.")
    w("- Le CMS affiche un texte balisé simple : la mise en page des sections Shopify (colonnes, cartes, fonds) "
      "n'est pas reproduite, la vitrine garde son propre design.")
    w("")
    w("## À faire à la main")
    w("")
    w("- Importer `2026-12-07_marketplace_cms_contenus_shopify.sql` sur Hostinger, après `2026-12-07_marketplace_cms.sql`, "
      "puis déployer la vitrine (les images et les redirections partent avec son build).")
    w("- Relire les pages juridiques reprises telles quelles (mentions légales, CGU marketplace, conditions vendeurs, "
      "services, cookies, livraison et retours) : elles décrivent la boutique Shopify (hébergement Shopify, "
      "paiement Shopify, adresses zayado.net). Le pied de page de la vitrine garde ses liens vers les textes "
      "juridiques de l'App.")
    w("- Relire les pages créées depuis des modèles sans page (tableau ci-dessus) et publier celles en brouillon "
      "si elles doivent être en ligne.")
    if ctx.images_absentes:
        w(f"- {len(ctx.images_absentes)} images de couverture d'articles ne sont pas dans l'export : elles pointent "
          "vers le CDN Shopify et disparaîtront si la boutique Shopify ferme.")
    w("- Les liens vers les produits et collections Shopify restent vers zayado.net tant que ces offres ne sont "
      "pas vendues dans la Marketplace.")
    w("")
    os.makedirs(os.path.dirname(FICHIER_RAPPORT), exist_ok=True)
    with open(FICHIER_RAPPORT, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(L) + "\n")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    res = principal(sys.argv[1] if len(sys.argv) > 1 else SOURCE_DEFAUT)
    print(f"pages {len(res['pages'])} · articles {len(res['articles'])} · catégories {len(res['categories'])} · "
          f"images {len(res['ctx'].images)} · absentes {len(res['ctx'].images_absentes)}")
    if res["inconnus"]:
        print("réglages non classés :", json.dumps(res["inconnus"], ensure_ascii=False))
    if res["casses"]:
        print("liens internes cassés :", {u: sorted(s) for u, s in res["casses"].items()})
    print("modèles non repris :", res["modeles_non_utilises"])
