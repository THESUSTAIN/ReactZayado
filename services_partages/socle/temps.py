"""Temps et identifiants techniques."""
import uuid
from datetime import date, datetime, timedelta, timezone


def new_uuid() -> str:
    return str(uuid.uuid4())


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def today_iso() -> str:
    return date.today().isoformat()


def iso_moins(n: int) -> str:
    return (date.today() - timedelta(days=n)).isoformat()
