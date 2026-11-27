"""Fournisseur Mollie : les appels REST v2 déjà utilisés par Zayado (commerce, tunnel Zayado, rendez-vous
reprise), regroupés ici sans changer les corps envoyés. Le webhook reste POST /api/mollie/webhook : Mollie
n'envoie qu'un identifiant, que l'on relit chez Mollie avec NOTRE clé — un appel forgé ne peut donc pas
déclarer un paiement payé."""
import logging
import os
from typing import Optional

import httpx
from fastapi import HTTPException

from .chiffrement import ChiffrementIndisponible
from .contrat import PaiementCree, PaiementLu, Prestataire, masquer

API = "https://api.mollie.com/v2"
log = logging.getLogger("zayado.paiements.mollie")

STATUTS = {"paid": "paid", "authorized": "authorized", "pending": "pending", "open": "pending",
           "failed": "failed", "canceled": "canceled", "expired": "expired"}


def _front() -> str:
    return os.environ.get("PUBLIC_FRONTEND_URL", "https://app.zayado.net").rstrip("/")


class MollieProvider(Prestataire):
    nom = "mollie"
    libelle = "Mollie"
    champs = ("api_key", "profile_id")
    requis = ("api_key",)

    @staticmethod
    def webhook_url() -> str:
        return f"{_front()}/api/mollie/webhook"

    def _ident(self, identifiants=None):
        if identifiants is not None:
            return identifiants
        try:
            return self._g.identifiants.identifiants(self.nom)
        except ChiffrementIndisponible as e:
            raise HTTPException(503, f"Paiement indisponible : {e}") from None

    def _cle(self, identifiants=None) -> str:
        cle = self._ident(identifiants).get("api_key")
        if not cle:
            source = self._g.identifiants.source()
            raise HTTPException(503, "Mollie n'est pas configuré : MOLLIE_API_KEY manque côté serveur." if source == "railway"
                                else "Mollie n'est pas configuré : clé API absente (Admin › Configuration des paiements).")
        return cle

    def _profil(self, corps: dict, identifiants=None) -> dict:
        """Jeton d'organisation / OAuth (access_…) : Mollie exige profileId (et testmode en test)."""
        ident = self._ident(identifiants)
        if ident.get("api_key").startswith("access_"):
            if ident.get("profile_id"):
                corps["profileId"] = ident.get("profile_id")
            if ident.mode == "test":
                corps["testmode"] = True
        return corps

    @staticmethod
    def _refus(r: httpx.Response, quoi: str) -> HTTPException:
        """Message lisible : le motif exact de Mollie (champ + détail), aussi écrit dans les logs."""
        try:
            j = r.json()
            motif = masquer(f"{j.get('detail', '')}{' (champ ' + j['field'] + ')' if j.get('field') else ''}".strip())
        except Exception:  # noqa: BLE001
            motif = masquer(r.text[:200])
        log.warning("Mollie %s refusé %s : %s", quoi, r.status_code, motif)
        return HTTPException(502, f"Mollie a refusé {quoi} ({r.status_code}) : {motif or 'motif non précisé'}")

    async def _appel(self, methode: str, chemin: str, corps: Optional[dict] = None, quoi: str = "la demande",
                     identifiants=None) -> dict:
        cle = self._cle(identifiants)
        entetes = {"Authorization": f"Bearer {cle}", "Content-Type": "application/json"}
        url = f"{API}/{chemin}"
        async with httpx.AsyncClient(timeout=20) as client:
            if methode == "POST":
                r = await client.post(url, json=self._profil(dict(corps or {}), identifiants), headers=entetes)
            elif methode == "DELETE":
                r = await client.delete(url, headers=entetes)
            else:
                r = await client.get(url, headers=entetes)
        if r.status_code >= 400 and not (methode == "DELETE" and r.status_code in (404, 410, 422)):
            raise self._refus(r, quoi)
        try:
            return r.json()
        except Exception:  # noqa: BLE001 — DELETE renvoie un corps vide
            return {}

    # ── Contrat ──
    async def creer_client(self, nom, email, metadata=None) -> str:
        c = await self._appel("POST", "customers", {"name": (nom or email or "Client Zayado")[:100], "email": email,
                                                     **({"metadata": metadata} if metadata else {})}, "le client")
        return c.get("id")

    async def creer_paiement(self, *, montant, description, retour_url, metadata, devise="EUR", client_id=None,
                             premier=False, carte=False, cle_idempotence=None) -> PaiementCree:
        corps = {"amount": {"currency": devise, "value": f"{float(montant):.2f}"}, "description": description[:255],
                 "redirectUrl": retour_url, "webhookUrl": self.webhook_url(), "metadata": metadata}
        if client_id:
            corps["customerId"] = client_id
            if premier:
                corps["sequenceType"] = "first"   # enregistre le moyen de paiement (mandat) pour la suite
        if carte:
            corps["method"] = "creditcard"
        d = await self._appel("POST", "payments", corps, "le paiement")
        return PaiementCree(id=d["id"], checkout_url=d.get("_links", {}).get("checkout", {}).get("href"),
                            statut=STATUTS.get(d.get("status", ""), "pending"))

    async def lire_paiement(self, paiement_id) -> Optional[PaiementLu]:
        if not self.configure():
            return None
        d = await self._appel("GET", f"payments/{paiement_id}", quoi="la vérification du paiement")
        montant = d.get("amount") or {}
        return PaiementLu(id=paiement_id, statut=STATUTS.get(d.get("status", ""), "pending"),
                          montant=montant.get("value"), devise=montant.get("currency"),
                          metadata=d.get("metadata") or {}, abonnement_id=d.get("subscriptionId"),
                          client_id=d.get("customerId"), recurrent=bool(d.get("subscriptionId")))

    async def creer_abonnement(self, *, client_id, montant, intervalle, debut, description, metadata) -> str:
        sub = await self._appel("POST", f"customers/{client_id}/subscriptions", {
            "amount": {"currency": "EUR", "value": f"{float(montant):.2f}"},
            "interval": intervalle or "1 month",
            "startDate": debut.isoformat(),
            "description": description[:255],
            "webhookUrl": self.webhook_url(),
            "metadata": metadata,
        }, "l'abonnement")
        return sub.get("id")

    async def annuler_abonnement(self, client_id, abonnement_id) -> None:
        await self._appel("DELETE", f"customers/{client_id}/subscriptions/{abonnement_id}", quoi="l'arrêt de l'abonnement")

    async def debiter_moyen_enregistre(self, *, client_id, montant, description, metadata, retour_url,
                                       cle_idempotence=None) -> PaiementCree:
        mandats = (await self._appel("GET", f"customers/{client_id}/mandates")).get("_embedded", {}).get("mandates", [])
        mandat = next((m for m in mandats if m.get("status") == "valid"), None)
        corps = {"amount": {"currency": "EUR", "value": f"{float(montant):.2f}"}, "customerId": client_id,
                 "description": description[:255], "webhookUrl": self.webhook_url(), "metadata": metadata}
        if mandat:
            corps.update({"sequenceType": "recurring", "mandateId": mandat["id"]})
        else:  # mandat absent ou en attente : page de paiement classique, rien n'est débité sans le client
            corps["redirectUrl"] = retour_url
        d = await self._appel("POST", "payments", corps, "le paiement")
        return PaiementCree(id=d["id"], statut=STATUTS.get(d.get("status", ""), "pending"),
                            checkout_url=None if mandat else d.get("_links", {}).get("checkout", {}).get("href"))

    async def tester(self, identifiants=None) -> dict:
        try:
            ident = self._ident(identifiants)
            cle = self._cle(ident)
            chemin = "organizations/me" if cle.startswith("access_") else "methods"
            await self._appel("GET", chemin, quoi="le test de connexion", identifiants=ident)
            return {"ok": True, "message": "Connexion Mollie réussie.", "mode": ident.mode}
        except HTTPException as e:
            return {"ok": False, "message": str(e.detail)[:250], "mode": None}
        except httpx.HTTPError:
            return {"ok": False, "message": "Mollie injoignable (réseau).", "mode": None}
