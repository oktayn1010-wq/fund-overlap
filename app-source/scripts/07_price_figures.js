/* Price figures shared by the Watchlist, Compare and Learn pages: returns over set periods, volatility and falls. */

analysis.screens = {};                 // symbol -> Yahoo figures for each company or fund you search (server.py /api/screener)

function priceSeries(name) {
  return [...(analysis.prices[name] || new Map()).entries()];
}

// Total return over the last `months` months of this one price series, or null if it is shorter than that.
function horizonReturn(name, months) {
  const series = priceSeries(name);
  if (series.length <= months) return null;
  return series.at(-1)[1] / series.at(-1 - months)[1] - 1;
}

function windowReturns(name, months) {
  const series = priceSeries(name).slice(-(months + 1));
  const returns = [];
  for (let i = 1; i < series.length; i++) returns.push(series[i][1] / series[i - 1][1] - 1);
  return returns;
}

function maxDrawdown(name, months) {
  const series = priceSeries(name).slice(-(months + 1));
  let peak = -Infinity, worst = 0;
  for (const [, price] of series) {
    peak = Math.max(peak, price);
    worst = Math.min(worst, price / peak - 1);
  }
  return series.length > 1 ? worst : null;
}

function riskFigures(name, months) {
  const returns = windowReturns(name, months);
  if (returns.length < months) return { volatility: null, drawdown: null, returnPerRisk: null };
  const volatility = standardDeviation(returns) * Math.sqrt(12);
  return { volatility, drawdown: maxDrawdown(name, months), returnPerRisk: annualisedReturn(returns) / volatility };
}

const money = (value) => (value === null || value === undefined ? "–" : value >= 1000 ? `£${Math.round(value).toLocaleString("en-GB")}m` : `£${value.toFixed(1)}m`);
const ratio = (value, digits = 2) => (value === null || value === undefined ? "–" : Number(value).toFixed(digits));
const signedPercent = (value, digits = 1) => (value === null || value === undefined ? "–" : value < 0 ? `−${percent(-value, digits)}` : percent(value, digits));   // a real minus sign
const textOrDash = (value) => (value === null || value === undefined || value === "" ? "–" : String(value));

// Yahoo's figures for a searched company or fund (size, revenue, fee), used for its key figures.
async function loadScreener(symbol, key = symbol) {
  try {
    analysis.screens[key] = await getJson(`/api/screener?symbol=${encodeURIComponent(symbol)}`);
  } catch {
    delete analysis.screens[key];   // indexes have no such figures; that's fine
  }
}

// Long explanations go in one boxed style: a short heading, one point per line, then the source.
function noteBox(title, points, source = null) {
  return makeElement("aside", { className: "note-box" }, [
    makeElement("h4", { text: title }),
    makeElement("ul", {}, points.filter(Boolean).map((point) => makeElement("li", { text: point }))),
    source ? makeElement("p", { className: "note-source", text: source }) : null,
  ].filter(Boolean));
}

// A label on the left, its explanation on the right: easier to scan than a list of long sentences.
function infoRows(rows, className = "") {
  return makeElement("div", { className: `info-rows ${className}`.trim() }, rows.map(([label, body]) =>
    makeElement("div", { className: "info-row" }, [makeElement("div", { className: "info-label", text: label }), makeElement("div", { className: "info-body", text: body })])));
}
