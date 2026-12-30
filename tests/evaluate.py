"""Reproducible synthetic checks. No scraped job listings or applicant data."""

from shortlist.model import ALIASES, extract, rank

# Human-readable labels are (core skills, explicitly preferred skills).
# These probes are separate from the example workspace. They are regression checks,
# not an independent labor-market dataset or a measure of recruitment outcomes.
CASES = [
    ("Work with JS and React.js", ["JavaScript", "React"], []),
    ("Build services in Rust or Go", ["Rust", "Go"], []),
    ("Data team working in Python3 and Postgres.", ["Python", "PostgreSQL"], []),
    ("No prior Java required. Learn SQL.", ["SQL"], []),
    ("Implement RESTful APIs in NodeJS.", ["REST APIs", "Node.js"], []),
    ("C# and .NET required, SQL preferred.", ["C#", ".NET"], ["SQL"]),
    ("Cloud deployment with K8s and AWS", ["Kubernetes", "AWS"], []),
    ("Linux, Bash. Nice-to-have: terraform", ["Linux", "Bash"], ["Terraform"]),
    ("GitHub Actions and CI/CD.", ["GitHub Actions", "CI/CD"], []),
    ("Work with NoSQL databases.", ["NoSQL"], []),
    ("Solid understanding of PowerBI, Excel and Python.", ["Power BI", "Excel", "Python"], []),
    ("Technical writing for SDKs. Optional: C++.", ["Technical writing"], ["C++"]),
    ("Bonus:\nVue.js\nTailwind CSS\nRequirements:\nHTML5", ["HTML"], ["Vue", "Tailwind"]),
    ("לא נדרש SQL. אנגלית חובה. יתרון: Python", ["English"], ["Python"]),
    ("ניסיון עם Docker ו־Git. ידע ב־Linux חובה.", ["Docker", "Git", "Linux"], []),
    ("תמיכה טכנית. חובה: עברית. יתרון: אנגלית", ["Customer support", "Hebrew"], ["English"]),
    ("Great communicators go further.", [], []),
    ("No need for Selenium experience, but Playwright is required.", ["Playwright"], []),
    ("The project uses TypeScript instead of JavaScript.", ["TypeScript"], []),
    ("Experience with ML. Bonus: PyTorch and sklearn.", ["Machine learning"], ["PyTorch", "scikit-learn"]),
    ("Looking for someone fluent in written English.", ["English"], []),
    ("Strong SQL; a background in reporting is a plus.", ["SQL"], []),
    ("Experience with TS, Node.js and Next.js.", ["TypeScript", "Node.js", "Next.js"], []),
    ("An AI company selling insurance. Paid holidays.", [], []),
    ("Run distributed jobs with Apache Spark and Kafka.", ["Apache Spark", "Kafka"], []),
    ("Manage customer relationships in HubSpot.", ["HubSpot"], []),
    ("HTTP errors, DNS and DHCP fundamentals.", ["HTTP", "DNS", "DHCP"], []),
    ("We do not require AWS. Required: GCP.", ["GCP"], []),
    ("Bonus: familiarity with largE language models.", [], ["LLMs"]),
    ("Please do not react to this message.", [], []),
    ("NoSQL storage, no SQL needed.", ["NoSQL"], []),
    ("No cloud experience required. Experience with Redis is preferred.", [], ["Redis"]),
]

PAIRS = [
    (["React", "JS"], "React and JavaScript", "React, SQL"),
    (["Python", "SQL"], "SQL. Nice to have: AWS", "SQL and AWS"),
    (["Docker"], "Docker on K8s", "Python in AWS"),
    (["Python"], "Python", "Python " * 20 + "and Java"),
    (["C++"], "C++ or Rust", "C#"),
    (["English"], "אנגלית חובה", "עברית חובה"),
]


def measures(use_model=True):
    hits = predicted = relevant = 0
    mistakes = []
    for sentence, core, preferred in CASES:
        gold = {(s, False) for s in core} | {(s, True) for s in preferred}
        if use_model:
            actual = {(m.skill, m.preferred) for m in extract(sentence, [])}
        else:
            actual = {(s, False) for s in ALIASES if s.casefold() in sentence.casefold()}
        hits += len(actual & gold)
        predicted += len(actual)
        relevant += len(gold)
        if actual != gold:
            mistakes.append((sentence, sorted(actual - gold), sorted(gold - actual)))
    return hits / predicted, hits / relevant, (2 * hits) / (predicted + relevant), mistakes


def wins():
    count = 0
    for profile, better, worse in PAIRS:
        a, b = rank([better, worse], profile)
        count += a["score"] > b["score"]
    return count


if __name__ == "__main__":
    print(f"Skill + preference extraction across {len(CASES)} synthetic descriptions")
    for name, enabled in (("Literal substring baseline", False), ("Shortlist", True)):
        p, r, f, errors = measures(enabled)
        print(f"{name:30} P {p:.3f}   R {r:.3f}   micro-F1 {f:.3f}")
    for source, extra, missing in errors:
        print(f"  {source!r}   extra {extra}   missed {missing}")
    print(f"Ranking comparisons passed: {wins()}/{len(PAIRS)}")
