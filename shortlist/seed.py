"""Synthetic examples, with dates relative to the initial launch day."""

from datetime import date, timedelta

PROFILE = {
    "skills": [
        "Python", "SQL", "TypeScript", "React", "Git", "REST APIs", "PostgreSQL",
        "Docker", "pytest", "LLMs", "Linux", "Playwright", "JavaScript", "HTML",
        "CSS", "Figma", "Data analysis", "Technical writing",
    ],
    "currency": "USD",
    "target": 7400,
}

# (company, role, location, mode, stage, action, due offset, monthly base bounds, variable, description, note)
EXAMPLES = (
    (
        "Fernbyte", "AI Product Engineer", "New York", "Remote", "Interview",
        "Prepare product demo", 0, 7800, 9200, 600,
        "Build search experiences with Python, React and TypeScript.\n"
        "Ship reliable REST APIs backed by PostgreSQL.\n"
        "Measure grounded answers from LLMs using human feedback.\n"
        "Bring hands-on experience with vector search.\n"
        "Bonus skills: Docker and AWS.",
        "Walk through a search evaluation and one retrieval failure.",
    ),
    (
        "Morrow", "QA Automation Engineer", "London", "Hybrid", "Applied",
        "Follow up with recruiter", 1, 6600, 8200, None,
        "Write end-to-end tests in Python and Playwright.\n"
        "Own pytest fixtures and CI/CD. Familiarity with Linux required.\n"
        "Familiarity with Docker is a plus.",
        "Ask about the browser matrix and review process.",
    ),
    (
        "Kiteframe", "Frontend Developer", "Berlin", "Remote", "Saved",
        "Review assignment", 0, 7200, 8400, None,
        "Create accessible interfaces in React and TypeScript. Translate Figma models into CSS.\n"
        "Pair with designers. We use Next.js for our publishing platform.",
        "Check overlap with the product design team.",
    ),
    (
        "Pollenworks", "Platform Engineer", "Austin", "On-site", "Interview",
        "Technical interview", 3, 8800, 10300, 700,
        "Support backend services with Python, Docker and Linux. You will own the AWS stack.\n"
        "Experience with Kubernetes and Terraform is required. Git is essential.",
        "",
    ),
    (
        "Orbit Loom", "Data Analyst", "Amsterdam", "Hybrid", "Applied",
        "Request feedback", 5, 6200, 7600, 400,
        "We use SQL and Python for data analysis.\n"
        "A solid grasp of Tableau and Excel is needed. A/B testing is a bonus.",
        "Clarify whether the performance bonus is paid monthly or annually.",
    ),
    (
        "Tandem Cove", "Developer Advocate", "Toronto", "Remote", "Offer",
        "Review benefits", 0, 7700, 7700, 450,
        "Create tutorials using technical writing, REST APIs, Git and JavaScript. Learn our developer tools.\n"
        "A background in customer support is preferred.",
        "Separate annual equity from monthly salary when comparing the offer.",
    ),
    (
        "North Atlas", "Backend Engineer", "Chicago", "Remote", "Saved",
        "Adapt résumé", 7, None, None, None,
        "Ship GraphQL and REST APIs. Bring Python, PostgreSQL, Redis and FastAPI expertise.\n"
        "Docker, Git and Linux are part of our daily workflow.",
        "No salary range listed. Ask about budget before a take-home task.",
    ),
    (
        "Gladeform", "Solutions Engineer", "Lisbon", "Hybrid", "Applied",
        "Send availability", 2, 6900, 7800, 1200,
        "Demonstrate integrations using SQL, Python and REST APIs.\n"
        "Required: customer support, Salesforce and technical writing. Docker is a plus.",
        "",
    ),
    (
        "Ember Dock", "ML Engineer", "New York", "On-site", "Saved",
        "", None, 9300, 11900, None,
        "Deploy machine learning models in PyTorch using AWS, Python and Docker.\n"
        "Hands-on experience with LLMs, RAG and vector search required.",
        "",
    ),
    (
        "Tidepost", "Full Stack Developer", "London", "Remote", "Interview",
        "Pair programming", 6, 8300, 9600, None,
        "Build customer tools in JavaScript, Node.js and React. Work in TypeScript.\n"
        "We use PostgreSQL and Git. Bonus: experience with GraphQL.",
        "",
    ),
    (
        "Sproutwell", "Cloud Support Specialist", "Denver", "Hybrid", "Applied",
        "Check reply", 4, 5400, 7200, 300,
        "Troubleshoot connectivity in Linux. Work with DNS, HTTP and TCP/IP every day.\n"
        "Comfort with Python and customer support required.",
        "",
    ),
    (
        "Cobalt Bay", "UX Engineer", "Toronto", "Remote", "Saved",
        "", None, None, None, None,
        "Work across React, TypeScript, HTML, CSS, Figma and Storybook. Vue experience is optional.",
        "Compare design systems work with the platform track.",
    ),
    (
        "Arcfolio", "Technical Writer", "Los Angeles", "On-site", "Closed",
        "", None, 5600, 6100, None,
        "Write developer guides using technical writing, Python, Linux and REST APIs.",
        "Role filled.",
    ),
    (
        "Meadow Grid", "Product Analyst", "Boston", "Hybrid", "Closed",
        "", None, 6200, 7200, None,
        "Analyze product usage using SQL, Tableau and A/B testing.",
        "Position put on hold.",
    ),
)


def jobs(today: date):
    for seq, example in enumerate(EXAMPLES, 1):
        company, title, location, mode, stage, action, offset, low, high, variable, description, notes = example
        yield dict(
            company=company, title=title, mode=mode, location=location, stage=stage,
            action=action, due=(today + timedelta(days=offset)).isoformat() if offset is not None else "",
            base_min=low, base_max=high, variable=variable, currency="USD", code=f"DEMO-{seq:02}",
            description=description, notes=notes,
        )
