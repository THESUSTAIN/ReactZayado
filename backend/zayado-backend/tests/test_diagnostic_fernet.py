"""Diagnostic FERNET_KEY (infrastructure_securite/securite/diagnostic_fernet.py) : lecture seule garantie,
classement juste, aucune valeur secrète dans la sortie."""
import importlib.util
import json
from pathlib import Path

import pytest
from cryptography.fernet import Fernet

_CHEMIN = Path(__file__).resolve().parents[3] / "infrastructure_securite" / "securite" / "diagnostic_fernet.py"
_spec = importlib.util.spec_from_file_location("diagnostic_fernet", _CHEMIN)
D = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(D)

CLE = Fernet.generate_key().decode()
AUTRE = Fernet.generate_key().decode()
F, F_AUTRE = Fernet(CLE), Fernet(AUTRE)
SECRET = "jeton-ultra-secret-123"


class FausseBase:
    """Simule pymysql : enregistre chaque requête, sert des lignes préparées."""

    def __init__(self, tables):
        self.tables, self.requetes, self.rollback_fait, self.ferme = tables, [], False, False

    def cursor(self):
        return self

    def execute(self, sql, params=None):
        self.requetes.append(sql)
        s = sql.strip()
        if s.startswith("SELECT TABLE_NAME"):
            self._res = [(t,) for t in self.tables]
        elif s.startswith("SELECT COLUMN_NAME"):
            self._res = [(c,) for c in self.tables[params[0]]["colonnes"]]
        elif s.startswith("SELECT data FROM documents"):
            self._res = self.tables["documents"]["collections"].get(params[0], [])
        elif s.startswith("SELECT"):
            table = s.split("FROM `")[1].split("`")[0]
            col = s.split("`, `")[1].split("`")[0] if "`, `" in s else s.split("NULL, `")[1].split("`")[0]
            self._res = self.tables[table]["lignes"][col]
        else:
            self._res = []

    def fetchall(self):
        return self._res

    def rollback(self):
        self.rollback_fait = True

    def close(self):
        self.ferme = True


def _base():
    return FausseBase({
        "user_connections": {"colonnes": ["provider", "credentials_enc", "credentials"], "lignes": {
            "credentials_enc": [("telegram", F.encrypt(SECRET.encode()).decode()),
                                ("trello", F_AUTRE.encrypt(b"x").decode()),
                                ("whatsapp", '{"session": "en clair"}'), ("qonto", None)],
            "credentials": [("telegram", None), ("trello", '{"api_key": "clair"}')]}},
        "ent_membres": {"colonnes": ["secu_chiffre"], "lignes": {"secu_chiffre": [(None, F.encrypt(b"1850578006048").decode())]}},
        "documents": {"colonnes": [], "collections": {
            "mollie_connect": [(json.dumps({"access": F.encrypt(b"access_abc").decode(), "refresh": ""}),), ("{pas du json",)],
            "tunnel_paiement_reglages": [(json.dumps({"iban": "FR7630006000011234567890189"}),)]}},
    })


def test_classement_des_valeurs():
    assert D.classer(None, F) == "vide" and D.classer("  ", F) == "vide"
    assert D.classer(F.encrypt(b"a").decode(), F) == "dechiffrable"
    assert D.classer(F_AUTRE.encrypt(b"a").decode(), F) == "non_dechiffrable"
    assert D.classer('{"token": "x"}', F) == "en_clair"
    assert D.classer("FR7630006000011234567890189", F) == "en_clair"
    assert D.classer(F.encrypt(b"a").decode(), None) == "non_verifiable"


def test_cle_et_empreinte():
    assert D.charger_fernet(None)[1] == "absente" and D.charger_fernet("pas-une-cle")[1] == "mal_formee"
    assert D.charger_fernet(CLE)[1] == "valide"
    assert D.empreinte(CLE) == D.empreinte(CLE + "\n") and D.empreinte(CLE) != D.empreinte(AUTRE)
    assert len(D.empreinte(CLE)) == 16 and D.empreinte(CLE) not in CLE


def test_rapport_complet_en_lecture_seule():
    base = _base()
    lecture = D.LectureSeule(base)
    champs = D.analyser(lecture, F)
    lecture.fermer()
    assert champs["user_connections.credentials_enc[telegram]"]["dechiffrable"] == 1
    assert champs["user_connections.credentials_enc[trello]"]["non_dechiffrable"] == 1
    assert champs["user_connections.credentials_enc[whatsapp]"]["en_clair"] == 1
    assert champs["user_connections.credentials_enc[qonto]"]["vide"] == 1
    assert champs["user_connections.credentials[trello]"]["en_clair"] == 1
    assert champs["ent_membres.secu_chiffre"]["dechiffrable"] == 1
    assert champs["documents[mollie_connect].access"] == {"dechiffrable": 1, "non_dechiffrable": 0, "en_clair": 0, "vide": 0, "non_verifiable": 1}
    assert champs["documents[tunnel_paiement_reglages].iban"]["en_clair"] == 1
    # Lecture seule : session et transaction READ ONLY d'abord, puis uniquement des SELECT, et ROLLBACK final.
    assert base.requetes[:2] == ["SET SESSION TRANSACTION READ ONLY", "START TRANSACTION READ ONLY"]
    assert all(q.lstrip().upper().startswith("SELECT") for q in base.requetes[2:])
    assert base.rollback_fait and base.ferme


def test_toute_ecriture_est_refusee():
    lecture = D.LectureSeule(FausseBase({}))
    for sql in ("UPDATE users SET role='admin'", "DELETE FROM documents", "INSERT INTO x VALUES (1)",
                "DROP TABLE users", "  update users set x=1", "COMMIT"):
        with pytest.raises(PermissionError):
            lecture.lire(sql)


def test_aucune_valeur_secrete_dans_la_sortie(monkeypatch, capsys):
    monkeypatch.setattr(D, "ouvrir_base", lambda url: D.LectureSeule(_base()))
    monkeypatch.setenv("FERNET_KEY", CLE)
    monkeypatch.setenv("DATABASE_URL", "mysql+aiomysql://u:motdepasse-base@hote:3306/zayado")
    code = D.main([])
    sortie = capsys.readouterr().out
    assert code == 2  # une valeur non déchiffrable (trello) → code 2
    for interdit in (CLE, SECRET, "access_abc", "1850578006048", "FR7630006000011234567890189", "motdepasse-base", "clair\""):
        assert interdit not in sortie
    assert D.empreinte(CLE) in sortie and "NON déchiffrables" in sortie


def test_comparaison_d_empreinte(monkeypatch, capsys):
    monkeypatch.setenv("FERNET_KEY", CLE)
    assert D.main(["--comparer", D.empreinte(CLE)]) == 0
    assert "IDENTIQUE" in capsys.readouterr().out
    assert D.main(["--comparer", D.empreinte(AUTRE)]) == 2
    assert "DIFFÉRENTE" in capsys.readouterr().out
