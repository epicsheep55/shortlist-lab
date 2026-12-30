"""Explainable local ranking. Inputs are documents and a user-confirmed skill list."""

import math
import re
from collections import Counter
from dataclasses import dataclass

# Alias expansion is intentionally conservative. For example, Java is not JavaScript,
# and generic "testing" is not proof of experience using a particular testing tool.
ALIASES = {
    "Python": ("python3",),
    "JavaScript": ("JS", "ECMAScript"),
    "TypeScript": ("TS",),
    "SQL": (),
    "PostgreSQL": ("postgres",),
    "SQLite": (),
    "MySQL": (),
    "NoSQL": (),
    "GraphQL": (),
    "MongoDB": ("mongo",),
    "Node.js": ("nodejs", "node js"),
    "React": ("reactjs", "react.js"),
    "Next.js": ("nextjs",),
    "Vue": ("vue.js", "vuejs"),
    "HTML": ("html5",),
    "CSS": ("css3",),
    "Tailwind": ("tailwind css",),
    "Java": (),
    "C++": ("cpp",),
    "C#": ("csharp",),
    ".NET": ("dotnet",),
    "Go": ("golang",),
    "Rust": (),
    "Ruby": (),
    "Swift": (),
    "Kotlin": (),
    "Android": (),
    "iOS": (),
    "Linux": (),
    "Windows": (),
    "Bash": (),
    "PowerShell": (),
    "Git": (),
    "GitHub Actions": (),
    "CI/CD": ("CI / CD", "continuous integration", "continuous delivery"),
    "AWS": ("amazon web services",),
    "Azure": (),
    "GCP": ("google cloud",),
    "S3": (),
    "Docker": (),
    "Kubernetes": ("k8s",),
    "Terraform": (),
    "Ansible": (),
    "Jenkins": (),
    "Kafka": (),
    "Redis": (),
    "Elasticsearch": ("elastic search",),
    "OpenTelemetry": ("otel",),
    "Prometheus": (),
    "Grafana": (),
    "Snowflake": (),
    "dbt": (),
    "Airflow": (),
    "DNS": (),
    "TCP/IP": ("tcp / ip",),
    "DHCP": (),
    "HTTP": ("https",),
    "REST APIs": ("REST API", "RESTful API", "RESTful APIs", "REST"),
    "FastAPI": (),
    "Flask": (),
    "Django": (),
    "Selenium": ("selenium webdriver",),
    "Playwright": (),
    "Cypress": (),
    "pytest": (),
    "Postman": (),
    "PyTorch": (),
    "TensorFlow": (),
    "scikit-learn": ("sklearn",),
    "pandas": (),
    "NumPy": (),
    "Machine learning": ("ML",),
    "RAG": ("retrieval-augmented generation", "retrieval augmented generation"),
    "LLMs": ("LLM", "large language model", "large language models"),
    "Prompt engineering": (),
    "Vector search": (),
    "A/B testing": ("split testing",),
    "Power BI": ("powerbi",),
    "Tableau": (),
    "Excel": ("Microsoft Excel",),
    "Figma": (),
    "Jira": (),
    "Zendesk": (),
    "Salesforce": (),
    "HubSpot": (),
    "Customer support": ("technical support", "תמיכת לקוחות", "תמיכה טכנית"),
    "Technical writing": ("כתיבה טכנית",),
    "Data analysis": ("data analytics", "ניתוח נתונים"),
    "Project management": ("ניהול פרויקטים",),
    "English": ("אנגלית",),
    "Hebrew": ("עברית",),
}
NAMES = {alias.casefold(): name for name, variants in ALIASES.items() for alias in (name, *variants)}
PREFERRED = re.compile(
    r"\b(?:nice[ -]to[ -]have|bonus|optional|extra credit|preferred|desirable|plus|advantage|יתרון|רצוי)\b",
    re.IGNORECASE,
)
NEGATED = re.compile(
    r"\b(?:not (?:required|necessary|needed|essential|mandatory)|no need for|"
    r"no .{0,60}(?:required|necessary|needed)|don't need|do not (?:need|require)|"
    r"לא חובה|לא נדרשת?|אין צורך)\b",
    re.IGNORECASE,
)
REQUIRED = re.compile(
    r"\b(?:required|requirements?|must[ -]have|essentials?|qualifications?|דרישות|חובה)\b", re.IGNORECASE
)
# Avoid nested whitespace repetitions. Long blank runs are common in pasted PDFs.
SPLIT = re.compile(
    r"[\n;•]+|(?<=[.!?])\s+|\b(?:but|whereas|אבל)\s+|"
    r"(?:(?<=required)|(?<=optional)|(?<=preferred)|(?<=חובה)|(?<=יתרון)),",
    re.IGNORECASE,
)


def canonical(skill: str) -> str:
    value = " ".join(skill.split())
    return NAMES.get(value.casefold(), value)


def _pattern(known: list[str]) -> tuple[re.Pattern, dict[str, str]]:
    names = NAMES.copy()
    for skill in known:
        names.setdefault(skill.casefold(), skill)
    terms = "|".join(re.escape(x) for x in sorted(names, key=len, reverse=True))
    return re.compile(r"(?<![\w#+])(?:" + terms + r")(?![\w#+])", re.IGNORECASE), names


@dataclass(frozen=True)
class Mention:
    skill: str
    quote: str
    preferred: bool


def extract(text: str, known: list[str]) -> list[Mention]:
    """One literal source quote per skill. A core mention outranks a preferred one."""
    return _extract(text, *_pattern(known))


def _extract(text, pattern, names) -> list[Mention]:
    found: dict[str, Mention] = {}
    optional_section = False
    for raw in SPLIT.split(text):
        line = raw.strip(" \t\r-*")
        if not line or NEGATED.search(line):
            continue
        matches = list(pattern.finditer(line))
        if not matches and len(line) < 75:
            if PREFERRED.search(line):
                optional_section = True
            elif REQUIRED.search(line) or line.endswith(":"):
                optional_section = False
        optional = bool(PREFERRED.search(line)) or (optional_section and not REQUIRED.search(line))
        for match in matches:
            actual = match.group()
            # Avoid scoring common verbs in job descriptions as programming languages.
            if actual.casefold() in ("go", "rust", "swift", "rest") and actual not in (
                "Go",
                "Rust",
                "Swift",
                "REST",
            ):
                continue
            name = names.get(actual.casefold())
            if not name:
                continue
            if name not in found or (found[name].preferred and not optional):
                start = max(match.start() - 75, 0)
                end = min(match.end() + 105, len(line))
                found[name] = Mention(name, line[start:end], optional)
    return list(found.values())


def rank(descriptions: list[str], profile: list[str]) -> list[dict]:
    """Fit on active jobs and return TF-IDF weighted recall of advertised skills.

    Term frequency is binary to resist keyword repetition. Explicitly preferred
    skills get half weight. Scores are neither hiring odds nor skill proficiency.
    """
    pattern, names = _pattern(profile)
    docs = [_extract(text, pattern, names) for text in descriptions]
    known = {canonical(s).casefold() for s in profile}
    frequencies = Counter(term.skill for doc in docs for term in doc)
    result = []
    for doc in docs:
        weight = covered = 0.0
        evidence = []
        for mention in doc:
            idf = 1 + math.log((len(docs) + 1) / (frequencies[mention.skill] + 1))
            value = idf * (0.5 if mention.preferred else 1.0)
            matched = mention.skill.casefold() in known
            evidence.append(
                {
                    "skill": mention.skill,
                    "matched": matched,
                    "quote": mention.quote,
                    "preferred": mention.preferred,
                    "weight": round(value, 4),
                }
            )
            weight += value
            covered += value if matched else 0
        result.append(
            {
                "score": round(100 * covered / weight) if weight and known else None,
                "evidence": evidence,
            }
        )
    return result
