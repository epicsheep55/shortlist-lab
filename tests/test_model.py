import unittest

from shortlist.model import extract, rank


class RankingTests(unittest.TestCase):
    def test_word_boundaries_and_aliases(self):
        text = "Postgres, TypeScript, JavaScript, NoSQL, .NET and C++."
        mentions = extract(text, [])
        self.assertEqual(
            [m.skill for m in mentions],
            ["PostgreSQL", "TypeScript", "JavaScript", "NoSQL", ".NET", "C++"],
        )
        for item in mentions:
            self.assertIn(item.quote, text)

    def test_links_never_count_as_skills_or_change_preference(self):
        for url in (
            "https://example.org",
            "http://jobs.example/SQL?bonus=Git",
            "WWW.example.org/Java/bonus",
            "https://example.org/python;bonus=AWS?ref=SQL#Docker",
        ):
            with self.subTest(url=url):
                self.assertEqual(extract(url, []), [])
                self.assertIsNone(rank([url], ["HTTP"])[0]["score"])
                text = f"See {url} and write Python tools."
                terms = extract(text, [])
                self.assertEqual([(m.skill, m.preferred) for m in terms], [("Python", False)])
                self.assertEqual(terms[0].quote, text)

    def test_real_http_and_link_adjacent_to_a_sentence(self):
        text = "Read https://example.org/bonus. Diagnose HTTP and HTTPS connections in Linux."
        terms = extract(text, [])
        self.assertEqual([m.skill for m in terms], ["HTTP", "Linux"])
        self.assertTrue(all(m.quote == "Diagnose HTTP and HTTPS connections in Linux." for m in terms))

    def test_compensation_prose_is_not_optional_experience(self):
        for text in (
            "You receive a signing bonus.\nExperience with Python and SQL.\nDocker.",
            "We use Python and pay an annual bonus. SQL and Docker.",
            "Our flexible plan offers a bonus.\nPython, SQL, Docker.",
        ):
            with self.subTest(text=text):
                self.assertEqual(
                    {m.skill: m.preferred for m in extract(text, [])},
                    {"Python": False, "SQL": False, "Docker": False},
                )

    def test_inline_required_headings_end_optional_scope(self):
        for heading in ("Required", "Core requirements", "Must-have", "דרישות חובה"):
            with self.subTest(heading=heading):
                text = f"Nice to have:\nAWS\n{heading}: Python\nSQL"
                self.assertEqual(
                    {m.skill: m.preferred for m in extract(text, [])},
                    {"AWS": True, "Python": False, "SQL": False},
                )

    def test_negation_and_optional_section(self):
        text = "No Java required.\nBonus skills:\n• AWS\n• Rust\nRequired:\n• Python\n• AWS"
        self.assertEqual(
            {m.skill: m.preferred for m in extract(text, [])},
            {"Python": False, "Rust": True, "AWS": False},
        )

    def test_rare_skills_weigh_more_and_repetition_does_not(self):
        docs = ["Python and Docker.", "Python.", "Python."]
        original = rank(docs, ["Python"])
        repeat = rank(["Python Python Python and Docker.", *docs[1:]], ["Python"])
        self.assertEqual(original[0]["score"], repeat[0]["score"])
        self.assertLess(original[0]["score"], 50)
        self.assertEqual(original[1]["score"], 100)

    def test_user_terms_are_literal_and_case_insensitive(self):
        result = rank(["A.CME Framework and Python."], ["a.cme framework"])[0]
        self.assertEqual(result["score"], 50)
        self.assertEqual(rank(["abcme framework"], ["a.cme framework"])[0]["score"], None)

    def test_preferred_skills_consume_half_weight(self):
        self.assertEqual(rank(["Python. Docker is preferred."], ["Python"])[0]["score"], 67)

    def test_abstain_when_there_is_no_basis_for_a_score(self):
        self.assertIsNone(rank(["Python"], [])[0]["score"])
        self.assertIsNone(rank(["Friendly team"], ["Python"])[0]["score"])
        self.assertEqual(rank(["Docker"], ["Python"])[0]["score"], 0)

    def test_hebrew_and_mixed_listings(self):
        text = "דרישות חובה:\n• Python ו־SQL\n• אנגלית\nלא נדרש Docker\nיתרון:\nAWS"
        self.assertEqual(
            {m.skill: m.preferred for m in extract(text, [])},
            {"Python": False, "SQL": False, "English": False, "AWS": True},
        )

    def test_scope_resets_between_clauses(self):
        text = "Python required, Kafka optional. No SQL required, Git is preferred."
        self.assertEqual(
            {m.skill: m.preferred for m in extract(text, [])},
            {"Python": False, "Kafka": True, "Git": True},
        )

    def test_pdf_whitespace(self):
        self.assertEqual(extract("Python" + " " * 15000 + "SQL", [])[1].skill, "SQL")

    def test_ordinary_verbs_do_not_count(self):
        self.assertEqual(extract("You go further. Take a rest.", []), [])
