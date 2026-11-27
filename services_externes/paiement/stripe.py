"""Fournisseur Stripe (API REST v1, sans SDK : même client httpx que Mollie, testable de la même façon).

  • paiement unique : Checkout Session (mode payment) ; 1er paiement d'un abonnement ou du Kit : le moyen
    de paiement est enregistré (setup_future_usage=off_session) pour les prélèvements et le Fast-Track ;
  • abonnement : Subscription démarrant à la fin de la période déjà payée (trial_end), moyen enregistré ;
  • webhook : POST /api/stripe/webhook, signature « Stripe-Signature » vérifiée (HMAC-SHA256, horodatage
    à ±5 min) avec le Webhook Signing Secret ; puis l'objet est RELU chez Stripe avec notre clé.
"""
import hashlib
import hmac
import json
import logging
import time
from datetime import date, datetime, timezone
from typing import Optional

import httpx
from fastapi import HTTPException

from .chiffrement import ChiffrementIndisponible
from .contrat import PaiementCree, PaiementLu, Prestataire, centimes, euros, masquer

API = "https://api.stripe.com/v1"
TOLERANCE_S = 300
log = logging.getLogger("zayado.paiements.stripe")

STATUTS_PI = {"succeeded": "paid", "processing": "pending", "requires_capture": "authorized",
              "canceled": "canceled", "requires_payment_method": "pending", "requires_action": "pending",
              "requires_confirmation": "pending"}


def aplatir(donnees: dict, prefixe: str = "") -> list:
    """{"a": {"b": 1}, "l": [{"x": 2}]} → [("a[b]", "1"), ("l[0][x]", "2")] (encodage formulaire de Stripe)."""
    sortie = []
    for k, v in donnees.items():
        cle = f"{prefixe}[{k}]" if prefixe else str(k)
        if v is None:
            continue
        if isinstance(v, dict):
            sortie += aplatir(v, cle)
        elif isinstance(v, (list, tuple)):
            for i, x in enumerate(v):
                sortie += aplatir(x, f"{cle}[{i}]") if isinstance(x, dict) else [(f"{cle}[{i}]", str(x))]
        elif isinstance(v, bool):
            sortie.append((cle, "true" if v else "false"))
        else:
            sortie.append((cle, str(v)))
    return sortie


def _meta(metadata: dict) -> dict:
    """Stripe : 50 clés max, valeurs texte de 500 caractères max."""
    return {str(k)[:40]: ("" if v is None else str(v))[:500] for k, v in list((metadata or {}).items())[:50]}


def intervalle_stripe(intervalle: str) -> tuple[str, int]:
    """« 1 month » → (month, 1) ; « 12 months » → (year, 1) ; « 14 days » → (day, 14)."""
    try:
        n, unite = (intervalle or "1 month").split()
        n = int(n)
    except ValueError:
        return "month", 1
    if unite.startswith("month"):
        return ("year", n // 12) if n % 12 == 0 else ("month", n)
    if unite.startswith("week"):
        return "week", n
    if unite.startswith("day"):
        return "day", n
    return "month", 1


class StripeProvider(Prestataire):
    nom = "stripe"
    libelle = "Stripe"
    champs = ("secret_key", "publishable_key", "webhook_secret")
    requis = ("secret_key", "publishable_key", "webhook_secret")

    @staticmethod
    def webhook_url() -> str:
        import os
        return f"{os.environ.get('PUBLIC_FRONTEND_URL', 'https://app.zayado.net').rstrip('/')}/api/stripe/webhook"

    def _ident(self, identifiants=None):
        if identifiants is not None:
            return identifiants
        try:
            return self._g.identifiants.identifiants(self.nom)
        except ChiffrementIndisponible as e:
            raise HTTPException(503, f"Paiement indisponible : {e}") from None

    def _cle(self, identifiants=None) -> str:
        cle = self._ident(identifiants).get("secret_key")
        if not cle:
            raise HTTPException(503, "Stripe n'est pas configuré : Secret Key absente"
                                     + (" (variable STRIPE_SECRET_KEY)." if self._g.identifiants.source() == "railway"
                                        else " (Admin › Configuration des paiements)."))
        return cle

    async def _appel(self, methode: str, chemin: str, donnees: Optional[dict] = None, quoi: str = "la demande",
                     params: Optional[list] = None, idempotence: Optional[str] = None, identifiants=None,
                     tolerer_404: bool = False) -> dict:
        entetes = {"Authorization": f"Bearer {self._cle(identifiants)}"}
        if idempotence:
            entetes["Idempotency-Key"] = idempotence[:255]
        url = f"{API}/{chemin}"
        async with httpx.AsyncClient(timeout=20) as client:
            if methode == "POST":
                r = await client.post(url, data=aplatir(donnees or {}), headers=entetes)
            elif methode == "DELETE":
                r = await client.delete(url, headers=entetes)
            else:
                r = await client.get(url, params=params or [], headers=entetes)
        if r.status_code == 404 and tolerer_404:
            return {}
        if r.status_code >= 400:
            try:
                err = r.json().get("error") or {}
                motif = masquer((err.get("message") or "").strip())
                code = err.get("code") or err.get("type") or ""
            except Exception:  # noqa: BLE001
                motif, code = masquer(r.text[:200]), ""
            log.warning("Stripe %s refusé %s (%s) : %s", quoi, r.status_code, code, motif)
            exc = HTTPException(502, f"Stripe a refusé {quoi} ({r.status_code}) : {motif or 'motif non précisé'}")
            exc.code_stripe = code  # type: ignore[attr-defined]
            exc.statut_stripe = r.status_code  # type: ignore[attr-defined]
            raise exc
        return r.json() if r.content else {}

    async def _moyen_enregistre(self, client_id: str) -> Optional[str]:
        c = await self._appel("GET", f"customers/{client_id}", quoi="le client", tolerer_404=True)
        defaut = ((c.get("invoice_settings") or {}).get("default_payment_method"))
        if isinstance(defaut, dict):
            defaut = defaut.get("id")
        if defaut:
            return defaut
        pm = await self._appel("GET", f"customers/{client_id}/payment_methods", params=[("type", "card"), ("limit", "1")],
                               quoi="les moyens de paiement", tolerer_404=True)
        return ((pm.get("data") or [{}])[0] or {}).get("id")

    async def _session(self, *, montant, devise, description, retour_url, metadata, client_id=None, premier=False,
                       carte=False, cle_idempotence=None) -> PaiementCree:
        meta = _meta(metadata)
        corps = {
            "mode": "payment",
            "success_url": retour_url, "cancel_url": retour_url,
            "client_reference_id": meta.get("order_id") or None,
            "line_items": [{"quantity": 1, "price_data": {"currency": devise.lower(), "unit_amount": centimes(montant),
                                                          "product_data": {"name": description[:250]}}}],
            "metadata": meta,
            "payment_intent_data": {"metadata": meta, "description": description[:250]},
        }
        if client_id:
            corps["customer"] = client_id
        elif premier:
            corps["customer_creation"] = "always"
        if premier:
            corps["payment_intent_data"]["setup_future_usage"] = "off_session"
        if carte:
            corps["payment_method_types"] = ["card"]
        s = await self._appel("POST", "checkout/sessions", corps, "le paiement",
                              idempotence=f"session-{cle_idempotence}-{client_id or 'sans-client'}" if cle_idempotence else None)
        return PaiementCree(id=s["id"], checkout_url=s.get("url"), statut="pending")

    # ── Contrat ──
    async def creer_client(self, nom, email, metadata=None) -> str:
        c = await self._appel("POST", "customers", {"name": (nom or email or "Client Zayado")[:100], "email": email,
                                                     "metadata": _meta(metadata or {})}, "le client")
        return c.get("id")

    async def creer_paiement(self, *, montant, description, retour_url, metadata, devise="EUR", client_id=None,
                             premier=False, carte=False, cle_idempotence=None) -> PaiementCree:
        return await self._session(montant=montant, devise=devise, description=description, retour_url=retour_url,
                                   metadata=metadata, client_id=client_id, premier=premier, carte=carte,
                                   cle_idempotence=cle_idempotence)

    async def lire_paiement(self, paiement_id) -> Optional[PaiementLu]:
        if not self.configure():
            return None
        if paiement_id.startswith("cs_"):
            s = await self._appel("GET", f"checkout/sessions/{paiement_id}", params=[("expand[]", "payment_intent")],
                                  quoi="la vérification du paiement")
            pi = s.get("payment_intent") if isinstance(s.get("payment_intent"), dict) else {}
            if s.get("status") == "expired":
                statut = "expired"
            elif s.get("payment_status") in ("paid", "no_payment_required"):
                statut = "paid"
            elif pi.get("status") == "canceled":
                statut = "canceled"
            else:
                statut = "pending"
            return PaiementLu(id=paiement_id, statut=statut, montant=euros(s.get("amount_total")),
                              devise=(s.get("currency") or "").upper() or None, metadata=s.get("metadata") or {},
                              client_id=s.get("customer") if isinstance(s.get("customer"), str) else None)
        if paiement_id.startswith("pi_"):
            p = await self._appel("GET", f"payment_intents/{paiement_id}", quoi="la vérification du paiement")
            statut = STATUTS_PI.get(p.get("status", ""), "pending")
            if p.get("status") == "requires_payment_method" and p.get("last_payment_error"):
                statut = "failed"
            return PaiementLu(id=paiement_id, statut=statut, montant=euros(p.get("amount")),
                              devise=(p.get("currency") or "").upper() or None, metadata=p.get("metadata") or {},
                              client_id=p.get("customer") if isinstance(p.get("customer"), str) else None)
        if paiement_id.startswith("in_"):
            f = await self._appel("GET", f"invoices/{paiement_id}", quoi="la vérification de la facture")
            sub = f.get("subscription") or (((f.get("parent") or {}).get("subscription_details") or {}).get("subscription"))
            if isinstance(sub, dict):
                sub = sub.get("id")
            statut = {"paid": "paid", "void": "canceled", "uncollectible": "failed"}.get(f.get("status", ""), "pending")
            if f.get("status") == "open" and f.get("attempt_count", 0) > 0 and not f.get("next_payment_attempt"):
                statut = "failed"
            return PaiementLu(id=paiement_id, statut=statut, montant=euros(f.get("amount_paid") or f.get("amount_due")),
                              devise=(f.get("currency") or "").upper() or None,
                              metadata=((f.get("subscription_details") or {}).get("metadata") or f.get("metadata") or {}),
                              abonnement_id=sub, client_id=f.get("customer") if isinstance(f.get("customer"), str) else None,
                              recurrent=f.get("billing_reason") == "subscription_cycle")
        return None

    async def creer_abonnement(self, *, client_id, montant, intervalle, debut: date, description, metadata) -> str:
        pm = await self._moyen_enregistre(client_id)
        if not pm:
            raise HTTPException(409, "Aucun moyen de paiement enregistré chez Stripe pour ce client.")
        produit = await self._appel("POST", "products", {"name": description[:250], "metadata": _meta(metadata)}, "le produit")
        unite, n = intervalle_stripe(intervalle)
        corps = {"customer": client_id, "default_payment_method": pm, "off_session": True,
                 "items": [{"price_data": {"currency": "eur", "product": produit["id"], "unit_amount": centimes(montant),
                                           "recurring": {"interval": unite, "interval_count": n}}}],
                 "metadata": _meta(metadata), "proration_behavior": "none"}
        debut_ts = int(datetime(debut.year, debut.month, debut.day, 6, tzinfo=timezone.utc).timestamp())
        if debut_ts > time.time() + 60:
            corps["trial_end"] = debut_ts   # 1er prélèvement à la fin de la période déjà payée
        sub = await self._appel("POST", "subscriptions", corps, "l'abonnement")
        return sub.get("id")

    async def annuler_abonnement(self, client_id, abonnement_id) -> None:
        await self._appel("DELETE", f"subscriptions/{abonnement_id}", quoi="l'arrêt de l'abonnement", tolerer_404=True)

    async def debiter_moyen_enregistre(self, *, client_id, montant, description, metadata, retour_url,
                                       cle_idempotence=None) -> PaiementCree:
        pm = await self._moyen_enregistre(client_id)
        if pm:
            try:
                p = await self._appel("POST", "payment_intents", {
                    "amount": centimes(montant), "currency": "eur", "customer": client_id, "payment_method": pm,
                    "off_session": True, "confirm": True, "description": description[:250], "metadata": _meta(metadata),
                }, "le paiement", idempotence=f"pi-{cle_idempotence}" if cle_idempotence else None)
                statut = STATUTS_PI.get(p.get("status", ""), "pending")
                return PaiementCree(id=p["id"], checkout_url=None, statut=statut)
            except HTTPException as e:
                if getattr(e, "statut_stripe", 0) != 402:   # carte refusée / authentification requise → page de paiement
                    raise
        return await self._session(montant=montant, devise="EUR", description=description, retour_url=retour_url,
                                   metadata=metadata, client_id=client_id, cle_idempotence=cle_idempotence)

    async def tester(self, identifiants=None) -> dict:
        try:
            ident = self._ident(identifiants)
            from .identifiants import erreurs_format
            e = erreurs_format("stripe", {c: ident.get(c) for c in self.champs})
            if not ident.get("webhook_secret"):
                e.append("Webhook Signing Secret manquant : les paiements ne pourraient pas être confirmés.")
            if not ident.get("publishable_key"):
                e.append("Publishable Key manquante.")
            await self._appel("GET", "balance", quoi="le test de connexion", identifiants=ident)
            if e:
                return {"ok": False, "message": " ".join(e)[:250], "mode": ident.mode}
            return {"ok": True, "message": "Connexion Stripe réussie.", "mode": ident.mode}
        except HTTPException as e:
            return {"ok": False, "message": str(e.detail)[:250], "mode": None}
        except httpx.HTTPError:
            return {"ok": False, "message": "Stripe injoignable (réseau).", "mode": None}

    # ── Webhook ──
    def verifier_evenement(self, corps: bytes, entete: str, maintenant: Optional[float] = None) -> dict:
        """Vérifie « Stripe-Signature » puis renvoie l'événement. Lève HTTPException 400 sinon."""
        secret = self._ident().get("webhook_secret")
        if not secret:
            raise HTTPException(503, "Webhook Stripe non configuré.")
        horodatage, signatures = None, []
        for morceau in (entete or "").split(","):
            k, _, v = morceau.strip().partition("=")
            if k == "t":
                horodatage = v
            elif k == "v1":
                signatures.append(v)
        if not horodatage or not signatures or not horodatage.isdigit():
            raise HTTPException(400, "Signature Stripe absente ou mal formée.")
        if abs((maintenant or time.time()) - int(horodatage)) > TOLERANCE_S:
            raise HTTPException(400, "Signature Stripe expirée.")
        attendu = hmac.new(secret.encode(), f"{horodatage}.".encode() + corps, hashlib.sha256).hexdigest()
        if not any(hmac.compare_digest(attendu, s) for s in signatures):
            raise HTTPException(400, "Signature Stripe invalide.")
        try:
            return json.loads(corps)
        except ValueError:
            raise HTTPException(400, "Événement Stripe illisible.") from None
