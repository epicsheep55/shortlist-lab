# Shortlist Lab

**Which jobs match the skills I can show, and where would learning one new skill help most?**

Shortlist Lab is a personal job tracker with a local text-ranking model. Paste a job description, see the exact sentences behind a match, then compare base pay separately from commission. Everything runs on your computer with Python and SQLite. There are no API keys, hosted services or background tasks.

[**Open the interactive demo ↗**](https://epicsheep55.github.io/shortlist-lab/) · [Scoring method](docs/design.md) · [Offline preview](docs/index.html)

![Shortlist Lab job pipeline with skill coverage, base pay, next actions and a selected job brief](docs/preview.png)

**Try the public preview.** Search for **Morrow**, open the QA role and select **See match evidence**. Compare the requirements with the fictional profile. Switch to **Board** and **Agenda**. The preview is read-only. Run the local app to change stages, edit your profile or use a private workspace.

## Run locally

Use Python 3.11 or later with SQLite support. From the repository root run

```sh
python -m shortlist
```

Open [127.0.0.1:8311](http://127.0.0.1:8311/) in a browser. On Windows, `py -3 -m shortlist` also works. Press `Ctrl+C` in the terminal to stop. Use `python -m shortlist --port 8312 --data-dir .shortlist-alt` to try a separate directory. Keep any directory containing your own data outside version control.

## One-minute walkthrough of the local app

1. In **Demo workspace**, select **Fernbyte · AI Product Engineer**. Open **See match evidence** to compare each extracted skill with its source sentence. A missing requirement counts more than an optional one.
2. Open **My profile**. **Skills to explore** estimates the average change in fit across scored open roles if you learned one missing skill. Try adding a skill to the fictional profile, save, then compare the result.
3. Pick **Gladeform · Solutions Engineer**. Its fictional monthly base runs from $6,900 to $7,800. Although the $1,200 variable component could lift total pay, the base alone only overlaps the demo target of $7,400.
4. In **Board**, move a card with the stage menu or drag it. Open the role to review the history. **Agenda** groups dated actions by urgency.
5. Switch to **My workspace** for a separate blank database. A copied link with tracking parameters will be flagged when a matching job already exists.

All sample organizations, roles and pay figures are fictional. The generated [offline preview](docs/index.html) uses the same UI with read-only synthetic data. To try it without Python, download that single HTML file and open it locally.

## Engineering decisions

- **Explainable ranking.** A binary TF–IDF model learns weights from your own listings. It normalizes aliases like `Postgres`, discounts preferred skills, and shows one literal quote per term. Open and closed roles use separate corpora. A blank profile or unrecognized description gets no score.
- **Honest limits.** The percentage measures coverage of recognized skills. It cannot infer competence, years of experience or hiring odds. The English-first rules include selected Hebrew phrases and can misread ambiguous wording.
- **Data integrity.** Writes use SQLite transactions and a revision check. A stale tab cannot overwrite a newer edit. Duplicate checks include canonicalized URLs, requisition IDs and company/title pairs. History updates commit with each change of stage.
- **Privacy.** The server binds to IPv4 loopback. It never scrapes postings, applies, sends mail or forwards profile text to a model provider. Opening a source link is an explicit browser action. There is no authentication or encryption at rest. Use a trusted machine and keep the server off the public internet.

The [design notes](docs/design.md) include the scoring formula, a worked example, data flow, API boundaries and known trade-offs.

## Reproduce the checks

```sh
python -m unittest discover -v
python -m tests.evaluate
python -m shortlist.demo --check
node --test tests/logic.test.mjs
```

Node 20+ is needed only for the JavaScript tests. The [synthetic evaluation](tests/evaluate.py) compares skill and preference extraction on 32 examples.

| Extractor | Precision | Recall | Micro-F1 |
| --- | ---: | ---: | ---: |
| Literal substring baseline | 0.611 | 0.589 | 0.600 |
| Shortlist Lab | 0.964 | 0.964 | 0.964 |

Six additional pairwise checks cover ranking behavior. These hand-written regression examples are small and purpose-built. They do not establish accuracy on real applications. The evaluation prints false positives and misses so changes can be reviewed.

## Backups

The default data directory is `.shortlist/` and is ignored by Git. The download button exports the current workspace, including private notes and history. Store that JSON securely. Restore accepts a versioned backup into an empty workspace with a blank profile. For a safe rehearsal, launch the app with a fresh `--data-dir` and choose **My workspace**. A malformed row rolls back the entire import.

## Development

Implementation and tests were developed with AI coding assistance. At runtime, skill matching uses local statistical ranking and explicit text rules. The application does not require a generative model. Source assets live under `shortlist/web/`. After changing the UI, scoring logic or seed data, regenerate the preview with `python -m shortlist.demo` and review the diff.
