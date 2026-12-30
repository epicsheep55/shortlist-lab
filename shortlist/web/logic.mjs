// Pure presentation rules, also exercised with the Node test runner.
export const stages = ["Saved", "Applied", "Interview", "Offer", "Closed"];
export const modes = ["Remote", "Hybrid", "On-site", "Unspecified"];
export const currencies = ["USD", "EUR", "GBP", "ILS", "CAD", "AUD", "INR"];

export const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;",
})[c]);

export const dateKey = (day = new Date()) => [
  day.getFullYear(), String(day.getMonth() + 1).padStart(2, "0"), String(day.getDate()).padStart(2, "0"),
].join("-");

export function shortDate(due, now = new Date()) {
  if (!due) return "No date";
  if (due === dateKey(now)) return "Today";
  const next = new Date(now);
  next.setDate(next.getDate() + 1);
  if (due === dateKey(next)) return "Tomorrow";
  const date = new Date(due + "T12:00:00");
  return date.toLocaleDateString("en-US", {
    month: "short", day: "numeric",
    ...(date.getFullYear() !== now.getFullYear() && {year: "numeric"}),
  });
}

export function money(value, currency) {
  return new Intl.NumberFormat("en-US", {
    style: "currency", currency, maximumFractionDigits: 0,
  }).format(value);
}

export function range(role) {
  const {base_min: low, base_max: high, currency} = role;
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

export function dueRoles(roles, today = dateKey()) {
  return roles.filter(role => role.stage !== "Closed" && role.due && role.due <= today);
}

export function filtered(roles, filters, profile, today = dateKey()) {
  const {closed, query, mode, stage, pay, sort, due} = filters;
  const terms = query.toLocaleLowerCase().trim().split(/\s+/);
  const visible = roles.filter(role => {
    if ((role.stage === "Closed") !== closed) return false;
    if (mode && mode !== role.mode) return false;
    if (stage && stage !== role.stage) return false;
    if (due && (!role.due || role.due > today)) return false;
    if (pay && (pay === "Base listed" ? role.base_min == null : salarySignal(role, profile) !== pay)) return false;
    const haystack = [
      role.title, role.company, role.code, role.location, role.mode, role.stage,
      role.notes, role.description, role.action,
    ].join(" ").toLocaleLowerCase();
    return terms.every(term => haystack.includes(term));
  });
  const by = {
    fit: (a,b) => (b.match.score ?? -1) - (a.match.score ?? -1),
    due: (a,b) => (a.due || "9999-12-31").localeCompare(b.due || "9999-12-31"),
    stage: (a,b) => stages.indexOf(a.stage) - stages.indexOf(b.stage),
    company: (a,b) => a.company.localeCompare(b.company),
    updated: (a,b) => b.updated.localeCompare(a.updated) || b.id - a.id,
    entered: (a,b) => a.id - b.id,
  };
  return visible.sort(by[sort] ?? by.entered);
}
