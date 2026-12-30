import { escape as esc } from "./logic.mjs";

const paths = {
  rows: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  columns:
    '<rect x="3" y="4" width="5" height="16" rx="1.4"/><rect x="10" y="4" width="4" height="11" rx="1.4"/><rect x="16" y="4" width="5" height="14" rx="1.4"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M7 3v4M17 3v4M8 15l2 2 5-4"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  minus: '<path d="M4 12h16"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 5 0 0 1 16 0v2"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  filter: '<path d="M3 6h18M6 12h12M9 18h6"/>',
  sort: '<path d="M7 20V4L3 8m4-4 4 4m6-4v16l4-4m-4 4-4-4"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  right: '<path d="M4 12h16m-6 6 6-6-6-6"/>',
  next: '<path d="m9 6 6 6-6 6"/>',
  back: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  x: '<path d="M6 6l12 12M6 18 18 6"/>',
  dots: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  pencil: '<path d="m15 5 4 4M5 15 17 3a1 1 0 0 1 2 0l2 2a1 1 0 0 1 0 2L9 19l-6 2Z"/>',
  trend: '<path d="m3 17 7-7 4 4 7-8m-6 0h6v6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  box: '<rect x="3" y="7" width="18" height="13" rx="3"/><path d="M8 7V4h8v3M3 12q9 4 18 0M12 13v3"/>',
  doc: '<path d="M4 4a2 2 0 0 1 2-2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2zM14 2v6h6M8 12h8M8 16h5"/>',
  signal: '<path d="M2 12h5l3-8 4 16 3-8h5"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-5m0-4v.5"/>',
  download: '<path d="M12 3v13m-5-5 5 5 5-5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  upload: '<path d="M12 16V3m-5 5 5-5 5 5M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  spark: '<path d="M10 3q0 8-8 9 8 1 8 9 1-8 8-9-7-1-8-9ZM19 2v6m-3-3h6"/>',
  stack: '<path d="m3 7 9-4 9 4-9 4ZM3 12l9 4 9-4M3 17l9 4 9-4"/>',
  out: '<path d="M13 4h7v7m0-7L9 15m0-10H4v15h15v-5"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3M12 14v3"/>',
  trash: '<path d="M3 6h18M8 6V3h8v3m3 0-1 15H6L5 6m5 4v7m4-7v7"/>',
};
export const icon = (name, size = 18) =>
  '<svg class="ico" aria-hidden="true" xmlns="http://www.w3.org/2000/svg" width="' +
  size +
  '" height="' +
  size +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
  paths[name] +
  "</svg>";

const badges = {
  Fernbyte: [
    "#174d37",
    "#d6fa8d",
    '<path d="M8 19C8 9 20 6 29 7c0 13-6 21-16 19l10-13-13 12Q8 23 8 19Z"/><path d="m8 27 8-8-6 10Z"/>',
  ],
  Morrow: [
    "#8855d6",
    "#f5efff",
    '<path d="M6 26V12a3 3 0 0 1 5-2l7 7 7-7a3 3 0 0 1 5 2v14h-6v-8l-6 6-6-6v8Z"/>',
  ],
  Kiteframe: ["#ffb071", "#452201", '<path d="m6 17 15-11-4 10 13-3-15 17 2-10Z"/>'],
  Pollenworks: [
    "#f7de68",
    "#514209",
    '<g transform="translate(18 18)">' +
      Array.from(
        { length: 8 },
        (_, i) => '<ellipse rx="2.3" ry="5.4" cy="-7.4" transform="rotate(' + i * 45 + ')"/>'
      ).join("") +
      "</g>",
  ],
  "Orbit Loom": [
    "#305fd9",
    "#e3f3fe",
    '<circle cx="18" cy="18" r="6"/><ellipse cx="18" cy="18" rx="14" ry="7.6" stroke="#e3f3fe" fill="none" stroke-width="2.2" transform="rotate(-38 18 18)"/>',
  ],
  "Tandem Cove": ["#ffc8ce", "#a43147", '<path d="M6 8h24v6h-9v14h-6V14H6z"/>'],
  "North Atlas": ["#15505d", "#d7f2ee", '<path d="m5 28 9-19 4 9 5-12 8 22Zm11 0h7l-4-7Z"/>'],
  Gladeform: [
    "#bddf91",
    "#23562f",
    '<path d="M6 18h12v12C10 30 6 26 6 18ZM18 18V6h12c0 8-4 12-12 12ZM6 6c8 0 12 4 12 12C10 18 6 14 6 6Z"/>',
  ],
  "Ember Dock": ["#ce5133", "#fee9bd", '<path d="M19 4C19 15 8 14 8 23a10 9 0 0 0 20-1C28 16 22 9 19 4Z"/>'],
  Tidepost: [
    "#c7e1fd",
    "#1950ac",
    '<path d="M5 17Q11 6 18 11t13-1v6Q24 22 18 17T5 23Zm0 8q6-10 13-5t13-1v6Q24 31 18 26T5 31Z"/>',
  ],
};

export function logo(company, sample) {
  const badge = sample && Object.hasOwn(badges, company) && badges[company];
  if (!badge)
    return (
      '<span aria-hidden="true" class="logo initials">' + esc(company.slice(0, 2).toUpperCase()) + "</span>"
    );
  const [bg, fg, shape] = badge;
  return (
    '<svg aria-hidden="true" class="logo" viewBox="0 0 36 36" fill="' +
    fg +
    '"><rect width="36" height="36" rx="10" fill="' +
    bg +
    '"/>' +
    shape +
    "</svg>"
  );
}

export function meter(score) {
  const count = 60;
  let ticks = "";
  for (let i = 0; i < count; i++) {
    const active = score != null && i < Math.round((count * score) / 100);
    ticks +=
      '<path transform="rotate(' +
      (i * 360) / count +
      ' 60 60)" d="M60 4v10" stroke="' +
      (active ? "#cff699" : "#477767") +
      '"/>';
  }
  return (
    '<div class="meter"><svg aria-hidden="true" viewBox="0 0 120 120" stroke-width="2.6" stroke-linecap="round">' +
    ticks +
    "</svg><strong>" +
    (score == null ? "—" : score + "<small>%</small>") +
    "</strong></div>"
  );
}

export function waves() {
  const curves = Array.from(
    { length: 23 },
    (_, i) =>
      '<path d="M-20 ' +
      (115 + i * 4) +
      " C100 " +
      (5 + i * 10) +
      " 200 " +
      (200 - i * 2) +
      " 390 " +
      (12 + i * 7) +
      '"/>'
  ).join("");
  return (
    '<svg aria-hidden="true" class="waves" viewBox="0 0 360 165" fill="none" stroke="currentColor" stroke-width=".7" preserveAspectRatio="none">' +
    curves +
    "</svg>"
  );
}
