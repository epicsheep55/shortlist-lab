"""Validation and identity resolution, shared across editor and JSON imports."""

import unicodedata
from datetime import date
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from .model import canonical

STAGES = ("Saved", "Applied", "Interview", "Offer", "Closed")
MODES = ("Remote", "Hybrid", "On-site", "Unspecified")
CURRENCIES = ("USD", "EUR", "GBP", "ILS", "CAD", "AUD", "INR")
MAX_ROLES = 500
SCHEMA = "shortlist-lab/v1"


class Problem(Exception):
    """A safe error to present to a user."""

    def __init__(self, message: str, *, status: int = 422, duplicate: int | None = None):
        super().__init__(message)
        self.status = status
        self.duplicate = duplicate


def obj(value) -> dict:
    if not isinstance(value, dict):
        raise Problem("Expected an object.")
    return value


def field(value, label, limit=120, *, required=False, multiline=False) -> str:
    if value is None:
        value = ""
    if not isinstance(value, str) or any(
        unicodedata.category(char) in {"Cc", "Cs"} and char not in "\n\r\t" for char in value
    ):
        raise Problem(f"Check the text in {label}.")
    text = value.strip() if multiline else " ".join(value.split())
    if required and not text:
        raise Problem(f"Add {label}.")
    if len(text) > limit:
        raise Problem(f"Keep {label} under {limit + 1:,} characters.")
    return text


def choice(value, choices, label):
    if value not in choices:
        raise Problem(f"Choose a valid {label}.")
    return value


def amount(value) -> int | None:
    if value is None or value == "":
        return None
    if type(value) is not int or not 0 <= value <= 1_000_000_000:
        raise Problem("Pay must be a non-negative whole number up to 1,000,000,000.")
    return value


def date_string(value) -> str:
    text = field(value, "next date", 10)
    if not text:
        return ""
    try:
        if date.fromisoformat(text).isoformat() == text:
            return text
    except ValueError:
        pass
    raise Problem("Choose a valid date in YYYY-MM-DD format.")


def validate_url(value) -> str:
    url = field(value, "posting URL", 1500)
    if not url:
        return ""
    try:
        parts = urlsplit(url)
        if (
            parts.scheme not in {"https", "http"}
            or not parts.hostname
            or parts.username is not None
            or "\\" in url
            or any(c.isspace() for c in url)
            or (parts.port is not None and parts.port == 0)
        ):
            raise ValueError
    except ValueError:
        raise Problem("Enter an HTTP(S) link without credentials or leave the URL blank.") from None
    return url


def url_key(url: str) -> str:
    if not url:
        return ""
    parts = urlsplit(url)
    args = sorted(
        (key, value)
        for key, value in parse_qsl(parts.query, keep_blank_values=True)
        if not key.casefold().startswith("utm_")
        and key.casefold() not in {"gclid", "fbclid", "ref", "source", "gh_src", "lever-source"}
    )
    # Keep fragment-router routes and posting IDs. Never fetch a submitted URL.
    fragment = parts.fragment if parts.fragment.startswith(("/", "!")) else ""
    return urlunsplit(("", parts.netloc.casefold(), parts.path.rstrip("/"), urlencode(args), fragment))


def normalized(value: str) -> str:
    return " ".join(unicodedata.normalize("NFKC", value).casefold().split())


def title_key(role: dict) -> str:
    return "\x1f".join(normalized(role[k]) for k in ("company", "title"))


def profile_data(data) -> dict:
    data = obj(data)
    skills = data.get("skills", [])
    if not isinstance(skills, list) or len(skills) > 60:
        raise Problem("Use a list of up to 60 skills.")
    unique = {}
    for item in skills:
        skill = canonical(field(item, "skill", 50, required=True))
        unique.setdefault(skill.casefold(), skill)
    return {
        "skills": list(unique.values()),
        "currency": choice(data.get("currency", "USD"), CURRENCIES, "currency"),
        "target": amount(data.get("target")),
    }


def role_data(data) -> dict:
    data = obj(data)
    role = {
        "title": field(data.get("title"), "a role title", required=True),
        "company": field(data.get("company"), "a company", 80, required=True),
        "code": field(data.get("code"), "posting ID", 80),
        "location": field(data.get("location"), "location"),
        "mode": choice(data.get("mode", "Unspecified"), MODES, "work mode"),
        "url": validate_url(data.get("url")),
        "stage": choice(data.get("stage", "Saved"), STAGES, "stage"),
        "description": field(data.get("description"), "job description", 16000, multiline=True),
        "notes": field(data.get("notes"), "private notes", 2000, multiline=True),
        "action": field(data.get("action"), "next step", 140),
        "due": date_string(data.get("due")),
        "currency": choice(data.get("currency", "USD"), CURRENCIES, "currency"),
        "base_min": amount(data.get("base_min")),
        "base_max": amount(data.get("base_max")),
        "variable": amount(data.get("variable")),
    }
    if role["base_max"] is not None:
        if role["base_min"] is None:
            raise Problem("Add the lower end of the base salary range first.")
        if role["base_max"] < role["base_min"]:
            raise Problem("Maximum base must be at least the minimum base.")
    if role["due"] and not role["action"]:
        raise Problem("Name the next step for this date.")
    return role
