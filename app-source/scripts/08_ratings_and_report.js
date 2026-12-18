/* Fund ratings and the report: how each active fund did against its benchmark, and the printable report. */


// period: rate only the last 3 or 6 months. Every figure on the card is then worked out from those months alone.
function rateFund(fund, settings, period = null) {
  const benchmark = analysis.fundSettings[fund]?.benchmark;
  if (!benchmark || !analysis.prices[fund] || !analysis.prices[benchmark]) return null;
  const all = monthlyReturns([fund, benchmark]);
  if (all.months.length <= settings.window) return null;
  if (period && all.months.length < period) return null;
  const months = period ? all.months.slice(-period) : all.months;
  const returns = period ? { [fund]: all.returns[fund].slice(-period), [benchmark]: all.returns[benchmark].slice(-period) } : all.returns;
  const stats = skillStatistics(returns[fund], returns[benchmark], settings.window);
  const trackerFees = fundNames().filter((fund) => !analysis.fundSettings[fund]?.benchmark && analysis.fundSettings[fund]?.ocf && !isCompany(fund)
    && fund !== "BOND").map((fund) => analysis.fundSettings[fund].ocf);   // share trackers: a gilt fund is not an alternative to a share fund
  const cheapest = trackerFees.length ? Math.min(...trackerFees) : null;
  const fee = analysis.fundSettings[fund].ocf || null;
  const pricey = fee && cheapest ? fee > 3 * cheapest : false;
  // The verdict says the result in words: did it beat the benchmark, and was the gap steady enough to trust?
  // The verdict uses the compounded gap (what an investor got); the t statistic tests the average monthly gap.
  const compoundedGap = stats.compoundedGap;
  const ahead = compoundedGap >= 0;
  const gap = `${percent(Math.abs(compoundedGap), Math.abs(compoundedGap) < 0.001 ? 2 : 1)} a year`;
  // When the two disagree in direction, say why, so the t statistic does not seem to contradict the verdict.
  const swingNote = (stats.averageActiveReturn >= 0) === ahead ? ""
    : ` Its average monthly gap was ${stats.averageActiveReturn >= 0 ? "+" : "−"}${percent(Math.abs(stats.averageActiveReturn), 1)} a year, but it swung ${stats.beta > 1 ? "more" : "less"} than ${benchmark}, and compounding ${ahead ? "turned that into a lead" : "wiped that out"}.`;
  const yearsText = `${Math.round(stats.years)} years`;
  let rating, reason, tone, order;
  const totalReturn = (series) => series.reduce((value, monthReturn) => value * (1 + monthReturn), 1) - 1;
  const fundTotal = totalReturn(returns[fund]), benchmarkTotal = totalReturn(returns[benchmark]);
  if (period) {
    // A few months: say which way the gap went, and that it is too short to test.
    const gapTotal = fundTotal - benchmarkTotal;
    const name = periodName(period);
    rating = `${gapTotal >= 0 ? "Ahead of" : "Behind"} ${benchmark} over ${name}`; tone = gapTotal >= 0 ? "buy" : "sell"; order = 1;
    reason = `Over the ${lastPeriod(period)} (${monthLabel(all.months.at(-period - 1) ?? months[0])} to ${monthLabel(months.at(-1))}) it returned ${plusMinus(fundTotal)} against ${plusMinus(benchmarkTotal)} for ${benchmark}, `
      + `${gapTotal >= 0 ? "ahead" : "behind"} by ${percent(Math.abs(gapTotal), 1)}. `
      + (Math.abs(stats.tStat) >= 2 ? `The t statistic is ${fixed(stats.tStat)}, past 2, though ${period} monthly returns is a short record.`
        : `With ${period} monthly returns the t statistic is ${fixed(stats.tStat)}, below 2, so this gives the direction of the gap, not whether it is reliable.`);
  } else if (stats.tStat >= 2 && ahead) {
    rating = `Reliably beat ${benchmark}`; tone = "buy"; order = 0;
    reason = `Over ${yearsText} it beat ${benchmark} by ${gap}, consistently enough to be statistically reliable (t statistic ${fixed(stats.tStat)}).`;
  } else if (stats.tStat <= -2 && !ahead) {   // the same bar as beating: a t statistic of 2 either way
    rating = `Reliably trailed ${benchmark}`; tone = "sell"; order = 2;
    reason = `Over ${yearsText} it trailed ${benchmark} by ${gap}, consistently enough to be statistically reliable (t statistic ${fixed(stats.tStat)}). A tracker of ${benchmark} returned more over the period.`;
  } else if (!ahead && pricey) {
    // Behind its benchmark, not reliably, at several times a tracker's fee.
    rating = `Trailed ${benchmark} at a higher fee`; tone = "sell"; order = 2;
    reason = `Over ${yearsText} it trailed ${benchmark} by ${gap}.${swingNote} The gap varied too much from year to year to be statistically reliable (t statistic ${fixed(stats.tStat)}). It charges ${percent(fee, 2)} a year, against ${percent(cheapest, 2)} for the cheapest tracker.`;
  } else if (ahead) {
    rating = `Beat ${benchmark}, not reliably`; tone = "hold"; order = 1;
    reason = `Over ${yearsText} it beat ${benchmark} by ${gap}.${swingNote} The lead varied too much from year to year to be statistically reliable (t statistic ${fixed(stats.tStat)}).`;
  } else {
    rating = `Trailed ${benchmark}, not reliably`; tone = "hold"; order = 1;
    reason = `Over ${yearsText} it trailed ${benchmark} by ${gap}.${swingNote} The gap varied too much from year to year to be statistically reliable (t statistic ${fixed(stats.tStat)}).`;
  }
  const growth = (series) => series.reduce((value, monthReturn) => value * (1 + monthReturn), currentAmount());
  const overlap = analysis.holdings[fund] && analysis.holdings[benchmark] ? calculateOverlap(analysis.holdings[fund], analysis.holdings[benchmark]) : null;
  return { name: fund, symbol: fund, kind: "Active fund", rating, reason, tone, order, reliablyBeat: tone === "buy",
           fundGrowth: growth(returns[fund]), benchmarkGrowth: growth(returns[benchmark]),
           trackerGrowth: trackerComparison(fund, benchmark, period),
           period, fundTotal, benchmarkTotal, excessTotal: fundTotal - benchmarkTotal,
           consensus: null, counts: null, analysts: null, targets: null,
           benchmark, standIn: false,
           excess: compoundedGap, averageActiveReturn: stats.averageActiveReturn, tStat: stats.tStat,
           trackingError: stats.trackingError, years: stats.years, overlap,
           informationRatio: stats.informationRatio, beta: stats.beta, upCapture: stats.upCapture, downCapture: stats.downCapture,
           trust: typeof peerFor === "function" ? peerFor(liveStatus?.tickers?.[fund]) || null : null,
           recent: recentAgainst(fund, benchmark),
           gap3: recentGap(recentAgainst(fund, benchmark), 3), gap6: recentGap(recentAgainst(fund, benchmark), 6),
           fee, feeHurdle: fee && BENCHMARK_TRACKER_FEES[benchmark] ? fee - BENCHMARK_TRACKER_FEES[benchmark][0] : null };
}

// The fund and its benchmark over the last 3 and 6 months, using only months both have prices for,
// so a fund whose price lags a month behind is not compared with a different period.
const plusMinus = (value) => `${value >= 0 ? "+" : "−"}${percent(Math.abs(value), 1)}`;
const periodName = (months) => (months === 12 ? "1 year" : `${months} months`);
const lastPeriod = (months) => (months === 12 ? "last year" : `last ${months} months`);
const recentGap = (recent, months) => { const period = recent.find((row) => row.months === months); return period ? period.fund - period.benchmark : null; };
function recentAgainst(fund, benchmark) {
  const shared = [...(analysis.prices[fund]?.keys() || [])].filter((month) => analysis.prices[benchmark]?.has(month)).sort();
  const change = (name, months) => analysis.prices[name].get(shared.at(-1)) / analysis.prices[name].get(shared.at(-1 - months)) - 1;
  return [3, 6].filter((months) => shared.length > months).map((months) => ({ months, fund: change(fund, months), benchmark: change(benchmark, months) }));
}

function allRatings(settings) {
  // Funds in the analysis, plus any fund you searched for: a searched fund is rated straight away, even if the analysis is full.
  const searchedFunds = [...(analysis.watch?.keys() || [])].filter((key) => analysis.fundSettings[key]?.benchmark);
  const funds = [...new Set([...includedFunds(), ...searchedFunds])].filter((fund) => !isCompany(fund)).map((fund) => rateFund(fund, settings)).filter(Boolean);
  // The same rating over the last 6 and 3 months, for the period switch on each card.
  for (const rating of funds) rating.periods = [12, 6, 3].map((months) => rateFund(rating.name, settings, months)).filter(Boolean);
  return funds;
}

const RATING_ORDER = {};

function reportRecommendations(settings) {
  const meta = { id: "recommendations", section: "Active fund ratings", title: "Active fund ratings" };
  const ratings = allRatings(settings).sort((ratingA, ratingB) => (ratingA.order ?? RATING_ORDER[ratingA.rating] ?? 3) - (ratingB.order ?? RATING_ORDER[ratingB.rating] ?? 3));
  analysis.kpi.ratings = ratings;
  const funds = ratings.filter((rating) => rating.kind === "Active fund");
  if (!funds.length) return noActiveFund(meta, "This section rates whether each active fund has beaten a low cost tracker of its market by enough, for long enough, to justify its fee.");
  return finding({
    ...meta,
    headline: [fundRatingSentence(funds)],
    figure: fundVerdictCards(funds),
    details: [dataTable([
      { key: "name", label: "Fund" }, { key: "benchmark", label: "Benchmark" },
      { key: "excess", label: "Excess return", format: (value) => percent(value, 1) }, { key: "tStat", label: "t statistic", format: fixed },
      { key: "trackingError", label: "Tracking error", format: (value) => percent(value, 1) },
      { key: "informationRatio", label: "Information ratio", format: fixed },
      { key: "beta", label: "Beta", format: fixed },
      { key: "upCapture", label: "Up capture", format: (value) => percent(value, 0) },
      { key: "downCapture", label: "Down capture", format: (value) => percent(value, 0) },
      { key: "feeHurdle", label: "Fee hurdle", format: (value) => (value === null ? "" : percent(value, 2)) },
      funds.some((fund) => fund.overlap !== null) ? { key: "overlap", label: "Overlap with benchmark", format: (value) => (value === null ? "" : percent(value, 0)) } : null,
      { key: "years", label: "Years", format: (value) => value.toFixed(1) }, { key: "rating", label: "Verdict" },
      { key: "gap6", label: "Last 6 months against benchmark", format: (value) => (value === null ? "" : plusMinus(value)) },
      { key: "gap3", label: "Last 3 months against benchmark", format: (value) => (value === null ? "" : plusMinus(value)) },
    ].filter(Boolean), funds)],
  });
}

function ratingChip(label, toneOverride = null) {
  const tone = toneOverride || (/^Reliably beat/.test(label) ? "buy" : /^Reliably trailed|at a higher fee$/.test(label) ? "sell"
    : /not reliably$/.test(label) ? "hold" : "none");
  return makeElement("span", { className: `rating rating-${tone}`, text: label });
}

// ", the index it names" or ", which tracks the FTSE All World index it names"; nothing when you picked another benchmark.
function benchmarkNote(fund, benchmark) {
  if (OWN_BENCHMARKS[fund] !== benchmark) return "";
  const index = BENCHMARK_INDEX[benchmark] || benchmark;
  return index === benchmark ? ", the index it names as its benchmark" : `, which tracks the ${index} index it names as its benchmark`;
}

// Your amount in the fund and in each of your share trackers, over the months they all share.
function trackerComparison(fund, benchmark, period = null) {
  const trackers = includedFunds().filter((otherFund) => otherFund !== fund && !analysis.fundSettings[otherFund]?.benchmark && !isCompany(otherFund)
    && analysis.prices[otherFund] && analysis.holdings[otherFund]);   // share trackers only: the gilt fund holds no companies
  if (!trackers.length) return null;
  const all = monthlyReturns([fund, ...trackers]);
  if (all.months.length < (period || 12)) return null;
  const months = period ? all.months.slice(-period) : all.months;
  const returns = Object.fromEntries(Object.entries(all.returns).map(([name, series]) => [name, period ? series.slice(-period) : series]));
  const grow = (series) => series.reduce((value, monthReturn) => value * (1 + monthReturn), currentAmount());
  return {
    years: months.length / 12, from: period ? (all.months.at(-period - 1) ?? months[0]) : months[0], to: months.at(-1),
    rows: [fund, ...trackers].map((name) => ({ name, value: grow(returns[name]), isFund: name === fund, isBenchmark: name === benchmark }))
      .sort((barA, barB) => barB.value - barA.value),
  };
}

function growthBars(rating) {
  const growth = rating.trackerGrowth;
  if (!growth) {
    return makeElement("div", { className: "growth-compare" }, [
      makeElement("span", { className: "rc-label", text: rating.period ? `${pounds(currentAmount())} invested ${rating.period} months ago` : `${pounds(currentAmount())} invested ${Math.round(rating.years)} years ago` }),
      makeElement("div", { className: "growth-pair" }, [
        makeElement("div", {}, [makeElement("span", { text: rating.name }), makeElement("strong", { className: rating.fundGrowth >= rating.benchmarkGrowth ? "up" : "down", text: pounds(rating.fundGrowth) })]),
        makeElement("div", {}, [makeElement("span", { text: rating.benchmark }), makeElement("strong", { text: pounds(rating.benchmarkGrowth) })]),
      ])]);
  }
  const top = Math.max(...growth.rows.map((row) => row.value));
  return makeElement("div", { className: "growth-compare" }, [
    makeElement("span", { className: "rc-label", text: `${pounds(currentAmount())} invested ${monthLabel(growth.from)} to ${monthLabel(growth.to)}: ${rating.name} against your trackers` }),
    makeElement("div", { className: "growth-bars" }, growth.rows.map((row) => makeElement("div", { className: `growth-bar${row.isFund ? " is-fund" : ""}` }, [
      makeElement("span", { className: "growth-name", title: row.name }, [
        makeElement("i", { style: `background:${fundColour(row.name)}`, "aria-hidden": "true" }), makeElement("span", { className: "growth-label", text: row.name }),
        row.isBenchmark ? makeElement("em", { text: "benchmark" }) : null].filter(Boolean)),
      makeElement("span", { className: "growth-track" }, makeElement("i", { style: `width:${(row.value / top) * 100}%;background:${fundColour(row.name)}` })),
      makeElement("strong", { text: pounds(row.value) }),
    ]))),
    makeElement("p", { className: "growth-note", text: `The verdict uses ${rating.benchmark}${benchmarkNote(rating.name, rating.benchmark)}. VUSA and CNX1 hold only US shares, so the gap against them mostly reflects how US shares did over the period.` }),
  ]);
}

// The summary above the rating cards, written to read naturally for one fund or ten:
// "FUNDSMITH trailed MSCI World and SMT beat VWRP, but neither gap is reliable enough to rule out luck."
// With three or more funds it groups them: "2 of 5 funds beat their benchmark: A and B. The other 3 trailed: C, D and E."
function fundRatingSentence(funds) {
  const ahead = funds.filter((fund) => fund.excess >= 0), behind = funds.filter((fund) => fund.excess < 0);
  const reliable = funds.filter((fund) => /^Reliably/.test(fund.rating));
  const feeOnly = funds.filter((fund) => /at a higher fee$/.test(fund.rating));
  const listOf = (items) => items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
  const names = (list) => listOf(list.map((rating) => rating.name));
  const withIndex = (list) => listOf(list.map((rating) => `${rating.name} (${rating.benchmark})`));
  const sameIndex = funds.every((fund) => fund.benchmark === funds[0].benchmark);
  let opening;
  if (funds.length <= 2) {
    opening = sameIndex && ahead.length && behind.length
      ? `${names(ahead)} beat ${funds[0].benchmark} and ${names(behind)} trailed it`
      : listOf(funds.map((rating) => `${rating.name} ${rating.excess >= 0 ? "beat" : "trailed"} ${rating.benchmark}`));
  } else {
    const describe = sameIndex ? names : withIndex;
    const target = sameIndex ? funds[0].benchmark : "their benchmark";
    opening = !ahead.length ? `All ${funds.length} funds trailed ${target}: ${describe(behind)}`
      : !behind.length ? `All ${funds.length} funds beat ${target}: ${describe(ahead)}`
      : `${ahead.length} of ${funds.length} funds beat ${target}: ${describe(ahead)}. The other ${behind.length} trailed: ${describe(behind)}`;
  }
  const gapWord = funds.length === 1 ? "the gap is" : funds.length === 2 ? "neither gap is" : "none of the gaps is";
  const tail = reliable.length === funds.length ? `. ${funds.length === 1 ? "The gap is" : "Every gap is"} statistically reliable.`
    : reliable.length ? `. Only ${names(reliable)} did so reliably.`
    : funds.length === 1 ? `, but the gap is not reliable enough to rule out luck.`
    : `. ${gapWord[0].toUpperCase() + gapWord.slice(1)} reliable enough to rule out luck.`;
  const feeLine = feeOnly.length ? ` ${names(feeOnly)} also ${feeOnly.length === 1 ? "charges" : "charge"} several times a tracker's fee and returned less than the benchmark.` : "";
  // The latest 3 months, so the summary also says where things stand now.
  const recent = funds.filter((fund) => Number.isFinite(fund.gap3));
  const recentAhead = recent.filter((fund) => fund.gap3 >= 0), recentBehind = recent.filter((fund) => fund.gap3 < 0);
  const gapText = (fund) => `${fund.name} ${fund.gap3 >= 0 ? "+" : "−"}${percent(Math.abs(fund.gap3), 1)}`;
  const recentLine = !recent.length ? ""
    : recent.length <= 2 ? ` Over the last 3 months, ${listOf(recent.map((fund) => `${fund.name} was ${fund.gap3 >= 0 ? "ahead of" : "behind"} ${fund.benchmark} by ${percent(Math.abs(fund.gap3), 1)}`))}.`
    : ` Over the last 3 months, ${recentAhead.length === recent.length ? `all ${recent.length}` : !recentAhead.length ? `none of the ${recent.length}` : `${recentAhead.length} of ${recent.length}`} ${recentAhead.length === 1 ? "was" : "were"} ahead of their benchmark (${listOf(recent.map(gapText))}).`;
  return opening + tail + feeLine + recentLine;
}

// One period choice for every rating card, kept in this browser.
const RATING_PERIOD_KEY = "fund-overlap-rating-period";
let ratingPeriod = (() => { try { return localStorage.getItem(RATING_PERIOD_KEY) || "all"; } catch { return "all"; } })();
function setRatingPeriod(period) {
  ratingPeriod = period;
  try { localStorage.setItem(RATING_PERIOD_KEY, period); } catch { /* remembering is only a convenience */ }
  document.querySelectorAll(".rating-card").forEach((card) => {
    const has = [...card.querySelectorAll(".rc-body")].some((node) => node.dataset.period === period);
    const show = has ? period : "all";
    card.querySelectorAll(".rc-body").forEach((node) => { node.hidden = node.dataset.period !== show; });
    card.querySelectorAll(".rc-period button").forEach((button) => button.setAttribute("aria-pressed", String(button.dataset.period === show)));
  });
}

// Every period side by side for one fund: used in the report, where there are no buttons to switch between them.
function periodTable(fund) {
  const views = [fund, ...(fund.periods || [])];
  const cell = (text, className = "") => makeElement("td", { className, text });
  const dates = (view) => view.trackerGrowth ? `${monthLabel(view.trackerGrowth.from)} to ${monthLabel(view.trackerGrowth.to)}` : "";
  const rows = views.map((view) => {
    const gap = view.excessTotal;
    return makeElement("tr", {}, [
      makeElement("th", { scope: "row", text: view.period ? periodName(view.period) : `All time, ${Math.round(view.years)} years` }),
      cell(dates(view)),
      cell(plusMinus(view.fundTotal), "num"),
      cell(plusMinus(view.benchmarkTotal), "num"),
      cell(plusMinus(gap), `num ${gap >= 0 ? "up" : "down"}`),
      cell(Number.isFinite(view.tStat) ? fixed(view.tStat) : "N/A", "num"),
      cell(view.period ? (gap >= 0 ? "Ahead" : "Behind") : view.rating),   // the period is already in the first column
    ]);
  });
  return makeElement("div", { className: "rc-periods" }, [
    makeElement("span", { className: "rc-label", text: `Every period against ${fund.benchmark}` }),
    makeElement("div", { className: "table-wrap" }, makeElement("table", { className: "data-table" }, [
      makeElement("tr", {}, ["Period", "Dates", fund.name, fund.benchmark, "Gap", "t statistic", "Result"].map((heading) => makeElement("th", { scope: "col", text: heading }))),
      ...rows,
    ])),
    makeElement("p", { className: "growth-note", text: "Returns are totals over each period, with dividends reinvested. A t statistic of 2 or more means the gap is statistically reliable; a few months of returns are rarely enough to show that." }),
  ]);
}

// forReport: the printed report shows the full record plus a table of every period, instead of buttons that switch.
function fundVerdictCards(funds, { forReport = false } = {}) {
  const metric = (label, value, note, tone = "") => makeElement("div", { className: "fund-metric" }, [
    makeElement("span", { className: "rc-label", text: label }), makeElement("strong", { className: tone, text: value }), makeElement("span", { className: "fund-metric-note", text: note })]);
  const signed = (value, digits = 1) => `${value >= 0 ? "+" : "−"}${percent(Math.abs(value), digits)}`;
  // One card body: the verdict, its reason, the bars and the figures, for the full record or a recent period.
  const body = (fund) => {
    const span = fund.period ? `over ${periodName(fund.period)}` : "a year";
    const hurdle = fund.feeHurdle === null ? null : fund.period ? fund.feeHurdle * fund.period / 12 : fund.feeHurdle;
    return makeElement("div", { className: "rc-body" }, [
      makeElement("div", { className: "rc-ours" }, [
        makeElement("span", { className: "rc-label", text: fund.period ? `The ${lastPeriod(fund.period)} against ${fund.benchmark}` : `Verdict against ${fund.benchmark}, all time` }),
        ratingChip(fund.rating, fund.period ? fund.tone : null),
        makeElement("p", { className: "rc-reason", text: fund.reason }),
        growthBars(fund),
        fund.trust ? noteBox(`${fund.name} is an investment trust`, [
          "A company listed on the stock exchange that owns a portfolio.",
          `On 4 December 2026 its share price was ${percent(Math.abs(fund.trust.discount), 1)} ${fund.trust.discount < 0 ? "below" : "above"} the value of what it owns, and it had borrowed ${percent(fund.trust.gearing, 0)} of shareholders' money to invest.`,
          "The returns here are share price returns, so a discount that widens or narrows is part of the result, and borrowing makes both rises and falls bigger.",
        ], "Discount and gearing: AIC.") : null,
      ].filter(Boolean)),
      makeElement("div", { className: "fund-metrics" }, [
        fund.period
          ? metric("Excess return", signed(fund.excessTotal), `over ${periodName(fund.period)}: ${plusMinus(fund.fundTotal)} against ${plusMinus(fund.benchmarkTotal)}`, fund.excessTotal >= 0 ? "up" : "down")
          : metric("Excess return", signed(fund.excess, Math.abs(fund.excess) < 0.001 ? 2 : 1), "a year, compounded, against the benchmark", fund.excess >= 0 ? "up" : "down"),
        metric("t statistic", fixed(fund.tStat), fund.period ? `from ${fund.period} monthly returns; 2 or more means reliable` : "2 or more means the gap is reliable"),
        metric("Tracking error", percent(fund.trackingError, 1), fund.period ? `how far it strayed, a yearly rate from ${fund.period} months` : "how far it strays a year"),
        fund.overlap === null ? null : metric("Overlap with benchmark", percent(fund.overlap, 0), "of its 10 largest holdings in common with the benchmark, today"),
        Number.isFinite(fund.informationRatio) ? metric("Information ratio", fixed(fund.informationRatio), "average monthly gap, as a yearly rate, per 1% of tracking error") : null,
        Number.isFinite(fund.beta) ? metric("Beta", fixed(fund.beta), `moves ${fixed(fund.beta)}% for each 1% move in ${fund.benchmark}`) : null,
        metric("Up and down capture",
          `${Number.isFinite(fund.upCapture) ? signedPercent(fund.upCapture, 0) : "N/A"} / ${Number.isFinite(fund.downCapture) ? signedPercent(fund.downCapture, 0) : "N/A"}`,
          `share of ${fund.benchmark}'s rising and falling months it took${fund.period && !(Number.isFinite(fund.upCapture) && Number.isFinite(fund.downCapture)) ? `; N/A: no ${Number.isFinite(fund.upCapture) ? "falling" : "rising"} months in the period` : ""}`),
        fund.trust ? metric("Discount to NAV", `${percent(Math.abs(fund.trust.discount), 1)} ${fund.trust.discount < 0 ? "below" : "above"}`, "share price against the value of its holdings, AIC, 4 Dec 2026") : null,
        fund.trust ? metric("Gearing", percent(fund.trust.gearing, 0), "borrowed money as a share of shareholders' funds, AIC") : null,
        hurdle === null ? null : metric("Fee hurdle", `${percent(hurdle, 2)} ${span}`,
          `what it must beat ${fund.benchmark} by just to match a ${percent(BENCHMARK_TRACKER_FEES[fund.benchmark][0], 2)} tracker`),
      ].filter(Boolean)),
    ]);
  };
  return makeElement("div", { className: "rating-cards" }, funds.map((fund) => {
    const views = forReport ? [fund] : [fund, ...(fund.periods || [])];
    const label = (view) => (view.period ? periodName(view.period) : `All time, ${Math.round(view.years)} years`);
    const keyOf = (view) => String(view.period || "all");
    const chosen = views.some((view) => keyOf(view) === ratingPeriod) ? ratingPeriod : "all";
    const bodies = views.map((view) => { const node = body(view); node.dataset.period = keyOf(view); node.hidden = keyOf(view) !== chosen; return node; });
    const tabs = views.length > 1 ? makeElement("div", { className: "range-tabs rc-period", role: "group", "aria-label": `Period for ${fund.name}` }, views.map((view) => {
      const button = makeElement("button", { type: "button", text: label(view), "aria-pressed": String(keyOf(view) === chosen) });
      button.dataset.period = keyOf(view);
      button.addEventListener("click", () => setRatingPeriod(keyOf(view)));
      return button;
    })) : null;
    return makeElement("article", { className: "rating-card" }, [
      makeElement("div", { className: "rc-head" }, [
        makeElement("div", {}, [makeElement("h4", { text: fund.name }), makeElement("span", { className: "rc-kind",
          text: `${analysis.watch?.get(fund.name)?.tracker ? "Index fund" : "Active fund"}, compared with ${fund.benchmark}${benchmarkNote(fund.name, fund.benchmark)}` }),
        analysis.excluded.has(fund.name) ? makeElement("span", { className: "rc-kind rc-note", text: "Rated here only. Tick it in Settings to add it to the other sections too." }) : null].filter(Boolean)),
        tabs,
      ].filter(Boolean)),
      ...bodies,
      forReport && fund.periods?.length ? periodTable(fund) : null,
    ].filter(Boolean));
  }));
}

// A copy of a finding for the report: its header, headline and main figure, without controls.
// A finding, copied for the printed page: question, answer, chart and its table, without any buttons.
function staticCopy(node) {
  const copy = node.cloneNode(true);
  copy.querySelectorAll(".term").forEach((term) => term.replaceWith(document.createTextNode(term.textContent)));   // keep the words, drop the buttons
  copy.querySelectorAll("th .sort").forEach((button) => button.replaceWith(document.createTextNode(button.textContent)));
  copy.querySelectorAll("select, .pair-picker, button, .mix-buttons, .series-toggles").forEach((element) => element.remove());
  copy.querySelectorAll("[id]").forEach((element) => element.removeAttribute("id"));
  copy.querySelectorAll("[hidden]").forEach((element) => element.removeAttribute("hidden"));
  if (copy.matches?.("details")) copy.open = true;
  copy.querySelectorAll("details").forEach((details) => { details.open = true; });
  return copy;
}

// The key terms each report section relies on, shown beside it in plain and technical form.
const SECTION_TERMS = {
  "finding-recommendations": ["Benchmark", "Excess return", "t statistic", "Information ratio", "Beta", "Up and down capture", "Fee hurdle"],
  "finding-monte-carlo": ["Monte Carlo simulation", "Median", "5th and 95th percentile"],
  "finding-risk": ["Volatility", "Maximum drawdown", "Correlation"],
  "finding-skill": ["Benchmark", "Excess return", "Tracking error"],
  "finding-peers": ["Information ratio", "Discount to NAV", "Gearing", "Fee hurdle"],
  "finding-fees": ["Ongoing charge"],
  "finding-overlap": ["Overlap"],
  "finding-exposure": ["Concentration"],
  "finding-co-movement": ["Overlap", "Correlation"],
};
function sectionTerms(ids) {
  const entries = ids.map(glossaryTerm).filter(Boolean);
  if (!entries.length) return null;
  return makeElement("aside", { className: "report-terms", "aria-label": "Key terms in this section" }, [
    makeElement("h3", { text: entries.length === 1 ? "Key term" : "Key terms" }),
    makeElement("dl", {}, entries.flatMap(glossaryEntry))]);
}

const SOURCE_LINE = "Source: Yahoo Finance; Fund Overlap calculations.";

function findingForReport(section, counter) {
  const id = section.id.replace(/^finding-/, "");
  const parts = [];
  const headline = section.querySelector(".headline");
  if (headline) parts.push(makeElement("p", { className: "report-lead", text: headline.textContent }));
  if (WHY_IT_MATTERS[section.id]) parts.push(makeElement("p", { className: "report-why" }, [makeElement("strong", { text: "Why it matters. " }), WHY_IT_MATTERS[section.id]]));
  const terms = sectionTerms(SECTION_TERMS[section.id] || []);
  if (terms) parts.push(terms);
  const figure = section.querySelector(".figure");
  if (figure) {
    const copy = staticCopy(figure);
    copy.querySelectorAll(".read-hint").forEach((element) => element.remove());
    if (id === "monte-carlo") {
      copy.querySelector(".projection-key")?.before(makeElement("h3", { text: `Projected value of ${projectionFund} over 10 years` }));
      copy.prepend(makeElement("p", { className: "report-note", text: `The chart shows ${projectionFund} on its own; the bars below show every fund, each on its own.` }));
    }
    const headings = [...copy.querySelectorAll("h3")];
    if (!headings.length) copy.prepend(makeElement("h3", { text: section.querySelector("h2")?.textContent || "" }));
    copy.querySelectorAll("h3").forEach((caption) => { counter.figure += 1; caption.className = "report-caption"; caption.textContent = `Figure ${counter.figure}. ${caption.textContent}`; });
    copy.append(makeElement("p", { className: "report-source", text: SOURCE_LINE }));
    parts.push(copy);
  }
  const table = section.querySelector(".finding-table");
  if (table) {
    const copy = staticCopy(table);
    const intro = copy.querySelector(".table-intro");
    counter.table += 1;
    const title = copy.querySelector(".numbers-title");
    if (title) { title.className = "report-caption"; title.textContent = `Table ${counter.table}. ${intro ? intro.textContent.split(". ")[0].replace(/\.$/, "") : section.querySelector("h2")?.textContent || "Figures"}`; }
    intro?.remove();
    copy.append(makeElement("p", { className: "report-source", text: SOURCE_LINE }));
    parts.push(copy);
  }
  return parts;
}

// Up to 3 searched companies or funds, side by side with one of your funds, plus how much of each your funds already hold.
const REPORT_SEARCH_LIMIT = 3;
function heldThroughFunds(key, funds) {
  const own = analysis.holdings[key] || [];
  if (own.length === 1 && own[0].weight > 0.99) {   // a single company: find it inside each fund
    const isin = own[0].isin, name = String(own[0].name || "").toLowerCase().replace(/[^a-z ]/g, "").split(" ").slice(0, 2).join(" ");
    const per = funds.map((fund) => [fund, (analysis.holdings[fund] || []).filter((holding) => holding.isin === isin || (name && String(holding.name || "").toLowerCase().replace(/[^a-z ]/g, "").startsWith(name)))
      .reduce((sum, holding) => sum + holding.weight, 0)]).filter(([, weight]) => weight > 0);
    const average = per.reduce((sum, [, weight]) => sum + weight, 0) / (funds.length || 1);
    return per.length ? `${percent(average, 1)} of your money if it is split equally across your funds, through ${per.map(([fund, weight]) => `${fund} (${percent(weight, 1)})`).join(", ")}` : "None of your funds lists it among its 10 largest holdings";
  }
  if (own.length) {   // a fund: its largest overlap with one of yours
    const best = funds.map((fund) => [fund, analysis.holdings[fund] ? calculateOverlap(own, analysis.holdings[fund]) : 0]).sort((fundA, fundB) => fundB[1] - fundA[1])[0];
    return best && best[1] > 0 ? `Overlaps most with ${best[0]}: ${percent(best[1], 0)} of holdings shared` : "Shares none of its largest holdings with your funds";
  }
  return "No holdings listed, so overlap cannot be checked";
}

function searchComparison(funds) {
  const searched = [...analysis.watch.values()].filter((entry) => analysis.prices[entry.key]);
  if (!searched.length) return null;
  const shown = searched.slice(-REPORT_SEARCH_LIMIT);
  const reference = funds.includes("VWRP") ? "VWRP" : funds[0];
  const columns = [...shown.map((entry) => ({ key: entry.key, name: entry.key })), ...(reference ? [{ key: reference, name: `${reference} (in your list)` }] : [])];
  const risk = Object.fromEntries(columns.map((column) => [column.key, riskFigures(column.key, 36)]));
  const rows = [
    ["3 month return", (symbol) => signedPercent(horizonReturn(symbol, 3))],
    ["6 month return", (symbol) => signedPercent(horizonReturn(symbol, 6))],
    ["1 year return", (symbol) => signedPercent(horizonReturn(symbol, 12))],
    ["3 year return", (symbol) => signedPercent(horizonReturn(symbol, 36))],
    ["5 year return", (symbol) => signedPercent(horizonReturn(symbol, 60))],
    ["Volatility, 3 yr", (symbol) => signedPercent(risk[symbol].volatility)],
    ["Worst fall, 3 yr", (symbol) => signedPercent(risk[symbol].drawdown)],
    ["Return to volatility, 3 yr", (symbol) => ratio(risk[symbol].returnPerRisk)],
  ];
  const table = makeElement("table", { className: "data-table report-table search-compare" }, [
    makeElement("tr", {}, [makeElement("th", { text: "" }), ...columns.map((column) => makeElement("th", { text: column.name }))]),
    ...rows.map(([label, get]) => makeElement("tr", {}, [makeElement("td", { text: label }), ...columns.map((column) => makeElement("td", { text: get(column.key) }))])),
  ]);
  return {
    count: searched.length,
    children: [
      makeElement("p", { className: "report-lead", text: `${shown.map((entry) => entry.key).join(", ")} against ${reference}, in pounds with dividends reinvested.`
        + (searched.length > REPORT_SEARCH_LIMIT ? ` Showing the ${REPORT_SEARCH_LIMIT} most recent of ${searched.length} searches.` : "") }),
      makeElement("div", { className: "table-wrap" }, table),
      makeElement("h3", { text: "Already held through your list?" }),
      infoRows(shown.map((entry) => [entry.key, heldThroughFunds(entry.key, funds)]), "report-rows"),
    ],
  };
}

function buildReport() {
  const settings = readSettings();
  const now = new Date();
  const ratings = allRatings(settings);
  const all = [...document.querySelectorAll("#results .finding")];
  const findings = all.filter((finding) => finding.id !== "finding-recommendations" && !finding.querySelector(".figure > .empty"));
  const page = makeElement("article", { className: "report-page" });
  const sections = [];
  const section = (title, children, className = "") => {
    const number = String(sections.length + 1).padStart(2, "0");
    const element = makeElement("section", { className: `report-section ${className}`, id: `report-${number}` }, [
      makeElement("header", { className: "report-section-head" }, [makeElement("span", { className: "report-number", text: number }), makeElement("h2", { text: title })]),
      ...children]);
    sections.push({ number, title, element });
    return element;
  };
  const funds = includedFunds().filter((fund) => !isCompany(fund));
  const searched = [...analysis.watch.values()].map((entry) => entry.key);

  // Cover
  const cover = makeElement("header", { className: "report-cover" }, [
    makeElement("div", { className: "report-masthead" }, [
      makeElement("span", { className: "report-brand" }, [makeElement("span", { className: "logo-word" }, ["Fund ", makeElement("span", { className: "logo-dim", text: "Overlap" })])]),
      makeElement("span", { text: now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) }),
    ]),
    makeElement("h1", { text: "How diversified are these funds, and are the active ones worth holding?" }),
    makeElement("p", { className: "report-standfirst", text: "This report checks two things: whether your funds really spread your money, and whether the active funds have earned their place next to a low cost tracker of the same market. Each section gives the answer in plain words first, then the figures and the technical terms behind it." }),
    makeElement("dl", { className: "report-meta" }, [
      makeElement("dt", { text: "Data" }), makeElement("dd", { text: document.getElementById("data-status").textContent }),
      makeElement("dt", { text: "Funds" }), makeElement("dd", { text: funds.join(", ") || "None" }),
      makeElement("dt", { text: "Searched" }), makeElement("dd", { text: searched.join(", ") || "Nothing yet" }),
    ]),
    makeElement("aside", { className: "report-advice" }, [
      makeElement("strong", { text: "Not financial advice. " }),
      "This report is for education only. It is not a recommendation to buy, hold or sell any investment, it does not know your circumstances, and the author is not authorised by the Financial Conduct Authority and accepts no liability for any loss. Past performance is not a reliable guide to future returns."]),
    searched.length ? null : makeElement("aside", { className: "report-nothing-searched" }, [
      makeElement("p", {}, [makeElement("strong", { text: "Nothing searched yet. " }),
        `This report covers your ${funds.length} only (${describeMix(funds)}). Search up to ${REPORT_SEARCH_LIMIT} funds, stocks or ETFs, then build the report again to compare them with your funds here.`]),
      searchButtons()]),
    makeElement("section", { className: "report-keypoints" }, [
      makeElement("h2", { text: "Key points" }),
      makeElement("ul", {}, ["overlap", "recommendations", "co-movement", "monte-carlo", "risk"]
        .map((id) => document.getElementById(`finding-${id}`)?.querySelector(".headline")?.textContent)
        .filter(Boolean).map((text) => makeElement("li", { text }))),
    ]),
  ]);


  // Ratings
  const fundRatings = ratings.filter((rating) => rating.kind === "Active fund");
  if (fundRatings.length) {
    section("Active fund ratings", [
      makeElement("p", { className: "report-lead", text: fundRatingSentence(fundRatings) }),
      makeElement("p", { className: "report-why" }, [makeElement("strong", { text: "Why it matters. " }), WHY_IT_MATTERS["finding-recommendations"]]),
      sectionTerms(SECTION_TERMS["finding-recommendations"]),
      staticCopy(fundVerdictCards(fundRatings, { forReport: true }))].filter(Boolean));
  }

  // Searched companies and funds against your own
  const comparison = searchComparison(funds);
  if (comparison) section(comparison.count === 1 ? "Your search compared with your funds" : "Your searches compared with your funds", comparison.children);

  // One section per question
  const counter = { figure: 0, table: 0 };
  for (const finding of findings) section(finding.querySelector("h2")?.textContent || questionInfo(finding.id.replace(/^finding-/, ""))[1], findingForReport(finding, counter), "report-finding");

  // Rules, data and limits
  section("Data and assumptions", [infoRows([
    ["Data", analysis.live?.saved
      ? `Prices, holdings and sectors are real Yahoo Finance data, saved on ${analysis.live.fetchedAt} when this copy was published.`
      : "Prices, holdings and sectors are fetched live from Yahoo Finance."],
    ["Fees", "Each fund's ongoing charge from its latest documents (2026, and November 2025 for VFEM): VWRP 0.14%, CNX1 0.30%, VUSA 0.07%, VFEM 0.17%, gilt fund 0.05%, and for the active funds you can add, Fundsmith 0.94% and Scottish Mortgage 0.33%."],
    ["Benchmarks", "The index each active fund names: MSCI World for Fundsmith (priced through the iShares Core MSCI World tracker) and FTSE All World for Scottish Mortgage (which VWRP tracks)."],
    ["Returns", "In pounds, with every dividend reinvested (total return)."],
    ["Holdings", "Each fund's 10 largest holdings, from Yahoo or the manager's own website."],
    ["Prices", "Month end closes, plus the latest price for the month so far, so the figures run up to today. Untick \"Include this month so far\" in Settings to use finished months only."],
    ["Projections", `${settings.sims.toLocaleString("en-GB")} possible 10 year futures for each fund on its own (random seed ${settings.seed}, so results can be repeated).`],
    ["Expected returns", "Midpoints of Vanguard's 10 year outlook for UK investors (data as at 30 June 2026): 5.5% a year for share funds, 5.2% for UK government bonds. Values typed in Settings replace them."],
    ["t statistic", `The average monthly lead over the benchmark, divided by how much it varied, times the square root of the number of months. 2 or more means the lead is unlikely to be luck. The chart of rolling ${settings.window} month periods shows how steady it was.`],
    ["Fee comparison", `Every fund earns ${percent(settings.gross, 1)} a year before fees for ${settings.years} years, so the only difference is the fee.`],
  ], "report-rows")]);
  section("Key terms", [makeElement("dl", { className: "report-glossary" }, GLOSSARY.flatMap(glossaryEntry))]);
  section("Limitations", [infoRows([
    ...LIMITS,
    ["Simulation", "Real past months are replayed in a random order, so crashes such as March 2020 are included. A crash worse than any in the last 10 years cannot appear, and a slump lasting years is less likely than in reality."],
    ["Not advice", "A personal educational project, not financial advice, investment research or a recommendation. The author is not authorised or regulated by the Financial Conduct Authority."],
    ["Past performance", "Not a reliable guide to future returns. Investments can fall as well as rise and you may get back less than you put in. Figures are provided as they are, without warranty."],
  ], "report-rows")]);

  // Contents, linking to each section
  const contents = makeElement("nav", { className: "report-contents", "aria-label": "Contents" }, [
    makeElement("h2", { text: "Contents" }),
    makeElement("ol", {}, sections.map((section) => {
      const link = makeElement("a", { href: `#report-${section.number}` }, [makeElement("span", { text: section.number }), section.title]);
      link.addEventListener("click", (event) => { event.preventDefault(); page.querySelector(`#report-${section.number}`).scrollIntoView({ behavior: "smooth", block: "start" }); });
      return makeElement("li", {}, link);
    })),
  ]);

  page.append(cover, contents, ...sections.map((section) => section.element),
    makeElement("footer", { className: "report-footer" }, [
      makeElement("span", { text: "Fund Overlap, an educational project. Not financial advice." }),
      makeElement("span", { text: "Figures from Yahoo Finance" })]));
  return page;
}

function openReport() {
  const overlay = document.getElementById("report");
  // Printing works everywhere except inside the sandboxed preview frame of the online copy.
  document.getElementById("print-report").hidden = Boolean(window.previewHost);
  overlay.querySelector(".report-body").replaceChildren(buildReport());
  overlay.hidden = false;
  overlay.scrollTop = 0;
  document.body.classList.add("report-open");
  document.getElementById("close-report").focus();
}

function closeReport() {
  document.getElementById("report").hidden = true;
  document.body.classList.remove("report-open");
}

document.querySelectorAll("[data-open-report]").forEach((button) => button.addEventListener("click", openReport));
document.getElementById("close-report").addEventListener("click", closeReport);
document.getElementById("print-report").addEventListener("click", () => window.print());
document.addEventListener("keydown", (event) => { if (event.key === "Escape" && !document.getElementById("report").hidden) closeReport(); });
