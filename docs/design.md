# Design notes

## A single-user application

```mermaid
flowchart LR
  UI[Browser] -->|same-origin JSON| HTTP[Loopback adapter]
  HTTP -->|command| Domain[Validate fields and identity]
  Domain -->|transaction| DB[(Workspace SQLite)]
  DB -->|consistent snapshot| Rank[Rank descriptions]
  Rank -->|scores and quotes| UI
  Seed[Fictional fixtures] --> Demo[Static preview builder]
  Demo --> Preview[Read-only HTML]
```

A tiny Python server serves an allowlist of static assets. Each read opens a short-lived SQLite transaction, retrieves roles, profile and stage history, then releases the database before text analysis. A new write begins with `BEGIN IMMEDIATE` and checks the submitted workspace revision before changing any records. On success the revision advances exactly once.

The demo and personal workspaces use different files. Switching changes which endpoint the browser opens. Browser storage remembers only the chosen workspace name. The generated demo is compiled from synthetic fixtures with a content security policy that permits its embedded code and styles and disallows network connections.

## How skill coverage is calculated

1. Split the description into short clauses. Normalize known aliases and recognize additional literal phrases supplied in the profile. Skip simple negations. Take one quote per distinct skill, keeping a standard mention over an optional one.
2. Fit inverse document frequencies on the current workspace. Open and closed roles have separate models. Filtering or sorting the view does not refit the model.
3. For each skill, let `N` be the number of roles in its group and `df` the number mentioning it. Its weight is `(1 + ln((N + 1) / (df + 1))) × preference`. Preference is 0.5 for optional skills and 1 otherwise. Each skill contributes at most once per role.
4. The score is `100 × matched weight / total weight` rounded to an integer. If either the profile or the term set is empty the result is null. A valid zero remains distinguishable from an unknown score.

### Example

Suppose there are two jobs. Both mention Python. One also lists Docker as preferred. Python has weight 1. Docker has weight `0.5 × (1 + ln(3/2)) ≈ 0.703`. A profile covering only Python gets 59% for the first job and 100% for the Python-only job. Repeating Python in the first ad will not make its score rise.

**Skills to explore** estimates the marginal change from covering one missing skill. It adds the skill’s weighted share in each applicable role and divides by the number of scored open roles. It holds the corpus and extracted terms fixed. The calculation uses weights displayed by the API, rounded to four decimal places. Salary counts are restricted to roles whose lower base bound reaches the target in the same currency. These estimates ignore time to learn, proficiency and other hard requirements.

### Evaluation and failure modes

The synthetic suite checks pairs of `(skill, preferred)`, so a mistaken preference counts as both a false positive and a miss. The baseline checks for canonical names as substrings and assumes all are standard requirements. `python -m tests.evaluate` prints both methods and the errors of the current model.

- A phrase such as “TypeScript instead of JavaScript” can count both technologies.
- “React” can be a verb. A small keyword vocabulary can miss specialist tools.
- A negation can mask another skill in the same clause.
- A rare term can dominate a tiny corpus. Inspect the evidence before choosing a role.
- The examples are developer-written probes. An independent evaluation would require an appropriately sourced and labeled corpus.

## Data contracts

`{space}` is either `demo` or `personal`. The server never treats a request path as a filesystem path.

| Endpoint | Meaning |
| --- | --- |
| `GET /api/{space}/state` | Profile, current revision, jobs, histories and freshly calculated scores |
| `POST /api/{space}/command` | JSON including `revision` and action `save`, `profile`, `delete` or `restore` |
| `GET /api/{space}/backup` | Downloadable `shortlist-lab/v1` JSON, excluding database IDs and derived scores |

A save with an existing `id` replaces the editable fields in that record. An omitted or null ID creates a new one. A changed stage appends a history entry. An explicit delete cascades to its history. A stale revision or duplicate returns 409. A malformed payload cannot partially commit a restore.

Duplicate checks compare normalized posting links, normalized company and requisition IDs, and normalized company and title when either record lacks an ID. URL comparison ignores known tracking parameters. A distinct posting ID distinguishes otherwise identical titles if both records have IDs. Cross-postings with completely different employer names, links and IDs still require human judgment.

## Limits and safeguards

The server accepts only loopback host names for its configured port. Public shell assets support top-level navigation. API calls reject cross-site browser requests and mutations require a matching Origin header and JSON body. No user-supplied URL is fetched by the server. The browser escapes user fields, shows HTTP(S) links only, and uses a restrictive content security policy.

These controls do not protect against other local users or software reading files. The database and backup are unencrypted. A workspace supports up to 500 roles. Full-snapshot ranking and a global revision keep the implementation small, but larger teams would need authentication, per-record concurrency control and incremental indexing. The embedded HTTP server is intended for local use only.
