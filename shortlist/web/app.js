import {
  stages,
  modes,
  currencies,
  escape as h,
  dateKey,
  shortDate,
  money,
  range,
  salarySignal,
  dueRoles,
  filtered,
  learningPlan,
  requestStageChange,
} from "./logic.mjs";
import { icon, logo, meter, waves } from "./art.mjs";

const $ = (selector) => document.querySelector(selector);
const modal = $("#modal");
const emptyFilters = () => ({
  closed: false,
  stage: "",
  query: "",
  mode: "",
  pay: "",
  due: false,
  sort: "entered",
});
const preview = document.querySelector("#demo-data");
const profileAction = preview ? "View profile" : "Edit profile";
let workspace = "demo";
try {
  if (!preview && localStorage.getItem("shortlist-space") === "personal") workspace = "personal";
} catch {
  /* Storage is optional. */
}
let state = { roles: [], revision: 0, profile: { skills: [] } };
let view = "pipeline",
  filters = emptyFilters(),
  selected = null,
  busy = false;
let toastTimer;
const order = {
  entered: "Added order",
  updated: "Recently edited",
  fit: "Highest match",
  due: "Next date",
  company: "Company A–Z",
  stage: "Stage",
};
const labels = { pipeline: "Pipeline", board: "Board", agenda: "Agenda" };
const getRole = (id) => state.roles.find((r) => r.id === Number(id));
const demo = () => workspace === "demo";
const uri = (path) => "/api/" + workspace + "/" + path;
const hiddenName = (text) => `<span class="sr">${h(text)}</span>`;
const glyph = (name, size) => icon(name, size);
const options = (items, selected) =>
  items.map((x) => `<option value="${h(x)}" ${x === selected ? "selected" : ""}>${h(x)}</option>`).join("");
const buttons = (name, value, text) => `<button type="button" data-${name}="${h(value)}">${text}</button>`;
const jobMark = (role) => logo(role.company, demo());
const statusTag = (stage) => `<span class="pill ${stage.toLowerCase()}">${h(stage)}</span>`;
const boxTitle = (role) => `<strong class="truncate" dir="auto">${h(role.title)}</strong>
  <span class="muted truncate"><bdi>${h(role.company)}</bdi> · ${h(role.mode)}</span>`;

function toast(text) {
  clearTimeout(toastTimer);
  $("#toast").textContent = text;
  $("#toast").classList.add("show");
  toastTimer = setTimeout(() => $("#toast").classList.remove("show"), 3800);
}

function fail(error) {
  const container = modal.open && $("#error");
  if (!container) return toast(error.message);
  container.hidden = false;
  container.textContent = error.message;
  if (getRole(error.duplicate)) {
    container.insertAdjacentHTML(
      "beforeend",
      ` <button type="button" class="text-link" data-open="${error.duplicate}">See existing role</button>`
    );
  }
  container.focus();
}

async function request(resource, payload) {
  if (preview) {
    if (resource !== "state") throw new Error("This preview is read-only.");
    const data = JSON.parse(preview.textContent);
    const opened = new Date();
    for (const role of data.roles) {
      // Each synthetic role starts in a single sample stage on the preview day.
      role.created = role.updated = role.history[0].at = opened.toISOString();
      const date = new Date(opened);
      if (role.dueOffset != null) {
        date.setDate(date.getDate() + role.dueOffset);
        role.due = dateKey(date);
      }
    }
    return data;
  }
  let response;
  try {
    response = await fetch(
      uri(resource),
      payload
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ revision: state.revision, ...payload }),
          }
        : {}
    );
  } catch {
    throw new Error("The local server is unavailable. Check the process and reload.");
  }
  const result = await response.json();
  if (!response.ok) throw Object.assign(new Error(result.error), { duplicate: result.duplicate });
  return result;
}

async function save(payload, notice) {
  if (busy) return;
  busy = true;
  document.body.setAttribute("aria-busy", "true");
  let saved = false;
  try {
    const response = await request("command", payload);
    saved = true;
    state = await request("state");
    if (payload.action === "save") {
      selected = response.id;
      const chosen = getRole(selected);
      if (view === "pipeline" && !filtered(state.roles, filters, state.profile).includes(chosen)) {
        filters = { ...emptyFilters(), closed: chosen?.stage === "Closed" };
      }
      if (!payload.id && (view === "agenda" || chosen?.stage === "Closed")) {
        view = "pipeline";
        filters = { ...emptyFilters(), closed: chosen?.stage === "Closed" };
      }
    }
    if (modal.open) modal.close();
    render();
    toast(notice);
  } catch (error) {
    fail(saved ? new Error("Saved, but the refresh failed. Reload before making more edits.") : error);
  } finally {
    busy = false;
    document.body.removeAttribute("aria-busy");
  }
}

async function load() {
  busy = true;
  try {
    state = await request("state");
    render();
  } catch (error) {
    $("#intro").innerHTML = "";
    $("#nav").innerHTML = "";
    $("#workspace").innerHTML = "";
    $("#footer").innerHTML = "";
    $("#app").innerHTML = `<div class="empty" role="alert"><h2>Couldn't open the workspace</h2>
      <p>${h(error.message)}</p><button class="primary" data-do="retry">Try again</button></div>`;
  } finally {
    $("#app").setAttribute("aria-busy", "false");
    busy = false;
  }
}

function render() {
  const active = state.roles.filter((r) => r.stage !== "Closed");
  const interviewing = active.filter((r) => r.stage === "Interview").length;
  const due = dueRoles(active).length;
  $("#nav").innerHTML = ["rows", "columns", "calendar"]
    .map((name, i) => {
      const key = Object.keys(labels)[i];
      return `<button data-view="${key}" ${key === view ? 'aria-current="page"' : ""}>${glyph(name, 17)}${labels[key]}
      ${i === 2 && due ? `<span class="nav-count">${due}</span>` : ""}</button>`;
    })
    .join("");
  $("#workspace").innerHTML = `<button class="space" data-do="space">${glyph("stack", 16)}
      <span>${demo() ? "Demo workspace" : "My workspace"}</span>${glyph("down", 14)}</button>
    <button class="icon-btn" data-do="data" aria-label="Backups and data" title="Backups and data">${glyph("download", 19)}</button>`;
  if (preview) $("#workspace").innerHTML = `<span class="space">${glyph("lock", 15)}Read-only demo</span>`;
  const title = { pipeline: "Job pipeline", board: "Application board", agenda: "Agenda" }[view];
  document.title = title + " · Shortlist Lab";
  $("#intro").innerHTML = `<div class="headline"><div>
      <h1>${title}</h1>
      <div class="summary">
        <button data-stat="active">${glyph("box", 16)}${active.length} active role${active.length === 1 ? "" : "s"}</button>
        <button data-stat="interviews">${glyph("person", 16)}${interviewing} interview${interviewing === 1 ? "" : "s"}</button>
        <button data-view="agenda">${glyph("calendar", 16)}${due} due now</button>
      </div>
    </div>
    <div class="actions">
      <button class="secondary" data-do="profile">${glyph("person", 17)}My profile</button>
      ${preview ? `<button class="primary" data-do="method">${glyph("spark", 18)}How it works</button>` : `<button class="primary" data-do="add">${glyph("plus", 19)}Add role</button>`}
    </div></div>`;
  if (view === "pipeline") pipeline();
  else if (view === "board") board(active);
  else agenda(active);
  if (preview) {
    for (const element of document.querySelectorAll("[data-stage],[data-complete]")) element.disabled = true;
    for (const element of document.querySelectorAll("[data-newstage],[data-edit]")) element.remove();
    for (const element of document.querySelectorAll("[data-ticket]")) element.draggable = false;
  }
  $("#footer").innerHTML =
    `<span>${glyph("lock", 14)}Data stays on this computer. ${demo() ? "Examples are fictional." : ""}</span>
    <button data-do="method" class="link">How matching works ${glyph("info", 14)}</button>`;
}

function pipeline() {
  const count = state.roles.filter((role) => role.stage !== "Closed").length;
  const n = [filters.mode, filters.pay, filters.stage, filters.due].filter(Boolean).length;
  $("#app").innerHTML = `<div class="pipeline">
    <section class="sheet" aria-label="Job list">
      <div class="toolbar">
        <div class="tabs">
          <button data-tab="open" aria-pressed="${!filters.closed}">Open <span>${count}</span></button>
          <button data-tab="closed" aria-pressed="${filters.closed}">Closed <span>${state.roles.length - count}</span></button>
        </div>
        <div class="controls">
          <label class="search">${glyph("search", 17)}<input id="query" type="search" placeholder="Search roles" aria-label="Search roles" value="${h(filters.query)}"></label>
          <button data-do="filters" class="control ${n ? "filtered" : ""}">${glyph("filter", 17)}Filters${n ? " (" + n + ")" : ""}</button>
          <label class="control sort" title="Sort roles">${glyph("sort", 16)}<span>${order[filters.sort]}</span>
            <select id="sort" aria-label="Sort roles">${Object.entries(order)
              .map(
                ([key, label]) =>
                  `<option value="${key}" ${filters.sort === key ? "selected" : ""}>${label}</option>`
              )
              .join("")}</select>
          </label>
        </div>
      </div>
      <div id="list"></div>
    </section>
    <aside id="brief" aria-label="Selected role"></aside>
  </div>`;
  list();
}

function list() {
  const visible = filtered(state.roles, filters, state.profile);
  if (!visible.some((r) => r.id === selected)) selected = visible[0]?.id ?? null;
  const hasFilters = filters.query || filters.stage || filters.due || filters.mode || filters.pay;
  const caption = hasFilters
    ? `<div class="filter-bar"><span role="status">${visible.length} matching role${visible.length === 1 ? "" : "s"}</span>
    <button class="link" data-do="clear">Clear filters ${glyph("x", 14)}</button></div>`
    : "";
  $("#list").innerHTML =
    caption +
    (visible.length
      ? `<table>
    <caption class="sr">Job applications. Select a role to view its match analysis.</caption>
    <thead><tr>
      <th scope="col">Role &amp; company</th>
      <th scope="col">Stage</th>
      <th scope="col"><button data-order="fit">Skill fit ${glyph(filters.sort === "fit" ? "down" : "sort", 13)}</button></th>
      <th scope="col"><button data-order="due">Next step ${glyph(filters.sort === "due" ? "down" : "sort", 13)}</button></th>
    </tr></thead>
    <tbody>${visible.map(row).join("")}</tbody></table>`
      : empty(
          hasFilters ? "No results" : filters.closed ? "No closed roles" : "Your first role starts here",
          hasFilters
            ? "Try different filters or a shorter search."
            : filters.closed
              ? "Change a role’s stage to Closed to save it here."
              : "Add the skills you can demonstrate, then paste a job description.",
          hasFilters ? "clear" : filters.closed ? "active" : "add",
          hasFilters ? "Clear filters" : filters.closed ? "Show open roles" : "Add a role"
        ));
  showBrief();
}

function empty(title, description, action, label) {
  return `<div class="empty">${glyph("stack", 28)}<h2>${h(title)}</h2><p>${h(description)}</p>
    <button class="secondary" data-do="${action}">${h(label)}</button></div>`;
}

function row(role) {
  const { score } = role.match;
  const color = score >= 70 ? "high" : score >= 50 ? "fair" : "low";
  const past = role.stage !== "Closed" && role.due && role.due < dateKey();
  const today = role.stage !== "Closed" && role.due === dateKey();
  return `<tr data-row="${role.id}" class="${role.id === selected ? "selected" : ""}">
    <td><button data-select="${role.id}" aria-pressed="${role.id === selected}" class="role" title="${h(role.title)}">
      ${jobMark(role)}<span>${boxTitle(role)}</span></button></td>
    <td>${statusTag(role.stage)}</td>
    <td><span class="fit ${color}">${score == null ? "—" : score + "%"}
      ${score == null ? "" : `<progress aria-hidden="true" value="${score}" max="100"></progress>`}</span></td>
    <td><button class="next-date ${past ? "overdue" : today ? "today" : ""}" data-open="${role.id}" title="${h(role.action || "Open details")}">
      ${role.due && role.stage !== "Closed" ? glyph("calendar", 15) + h(shortDate(role.due)) : "—"}${hiddenName(" · " + role.title + " details")}</button></td>
  </tr>`;
}

function showBrief() {
  const role = getRole(selected);
  if (!role) {
    $("#brief").innerHTML =
      `<div class="vacant">${glyph("spark", 28)}<h2>Skill analysis</h2><p>Choose a role to see matching skills, gaps and compensation.</p>
      <button class="link" data-do="profile">${profileAction} ${glyph("right", 15)}</button></div>`;
    return;
  }
  const { score, evidence } = role.match;
  const matched = evidence.filter((e) => e.matched);
  const gaps = evidence.filter((e) => !e.matched);
  $("#brief").innerHTML = `<div class="panel">
    <header class="analysis">${waves()}
      <div class="analysis-copy"><button class="eyebrow" data-do="method">${glyph("spark", 16)} Skill match ${glyph("info", 14)}</button>
        <h2 dir="auto">${h(role.title)}</h2>
        <span class="truncate"><bdi>${h(role.company)}</bdi> · ${h(role.mode)}</span>
      </div>${meter(score)}
    </header>
    <div class="analysis-body">
      ${
        score == null
          ? `<p class="muted">${!state.profile.skills.length ? "Add your skills to calculate a match." : "Paste a description containing recognized skills for a score."}</p>
          <button class="link" ${!state.profile.skills.length ? 'data-do="profile"' : 'data-edit="' + role.id + '"'}>${!state.profile.skills.length ? profileAction : "Edit role"} ${glyph("right", 16)}</button>`
          : `${tags("Matched skills", matched, "yes")}${tags("Skill gaps", gaps, "gap")}
        <button class="link evidence-link" data-evidence="${role.id}">${glyph("doc", 16)}See match evidence ${glyph("right", 15)}</button>`
      }
      ${salaryBlock(role)}
      <button class="primary wide" data-open="${role.id}">View role details ${glyph("right", 17)}</button>
    </div>
  </div>`;
}

function tags(label, entries, kind) {
  if (!entries.length) return "";
  return `<div class="tokens ${kind}"><h3>${label} <span>${entries.length}</span></h3>
    <div>${entries
      .slice(0, 9)
      .map(
        (entry) => `<span class="token">${kind === "yes" ? glyph("check", 13) : ""}${h(entry.skill)}</span>`
      )
      .join("")}
    ${entries.length > 9 ? `<button class="token" data-evidence="${selected}">+${entries.length - 9} more</button>` : ""}</div></div>`;
}

function salaryBlock(role) {
  const signal = salarySignal(role, state.profile);
  return `<div class="salary"><div class="flex-between"><h3>Monthly base</h3>
    <span class="salary-flag ${signal === "Meets target" ? "met" : ""}">${signal === "Meets target" ? glyph("check", 14) : ""}${signal}</span></div>
    <strong>${range(role)}</strong>
    <small>${role.variable == null ? "Variable pay not listed" : "+ " + money(role.variable, role.currency) + " variable at target"} · ${role.currency}</small>
  </div>`;
}

function board(roles) {
  $("#app").innerHTML = `<div class="board">${stages
    .slice(0, 4)
    .map((stage) => {
      const jobs = roles.filter((r) => r.stage === stage);
      return `<section class="lane" data-lane="${stage}">
      <div class="lane-top"><h2>${statusTag(stage)} <small>${jobs.length}</small></h2>
      <button class="icon-btn" data-newstage="${stage}" aria-label="Add role in ${stage}">${glyph("plus", 18)}</button></div>
      ${
        jobs
          .map(
            (role) => `<article class="ticket" draggable="true" data-ticket="${role.id}">
        <button class="role" data-open="${role.id}">${jobMark(role)}<span>${boxTitle(role)}</span></button>
        <div class="flex-between"><span>${range(role)}</span><b>${role.match.score == null ? "—" : role.match.score + "% fit"}</b></div>
        <p>${glyph("calendar", 15)}${role.due ? h(shortDate(role.due)) + " · " : ""}${h(role.action || "No next step")}</p>
        <label>${hiddenName("Change stage for " + role.title)}<select data-stage="${role.id}">${options(stages, stage)}</select></label>
      </article>`
          )
          .join("") || '<p class="muted">Drag a role here or use its stage menu.</p>'
      }
    </section>`;
    })
    .join("")}</div>`;
}

function agenda(roles) {
  const current = dateKey();
  const scheduled = roles.filter((r) => r.due).sort((a, b) => a.due.localeCompare(b.due));
  const sections = [
    ["Overdue", scheduled.filter((r) => r.due < current)],
    ["Today", scheduled.filter((r) => r.due === current)],
    ["Upcoming", scheduled.filter((r) => r.due > current)],
    ["Unscheduled", roles.filter((r) => r.action && !r.due)],
  ];
  $("#app").innerHTML = `<div class="agenda">${
    sections
      .filter(([, jobs]) => jobs.length)
      .map(
        ([heading, jobs]) =>
          `<section class="agenda-section"><h2>${heading} <small>${jobs.length}</small></h2>
      ${jobs
        .map(
          (
            role
          ) => `<div class="task"><button data-complete="${role.id}" class="complete" aria-label="Complete ${h(role.action)}" title="Mark complete">${glyph("check", 16)}</button>
        <button class="task-name" data-open="${role.id}"><strong dir="auto">${h(role.action)}</strong>
          <span><bdi>${h(role.company)}</bdi> · <bdi>${h(role.title)}</bdi></span></button>
        <span class="task-date">${shortDate(role.due)}</span>${statusTag(role.stage)}
        <button class="icon-btn" data-edit="${role.id}" aria-label="Edit ${h(role.title)}">${glyph("pencil", 17)}</button>
      </div>`
        )
        .join("")}</section>`
      )
      .join("") ||
    empty("All caught up", "Give a role a next step to see it here.", "active", "Open pipeline")
  }</div>`;
}

function dialog(title, body, { wide = false, previous = 0 } = {}) {
  modal.className = wide ? "wide-modal" : "";
  modal.innerHTML = `<div class="modal-head">
      ${previous ? `<button class="icon-btn" type="button" aria-label="Back to role" data-open="${previous}">${glyph("back")}</button>` : ""}
      <h2 id="modal-title" tabindex="-1">${h(title)}</h2>
      <button type="button" class="icon-btn" aria-label="Close dialog" data-do="close">${glyph("x", 22)}</button>
    </div>
    <div id="error" class="error" role="alert" tabindex="-1" hidden></div>${body}`;
  if (!modal.open) modal.showModal();
  if (preview) {
    modal
      .querySelectorAll("[data-stage],#profile input,#profile textarea,#profile select")
      .forEach((item) => {
        item.disabled = true;
      });
    modal
      .querySelectorAll("[data-edit],[data-remove],[data-complete],#profile .modal-actions")
      .forEach((item) => item.remove());
    if (!modal.querySelector(".modal-actions > *")) modal.querySelector(".modal-actions")?.remove();
  }
  modal.scrollTop = 0;
  $("#modal-title").focus({ preventScroll: true });
}

function footer(primary, secondary = "Cancel") {
  return `<div class="modal-actions">
    <button type="button" class="secondary" data-do="close">${secondary}</button>
    <button class="primary" type="submit">${primary}</button>
  </div>`;
}

function evidence(id) {
  const role = getRole(id);
  const records = role.match.evidence;
  dialog(
    "Match evidence",
    `<div class="modal-body evidence">
    <p><strong><bdi>${h(role.title)}</bdi> · ${role.match.score == null ? "No score" : role.match.score + "% fit"}</strong></p>
    <p class="muted">The score is the share of skill weight covered by your profile. Less common skills weigh more. Preferred skills count for half.</p>
    ${
      records
        .map(
          (e) => `<article>
      <div class="flex-between"><strong dir="auto">${h(e.skill)}</strong>
      <span class="token ${e.matched ? "yes" : "gap"}">${e.matched ? "Matched" : "Gap"}</span></div>
      <blockquote dir="auto">${h(e.quote)}</blockquote>
      <small>${e.preferred ? "Preferred" : "Standard"} · ${e.weight.toFixed(2)} weight</small>
    </article>`
        )
        .join("") || "<p>No recognized skills yet.</p>"
    }
    <p class="muted">These snippets are literal job text. Review any uncertain matches before acting.</p>
    <button class="secondary wide" data-do="profile">${profileAction}</button>
  </div>`,
    { previous: role.id }
  );
}

function details(id) {
  const role = getRole(id);
  if (!role) return;
  const score = role.match.score;
  dialog(
    "Role details",
    `<div class="modal-body details">
    <div class="identity">${jobMark(role)}<div><h3 dir="auto">${h(role.title)}</h3>
      <div class="muted"><bdi>${h(role.company)}</bdi> · ${h(role.mode)} ${role.location ? " · " + h(role.location) : ""}</div></div></div>
    <div class="inline-controls">
      <label>Stage<select data-stage="${role.id}">${options(stages, role.stage)}</select></label>
      <button class="secondary" data-evidence="${role.id}">${glyph("spark", 16)}${score != null ? score + "% fit · " : ""}Evidence</button>
    </div>
    ${
      role.action
        ? `<div class="nextbox"><span>${role.stage === "Closed" ? "Last planned step" : "Next step"} · ${shortDate(role.due)}</span>
      <strong dir="auto">${h(role.action)}</strong>
      ${role.stage === "Closed" ? "" : `<button data-complete="${role.id}" class="link">${glyph("check", 15)}Mark done</button>`}</div>`
        : ""
    }
    ${salaryBlock(role)}
    ${role.description ? `<h3>Description</h3><p class="copy" dir="auto">${h(role.description)}</p>` : ""}
    ${role.notes ? `<h3>Private notes</h3><p class="copy" dir="auto">${h(role.notes)}</p>` : ""}
    ${role.code ? `<p class="muted">Posting ID · ${h(role.code)}</p>` : ""}
    ${role.url ? `<a class="link" href="${h(role.url)}" target="_blank" rel="noreferrer noopener">Open original posting ${glyph("out", 15)}</a>` : ""}
    <h3>Stage history</h3>
    <ol class="timeline">${role.history.map((item) => `<li>${statusTag(item.stage)}<span>${h(new Date(item.at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" }))}</span></li>`).join("")}</ol>
  </div>
  <div class="modal-actions">
    <button class="danger-link" data-remove="${role.id}">${glyph("trash", 16)}Delete</button>
    <button class="primary" data-edit="${role.id}">${glyph("pencil", 16)}Edit role</button>
  </div>`
  );
}

function editor(id, stage = "Saved") {
  const role = getRole(id) || { stage, mode: "Unspecified", currency: state.profile.currency };
  const input = (label, key, limit = 120, type = "text", required = false, placeholder = "") =>
    `<label>${label}<input type="${type}" name="${key}" value="${h(role[key])}" maxlength="${limit}" dir="auto"
       ${type === "number" ? 'min="0" max="1000000000" step="1"' : ""} ${required ? "required" : ""} placeholder="${h(placeholder)}"></label>`;
  const select = (label, key, items) =>
    `<label>${label}<select name="${key}">${options(items, role[key])}</select></label>`;
  dialog(
    role.id ? "Edit role" : "Add a role",
    `<form id="editor" autocomplete="off" data-id="${role.id || ""}">
    <div class="modal-body fields">
      <p class="workspace-hint">${glyph("stack", 15)}${demo() ? "Demo workspace · sample and added roles stay separate from My workspace." : "My workspace · stored locally"}</p>
      <div class="two">${input("Role title *", "title", 120, "text", true, "Product engineer")}${input("Company *", "company", 80, "text", true, "Company name")}</div>
      <label>Job description<textarea name="description" maxlength="16000" rows="5" dir="auto" placeholder="Paste the job description to match skills on this computer.">${h(role.description)}</textarea></label>
      <div class="two">${select("Stage", "stage", stages)}${select("Work mode", "mode", modes)}</div>
      <div class="two">${input("Location", "location")}${input("Posting ID", "code", 80)}</div>
      ${input("Posting URL", "url", 1500, "url", false, "https://…")}
      <fieldset><legend>Gross monthly pay</legend>
        <div class="pay-fields">${select("Currency", "currency", currencies)}
          ${input("Base from", "base_min", 12, "number")}${input("Base to", "base_max", 12, "number")}
          ${input("Variable at target", "variable", 12, "number")}</div>
        <small>Leave unknown values blank. Variable pay never counts as base.</small>
      </fieldset>
      <div class="two">${input("Next step", "action", 140, "text", false, "Prepare demo")}${input("Next date", "due", 10, "date")}</div>
      <label>Private notes<textarea name="notes" maxlength="2000" rows="3" dir="auto">${h(role.notes)}</textarea></label>
    </div>${footer(role.id ? "Save changes" : "Add role")}</form>`,
    { wide: true, previous: role.id }
  );
}

function skillPlan(data) {
  const rows = learningPlan(state.roles, data).slice(0, 3);
  if (!rows.length) return "";
  return `<section class="plan"><h3>${glyph("trend", 16)} Skills to explore</h3>
    <p>Estimated average gain in skill fit across all scored open roles if you learned one skill. Based on your saved profile.</p>
    ${rows
      .map(
        (row) => `<div class="plan-row"><span><strong dir="auto">${h(row.skill)}</strong>
      <small>${row.count} role${row.count === 1 ? "" : "s"}${data.target != null ? " · " + row.meetingTarget + " at or above base target" : ""}</small></span>
      <b>+${row.gain.toFixed(1)} pts</b></div>`
      )
      .join("")}
  </section>`;
}

function profile() {
  const data = state.profile;
  dialog(
    "My profile",
    `<form id="profile"><div class="modal-body fields">
    <p class="workspace-hint">${glyph("stack", 15)}${preview ? "Read-only demo · run the local app to edit" : demo() ? "Demo workspace · sample profile" : "My workspace · local settings"}</p>
    <label>Skills you can demonstrate
      <textarea dir="auto" rows="6" name="skills" placeholder="Python, SQL, customer support">${h(data.skills.join(", "))}</textarea>
    </label>
    <small>Separate up to 60 skills with commas or new lines. Saving recalculates each match, including your custom phrases.</small>
    <div class="two"><label>Currency<select name="currency">${options(currencies, data.currency)}</select></label>
      <label>Monthly base target<input type="number" name="target" min="0" max="1000000000" step="1" value="${h(data.target)}"></label></div>
    <small>Pay is compared only in the same currency. Salary and other job attributes have no effect on the skill score.</small>
    ${skillPlan(data)}
  </div>${footer("Save profile")}</form>`
  );
}

function filterDialog() {
  const select = (label, key, values) =>
    `<label>${label}<select name="${key}"><option value="">Any</option>${options(values, filters[key])}</select></label>`;
  dialog(
    "Filter roles",
    `<form id="filters"><div class="modal-body fields">
    ${filters.closed ? "" : select("Stage", "stage", stages.slice(0, -1))}
    ${select("Work mode", "mode", modes)}
    ${select("Monthly base", "pay", ["Base listed", "Meets target", "Range overlaps target", "Below target", "Different currency", "Base unknown", "No target"])}
    ${filters.closed ? "" : `<label class="check"><input type="checkbox" name="due" ${filters.due ? "checked" : ""}>Due today or overdue</label>`}
    <button class="link" type="button" data-do="clear">Clear all filters</button>
  </div>${footer("Show roles")}</form>`
  );
}

function workspaceDialog() {
  dialog(
    "Choose a workspace",
    `<div class="modal-body">
    <p>These two workspaces have separate roles, settings and backups. Switching never moves or deletes entries.</p>
    ${[
      ["demo", "Demo workspace", "Explore a sample profile and fictional roles. Edits are saved."],
      ["personal", "My workspace", "Start with a blank slate and add your own data."],
    ]
      .map(
        ([key, name, copy]) =>
          `<button class="choice" data-space="${key}"><span><strong>${name}</strong><small>${copy}</small></span>${glyph(workspace === key ? "check" : "next")}</button>`
      )
      .join("")}
    <p class="muted">Anyone with access to this computer can open these unencrypted files. Keep confidential data elsewhere.</p>
  </div>`
  );
}

function dataDialog() {
  dialog(
    "Backups and data",
    `<div class="modal-body data">
    <p>Current workspace · <strong>${demo() ? "Demo" : "Personal"}</strong> · ${state.roles.length} roles</p>
    <p>Download a private JSON backup of your roles, notes, stage history and profile. Store it securely.</p>
    <a class="primary wide" href="${uri("backup")}" download>${glyph("download")}Download backup</a>
    <hr><h3>Restore an empty workspace</h3>
    <p>To avoid overwriting edits, restore is available only when no roles exist and the profile is blank with the original currency (USD).</p>
    ${
      !state.roles.length &&
      !state.profile.skills.length &&
      state.profile.target == null &&
      state.profile.currency === "USD"
        ? `<form id="restore"><label>Shortlist Lab JSON file<input type="file" name="backup" accept=".json,application/json" required></label>
        <button type="submit" class="secondary wide">${glyph("upload")}Restore backup</button>
      </form>`
        : `<button class="secondary wide" data-do="space">Switch workspaces</button>`
    }
  </div>`
  );
}

function explain() {
  dialog(
    "How matching works",
    `<div class="modal-body prose">
    <p>Shortlist Lab checks each job description against your skills, entirely on this computer.</p>
    <h3>1 · Extract skills</h3>
    <p>Known terms, aliases and your own phrases are matched as whole words. The engine keeps a literal quote for each skill. Simple negations are skipped.</p>
    <h3>2 · Weight the evidence</h3>
    <p>A local TF–IDF model assigns more weight to skills found in fewer of your listings. Repeating a keyword adds no weight. Preferred skills count half. Open and closed roles are ranked separately.</p>
    <h3>3 · Calculate coverage</h3>
    <p>Skill fit is the percentage of total weight covered by your profile. If the role has no recognized skills or your profile is blank, you’ll see a dash.</p>
    <h3>Where it can be wrong</h3>
    <p>Context, synonyms and requirements like years of experience can be missed. Read the source. Scores can change when you add roles and cannot predict a hiring decision.</p>
  </div>`
  );
}

const updateRole = (id, change, notice) =>
  save({ action: "save", id: Number(id), role: { ...getRole(id), ...change } }, notice);

function navigate(key) {
  view = key;
  if (modal.open) modal.close();
  render();
}
function moveToRole(id) {
  selected = Number(id);
  if (matchMedia("(max-width: 1000px)").matches) return details(id);
  for (const row of document.querySelectorAll("[data-row]")) {
    const chosen = Number(row.dataset.row) === selected;
    row.classList.toggle("selected", chosen);
    row.querySelector("[data-select]").setAttribute("aria-pressed", String(chosen));
  }
  showBrief();
}
function clearFilters() {
  filters = { ...emptyFilters(), closed: filters.closed };
  navigate("pipeline");
}
function complete(id) {
  const role = getRole(id);
  dialog(
    "Complete this step?",
    `<div class="modal-body">
    <p><bdi>${h(role.company)}</bdi> · <bdi>${h(role.action)}</bdi></p>
    <p>The reminder and date will be cleared. This does not contact anyone or change the role’s stage.</p>
    </div><form id="complete" data-id="${role.id}">${footer("Mark done")}</form>`
  );
}
function remove(id) {
  const role = getRole(id);
  dialog(
    "Delete role?",
    `<div class="modal-body">
    <p>This permanently removes <bdi>${h(role.title)}</bdi> at <bdi>${h(role.company)}</bdi>, including notes and history.</p>
    <p>Use the Closed stage if you want to keep this record.</p></div>
    <form id="remove" data-id="${role.id}">${footer("Delete permanently")}</form>`
  );
}
const actions = {
  add: () => editor(),
  active: () => {
    filters = emptyFilters();
    navigate("pipeline");
  },
  clear: clearFilters,
  profile,
  filters: filterDialog,
  data: dataDialog,
  method: explain,
  close: () => modal.close(),
  space: workspaceDialog,
  retry: load,
};
document.addEventListener("click", (event) => {
  if (busy) return;
  const target = event.target.closest("button");
  if (!target) {
    const tr = event.target.closest("tr[data-row]");
    if (tr) moveToRole(tr.dataset.row);
    return;
  }
  const d = target.dataset;
  if (d.do) actions[d.do]();
  else if (d.view) navigate(d.view);
  else if (d.open) details(d.open);
  else if (d.select) moveToRole(d.select);
  else if (d.edit) editor(d.edit);
  else if (d.remove) remove(d.remove);
  else if (d.evidence) evidence(d.evidence);
  else if (d.complete) complete(d.complete);
  else if (d.newstage) editor(null, d.newstage);
  else if (d.space) {
    workspace = d.space;
    try {
      localStorage.setItem("shortlist-space", workspace);
    } catch {
      /* private mode */
    }
    filters = emptyFilters();
    selected = null;
    view = "pipeline";
    modal.close();
    load();
  } else if (d.stat) {
    filters = emptyFilters();
    if (d.stat === "interviews") filters.stage = "Interview";
    navigate("pipeline");
  } else if (d.tab) {
    filters = { ...emptyFilters(), closed: d.tab === "closed" };
    pipeline();
  } else if (d.order) {
    filters.sort = d.order;
    pipeline();
  }
});

document.addEventListener("input", (event) => {
  if (event.target.id === "query") {
    filters.query = event.target.value;
    list();
  }
});

document.addEventListener("change", (event) => {
  if (event.target.id === "sort") {
    filters.sort = event.target.value;
    pipeline();
    $("#sort").focus();
  }
  const control = event.target;
  if (control.dataset.stage) {
    requestStageChange(getRole(control.dataset.stage), control.value, updateRole, control);
  }
});

const numeric = (value) => (value === "" ? null : Number(value));
document.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy) return;
  const form = event.target,
    id = Number(form.dataset.id),
    data = Object.fromEntries(new FormData(form));
  if (form.id === "editor") {
    for (const name of ["base_min", "base_max", "variable"]) data[name] = numeric(data[name]);
    await save({ action: "save", id: id || null, role: data }, id ? "Changes saved" : "Role added");
  } else if (form.id === "profile") {
    data.target = numeric(data.target);
    data.skills = data.skills
      .split(/[,\n]+/)
      .map((t) => t.trim())
      .filter(Boolean);
    await save({ action: "profile", profile: data }, "Profile saved and matches recalculated");
  } else if (form.id === "filters") {
    Object.assign(filters, data, { due: !!data.due });
    navigate("pipeline");
  } else if (form.id === "complete") {
    await updateRole(id, { action: "", due: "" }, "Step completed");
  } else if (form.id === "remove") {
    await save({ action: "delete", id }, "Role deleted");
  } else if (form.id === "restore") {
    if (data.backup.size > 48 * 1024 * 1024) return fail(new Error("Backup exceeds 48 MB."));
    try {
      const backup = JSON.parse(await data.backup.text());
      if (modal.open && form.isConnected) await save({ action: "restore", backup }, "Backup restored");
    } catch {
      fail(new Error("Choose a valid Shortlist Lab JSON backup."));
    }
  }
});

let dragging = null;
document.addEventListener("dragstart", (event) => {
  const ticket = event.target.closest("[data-ticket]");
  if (ticket && !preview) {
    dragging = ticket.dataset.ticket;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", dragging);
  }
});
document.addEventListener("dragover", (event) => {
  if (!dragging) return;
  const lane = event.target.closest("[data-lane]");
  if (lane) {
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
  }
  for (const node of document.querySelectorAll("[data-lane]")) node.classList.toggle("over", node === lane);
});
function clearDrag() {
  dragging = null;
  for (const node of document.querySelectorAll(".over")) node.classList.remove("over");
}
document.addEventListener("dragend", clearDrag);
document.addEventListener("drop", (event) => {
  if (!dragging) return;
  event.preventDefault();
  const lane = event.target.closest("[data-lane]");
  if (lane) requestStageChange(getRole(dragging), lane.dataset.lane, updateRole);
  clearDrag();
});

load();
