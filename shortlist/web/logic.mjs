// Pure presentation rules, also exercised with the Node test runner.
export const stages = ["Saved", "Applied", "Interview", "Offer", "Closed"];
export const modes = ["Remote", "Hybrid", "On-site", "Unspecified"];
export const currencies = ["USD", "EUR", "GBP", "ILS", "CAD", "AUD", "INR"];

export const escape = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      })[c]
  );

export const dateKey = (day = new Date()) =>
  [
    day.getFullYear(),
    String(day.getMonth() + 1).padStart(2, "0"),
    String(day.getDate()).padStart(2, "0"),
  ].join("-");

export function shortDate(due, now = new Date()) {
  if (!due) return "No date";
  if (due === dateKey(now)) return "Today";
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  if (due === dateKey(next)) return "Tomorrow";
  const date = new Date(due + "T12:00:00");
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() !== now.getFullYear() && { year: "numeric" }),
  });
}

export function money(value, currency) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

export function range(role) {
  const { base_min: low, base_max: high, currency } = role;
  if (low == null) return "Not listed";
  const start = money(low, currency);
  return high != null && high !== low ? start + " – " + money(high, currency) : start;
}

export function salarySignal(role, profile) {
  if (profile.target == null) return "No target";
  if (role.currency !== profile.currency) return "Different currency";
  if (role.base_min == null) return "Base unknown";
  if (role.base_min >= profile.target) return "Meets target";
  if (role.base_max >= profile.target) return "Range overlaps target";
  return "Below target";
}

// Counterfactual coverage uses the currently extracted vocabulary and weights.
// Average over *all* scored open roles so narrow technologies are not inflated.
export function learningPlan(roles, profile) {
  const open = roles.filter((r) => r.stage !== "Closed" && r.match.score != null);
  const gains = new Map();
  for (const role of open) {
    const total = role.match.evidence.reduce((sum, e) => sum + e.weight, 0);
    for (const entry of role.match.evidence) {
      if (entry.matched || !total) continue;
      const skill = entry.skill;
      const row = gains.get(skill) || { skill, count: 0, meetingTarget: 0, gain: 0 };
      row.count++;
      if (salarySignal(role, profile) === "Meets target") row.meetingTarget++;
      row.gain += (100 * entry.weight) / total / open.length;
      gains.set(skill, row);
    }
  }
  return [...gains.values()].sort((a, b) => b.gain - a.gain || a.skill.localeCompare(b.skill));
}

// A native select changes before its change event. Keep the committed value
// visible until the server accepts the write and the next render replaces it.
export function requestStageChange(role, nextStage, persist, control) {
  if (!role) return;
  if (control) control.value = role.stage;
  if (nextStage === role.stage || !stages.includes(nextStage)) return;
  return persist(role.id, { stage: nextStage }, "Moved to " + nextStage);
}

export function dueRoles(roles, today = dateKey()) {
  return roles.filter((role) => role.stage !== "Closed" && role.due && role.due <= today);
}

export function filtered(roles, filters, profile, today = dateKey()) {
  const { closed, query, mode, stage, pay, sort, due } = filters;
  const terms = query.toLocaleLowerCase().trim().split(/\s+/);
  const visible = roles.filter((role) => {
    if ((role.stage === "Closed") !== closed) return false;
    if (mode && mode !== role.mode) return false;
    if (stage && stage !== role.stage) return false;
    if (due && (!role.due || role.due > today)) return false;
    // Listing status describes the posting, independent of currency and profile setup.
    if (pay === "Base listed" || pay === "Base unknown") {
      if ((role.base_min == null) !== (pay === "Base unknown")) return false;
    } else if (pay && salarySignal(role, profile) !== pay) return false;
    const haystack = [
      role.title,
      role.company,
      role.code,
      role.location,
      role.mode,
      role.stage,
      role.notes,
      role.description,
      role.action,
    ]
      .join(" ")
      .toLocaleLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
  const by = {
    fit: (a, b) => (b.match.score ?? -1) - (a.match.score ?? -1),
    due: (a, b) => (a.due || "9999-12-31").localeCompare(b.due || "9999-12-31"),
    stage: (a, b) => stages.indexOf(a.stage) - stages.indexOf(b.stage),
    company: (a, b) => a.company.localeCompare(b.company),
    updated: (a, b) => b.updated.localeCompare(a.updated) || b.id - a.id,
    entered: (a, b) => a.id - b.id,
  };
  return visible.sort(by[sort] ?? by.entered);
}
