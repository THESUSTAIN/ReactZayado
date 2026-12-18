"""Base de données : pool adapté à la limite horaire Hostinger, et 503 clair quand la base sature
(audit du 10/12/2026, GÉN-01 / TEC-09 : pannes en 500)."""
import pytest
from sqlalchemy.exc import OperationalError, TimeoutError as PoolTimeout

from services_partages.socle import db as socle_db


def _options(monkeypatch, url="mysql+aiomysql://u:p@h/b", **env):
    for k in ("DB_POOL_SIZE", "DB_MAX_OVERFLOW", "DB_POOL_TIMEOUT", "DB_POOL_RECYCLE"):
        monkeypatch.delenv(k, raising=False)
    for k, v in env.items():
        monkeypatch.setenv(k, v)
    monkeypatch.setattr(socle_db, "DATABASE_URL", url)
    return socle_db._options_pool()


def test_pool_mysql_sans_connexions_jetables(monkeypatch):
    o = _options(monkeypatch)
    assert o["max_overflow"] == 0            # plus de connexions ouvertes puis refermées à chaque pic
    assert o["pool_use_lifo"] is True and o["pool_pre_ping"] is True
    assert o["pool_recycle"] >= 1800 and o["pool_size"] == 10 and o["pool_timeout"] == 20


def test_pool_reglable_par_service(monkeypatch):
    o = _options(monkeypatch, DB_POOL_SIZE="4", DB_MAX_OVERFLOW="2", DB_POOL_TIMEOUT="45", DB_POOL_RECYCLE="600")
    assert (o["pool_size"], o["max_overflow"], o["pool_timeout"], o["pool_recycle"]) == (4, 2, 45, 600)
    assert _options(monkeypatch, DB_POOL_SIZE="0")["pool_size"] == 1   # jamais un pool vide
    assert _options(monkeypatch, DB_POOL_SIZE="abc")["pool_size"] == 10  # valeur illisible ignorée


def test_sqlite_inchange(monkeypatch):
    assert _options(monkeypatch, url="sqlite+aiosqlite:///x.db") == {}


@pytest.mark.parametrize("message,attendu", [
    ("(1226, \"User 'u1' has exceeded the 'max_connections_per_hour' resource (current value: 500)\")", True),
    ("(1040, 'Too many connections')", True),
    ("(2003, \"Can't connect to MySQL server on 'srv.hstgr.io'\")", True),
    ("(1054, \"Unknown column 'x' in 'field list'\")", False),
])
def test_detection_base_saturee(message, attendu):
    assert socle_db.base_saturee(OperationalError("SELECT 1", {}, Exception(message))) is attendu


def test_pool_epuise_est_une_saturation():
    assert socle_db.base_saturee(PoolTimeout("QueuePool limit reached")) is True


@pytest.fixture
def route_temporaire():
    """Ajoute une route de test à l'application, puis la retire (l'inventaire des routes doit rester exact)."""
    import server
    ajoutees = []

    def _ajouter(chemin, fonction):
        server.app.add_api_route(chemin, fonction, methods=["GET"])
        ajoutees.append(chemin)
    yield _ajouter
    server.app.router.routes[:] = [r for r in server.app.router.routes if getattr(r, "path", None) not in ajoutees]


def test_api_repond_503_quand_la_base_sature(client, route_temporaire):
    async def _route():
        raise OperationalError("SELECT 1", {}, Exception("(1226, 'max_connections_per_hour exceeded')"))
    route_temporaire("/__test_base_saturee", _route)
    r = client.get("/__test_base_saturee")
    assert r.status_code == 503
    assert r.headers.get("retry-after") == "30"
    assert r.json()["code"] == "base_indisponible"


def test_autre_erreur_sql_reste_une_erreur_500(client, route_temporaire):
    async def _route():
        raise OperationalError("SELECT 1", {}, Exception("(1054, 'Unknown column')"))
    route_temporaire("/__test_erreur_sql", _route)
    r = client.get("/__test_erreur_sql")
    assert r.status_code == 500 and r.json()["detail"] == "Erreur interne."
