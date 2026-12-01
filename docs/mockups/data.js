// Shared sample figures for the three mockups, so they differ only in design.
// "Today" is Wednesday 2 December 2026. Figures add up the way spec.md says they should.

window.MOCK = {
  today: "Wednesday 2 December",
  months: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  revenueWon: [64500, 38000, 71200, 96800, 58400, 82000, 112500, 74000, 118300, 141600, 134200, 42000],
  dealsWon: [2, 1, 2, 3, 2, 2, 3, 2, 3, 3, 3, 1],
  kpis: {
    revenueWon: 1033500,
    dealsWon: 27,
    openPipeline: 845500,
    openDeals: 22,
    expected: 276100,
    winRate: 71,
    lost12: 11,
  },
  stages: [
    { key: "new", name: "New", prob: 10 },
    { key: "qualified", name: "Qualified", prob: 20 },
    { key: "proposal", name: "Proposal", prob: 40 },
    { key: "negotiation", name: "Negotiation", prob: 60 },
    { key: "won", name: "Won", prob: 100 },
    { key: "lost", name: "Lost", prob: 0 },
  ],
  deals: {
    new: [
      ["Fleet tracking rollout", "Harbor Logistics", 48000, "15 Jan 2027"],
      ["Practice software", "Pinecrest Dental", 12500, "20 Nov 2026", true],
      ["Website rebuild", "Alder & Moss", 22000, "30 Jan 2027"],
      ["LMS licences", "Brightline Schools", 36000, "12 Feb 2027"],
      ["POS upgrade", "Copperfield Foods", 41500, "5 Mar 2027"],
      ["Site safety audit", "Tessaro Build", 18000, "22 Jan 2027"],
      ["Booking integration", "Quayside Hotels", 36000, "18 Mar 2027"],
    ],
    qualified: [
      ["Patient portal", "Meridian Health", 64000, "28 Jan 2027"],
      ["MES pilot", "Oakridge Manufacturing", 38500, "28 Nov 2026", true],
      ["Claims dashboard", "Solace Insurance", 27000, "10 Feb 2027"],
      ["Loyalty programme", "Fenwick Retail", 21000, "3 Mar 2027"],
      ["Annual support", "Lumen Labs", 15000, "19 Dec 2026"],
      ["Project tracking", "Granite Peak Construction", 22000, "26 Feb 2027"],
    ],
    proposal: [
      ["Data warehouse", "Atlas Financial", 92000, "18 Dec 2026"],
      ["Route optimisation", "Bluewater Logistics", 54000, "14 Jan 2027"],
      ["Partner reseller deal", "Kestrel Software", 35000, "9 Jan 2027"],
      ["Telehealth add-on", "Verdant Clinics", 28000, "25 Nov 2026", true],
      ["Store analytics", "Orchard Retail Group", 37000, "6 Feb 2027"],
    ],
    negotiation: [
      ["Compliance reporting", "Summit Bank", 86000, "24 Nov 2026", true],
      ["Scheduling suite", "Riverside Hospital", 58000, "11 Dec 2026"],
      ["Warehouse scanners", "Northwind Freight", 31500, "16 Dec 2026"],
      ["Advisory retainer", "Elm Street Partners", 22500, "21 Dec 2026"],
    ],
    won: [
      ["Inventory sync", "Copperfield Foods", 42000, "1 Dec 2026"],
      ["Audit module", "Atlas Financial", 68500, "18 Nov 2026"],
      ["Staff training", "Meridian Health", 24000, "12 Nov 2026"],
      ["Driver app", "Harbor Logistics", 41700, "4 Nov 2026"],
      ["API integration", "Kestrel Software", 52000, "27 Oct 2026"],
      ["Pilot programme", "Brightline Schools", 18500, "15 Oct 2026"],
      ["Guest wifi portal", "Quayside Hotels", 71100, "2 Oct 2026"],
      ["Discovery workshop", "Summit Bank", 54600, "19 Sep 2026"],
    ],
    lost: [
      ["Gift cards", "Fenwick Retail", 18000, "24 Nov 2026"],
      ["Hardware refresh", "Lumen Labs", 46000, "6 Nov 2026"],
      ["Drone survey", "Tessaro Build", 33000, "21 Oct 2026"],
      ["Billing migration", "Verdant Clinics", 22000, "8 Oct 2026"],
    ],
  },
  followUps: [
    { text: "Send revised proposal", rel: "Data warehouse · Atlas Financial", date: "26 Nov", overdue: true, ago: "6 days overdue" },
    { text: "Call back about budget sign-off", rel: "Dana Whitfield · Summit Bank", date: "28 Nov", overdue: true, ago: "4 days overdue" },
    { text: "Chase signed contract", rel: "Scheduling suite · Riverside Hospital", date: "1 Dec", overdue: true, ago: "Yesterday" },
    { text: "Demo for the operations team", rel: "Route optimisation · Bluewater Logistics", date: "3 Dec", ago: "Tomorrow" },
    { text: "Check in after the trial", rel: "Priya Natarajan · Meridian Health", date: "4 Dec", ago: "Friday" },
    { text: "Send case studies", rel: "MES pilot · Oakridge Manufacturing", date: "8 Dec", ago: "Tuesday" },
  ],
  activity: [
    { type: "stage", text: "Moved from Proposal to Negotiation", rel: "Warehouse scanners · Northwind Freight", when: "Today, 11:42" },
    { type: "call", text: "Agreed reseller terms, paperwork on Friday", rel: "Marcus Lee · Kestrel Software", when: "Today, 10:15" },
    { type: "email", text: "Sent the proposal and pricing sheet", rel: "Store analytics · Orchard Retail Group", when: "Yesterday, 16:30" },
    { type: "stage", text: "Moved from Negotiation to Won", rel: "Inventory sync · Copperfield Foods", when: "Yesterday, 14:05" },
    { type: "meeting", text: "Walked the CFO through the warehouse scope", rel: "Data warehouse · Atlas Financial", when: "30 Nov, 15:00" },
    { type: "note", text: "Budget confirmed for the spring term", rel: "Anika Shah · Brightline Schools", when: "30 Nov, 09:20" },
  ],
};

// Helpers shared by the mockups.
window.fmt = {
  money: (n) => "$" + n.toLocaleString("en-US"),
  short: (n) =>
    n >= 1e6 ? "$" + (n / 1e6).toFixed(2).replace(/0$/, "") + "M" : n >= 1000 ? "$" + Math.round(n / 1000) + "K" : "$" + n,
  sum: (rows) => rows.reduce((t, r) => t + r[2], 0),
};

// A line chart as an SVG string. opts: w, h, color, fill (gradient id or null), labels, ink, muted, grid
window.lineChart = function (values, o) {
  const pad = { l: 52, r: 12, t: 12, b: 28 };
  const W = o.w - pad.l - pad.r, H = o.h - pad.t - pad.b;
  const max = 160000, step = 40000;
  const x = (i) => pad.l + (i * W) / (values.length - 1);
  const y = (v) => pad.t + H - (v / max) * H;
  let s = `<svg viewBox="0 0 ${o.w} ${o.h}" width="100%" role="img" aria-label="Revenue won by month">`;
  s += `<defs><linearGradient id="lf${o.id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${o.color}" stop-opacity=".28"/><stop offset="1" stop-color="${o.color}" stop-opacity="0"/></linearGradient></defs>`;
  for (let v = 0; v <= max; v += step) {
    s += `<line x1="${pad.l}" x2="${o.w - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="${o.grid}" />`;
    s += `<text x="${pad.l - 10}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="${o.muted}" font-family="JetBrains Mono">${v ? "$" + v / 1000 + "K" : "$0"}</text>`;
  }
  values.forEach((_, i) => (s += `<text x="${x(i)}" y="${o.h - 8}" text-anchor="middle" font-size="11" fill="${o.muted}" font-family="Instrument Sans">${MOCK.months[i]}</text>`));
  const pts = values.map((v, i) => `${x(i)},${y(v)}`).join(" ");
  s += `<polygon points="${x(0)},${y(0)} ${pts} ${x(values.length - 1)},${y(0)}" fill="url(#lf${o.id})"/>`;
  s += `<polyline points="${pts}" fill="none" stroke="${o.stroke || o.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`;
  values.forEach((v, i) => (s += `<circle cx="${x(i)}" cy="${y(v)}" r="${i === 10 ? 5 : 3}" fill="${i === 10 ? o.stroke || o.color : "#fff"}" stroke="${o.stroke || o.color}" stroke-width="2"/>`));
  // hover tooltip on November, as it would look in the app
  const tx = x(10), ty = y(values[10]);
  s += `<g font-family="Instrument Sans"><rect x="${tx - 62}" y="${ty - 50}" width="124" height="38" rx="8" fill="${o.ink}"/><text x="${tx}" y="${ty - 34}" text-anchor="middle" font-size="11" fill="#CDD8DB">November 2026</text><text x="${tx}" y="${ty - 19}" text-anchor="middle" font-size="13" fill="#fff" font-family="JetBrains Mono">$134,200</text></g>`;
  return s + "</svg>";
};

// A bar chart as an SVG string.
window.barChart = function (values, o) {
  const pad = { l: 28, r: 8, t: 12, b: 28 };
  const W = o.w - pad.l - pad.r, H = o.h - pad.t - pad.b, max = 4;
  const bw = W / values.length;
  const y = (v) => pad.t + H - (v / max) * H;
  let s = `<svg viewBox="0 0 ${o.w} ${o.h}" width="100%" role="img" aria-label="Deals won by month">`;
  for (let v = 0; v <= max; v++) {
    s += `<line x1="${pad.l}" x2="${o.w - pad.r}" y1="${y(v)}" y2="${y(v)}" stroke="${o.grid}"/>`;
    s += `<text x="${pad.l - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="${o.muted}" font-family="JetBrains Mono">${v}</text>`;
  }
  values.forEach((v, i) => {
    const bx = pad.l + i * bw + bw * 0.22, w = bw * 0.56;
    s += `<rect x="${bx}" y="${y(v)}" width="${w}" height="${y(0) - y(v)}" rx="${o.r ?? 4}" fill="${i === 11 ? o.dim || o.color : o.color}"/>`;
    s += `<text x="${bx + w / 2}" y="${o.h - 8}" text-anchor="middle" font-size="11" fill="${o.muted}" font-family="Instrument Sans">${MOCK.months[i][0]}</text>`;
  });
  return s + "</svg>";
};

// Simple line icons in the style of Lucide (24px grid, 2px stroke).
window.icon = function (name, size = 18) {
  const p = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    pipeline: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
    deals: '<path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
    contacts: '<circle cx="9" cy="8" r="4"/><path d="M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1"/><path d="M16 3.5a4 4 0 0 1 0 8"/><path d="M22 21v-1a5 5 0 0 0-3-4.6"/>',
    organizations: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    call: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/>',
    email: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    meeting: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    note: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>',
    stage: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    grip: '<circle cx="9" cy="6" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="18" r="1"/>',
    trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
    filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
    chevron: '<path d="m9 18 6-6-6-6"/>',
  }[name];
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
};

window.STAGE_COLOR = { new: "#06D6A0", qualified: "#FFC145", proposal: "#F78C6B", negotiation: "#118AB2", won: "#073B4C", lost: "#A3B4BA" };
window.STAGE_TEXT = { new: "#047E5E", qualified: "#956300", proposal: "#CD390B", negotiation: "#0F789B", won: "#073B4C", lost: "#52707C" };
