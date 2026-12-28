/* Peer group: each fund against other funds of the same kind. */

// Each group is chosen by one rule fixed in advance, never by results, so it is not picked with hindsight.
// Investment trusts use their AIC sector. Other funds and ETFs use the index they follow, because Yahoo
// gives no Morningstar category for UK listed funds; the group is every major UK listed tracker of that index.
const PEER_SOURCE = "AIC compare tool, Global sector, data as at 4 December 2026";
const TRACKER_SOURCE = "Yahoo Finance fund profiles, 16 December 2026";
const PEER_TRUSTS = [
  { name: "Scottish Mortgage", symbol: "SMT.L", assets: 17494.30, fee: 0.0033, discount: -0.0798, gearing: 0.02 },
  { name: "F&C Investment Trust", symbol: "FCIT.L", assets: 7170.82, fee: 0.0045, discount: -0.0766, gearing: 0.05 },
  { name: "Alliance Witan", symbol: "ALW.L", assets: 5528.11, fee: 0.0047, discount: -0.0485, gearing: 0.04 },
  { name: "Monks", symbol: "MNKS.L", assets: 2573.21, fee: 0.0044, discount: -0.0565, gearing: 0.06 },
  { name: "Bankers", symbol: "BNKR.L", assets: 1496.02, fee: 0.0051, discount: -0.0655, gearing: 0.04 },
  { name: "AVI Global Trust", symbol: "AGT.L", assets: 1217.18, fee: 0.0088, discount: -0.1046, gearing: 0.02 },
  { name: "Brunner", symbol: "BUT.L", assets: 773.26, fee: 0.0061, discount: -0.0585, gearing: 0.01 },
  { name: "Mid Wynd International", symbol: "MWY.L", assets: 215.44, fee: 0.0062, discount: -0.0200, gearing: 0 },
  { name: "Lindsell Train", symbol: "LTI.L", assets: 119.19, fee: 0.0080, discount: -0.1167, gearing: 0 },
];
// Fees: the fund's own figure where this project has one, otherwise Yahoo's; null where neither gives one.
const PEER_GROUPS = {
  "aic-global": { label: "AIC Global sector", kind: "trusts", benchmark: "VWRP.L", benchmarkName: "FTSE All World", source: PEER_SOURCE, members: PEER_TRUSTS },
  global: { label: "Global shares trackers", kind: "trackers", benchmark: "VWRP.L", benchmarkName: "FTSE All World", source: TRACKER_SOURCE,
    match: /all[- ]world|msci world|acwi|all country|developed world|global/i, members: [
      { name: "Vanguard FTSE All-World", symbol: "VWRP.L", fee: 0.0014 }, { name: "iShares Core MSCI World", symbol: "SWDA.L", fee: 0.0020 },
      { name: "HSBC MSCI World", symbol: "HMWO.L", fee: 0.0015 }, { name: "Xtrackers MSCI World", symbol: "XDWD.L", fee: 0.0012 },
      { name: "iShares MSCI ACWI", symbol: "SSAC.L", fee: 0.0020 }, { name: "Vanguard FTSE Developed World", symbol: "VEVE.L", fee: null }] },
  us: { label: "S&P 500 trackers", kind: "trackers", benchmark: "VUSA.L", benchmarkName: "S&P 500 (VUSA)", source: TRACKER_SOURCE, match: /s&p ?500/i, members: [
      { name: "Vanguard S&P 500", symbol: "VUSA.L", fee: 0.0007 }, { name: "iShares Core S&P 500", symbol: "CSP1.L", fee: 0.0007 },
      { name: "HSBC S&P 500", symbol: "HSPX.L", fee: 0.0009 }, { name: "Invesco S&P 500", symbol: "SPXP.L", fee: 0.0005 }] },
  nasdaq: { label: "Nasdaq 100 trackers", kind: "trackers", benchmark: "CNX1.L", benchmarkName: "Nasdaq 100 (CNX1)", source: TRACKER_SOURCE, match: /nasdaq/i, members: [
      { name: "iShares Nasdaq 100", symbol: "CNX1.L", fee: 0.0030 }, { name: "Invesco EQQQ Nasdaq-100", symbol: "EQQQ.L", fee: 0.0030 },
      { name: "Xtrackers Nasdaq 100", symbol: "XNAS.L", fee: 0.0020 }] },
  uk: { label: "FTSE 100 trackers", kind: "trackers", benchmark: "ISF.L", benchmarkName: "FTSE 100 (ISF)", source: TRACKER_SOURCE, match: /ftse 100/i, members: [
      { name: "iShares Core FTSE 100", symbol: "ISF.L", fee: 0.0007 }, { name: "Vanguard FTSE 100", symbol: "VUKE.L", fee: null },
      { name: "HSBC FTSE 100", symbol: "HUKX.L", fee: 0.0007 }, { name: "iShares Core FTSE 100 Acc", symbol: "CUKX.L", fee: 0.0007 }] },
  gilts: { label: "UK gilt trackers", kind: "trackers", benchmark: "IGLT.L", benchmarkName: "UK gilts (IGLT)", source: TRACKER_SOURCE, match: /gilt/i, members: [
      { name: "iShares Core UK Gilts", symbol: "IGLT.L", fee: 0.0007 }, { name: "Vanguard UK Gilt", symbol: "VGOV.L", fee: 0.0005 },
      { name: "SPDR Bloomberg UK Gilt", symbol: "GLTY.L", fee: 0.0015 }] },
};
// The project's own funds, by the Yahoo symbol their peers use, and the group each belongs to.
const OWN_SYMBOLS = { VWRP: "VWRP.L", VUSA: "VUSA.L", CNX1: "CNX1.L", SMT: "SMT.L", BOND: "VGOV.L" };
const OWN_GROUPS = { VWRP: "global", VUSA: "us", CNX1: "nasdaq", SMT: "aic-global", BOND: "gilts", FUNDSMITH: "global" };
const peerFor = (symbol) => PEER_TRUSTS.find((peerTrust) => peerTrust.symbol === symbol);

// Which group a fund belongs to: its AIC sector if it is a trust set up here, otherwise the index in its name.
function peerGroupFor(fund) {
  if (OWN_GROUPS[fund]) return OWN_GROUPS[fund];
  if (PEER_TRUSTS.some((peerTrust) => peerTrust.symbol === fund)) return "aic-global";
  const name = `${analysis.watch?.get(fund)?.name || ""} ${analysis.screens?.[fund]?.basic?.name || ""} ${analysis.screens?.[fund]?.basic?.category || ""}`;
  return Object.entries(PEER_GROUPS).find(([, group]) => group.match && group.match.test(name))?.[0] || null;
}
let peerFund = null;

analysis.peerSeries = analysis.peerSeries || {};
let peersLoading = false;
const ALL_PEER_SYMBOLS = () => [...new Set(Object.values(PEER_GROUPS).flatMap((group) => group.members.map((member) => member.symbol)))];

async function loadPeers() {
  peersLoading = true;
  const symbols = [...ALL_PEER_SYMBOLS(), CURRENCY_SYMBOL];
  const results = await Promise.allSettled(symbols.map((symbol) => getJson(`/api/security?symbol=${encodeURIComponent(symbol)}`, { quiet: true })));
  results.forEach((result, index) => {
    if (result.status === "fulfilled") analysis.peerSeries[symbols[index]] = result.value.monthly_gbp;
  });
  peersLoading = false;
  runAnalysis();
}

function peerPrices(rows) {
  const prices = new Map();
  const includeThisMonth = document.getElementById("include-partial")?.checked ?? true;   // the same rule as every other figure
  for (const [day, price] of rows || []) if (includeThisMonth || day.slice(0, 7) !== currentMonthKey()) prices.set(day.slice(0, 7), price);
  return prices;
}

// Prices for a peer: the project's own longer series for its own funds, otherwise the Yahoo series loaded for the group.
function peerSeriesFor(symbol) {
  const own = Object.keys(OWN_SYMBOLS).find((fund) => OWN_SYMBOLS[fund] === symbol);
  if (own && analysis.prices[own]?.size) return analysis.prices[own];
  if (analysis.peerSeries[symbol]) return peerPrices(analysis.peerSeries[symbol]);
  return analysis.prices[symbol] || new Map();
}

function peerRows(settings, groupKey, fund) {
  const group = PEER_GROUPS[groupKey];
  const benchmark = peerSeriesFor(group.benchmark);
  if (!benchmark.size) return [];
  const benchFee = group.members.find((member) => member.symbol === group.benchmark)?.fee ?? 0;
  const ownSymbol = OWN_SYMBOLS[fund] || fund;
  const members = [...group.members];
  // A fund you picked that is not already a member joins its group, marked as yours.
  if (!members.some((member) => member.symbol === ownSymbol)) members.push({ name: fund, symbol: fund, fee: analysis.fundSettings[fund]?.ocf ?? null, own: true });
  const rows = [];
  for (const peer of members) {
    const prices = peerSeriesFor(peer.symbol);
    if (peer.symbol === group.benchmark) continue;
    const months = [...prices.keys()].filter((month) => benchmark.has(month)).sort();
    const own = [], index = [];
    for (let i = 1; i < months.length; i++) {
      own.push(prices.get(months[i]) / prices.get(months[i - 1]) - 1);
      index.push(benchmark.get(months[i]) / benchmark.get(months[i - 1]) - 1);
    }
    if (own.length <= settings.window) continue;
    rows.push({ ...peer, own: peer.own || peer.symbol === ownSymbol, ...skillStatistics(own, index, settings.window),
      feeHurdle: peer.fee == null ? null : peer.fee - benchFee });
  }
  return rows.sort((rowA, rowB) => rowB.compoundedGap - rowA.compoundedGap);   // ranked by what an investor actually got
}

function reportPeers(settings) {
  const meta = { id: "peers", section: "Peer group", title: "How did each fund do against funds of the same kind?" };
  const funds = includedFunds().filter((fund) => peerGroupFor(fund));
  if (!funds.includes(peerFund)) peerFund = funds.includes("SMT") ? "SMT" : funds.includes("FUNDSMITH") ? "FUNDSMITH" : funds[0];
  if (!peerFund) return notEnough(meta.id, meta.section, meta.title, "None of the funds in the analysis has a peer group set up yet.");
  const groupKey = peerGroupFor(peerFund), group = PEER_GROUPS[groupKey];
  const rows = peerRows(settings, groupKey, peerFund);
  analysis.kpi.peers = rows;
  const picker = makeElement("label", { className: "fund-picker" }, [pickPrompt("Choose a fund to set it against funds of the same kind."), makeElement("span", { text: "Fund" })]);
  const select = makeElement("select", { className: "fund-select", "aria-label": "Fund to compare with its peers" });
  for (const fund of funds) select.append(new Option(`${fund}, ${PEER_GROUPS[peerGroupFor(fund)].label}`, fund, false, fund === peerFund));
  select.addEventListener("change", () => { peerFund = select.value; runAnalysis(); });
  picker.append(select);
  const skipped = includedFunds().filter((fund) => !peerGroupFor(fund) && !isCompany(fund));
  if (!rows.length) {
    return finding({ ...meta, headline: [peersLoading ? `Loading the ${group.label} from Yahoo…` : `No prices yet for the ${group.label}. Run the page on your own computer with the server on.`], figure: [picker] });
  }
  const noun = group.kind === "trusts" ? "trusts" : "funds";
  const ahead = rows.filter((row) => row.compoundedGap > 0);
  const reliable = rows.filter((row) => row.tStat >= 2);
  const mine = rows.find((row) => row.own);
  const years = Math.round(Math.min(...rows.map((row) => row.years)));
  const names = (list) => list.map((row) => row.name).join(", ");
  const signed = (value) => `${value >= 0 ? "+" : "−"}${percent(Math.abs(value), 1)}`;
  const rank = mine ? rows.indexOf(mine) + 1 : 0;
  return finding({
    ...meta,
    headline: [mine ? `${peerFund} came ${rank} of ${rows.length} in the ${group.label} over ${years} years, ${signed(mine.compoundedGap)} a year against ${group.benchmarkName}. `
      : (OWN_SYMBOLS[peerFund] || peerFund) === group.benchmark ? `${peerFund} is the yardstick for the ${group.label}: each other fund is measured against it. ` : "",
      [`${ahead.length} of ${rows.length}`], ` ${noun} beat ${group.benchmarkName} after fees${ahead.length ? ` (${names(ahead)})` : ""}. `,
      [reliable.length ? `${reliable.length}` : "None"], ` had a t statistic of 2 or more, the usual bar for a lead that is unlikely to be luck.`],
    figure: [
      picker,
      makeElement("h3", { text: `Each ${noun === "trusts" ? "trust" : "fund"}'s yearly return above or below ${group.benchmarkName}, after fees` }),
      makeElement("p", { className: "caption peer-t-key" }, ["Right column: ", makeElement("strong", { text: "t = " }), "the t statistic. 2 or more means the lead is unlikely to be luck; between −2 and 2 it could be."]),
      barRows(rows.map((row) => [row.own ? `${row.name} (in your list)` : row.name, row.compoundedGap, `t = ${fixed(row.tStat)}`, row.own])),
      noteBox("How the group was chosen", group.kind === "trusts" ? [
        "Every trust in the AIC Global sector on 4 December 2026, whatever its record.",
        "Returns are share price total returns from Yahoo, in pounds, so they include any change in each trust's discount.",
        "Trusts that closed or merged before that date are not in the list, so the group looks a little better than the full history was (survivorship bias).",
      ] : [
        `Every major UK listed tracker of the same index, measured against ${group.benchmarkName}, the group's most widely held tracker.`,
        "Yahoo gives no Morningstar category for UK listed funds, so a fund you add joins the group whose index appears in its name.",
        "Trackers of the same index should differ only by fees and how closely they follow it, so small gaps here are normal.",
        ...(skipped.length ? [`No peer group set up yet for: ${skipped.join(", ")}.`] : []),
      ], `Fees and holdings: ${group.source}.`),
    ],
    details: [dataTable([
      { key: "name", label: group.kind === "trusts" ? "Trust" : "Fund" },
      ...(group.kind === "trusts" ? [
        { key: "assets", label: "Total assets (£m)", format: (value) => (value == null ? "n/a" : Math.round(value).toLocaleString("en-GB")) },
        { key: "discount", label: "Discount", format: (value) => (value == null ? "n/a" : `${value < 0 ? "−" : ""}${percent(Math.abs(value), 1)}`) },
        { key: "gearing", label: "Gearing", format: (value) => (value == null ? "n/a" : percent(value, 0)) }] : []),
      { key: "fee", label: "Ongoing charge", format: (value) => (value == null ? "N/A, not published by Yahoo" : percent(value, 2)) },
      { key: "feeHurdle", label: "Fee hurdle", format: (value) => (value == null ? "n/a" : percent(value, 2)) },
      { key: "fundReturn", label: "Return a year", format: (value) => percent(value, 1) },
      { key: "compoundedGap", label: "Excess return", format: signed },
      { key: "trackingError", label: "Tracking error", format: (value) => percent(value, 1) },
      { key: "informationRatio", label: "Information ratio", format: fixed },
      { key: "tStat", label: "t statistic", format: fixed },
      { key: "beta", label: "Beta", format: fixed },
    ], rows)],
  });
}

// One bar per trust, either side of zero, with its t statistic beside it.
function barRows(items) {
  const largest = Math.max(...items.map(([, value]) => Math.abs(value)), 0.01);
  return makeElement("div", { className: "peer-bars" }, items.map(([label, value, note, own]) => makeElement("div", { className: own ? "peer-row is-own" : "peer-row" }, [
    makeElement("span", { className: "peer-name", text: label }),
    makeElement("div", { className: "peer-track" }, [
      makeElement("i", { className: `peer-fill ${value >= 0 ? "up" : "down"}`,
        style: `width:${(Math.abs(value) / largest) * 50}%;${value >= 0 ? "left:50%" : `right:50%`}` }),
    ]),
    makeElement("span", { className: `peer-value ${value >= 0 ? "up" : "down"}`, text: `${value >= 0 ? "+" : "−"}${percent(Math.abs(value), 1)}` }),
    makeElement("span", { className: "peer-note", text: note }),
  ])));
}

/* ---------- Currency: how much of the funds' moving together is just the pound ---------- */

// Most of these funds own US shares but are priced in pounds, so when the pound falls they all rise together.
const CURRENCY_SYMBOL = "USDGBP=X";   // one US dollar in pounds: up means the pound fell

function currencyEffect() {
  const dollar = peerPrices(analysis.peerSeries[CURRENCY_SYMBOL]);
  if (!dollar.size) return null;
  const funds = includedFunds().filter((fund) => analysis.prices[fund] && fund !== "BOND" && !isCompany(fund));   // only the funds you are analysing
  if (funds.length < 2) return null;
  analysis.prices.__USD = dollar;
  let result = null;
  try {
    const { months, returns } = monthlyReturns([...funds, "__USD"]);
    if (months.length < 24) return null;
    const withDollar = Object.fromEntries(funds.map((fund) => [fund, correlation(returns[fund], returns.__USD)]));
    const pairs = [];
    funds.forEach((fundA, i) => funds.slice(i + 1).forEach((fundB) => {
      const raw = correlation(returns[fundA], returns[fundB]);
      const returnsA = withDollar[fundA], returnsB = withDollar[fundB];
      // Partial correlation: how closely the two move once the pound's own moves are taken out of both.
      const net = (raw - returnsA * returnsB) / Math.sqrt((1 - returnsA * returnsA) * (1 - returnsB * returnsB));
      pairs.push({ pair: `${fundA} and ${fundB}`, raw, net });
    }));
    result = { funds, withDollar, pairs, months: months.length, raw: mean(pairs.map((pair) => pair.raw)), net: mean(pairs.map((pair) => pair.net)) };
  } finally {
    delete analysis.prices.__USD;
  }
  return result;
}

function withCurrency(section) {
  const effect = currencyEffect();
  if (!effect || !section.classList?.contains("finding")) return section;
  const strongest = Object.entries(effect.withDollar).sort((entryA, entryB) => entryB[1] - entryA[1]);
  const block = noteBox("How much of this is the pound?", [
    `Over ${Math.round(effect.months / 12)} years, the share funds' monthly returns had an average correlation of ${fixed(effect.raw)}.`,
    `With the pound's moves against the dollar taken out of every fund, it is ${fixed(effect.net)}.`,
    effect.raw - effect.net >= 0.05
      ? "So part of why these funds rise and fall together is simply that they all own dollar assets and are priced in pounds."
      : "So the pound explains very little of it: the funds move together because the shares they own do.",
    `Each fund's correlation with the dollar's value in pounds: ${strongest.map(([fund, correlationWithDollar]) => `${fund} ${fixed(correlationWithDollar)}`).join(", ")}. A positive figure means the fund tends to rise in pounds when the pound falls.`,
  ], `Dollar prices: Yahoo, ${CURRENCY_SYMBOL}.`);
  const figure = section.querySelector(".figure");
  (figure || section).append(block);
  return section;
}

/* ---------- Costs the ongoing charge leaves out ---------- */
const COST_POINTS = [
  "These figures use the ongoing charge only.",
  "Not included: your platform's own fee (a yearly percentage or a flat fee), dealing charges when you buy or sell, and the spread between the buying and selling price on ETFs and investment trusts.",
  "These differ from platform to platform, so they are left out rather than guessed.",
  "Many platforms charge nothing to buy a fund such as Fundsmith Equity but do charge to buy an ETF or trust, so the cheapest fund on paper is not always the cheapest to own.",
];

function withCostNote(section) {
  if (!section.classList?.contains("finding")) return section;
  const figure = section.querySelector(".figure");
  (figure || section).append(noteBox("Costs not included", COST_POINTS, "The AIC publishes a comparison of platform costs."));
  return section;
}
