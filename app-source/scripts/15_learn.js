/* Learn: lessons for beginners, worked examples to try, and a meaning for each term when you tap it. */

const LESSON_KEY = "fund-overlap-lesson";
let lessonIndex = (() => { try { return Number(localStorage.getItem(LESSON_KEY)) || 0; } catch { return 0; } })();
// Chapters count as done only when the reader says so (the old key held ticks added just by opening a chapter).
const LESSONS_DONE_KEY = "fund-overlap-lessons-completed";
const lessonsDone = new Set((() => { try { return JSON.parse(localStorage.getItem(LESSONS_DONE_KEY)) || []; } catch { return []; } })().filter(Number.isInteger));

function saveLessonsDone() {
  try { localStorage.setItem(LESSONS_DONE_KEY, JSON.stringify([...lessonsDone])); } catch { /* remembering is only a convenience */ }
  updateLessonBadges();
}

function tickIcon() {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  svg.setAttribute("viewBox", "0 0 16 16"); svg.setAttribute("width", "14"); svg.setAttribute("height", "14");
  const path = document.createElementNS(svgNamespace, "path");
  path.setAttribute("d", "M3 8.5l3.2 3L13 4.5"); path.setAttribute("fill", "none"); path.setAttribute("stroke", "currentColor");
  path.setAttribute("stroke-width", "2"); path.setAttribute("stroke-linecap", "round"); path.setAttribute("stroke-linejoin", "round");
  svg.append(path);
  return svg;
}

// The sidebar badge counts the lessons not yet opened and disappears once all are done.
function updateLessonBadges() {
  const left = LESSONS.length - [...lessonsDone].filter((lessonIndex) => lessonIndex >= 0 && lessonIndex < LESSONS.length).length;
  document.querySelectorAll(".side-badge").forEach((badge) => {
    badge.textContent = String(left);
    badge.hidden = left <= 0;
    badge.setAttribute("aria-label", `${left} lesson${left === 1 ? "" : "s"} left`);
  });
}

const wholePercent = (value) => percent(value, 0);
function fundsWithPrices() { return fundNames().filter((fund) => analysis.prices[fund] && !isCompany(fund)); }

// Each chapter: a short intro, key terms, a worked example with easy numbers, your own data, one quick check, and the point in one line.
const LESSONS = [
  {
    title: "What a fund is",
    technical: {"name": "Money in one holding", "equations": ["Money in a holding = amount you invest × the holding's weight"], "steps": ["Find the holding's weight in the fund, such as 5%.", "Turn the percentage into a decimal: 5% is 0.05.", "Multiply it by the amount you invest."], "example": "£1,000 × 0.05 = £50 in that company. All the weights in a fund add up to 100%."},
    intro: "A fund pools many people's money and buys lots of shares at once. One fund can give you a small slice of thousands of companies.",
    terms: [["Fund", "A shared pot of money invested in many shares at once."], ["ETF", "A fund you buy and sell on the stock exchange, like a share."], ["Holding", "One company a fund owns, and the share of the fund it takes up."]],
    example: ["You put £100 into a fund.", "Apple makes up 5% of the fund.", "So £5 of your money is in Apple."],
    live: () => {
      const held = analysis.holdings.VWRP;
      if (!held?.length) return null;
      const top = held.reduce((sum, holding) => sum + holding.weight, 0);
      return `VWRP's 10 largest holdings make up ${wholePercent(top)} of the fund. The other ${wholePercent(1 - top)} is spread across thousands of smaller companies.`;
    },
    check: { q: "A fund holds Microsoft at 4%. You invest £1,000. How much is in Microsoft?", options: ["£4", "£40", "£400"], answer: 1, why: "4% of £1,000 is £40." },
    inShort: "A fund spreads your money across many companies, in proportion to their weights.",
    link: ["#markets", "Look inside a fund"],
  },
  {
    title: "Trackers and active funds",
    technical: {"name": "What you keep after charges", "equations": ["Return you keep = the fund's return − its ongoing charge"], "steps": ["Take the fund's return for the year.", "Take away its ongoing charge (OCF), which comes out every year.", "Do the same for a tracker and compare what is left."], "example": "Active fund: 8% − 0.9% = 7.1%. Tracker: 7.5% − 0.2% = 7.3%. The tracker wins, even though the active fund made more before charges."},
    intro: "A tracker copies a list of companies called an index. An active fund has a manager who picks shares to try to beat that index.",
    terms: [["Index", "A fixed list of companies used to measure a market, such as the 500 largest in the US."], ["Tracker", "A fund that copies an index. Cheap, because nobody picks shares."], ["Active fund", "A fund where a manager picks the shares. It costs more."]],
    example: ["A tracker costs 0.2% a year.", "An active fund costs 0.9% a year.", "The active fund must beat the market by 0.7% a year just to match the tracker."],
    live: () => {
      const funds = fundsWithPrices();
      const trackers = funds.filter((fund) => !analysis.fundSettings[fund]?.benchmark);
      const active = funds.filter((fund) => analysis.fundSettings[fund]?.benchmark);
      if (!funds.length) return null;
      return `Trackers in your list: ${trackers.join(", ") || "none"}. Active funds: ${active.join(" and ") || "none"}.`;
    },
    check: { q: "An active fund costs 1% a year and a tracker 0.2%. How much extra must the active fund earn each year to break even?", options: ["0.2%", "0.8%", "1.2%"], answer: 1, why: "1% minus 0.2% is 0.8% a year." },
    inShort: "Trackers match the market cheaply. Active funds cost more and have to earn it.",
    link: ["#finding-recommendations", "See how the active funds did"],
  },
  {
    title: "Overlap",
    technical: {"name": "The overlap between two funds", "equations": ["Overlap = the smaller weight of each shared company, added together"], "steps": ["List the companies both funds own.", "For each one, take the smaller of its two weights.", "Add those smaller weights up."], "example": "Apple is 5% of fund A and 3% of fund B, so take 3%. Microsoft is 4% and 6%, so take 4%. Overlap = 3% + 4% = 7%."},
    intro: "Overlap measures how much two funds hold the same companies. High overlap means owning both adds less than it seems.",
    terms: [["Overlap", "The share of two funds' money held in the same companies."], ["Diversification", "Spreading money across things that do not all rise and fall together."]],
    example: ["Fund A holds Apple at 5% and Microsoft at 4%.", "Fund B holds Apple at 3% and Microsoft at 6%.", "Take the smaller weight of each: 3% + 4% = 7% overlap."],
    live: () => {
      const pairs = analysis.overlapPairs;
      if (!pairs?.length) return null;
      const top = pairs[0], low = pairs.at(-1);
      return `${top.a} and ${top.b} overlap by ${wholePercent(top.overlap)}, the most of any pair. ${low.a} and ${low.b} overlap by only ${wholePercent(low.overlap)}.`;
    },
    check: { q: "Fund A holds Nvidia at 6%. Fund B holds it at 2%. Nothing else is shared. What is their overlap?", options: ["2%", "4%", "8%"], answer: 0, why: "Overlap counts the smaller weight, so 2%." },
    inShort: "Two funds with high overlap give you much the same shares twice.",
    link: ["#finding-overlap", "See the overlap heatmap"],
  },
  {
    title: "Concentration",
    technical: {"name": "Top 10 concentration", "equations": ["Top 10 concentration = the 10 largest weights added together"], "steps": ["Sort the holdings from the largest weight to the smallest.", "Add up the first 10.", "For several funds, average each company's weight across the funds first."], "example": "If the 10 largest weights add up to 25%, a quarter of your money sits in just 10 companies."},
    intro: "An index gives the biggest companies the biggest weights. A few giants can end up with a large slice of your money.",
    terms: [["Concentration", "How much of your money sits in a small number of companies."], ["Market cap", "The total value of all of a company's shares."]],
    example: ["A fund's 10 largest holdings make up 25% of it.", "You invest £1,000.", "£250 of it goes to just those 10 companies."],
    live: () => {
      const concentration = analysis.kpi.concentration;
      if (!concentration) return null;
      return `Across your Portfolio, ${wholePercent(concentration.portfolioTop)} of your money sits in just 10 companies, against ${wholePercent(concentration.marketTop)} in ${concentration.marketFund} on its own.`;
    },
    check: { q: "A fund's top 10 holdings are 30% of it. You invest £2,000. How much goes to those 10?", options: ["£300", "£600", "£1,400"], answer: 1, why: "30% of £2,000 is £600." },
    inShort: "More funds do not help if they all lean on the same few giants.",
    link: ["#finding-exposure", "See where your money is"],
  },
  {
    title: "Volatility and the worst fall",
    technical: {"name": "Volatility and maximum drawdown", "equations": ["Yearly volatility = standard deviation of monthly returns × √12", "Maximum drawdown = (lowest value after a high − the high) ÷ the high"], "steps": ["Work out the fund's return for every month.", "Find their standard deviation: how far the returns usually sit from their average.", "Multiply by the square root of 12 (about 3.46) to turn a monthly figure into a yearly one.", "For the drawdown, find the biggest drop from any high point to the low that followed it."], "example": "A monthly standard deviation of 4% gives 4% × 3.46 ≈ 14% a year. A fall from £10,000 to £8,000 is (8,000 − 10,000) ÷ 10,000 = −20%."},
    intro: "Volatility is how much a fund's value swings. The worst fall is the biggest drop from a high point before it recovered.",
    terms: [["Volatility", "How much a fund's value moves up and down in a year. Higher means a bumpier ride."], ["Maximum drawdown", "The largest fall from a high point to a later low."]],
    example: ["A fund worth £10,000 falls to £8,000, then recovers.", "The fall is £2,000.", "£2,000 out of £10,000 is a worst fall of 20%."],
    live: () => {
      const rows = fundsWithPrices().map((fund) => ({ f: fund, ...riskFigures(fund, 36) })).filter((row) => Number.isFinite(row.volatility));
      if (rows.length < 2) return null;
      rows.sort((rowA, rowB) => rowA.volatility - rowB.volatility);
      const calm = rows[0], wild = rows.at(-1);
      return `Over 3 years, ${calm.f} was your calmest investment (volatility ${wholePercent(calm.volatility)}) and ${wild.f} the bumpiest (${wholePercent(wild.volatility)}), with a worst fall of ${wholePercent(Math.abs(wild.drawdown))}.`;
    },
    check: { q: "A fund falls from £5,000 to £4,000. What is the fall?", options: ["10%", "20%", "25%"], answer: 1, why: "£1,000 out of £5,000 is 20%." },
    inShort: "Higher volatility means bigger swings, both up and down.",
    link: ["#finding-risk", "See volatility and correlation"],
  },
  {
    title: "Correlation",
    technical: {"name": "Correlation between two funds", "equations": ["Correlation = how much the two funds move together ÷ (volatility of one × volatility of the other)"], "steps": ["Line up both funds' monthly returns side by side.", "Check month by month whether both were above their average, or both below it, at the same time. The more often they match, the more they move together (the covariance).", "Divide by the two volatilities multiplied together. This keeps the answer between −1 and 1."], "example": "0.96 means the two funds move almost in step. 0 means one tells you nothing about the other. Below 0, one tends to rise when the other falls."},
    intro: "Correlation shows how closely two investments move together, on a scale from minus 1 to 1.",
    terms: [["Correlation", "How closely two investments move together. Near 1, they rise and fall at the same time."]],
    example: ["At 1, two funds move up and down together every month.", "At 0, one tells you nothing about the other.", "Below 0, one tends to rise when the other falls."],
    live: () => {
      const funds = fundsWithPrices();
      const pairs = [];
      funds.forEach((fundA, i) => funds.slice(i + 1).forEach((fundB) => { const result = pairCorrelation(fundA, fundB); if (result) pairs.push({ a: fundA, b: fundB, v: result.value }); }));
      if (!pairs.length) return null;
      pairs.sort((x, y) => y.v - x.v);
      const high = pairs[0], low = pairs.at(-1);
      return `${high.a} and ${high.b} have a correlation of ${ratio(high.v)}, so they move almost in step. ${low.a} and ${low.b} are at ${ratio(low.v)}, so holding both spreads risk far better.`;
    },
    check: { q: "Which pair spreads your risk best?", options: ["Correlation 0.9", "Correlation 0.5", "Correlation 0.1"], answer: 2, why: "The lower the correlation, the less they fall together." },
    inShort: "Spreading money only helps if your holdings do not all move together.",
    link: ["#finding-co-movement", "See overlap against correlation"],
  },
  {
    title: "Beating the benchmark",
    technical: {"name": "The t statistic", "equations": ["t statistic = average yearly lead ÷ how much the lead swings × √(number of years)"], "steps": ["Work out how far ahead of the benchmark the fund was each year, and average it. This is the excess return.", "Measure how much that lead jumps around from year to year. This is the tracking error.", "Divide the first by the second, then multiply by the square root of the number of years."], "example": "A 3% lead that swings by 6%, over 9 years: 3 ÷ 6 × 3 = 1.5. That is below 2, so the lead could still be luck."},
    intro: "A benchmark is the index an active fund is judged against. Beating it once can be luck. Beating it steadily, year after year, is much harder to put down to luck.",
    terms: [["Benchmark", "The index a fund is compared with."], ["Excess return", "How much more, or less, a fund made than its benchmark each year."], ["t statistic", "Checks whether a lead is steady enough to trust. 2 or more counts as reliable."]],
    example: ["A fund beats its benchmark by 3% a year on average.", "Its lead swings by about 6% from year to year.", "Over 9 years: 3 ÷ 6 × √9 = 1.5. That is below 2, so it could still be luck."],
    live: () => {
      const funds = (analysis.kpi.ratings || []).filter((rating) => rating.kind === "Active fund");
      if (!funds.length) return null;
      return funds.map((fund) => `${fund.name}: ${fund.excess >= 0 ? "ahead of" : "behind"} ${fund.benchmark} by ${percent(Math.abs(fund.excess), 1)} a year, t statistic ${fixed(fund.tStat)}.`).join(" ");
    },
    check: { q: "Which t statistic means a fund's lead is unlikely to be luck?", options: ["0.8", "1.5", "2.4"], answer: 2, why: "Only 2 or more counts as reliable." },
    inShort: "A fund needs a steady lead, not just a big one, before you can rule out luck.",
    link: ["#finding-recommendations", "See the active fund ratings"],
  },
  {
    title: "Monte Carlo simulation",
    technical: {"name": "One simulated month", "equations": ["Next month's value = this month's value × (1 + a random monthly return)"], "steps": ["Pick one of the fund's real past months at random, with every month shifted so their average matches the fund's expected return.", "Grow the money by that return, then repeat for all 120 months to get one possible future.", "Do this 10,000 times, sort the end values from lowest to highest, and read off the 5th, 50th and 95th percentiles."], "example": "£10,000 with a +2% month becomes £10,200. A −3% month after that takes it to £9,894."},
    intro: "A Monte Carlo simulation plays out thousands of possible futures to show a range of outcomes, not one prediction.",
    terms: [["Median", "The middle result: half end higher, half lower."], ["5th percentile", "The bad case: only 1 in 20 results end lower."], ["95th percentile", "The good case: only 1 in 20 results end higher."]],
    example: ["Line up 100 simulated results from lowest to highest.", "The 50th is the median.", "The 5th is the bad case: only 5 of the 100 did worse."],
    live: () => {
      const monteCarlo = analysis.kpi.mc;
      if (!monteCarlo?.best) return null;
      return `${pounds(currentAmount())} in ${monteCarlo.best.fund} has the strongest bad case, ${pounds(monteCarlo.best.p5)}. ${monteCarlo.lowest.fund} has the weakest, ${pounds(monteCarlo.lowest.p5)}, and the widest range.`;
    },
    check: { q: "In 1,000 simulated paths, how many end below the 5th percentile?", options: ["5", "50", "500"], answer: 1, why: "5% of 1,000 is 50." },
    inShort: "Plan around the range, especially the bad case, not a single number.",
    link: ["#finding-monte-carlo", "Try the Monte Carlo simulation"],
  },
];
const checkAnswers = new Map();   // chapter -> the option picked, so the answer stays shown

// The technical version in words: what the formula is called, the formula itself, how to work it out, and an example.
function technicalBox(tech) {
  return makeElement("section", { className: "technical", "aria-label": "The technical version" }, [
    makeElement("h3", { text: "The technical version" }),
    makeElement("p", { className: "tech-name", text: tech.name }),
    makeElement("div", { className: "equation-block" }, tech.equations.map((line) => makeElement("p", { className: "equation", text: line }))),
    makeElement("p", { className: "tech-label", text: "How to work it out" }),
    makeElement("ol", { className: "tech-steps" }, tech.steps.map((step) => makeElement("li", { text: step }))),
    makeElement("p", { className: "tech-example" }, [makeElement("strong", { text: "Example: " }), tech.example]),
  ]);
}


/* ---------- Try it: one slider per chapter that reworks the worked example as you drag ---------- */
const percentText = (value, decimals = 1) => `${(value * 100).toFixed(decimals)}%`;

// A repeatable pseudo random series, so the correlation chart does not jump about between visits.
function seeded(seed) { let x = seed; return () => { x = (x * 16807) % 2147483647; return (x - 1) / 2147483646; }; }
function normals(count, seed) {
  const nextRandom = seeded(seed); const numbers = [];
  while (numbers.length < count) { const uniformA = nextRandom() || 1e-9, uniformB = nextRandom(); numbers.push(Math.sqrt(-2 * Math.log(uniformA)) * Math.cos(2 * Math.PI * uniformB)); }
  return numbers;
}
const CORR_A = normals(36, 11), CORR_NOISE = normals(36, 29);
const MC_OUTCOMES = normals(100, 7).map((normal) => 10000 * Math.exp(0.045 * 10 + 0.12 * Math.sqrt(10) * normal)).sort((outcomeA, outcomeB) => outcomeA - outcomeB);

function sparkPath(values, width, height, range = values) {
  const low = Math.min(...range), high = Math.max(...range), span = high - low || 1;
  return values.map((value, i) => `${i ? "L" : "M"}${(i / (values.length - 1) * width).toFixed(1)},${(height - (value - low) / span * height).toFixed(1)}`).join("");
}
const svgElement = (tag, attrs) => { const element = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const [attribute, attributeValue] of Object.entries(attrs)) element.setAttribute(attribute, attributeValue); return element; };

// Each chapter: the number you move, and what it does to the worked example.
const TRY_IT = [
  { label: "You invest", min: 100, max: 10000, step: 100, value: 1000, show: pounds,
    result: (value) => [`${pounds(value * 0.05)} of it is in Apple, at 5% of the fund.`, `The other ${pounds(value * 0.95)} is spread across the rest of the fund.`],
    bar: (value) => 0.05 },
  { label: "Active fund's yearly fee", min: 0.2, max: 2, step: 0.05, value: 0.9, show: (value) => `${value.toFixed(2)}%`,
    result: (value) => {
      const gap = value - 0.2, tracker = 10000 * Math.pow(1.07 - 0.002, 30), active = 10000 * Math.pow(1.07 - value / 100, 30);
      return [`It must beat the market by ${gap.toFixed(2)}% a year just to match a 0.20% tracker.`,
        `Over 30 years at 7% before fees, £10,000 grows to ${pounds(tracker)} in the tracker and ${pounds(active)} in the active fund, a gap of ${pounds(tracker - active)}.`];
    },
    bar: (value) => (value - 0.2) / 1.8 },
  { label: "Fund B's weight in Apple", min: 0, max: 10, step: 0.5, value: 3, show: (value) => `${value.toFixed(1)}%`,
    result: (value) => [`Apple overlap is the smaller weight: ${Math.min(5, value).toFixed(1)}%. Microsoft adds 4.0%.`,
      `Total overlap: ${(Math.min(5, value) + 4).toFixed(1)}%. Past 5% it stops rising, because Fund A only holds 5%.`],
    bar: (value) => (Math.min(5, value) + 4) / 9 },
  { label: "Share in the 10 largest holdings", min: 10, max: 60, step: 1, value: 25, show: (value) => `${value}%`,
    result: (value) => [`Of £1,000, ${pounds(10 * value)} goes to just 10 companies.`,
      value >= 40 ? "That is a concentrated fund: a bad year for a few names shows up in your whole pot." : "The rest is spread across many smaller holdings."],
    bar: (value) => value / 100 },
  { label: "Value at the lowest point", min: 5000, max: 9900, step: 100, value: 8000, show: pounds,
    result: (value) => { const fall = 1 - value / 10000; return [`A fall from £10,000 to ${pounds(value)} is a worst fall of ${percentText(fall, 0)}.`,
      fall > 0 ? `To get back to £10,000 it then needs to rise ${percentText(1 / (1 - fall) - 1, 0)}, more than it fell.` : "No fall, so nothing to recover."]; },
    bar: (value) => 1 - value / 10000 },
  { label: "Correlation", min: -1, max: 1, step: 0.05, value: 0.8, show: (value) => value.toFixed(2),
    result: (value) => [value > 0.7 ? "The two funds move almost in step. Holding both spreads your risk very little."
      : value > 0.3 ? "They tend to move the same way, but not every month."
      : value > -0.3 ? "One tells you little about the other. Together they smooth out your returns."
      : "They tend to move in opposite directions. When one falls, the other often rises.", "The chart shows 36 months of two made up funds at this correlation."],
    chart: (value) => {
      const fundA = [100], fundB = [100];
      CORR_A.forEach((noiseA, i) => { const correlatedMove = value * noiseA + Math.sqrt(Math.max(0, 1 - value * value)) * CORR_NOISE[i]; fundA.push(fundA.at(-1) * (1 + 0.04 * noiseA)); fundB.push(fundB.at(-1) * (1 + 0.04 * correlatedMove)); });
      return [{ d: sparkPath(fundA, 560, 96, [...fundA, ...fundB]), cls: "a" }, { d: sparkPath(fundB, 560, 96, [...fundA, ...fundB]), cls: "b" }];
    } },
  { label: "Years of record", min: 1, max: 30, step: 1, value: 9, show: (value) => `${value} ${value === 1 ? "year" : "years"}`,
    given: (value) => [["Average lead over the benchmark", "3% a year"], ["How much the lead swings from year to year", "6%"], ["Years of record", String(value)]],
    barLabels: ["t statistic 0", "2: unlikely to be luck", "3"],
    result: (value) => { const tStatistic = 3 / 6 * Math.sqrt(value); return [`t statistic = lead ÷ swing × √years = 3 ÷ 6 × √${value} = ${tStatistic.toFixed(2)}`,
      tStatistic >= 2 ? "That is 2 or more, so the lead is unlikely to be luck." : `Below 2, so it could still be luck. With this lead and swing it needs 16 years to reach 2.`]; },
    bar: (value) => Math.min(1, (3 / 6 * Math.sqrt(value)) / 3), mark: 2 / 3 },
  { label: "Result number, lowest to highest", min: 1, max: 100, step: 1, value: 5, show: (value) => `${value} of 100`,
    result: (value) => [`Result ${value} is ${pounds(MC_OUTCOMES[value - 1])} after 10 years from £10,000. ${value - 1} of the 100 did worse.`,
      value === 50 ? "This is the median, the middle result." : value <= 10 ? "This is the bad case end of the range." : value >= 90 ? "This is the good case end of the range." : "Most results land in the middle of the range."],
    dots: (value) => value },
];

function tryItBox(index) {
  const config = TRY_IT[index];
  if (!config) return null;
  const id = `try-${index}`;
  const output = makeElement("output", { className: "try-value", for: id });
  const input = makeElement("input", { type: "range", id, min: config.min, max: config.max, step: config.step, value: config.value });
  const lines = makeElement("div", { className: "try-result", "aria-live": "polite" });
  const visual = makeElement("div", { className: "try-visual" });
  const given = makeElement("dl", { className: "try-given" });
  const update = () => {
    const value = Number(input.value);
    output.textContent = config.show(value);
    input.style.setProperty("--fill", `${(value - config.min) / (config.max - config.min) * 100}%`);
    lines.replaceChildren(...config.result(value).map((paragraph, i) => makeElement("p", { className: i ? "" : "try-main", text: paragraph })));
    if (config.given) given.replaceChildren(...config.given(value).flatMap(([label, value]) => [makeElement("dt", { text: label }), makeElement("dd", { text: value })]));
    if (config.bar) {
      const bar = visual.querySelector(".try-bar") || visual.appendChild(makeElement("div", { className: "try-bar", "aria-hidden": "true" }, [makeElement("i"), config.mark ? makeElement("b", { style: `left:${config.mark * 100}%` }) : null].filter(Boolean)));
      bar.firstChild.style.width = `${Math.max(0, Math.min(1, config.bar(value))) * 100}%`;
      if (config.barLabels && !visual.querySelector(".try-bar-labels")) visual.append(makeElement("div", { className: "try-bar-labels", "aria-hidden": "true" },
        config.barLabels.map((barLabel, i) => makeElement("span", { text: barLabel, style: i === 1 ? `left:${config.mark * 100}%` : "" }))));
    }
    if (config.chart) {
      let svg = visual.querySelector("svg");
      if (!svg) { svg = svgElement("svg", { viewBox: "0 0 560 100", class: "try-chart", "aria-hidden": "true", preserveAspectRatio: "none" }); visual.append(svg); }
      svg.replaceChildren(...config.chart(value).map((line) => svgElement("path", { d: line.d, class: line.cls })));
    }
    if (config.dots) {
      let row = visual.querySelector(".try-dots");
      if (!row) { row = makeElement("div", { className: "try-dots", "aria-hidden": "true" }, Array.from({ length: 100 }, () => makeElement("i"))); visual.append(row); }
      [...row.children].forEach((dot, i) => { dot.className = i === value - 1 ? "now" : i < value - 1 ? "below" : ""; });
    }
  };
  input.addEventListener("input", update);
  update();
  return makeElement("section", { className: "try-it", "aria-labelledby": `${id}-title` }, [
    makeElement("h3", { id: `${id}-title`, text: "Try it" }),
    makeElement("div", { className: "try-head" }, [makeElement("label", { for: id, text: config.label }), output]),
    input, config.given ? given : null, visual, lines,
  ].filter(Boolean));
}

function renderLearn() {
  if (!Number.isInteger(lessonIndex) || lessonIndex < 0 || lessonIndex >= LESSONS.length) lessonIndex = 0;
  try { localStorage.setItem(LESSON_KEY, String(lessonIndex)); } catch { /* remembering is only a convenience */ }
  // Opening a lesson marks it done once; after that the reader's own choice stands until they move to another lesson.
  saveLessonsDone();
  document.getElementById("lesson-list").replaceChildren(...LESSONS.map((lesson, i) => {
    const done = lessonsDone.has(i);
    const number = done && i !== lessonIndex
      ? makeElement("span", { className: "lesson-number", "aria-hidden": "true" }, tickIcon())
      : makeElement("span", { className: "lesson-number", "aria-hidden": "true", text: String(i + 1) });
    const item = makeElement("button", { type: "button", className: "lesson-item" + (done ? " done" : ""), "aria-current": String(i === lessonIndex),
      "aria-label": `Lesson ${i + 1}: ${lesson.title}${done ? ", completed" : ""}` }, [number, makeElement("span", { text: lesson.title })]);
    item.addEventListener("click", () => { lessonIndex = i; renderLearn(); });
    return item;
  }));
  const lesson = LESSONS[lessonIndex];
  let live = null;
  try { live = lesson.live(); } catch { live = null; }

  const picked = checkAnswers.get(lessonIndex);
  const check = makeElement("section", { className: "check", "aria-labelledby": "check-q" }, [
    makeElement("h3", { text: "Check yourself" }),
    makeElement("p", { id: "check-q", className: "check-q", text: lesson.check.q }),
    makeElement("div", { className: "check-options", role: "group", "aria-label": "Answers" }, lesson.check.options.map((option, i) => {
      const state = picked === undefined ? "" : i === lesson.check.answer ? " right" : i === picked ? " wrong" : "";
      const button = makeElement("button", { type: "button", className: `check-option${state}`, "aria-pressed": String(picked === i) }, [
        makeElement("span", { className: "check-letter", "aria-hidden": "true", text: "ABCDEF"[i] }),
        makeElement("span", { className: "check-text", text: option }),
        state ? makeElement("span", { className: "check-mark", text: state === " right" ? "Correct" : "Not quite" }) : null].filter(Boolean));
      button.addEventListener("click", () => { checkAnswers.set(lessonIndex, i); renderLearn(); });
      return button;
    })),
    picked !== undefined ? makeElement("p", { className: "check-why", role: "status", text: lesson.check.why }) : null,
  ].filter(Boolean));

  const isDone = lessonsDone.has(lessonIndex);
  // Done: a plain "Completed" label, plus a separate button that says exactly what clicking does.
  const doneRow = makeElement("div", { className: "done-row" }, [
    makeElement("span", { className: "done-status" + (isDone ? "" : " not-done") }, [isDone ? tickIcon() : null, makeElement("span", { text: isDone ? "Completed" : "Not completed yet" })].filter(Boolean))]);
  const finish = makeElement("div", { className: "chapter-finish" + (isDone ? " is-done" : "") }, [
    makeElement("p", { text: isDone ? "You marked this chapter as completed." : "Finished this chapter and the check? Mark it as completed to tick it off." }),
    Object.assign(makeElement("button", { type: "button", className: "finish-button" + (isDone ? " is-done" : "") },
      [isDone ? null : tickIcon(), makeElement("span", { text: isDone ? "Mark as not completed" : "Mark as completed" })].filter(Boolean)),
      { onclick: () => { if (isDone) lessonsDone.delete(lessonIndex); else lessonsDone.add(lessonIndex); renderLearn(); } }),
  ]);

  const step = (target, label, direction) => {
    const button = makeElement("button", { type: "button", className: `step-link ${direction}` }, [
      makeElement("span", { className: "caption", text: direction === "prev" ? "Previous chapter" : "Next chapter" }), makeElement("strong", { text: label })]);
    button.addEventListener("click", () => { lessonIndex = target; renderLearn(); document.getElementById("lesson").scrollIntoView({ behavior: motionOK ? "smooth" : "auto", block: "start" }); });
    return button;
  };
  document.getElementById("lesson").replaceChildren(...[
    makeElement("header", { className: "chapter-head" }, [
      makeElement("span", { className: "chapter-number", text: String(lessonIndex + 1) }),
      makeElement("div", { className: "chapter-head-text" }, [makeElement("span", { className: "caption", text: `Chapter ${lessonIndex + 1} of ${LESSONS.length}` }), makeElement("h2", { text: lesson.title }), doneRow]),
      makeElement("div", { className: "chapter-progress", role: "img", "aria-label": `${lessonsDone.size} of ${LESSONS.length} chapters completed` }, [
        makeElement("span", { className: "chapter-progress-label", text: `${lessonsDone.size} of ${LESSONS.length} completed` }),
        makeElement("span", { className: "chapter-progress-bar", "aria-hidden": "true" }, LESSONS.map((_, i) =>
          makeElement("i", { className: i === lessonIndex ? "now" : lessonsDone.has(i) ? "done" : "" }))),
      ]),
    ]),
    makeElement("p", { className: "chapter-intro", text: lesson.intro }),
    makeElement("div", { className: "chapter-grid" }, [
      makeElement("section", { className: "key-terms", "aria-label": "Key terms" }, [
        makeElement("h3", { text: "Key terms" }),
        makeElement("dl", {}, lesson.terms.flatMap(([term, meaning]) => [makeElement("dt", { text: term }), makeElement("dd", { text: meaning })])),
      ]),
      makeElement("section", { className: "worked", "aria-label": "Worked example" }, [
        makeElement("h3", { text: "Worked example" }),
        makeElement("ol", {}, lesson.example.map((line) => makeElement("li", { text: line }))),
      ]),
    ]),
    tryItBox(lessonIndex),
    lesson.technical ? technicalBox(lesson.technical) : null,
    live ? makeElement("div", { className: "lesson-live" }, [makeElement("strong", { text: "In your investments" }), makeElement("p", { text: live })]) : null,
    check,
    makeElement("p", { className: "in-short" }, [makeElement("strong", { text: "In short: " }), lesson.inShort]),
    finish,
    makeElement("a", { className: "btn btn-primary lesson-go", href: lesson.link[0], text: lesson.link[1] }),
    makeElement("div", { className: "question-steps lesson-steps" }, [
      lessonIndex > 0 ? step(lessonIndex - 1, LESSONS[lessonIndex - 1].title, "prev") : makeElement("span"),
      makeElement("span"),
      lessonIndex < LESSONS.length - 1 ? step(lessonIndex + 1, LESSONS[lessonIndex + 1].title, "next") : makeElement("span"),
    ]),
  ].filter(Boolean));
  annotateTerms(document.getElementById("lesson"));
  const box = document.getElementById("lesson");
  if (motionOK && box.dataset.shown !== String(lessonIndex)) {
    if (box.dataset.shown !== undefined) box.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], { duration: 220, easing: "cubic-bezier(.2,.7,.2,1)" });
    box.dataset.shown = String(lessonIndex);
  }
}

/* Terms: tap or point at an underlined word to see what it means */
const TERMS = [
  ["public market equivalent", "What a private fund's cash would have earned in an index at the same dates. Above 1 means the fund did better than the index."],
  ["direct alpha", "The yearly rate by which a private fund beat or trailed an index, after putting every payment in and out on the index's terms."],
  ["money-weighted return", "A fund's yearly return on the cash while it was invested, also called IRR. It depends on when money went in and came out."],
  ["alpha", "The return left over after allowing for the market and for factor leans: the part that might be the manager's skill."],
  ["factor", "A trait that has paid off over long periods and can be bought cheaply in a tracker, such as value, quality, momentum or smaller size."],
  ["closet tracker", "An active fund that charges an active fee but moves almost exactly like its index."],
  ["smoothing", "Private assets are valued by their managers a few times a year, so their published value moves more slowly and calmly than their true value."],
  ["over-commitment", "Promising more to private funds than you want invested, because they call the money slowly and pay it back while you wait."],
  ["business development companies", "US companies listed on the stock market that lend to mid-sized private companies: the main listed form of private credit."],
  ["high yield bonds", "Bonds from riskier companies, which pay more interest to make up for the risk."],
  ["maximum drawdown", "The largest fall from a high point to a later low."],
  ["worst fall", "The largest fall from a high point to a later low."],
  ["volatility", "How much a fund's value moves up and down, from its monthly changes scaled to a year. Higher means a bumpier ride."],
  ["correlation", "How closely two investments move together, from minus 1 to 1. Near 1 means they rise and fall at the same time."],
  ["overlap", "The share of two funds' money held in the same companies."],
  ["median", "The middle result: half of the outcomes are higher and half are lower."],
  ["5th percentile", "The value that only 1 in 20 simulated outcomes end below. Used here as the bad case."],
  ["95th percentile", "The value that only 1 in 20 simulated outcomes end above. Used here as the good case."],
  ["percentile", "A cut off point in a range of outcomes: the 5th percentile has 5% of outcomes below it."],
  ["benchmark", "The index a fund is compared with to judge how well it did."],
  ["excess return", "How much more, or less, a fund returned than its benchmark each year."],
  ["tracking error", "How much a fund's lead or lag on its benchmark changes from year to year."],
  ["information ratio", "Excess return divided by tracking error: how much extra return a manager earned for each 1% they strayed from the benchmark. Above 0.5 is uncommon."],
  ["beta", "How far a fund moves for each 1% move in its benchmark. 1.3 means it rises and falls about 30% more than the benchmark."],
  ["up capture", "The share of the benchmark's rising months a fund kept. Above 100% means it rose more."],
  ["down capture", "The share of the benchmark's falling months a fund took. Below 100% means it fell less."],
  ["fee hurdle", "The active fund's fee minus a tracker's fee: how much it must beat the benchmark by each year just to break even with the tracker."],
  ["discount", "How far an investment trust's share price sits below the value of what it owns. An 8% discount means paying 92p for £1 of assets."],
  ["gearing", "Money an investment trust has borrowed to invest. 10% gearing means it holds £110 of assets for every £100 of shareholders' money."],
  ["investment trust", "A fund that is itself a company listed on the stock exchange. Its share price can sit above or below the value of what it owns, and it can borrow to invest."],
  ["survivorship bias", "Looking only at funds that still exist. Funds that did badly are often closed or merged, so the survivors look better than the whole group did."],
  ["t statistic", "A check on whether a fund's lead on its benchmark is steady enough to rule out luck. 2 or more counts as reliable."],
  ["expected return", "The yearly return assumed for the future, taken from Vanguard's 10 year outlook for UK investors."],
  ["monte carlo", "A method that plays out thousands of possible futures to show a range of outcomes instead of one guess."],
  ["active fund", "A fund where a manager picks the shares, trying to beat the market. It usually costs more than a tracker."],
  ["tracker", "A fund that copies an index instead of picking shares."],
  ["etf", "Exchange traded fund: a fund you buy and sell on the stock exchange, like a share."],
  ["annualised", "Turned into a yearly figure, so periods of different lengths can be compared."],
  ["diversification", "Spreading money across investments that do not all rise and fall together."],
  ["diversified", "Spread across investments that do not all rise and fall together."],
  ["concentration", "How much of your money sits in a small number of companies."],
  ["dividends", "Cash a company pays to its shareholders. Here they count as reinvested."],
  ["government bonds", "Loans to a government that pay interest. Usually calmer than shares."],
  ["p/e", "Price to earnings: the share price divided by a year's profit per share. Higher means investors pay more for each pound of profit."],
  ["market cap", "The total value of all of a company's shares."],
];
const TERM_PATTERN = new RegExp(`\\b(${TERMS.map(([term]) => term.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("|")})\\b`, "i");
const termMeaning = (word) => TERMS.find(([term]) => term === word.toLowerCase())?.[1];
// One rule for the whole site: every piece of reading text and every figure label gets its terms explained.
// Headings, buttons, links, menus and the glossary's own term names are left plain.
const TERM_PLACES = "main p, main li, main dd, main td, .headline, .read-hint, .lede, .stat span, .tile-label, .tile-note, .found-sentence, "
  + ".compare-figures dt, .sc-panel dt, main span, .mix-weights, .growth-note, .table-intro, .controls p, .controls span";
const TERM_SCOPES = ".finding, .lesson, .market-detail, .card, article, section, .controls";
const TERM_SKIP = "button, a, summary, label, select, option, input, svg, h1, h2, h3, h4, th, .term, .term-pop, "
  + ".glossary dt, .glossary-table, .info-label, .key-terms dt, .window-side, .lesson-list, .topnav, .market-name, .rating, .report-page, .data-name, .search-results, .search-status, .rail-heading, .view-head, .page-head h1, .peer-name";

// Wraps the first mention of each term in a place, so the page isn't covered in underlines.
function annotateTerms(root = document) {
  for (const place of root.querySelectorAll(TERM_PLACES)) {
    // Remember the text, not just "done": text redrawn in place (live data, new figures) is checked again.
    // The same words can be written back with the highlights wiped, so the count of highlights is checked too.
    if (place.dataset.terms === place.textContent && Number(place.dataset.termCount || 0) === place.querySelectorAll(".term").length) continue;
    place.dataset.terms = place.textContent;
    // One underline per term per section: count what is already underlined there right now.
    if (place.closest(TERM_SKIP)) continue;
    const scope = place.closest(TERM_SCOPES) || document.body;
    // Only count highlights in this block itself, not in a card nested inside it: each card stands on its own.
    const used = new Set([...scope.querySelectorAll(".term")].filter((termElement) => (termElement.closest(TERM_SCOPES) || document.body) === scope
      && (place.contains(termElement) || termElement.compareDocumentPosition(place) & Node.DOCUMENT_POSITION_FOLLOWING)).map((termElement) => termElement.dataset.term));   // earlier on the page only
    const walker = document.createTreeWalker(place, NodeFilter.SHOW_TEXT, {
      acceptNode: (node) => (node.parentElement.closest(TERM_SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
    });
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (let node of nodes) {
      let match;
      while (node && (match = node.textContent.match(TERM_PATTERN))) {
        const word = match[1];
        const key = word.toLowerCase();
        const before = node.splitText(match.index);
        node = before.splitText(word.length);
        if (used.has(key) || !termMeaning(key)) { continue; }
        used.add(key);
        const term = makeElement("button", { type: "button", className: "term", "data-term": key, "aria-describedby": "term-pop", text: word });
        before.replaceWith(term);
        // Text drawn earlier may sit further down the page: the first mention wins, so undo any later one in this block.
        for (const later of scope.querySelectorAll(`.term[data-term="${CSS.escape(key)}"]`)) {
          if (later !== term && (later.closest(TERM_SCOPES) || document.body) === scope
            && (term.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING)) later.replaceWith(later.textContent);
        }
      }
    }
    place.dataset.termCount = String(place.querySelectorAll(".term").length);
  }
}

const termPop = makeElement("div", { id: "term-pop", className: "term-pop", role: "tooltip", hidden: true });
document.body.append(termPop);
function showTerm(button) {
  const meaning = termMeaning(button.dataset.term);
  if (!meaning) return;
  termPop.replaceChildren(makeElement("strong", { text: button.textContent }), makeElement("span", { text: meaning }));
  termPop.hidden = false;
  const buttonBox = button.getBoundingClientRect();
  const width = Math.min(320, window.innerWidth - 24);
  termPop.style.width = `${width}px`;
  termPop.style.left = `${Math.max(12, Math.min(window.innerWidth - width - 12, buttonBox.left))}px`;
  const below = buttonBox.bottom + 8, height = termPop.offsetHeight;
  termPop.style.top = `${below + height > window.innerHeight - 8 ? Math.max(8, buttonBox.top - height - 8) : below}px`;
}
const hideTerm = () => { termPop.hidden = true; };
document.addEventListener("pointerover", (event) => { const term = event.target.closest(".term"); if (term) showTerm(term); });
document.addEventListener("pointerout", (event) => { if (event.target.closest(".term")) hideTerm(); });
document.addEventListener("focusin", (event) => { const term = event.target.closest(".term"); if (term) showTerm(term); else hideTerm(); });
document.addEventListener("click", (event) => { const term = event.target.closest(".term"); if (term) { event.preventDefault(); termPop.hidden ? showTerm(term) : hideTerm(); } else hideTerm(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape") hideTerm(); });
window.addEventListener("scroll", hideTerm, { passive: true });

// Annotate after every redraw of the analysis and the pages.
const runAnalysisBeforeTerms = runAnalysis;
runAnalysis = function () { runAnalysisBeforeTerms(); annotateTerms(); if (currentView === "learn") renderLearn(); };
const renderMarketsBeforeTerms = renderMarkets;
renderMarkets = function () { renderMarketsBeforeTerms(); annotateTerms(); };
const setViewBeforeTerms = setView;
setView = function (name, options) { setViewBeforeTerms(name, options); if (name === "learn") renderLearn(); annotateTerms(); };
annotateTerms();
// Anything drawn later (live data, searches, settings) gets the same treatment, so no part of the page is missed.
let termsQueued = false;
new MutationObserver(() => {
  if (termsQueued) return;
  termsQueued = true;
  requestAnimationFrame(() => { termsQueued = false; annotateTerms(); });
}).observe(document.body, { childList: true, subtree: true });
updateLessonBadges();
