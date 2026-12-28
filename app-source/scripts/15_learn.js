/* Learn: lessons for beginners, worked examples to try, and a meaning for each term when you tap it. */

const LESSON_KEY = "fund-overlap-lesson";
const LESSON_TITLE_KEY = "fund-overlap-lesson-title";
// Chapters used to be stored by position. This was their order then, so earlier progress carries over now that chapters have been added and regrouped.
const OLD_LESSON_ORDER = ["What a fund is", "Trackers and active funds", "Overlap", "Concentration", "Volatility and the worst fall", "Correlation", "Beating the benchmark", "Monte Carlo simulation"];
// Chapters count as done only when the reader says so (an older key held ticks added just by opening a chapter).
const LESSONS_DONE_KEY = "fund-overlap-lessons-completed";
const LESSONS_DONE_TITLES_KEY = "fund-overlap-lessons-done-titles";
const lessonsDoneTitles = new Set((() => {
  try {
    const titles = JSON.parse(localStorage.getItem(LESSONS_DONE_TITLES_KEY));
    if (Array.isArray(titles)) return titles;
    return (JSON.parse(localStorage.getItem(LESSONS_DONE_KEY)) || []).filter(Number.isInteger).map((i) => OLD_LESSON_ORDER[i]).filter(Boolean);
  } catch { return []; }
})());
let lessonIndex = 0;          // set below, once the chapters are in order
let lessonsDone = new Set();  // chapter positions, from the titles above

function saveLessonsDone() {
  try { localStorage.setItem(LESSONS_DONE_TITLES_KEY, JSON.stringify([...lessonsDone].map((i) => LESSONS[i]?.title).filter(Boolean))); } catch { /* remembering is only a convenience */ }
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
const BASE_LESSONS = [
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
    link: ["#finding-recommendations", "See active funds vs trackers"],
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
const percentText = (value, decimals = 1) => `${(value * 100).toFixed(decimals)}%`.replace(/^-/, "−");   // a real minus sign, as elsewhere on the site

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

// Each chapter: the number you move, what it does to the worked example, and a few set values to jump to.
// how: one line saying exactly what to do. presets: [label, value]. segments: a stacked bar, [{ label, share, cls }].
// chart: lines drawn on one scale, with legend naming them.
const growthPath = (yearly, years, start = 10000) => Array.from({ length: years + 1 }, (_, year) => start * (1 + yearly) ** year);
const TRY_IT = [
  { label: "You invest", min: 100, max: 10000, step: 100, value: 1000, show: pounds,
    how: "Drag the slider, or pick an amount, to change what you put in. Apple stays at 5% of the fund.",
    presets: [["£500", 500], ["£1,000", 1000], ["£10,000", 10000]],
    result: (value) => [`${pounds(value * 0.05)} of it is in Apple, at 5% of the fund.`, `The other ${pounds(value * 0.95)} is spread across the rest of the fund.`],
    segments: (value) => [{ label: `Apple: ${pounds(value * 0.05)}`, share: 0.05, cls: "a" }, { label: `Everything else: ${pounds(value * 0.95)}`, share: 0.95, cls: "rest" }] },
  { label: "Active fund's yearly fee", min: 0.2, max: 2, step: 0.05, value: 0.9, show: (value) => `${value.toFixed(2)}%`,
    how: "Drag to change the active fund's yearly fee. The tracker stays at 0.20%, and both make 7% a year before fees.",
    presets: [["Same as tracker", 0.2], ["Typical active", 0.9], ["Expensive", 1.5]],
    result: (value) => {
      const gap = value - 0.2, tracker = 10000 * Math.pow(1.07 - 0.002, 30), active = 10000 * Math.pow(1.07 - value / 100, 30);
      return [`Over 30 years, £10,000 grows to ${pounds(tracker)} in the tracker and ${pounds(active)} in the active fund: a gap of ${pounds(tracker - active)}.`,
        `To end level with the tracker, the active fund has to beat the market by ${gap.toFixed(2)}% every year before fees.`];
    },
    chart: (value) => { const tracker = growthPath(0.07 - 0.002, 30), active = growthPath(0.07 - value / 100, 30), range = [0, ...tracker];
      return [{ d: sparkPath(tracker, 560, 96, range), cls: "b" }, { d: sparkPath(active, 560, 96, range), cls: "a" }]; },
    legend: [["Active fund", "a"], ["Tracker at 0.20%", "b"]] },
  { label: "Fund B's weight in Apple", min: 0, max: 10, step: 0.5, value: 3, show: (value) => `${value.toFixed(1)}%`,
    how: "Drag to change how much of Fund B is in Apple. Fund A holds Apple at 5%, and both hold Microsoft at 4%.",
    presets: [["None", 0], ["Same as Fund A", 5], ["Twice Fund A", 10]],
    result: (value) => [`Apple overlap is the smaller of the two weights: ${Math.min(5, value).toFixed(1)}%. Microsoft adds 4.0%, so total overlap is ${(Math.min(5, value) + 4).toFixed(1)}%.`,
      value > 5 ? "Above 5% the overlap stops rising: Fund A only holds 5% in Apple, so only 5% can be shared." : "Raise it past 5% and see the overlap stop rising."],
    segments: (value) => [{ label: `Shared Apple: ${Math.min(5, value).toFixed(1)}%`, share: Math.min(5, value) / 100, cls: "a" }, { label: "Shared Microsoft: 4.0%", share: 0.04, cls: "b" },
      { label: `Not shared: ${(100 - Math.min(5, value) - 4).toFixed(1)}%`, share: 1 - (Math.min(5, value) + 4) / 100, cls: "rest" }] },
  { label: "Share in the 10 largest holdings", min: 10, max: 60, step: 1, value: 25, show: (value) => `${value}%`,
    how: "Drag to change how much of the fund sits in its 10 largest holdings.",
    presets: [["Broad world fund", 20], ["US tracker", 35], ["Focused fund", 55]],
    result: (value) => [`Of £1,000, ${pounds(10 * value)} goes to just 10 companies, about ${pounds(value)} each on average.`,
      value >= 40 ? "That is concentrated: a bad year for a few names shows up in your whole pot." : "The rest is spread across many smaller holdings."],
    segments: (value) => [{ label: `10 largest: ${value}%`, share: value / 100, cls: "a" }, { label: `Everything else: ${100 - value}%`, share: 1 - value / 100, cls: "rest" }] },
  { label: "Value at the lowest point", min: 5000, max: 9900, step: 100, value: 8000, show: pounds,
    how: "Drag to set how low £10,000 falls before it recovers.",
    presets: [["Mild", 9000], ["Bad", 7000], ["Severe", 5000]],
    result: (value) => { const fall = 1 - value / 10000; return [`A fall from £10,000 to ${pounds(value)} is a worst fall of ${percentText(fall, 0)}.`,
      `To get back to £10,000 it then needs to rise ${percentText(1 / (1 - fall) - 1, 0)}, more than it fell, because the rise starts from a smaller amount.`]; },
    chart: (value) => { const path = [...Array.from({ length: 13 }, (_, i) => 10000 - (10000 - value) * Math.sin(i / 12 * Math.PI / 2)),
      ...Array.from({ length: 24 }, (_, i) => value + (10000 - value) * ((i + 1) / 24))];
      return [{ d: sparkPath(path.map(() => 10000), 560, 96, [4800, 10200]), cls: "b" }, { d: sparkPath(path, 560, 96, [4800, 10200]), cls: "a" }]; },
    legend: [["Your £10,000", "a"], ["The old high", "b"]] },
  { label: "Correlation", min: -1, max: 1, step: 0.05, value: 0.8, show: (value) => value.toFixed(2),
    how: "Drag to change how closely two made up funds move together. The chart shows 36 months.",
    presets: [["Move together", 0.9], ["Unrelated", 0], ["Opposite", -0.7]],
    result: (value) => [value > 0.7 ? "The two funds move almost in step. Holding both spreads your risk very little."
      : value > 0.3 ? "They tend to move the same way, but not every month."
      : value > -0.3 ? "One tells you little about the other. Together they smooth out your returns."
      : "They tend to move in opposite directions. When one falls, the other often rises.", "Watch the two lines: the closer to 1, the more they rise and fall at the same time."],
    chart: (value) => {
      const fundA = [100], fundB = [100];
      CORR_A.forEach((noiseA, i) => { const correlatedMove = value * noiseA + Math.sqrt(Math.max(0, 1 - value * value)) * CORR_NOISE[i]; fundA.push(fundA.at(-1) * (1 + 0.04 * noiseA)); fundB.push(fundB.at(-1) * (1 + 0.04 * correlatedMove)); });
      return [{ d: sparkPath(fundA, 560, 96, [...fundA, ...fundB]), cls: "a" }, { d: sparkPath(fundB, 560, 96, [...fundA, ...fundB]), cls: "b" }];
    },
    legend: [["Fund A", "a"], ["Fund B", "b"]] },
  { label: "Years of record", min: 1, max: 30, step: 1, value: 9, show: (value) => `${value} ${value === 1 ? "year" : "years"}`,
    how: "Drag to change how many years of record the fund has. Its lead and how much it swings stay the same.",
    presets: [["3 years", 3], ["10 years", 10], ["20 years", 20]],
    given: (value) => [["Average lead over the benchmark", "3% a year"], ["How much the lead swings from year to year", "6%"], ["Years of record", String(value)]],
    barLabels: ["t statistic 0", "2: unlikely to be luck", "3"],
    result: (value) => { const tStatistic = 3 / 6 * Math.sqrt(value); return [`t statistic = lead ÷ swing × √years = 3 ÷ 6 × √${value} = ${tStatistic.toFixed(2)}`,
      tStatistic >= 2 ? "That is 2 or more, so the lead is unlikely to be luck." : "Below 2, so it could still be luck. With this lead and swing it needs 16 years to reach 2."]; },
    bar: (value) => Math.min(1, (3 / 6 * Math.sqrt(value)) / 3), mark: 2 / 3 },
  { label: "Result number, lowest to highest", min: 1, max: 100, step: 1, value: 5, show: (value) => `${value} of 100`,
    how: "Drag to pick one of 100 simulated results for £10,000 over 10 years, from the lowest (1) to the highest (100).",
    presets: [["Bad case", 5], ["Median", 50], ["Good case", 95]],
    result: (value) => [`Result ${value} is ${pounds(MC_OUTCOMES[value - 1])} after 10 years. ${value - 1} of the 100 did worse.`,
      value === 50 ? "This is the median, the middle result." : value <= 10 ? "This is the bad case end of the range." : value >= 90 ? "This is the good case end of the range." : "Most results land in the middle of the range."],
    dots: (value) => value },
];

function tryItBox(config, key) {
  if (!config) return null;
  const id = `try-${key}`;
  const output = makeElement("output", { className: "try-value", for: id });
  const input = makeElement("input", { type: "range", id, min: config.min, max: config.max, step: config.step, value: config.value });
  const lines = makeElement("div", { className: "try-result", "aria-live": "polite" });
  const visual = makeElement("div", { className: "try-visual" });
  const given = makeElement("dl", { className: "try-given" });
  // Set values as a plain line of text links under the slider: "Try: none, 0.25%, 0.45%".
  const presets = config.presets ? makeElement("div", { className: "try-presets", role: "group", "aria-label": "Set values" }, [
    makeElement("span", { className: "try-presets-label", text: "Try:" }),
    ...config.presets.map(([label, value]) => {
      const button = makeElement("button", { type: "button", className: "try-preset", "data-value": String(value), text: label });
      button.addEventListener("click", () => { input.value = String(value); update(); });
      return button;
    })]) : null;
  function update() {
    const value = Number(input.value);
    output.textContent = config.show(value);
    input.style.setProperty("--fill", `${(value - config.min) / (config.max - config.min) * 100}%`);
    presets?.querySelectorAll(".try-preset").forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.value) === value)));
    lines.replaceChildren(...config.result(value).map((paragraph, i) => makeElement("p", { className: i ? "" : "try-main", text: paragraph })));
    if (config.given) given.replaceChildren(...config.given(value).flatMap(([label, value]) => [makeElement("dt", { text: label }), makeElement("dd", { text: value })]));
    if (config.bar) {
      const bar = visual.querySelector(".try-bar") || visual.appendChild(makeElement("div", { className: "try-bar", "aria-hidden": "true" }, [makeElement("i"), config.mark ? makeElement("b", { style: `left:${config.mark * 100}%` }) : null].filter(Boolean)));
      bar.firstChild.style.width = `${Math.max(0, Math.min(1, config.bar(value))) * 100}%`;
      if (config.barLabels && !visual.querySelector(".try-bar-labels")) visual.append(makeElement("div", { className: "try-bar-labels", "aria-hidden": "true" },
        config.barLabels.map((barLabel, i) => makeElement("span", { text: barLabel, style: i === 1 ? `left:${config.mark * 100}%` : "" }))));
    }
    if (config.segments) {
      // A breakdown, one row each: name, a bar on one shared scale, the figure. Labels are written "Name: figure".
      const parts = config.segments(value), whole = parts.reduce((sum, part) => sum + Math.max(0, part.share), 0) || 1;
      let table = visual.querySelector(".try-breakdown");
      if (!table) { table = makeElement("div", { className: "try-breakdown" }); visual.append(table); }
      table.replaceChildren(...parts.map((part) => {
        const [name, figure] = part.label.split(/: (?=[^:]*$)/);
        return makeElement("div", { className: `try-row ${part.cls}` }, [
          makeElement("span", { className: "try-row-name", text: name }),
          makeElement("span", { className: "try-row-bar", "aria-hidden": "true" }, [makeElement("i", { style: `width:${Math.max(0, part.share) / whole * 100}%` })]),
          makeElement("span", { className: "try-row-figure", text: figure ?? "" })]);
      }));
    }
    if (config.chart) {
      let svg = visual.querySelector("svg");
      if (!svg) {
        svg = svgElement("svg", { viewBox: "0 0 560 100", class: "try-chart", "aria-hidden": "true", preserveAspectRatio: "none" }); visual.append(svg);
        if (config.legend) visual.append(makeElement("ul", { className: "try-legend" }, config.legend.map(([label, cls]) => makeElement("li", {}, [makeElement("span", { className: `swatch ${cls}` }), label]))));
      }
      svg.replaceChildren(...config.chart(value).map((line) => svgElement("path", { d: line.d, class: line.cls })));
    }
    if (config.dots) {
      let row = visual.querySelector(".try-dots");
      if (!row) { row = makeElement("div", { className: "try-dots", "aria-hidden": "true" }, Array.from({ length: 100 }, () => makeElement("i"))); visual.append(row); }
      [...row.children].forEach((dot, i) => { dot.className = i === value - 1 ? "now" : i < value - 1 ? "below" : ""; });
    }
  }
  input.addEventListener("input", update);
  update();
  return makeElement("section", { className: "try-it", "aria-labelledby": `${id}-title` }, [
    makeElement("h3", { id: `${id}-title`, text: "Try it" }),
    config.how ? makeElement("p", { className: "try-how", text: config.how }) : null,
    makeElement("div", { className: "try-head" }, [makeElement("label", { for: id, text: config.label }), output]),
    input, presets, config.given ? given : null, visual, lines,
  ].filter(Boolean));
}

/* ---------- Newer chapters: they follow what the site now checks (investment trusts, companies, factors, closet trackers, costs, your Portfolio) ---------- */
// Made up monthly returns for the backtest example: a share fund and a bond fund, the same every visit.
// The random draws are centred first, so the share fund averages about 7% a year and the bond fund about 2.5%, like long run figures.
const centred = (numbers) => { const mean = numbers.reduce((sum, value) => sum + value, 0) / numbers.length; return numbers.map((value) => value - mean); };
const BACKTEST_SHARES = centred(CORR_A).map((noise) => 0.0065 + 0.045 * noise), BACKTEST_BONDS = centred(CORR_NOISE).map((noise) => 0.002 + 0.012 * noise);
function backtestPath(shareWeight) {
  const path = [10000];
  BACKTEST_SHARES.forEach((shareReturn, i) => path.push(path.at(-1) * (1 + shareWeight * shareReturn + (1 - shareWeight) * BACKTEST_BONDS[i])));
  return path;
}
const pathFall = (path) => { let peak = path[0], worst = 0; for (const value of path) { peak = Math.max(peak, value); worst = Math.min(worst, value / peak - 1); } return -worst; };
const pathYearly = (path) => (path.at(-1) / path[0]) ** (12 / (path.length - 1)) - 1;

const NEW_LESSONS = [
  {
    title: "Investment trusts",
    technical: { name: "Discount to net asset value", equations: ["Discount = (share price − NAV per share) ÷ NAV per share"],
      steps: ["Find the trust's net asset value (NAV) per share: what its holdings are worth, minus any borrowing, divided by its number of shares.", "Take the trust's share price on the stock exchange.", "Take the NAV away from the price and divide by the NAV. A negative answer is a discount, a positive one a premium."],
      example: "NAV £10.00, share price £9.20: (9.20 − 10.00) ÷ 10.00 = −0.08, an 8% discount." },
    intro: "An investment trust is a fund that is itself a company listed on the stock exchange. You buy its shares from other investors, so the price you pay can sit above or below what its holdings are worth.",
    terms: [["Net asset value (NAV)", "What everything the trust owns is worth, minus its borrowing, divided by its number of shares."], ["Discount", "How far the share price sits below the NAV. An 8% discount means paying 92p for each £1 of holdings."], ["Gearing", "Money the trust has borrowed to invest. 10% gearing means £110 invested for every £100 of shareholders' money."]],
    example: ["A trust owns £100m of shares and has 10m shares in issue, so its NAV is £10.00 a share.", "Its shares trade on the stock exchange at £9.20.", "Buyers pay £9.20 for £10.00 of holdings: an 8% discount."],
    live: () => {
      const trusts = (typeof PEER_TRUSTS === "undefined" ? [] : PEER_TRUSTS).filter((trust) => Number.isFinite(trust.discount));
      if (!trusts.length) return null;
      const widest = trusts.reduce((a, b) => (b.discount < a.discount ? b : a)), narrowest = trusts.reduce((a, b) => (b.discount > a.discount ? b : a));
      return `In the AIC Global sector, ${widest.name} had the widest discount, ${percent(-widest.discount, 1)}, and ${narrowest.name} the narrowest, ${percent(-narrowest.discount, 1)}.`;
    },
    check: { q: "A trust's NAV is £5.00 a share and its share price is £4.50. What is its discount?", options: ["5%", "10%", "50%"], answer: 1, why: "(4.50 − 5.00) ÷ 5.00 = −0.10, a 10% discount." },
    inShort: "An investment trust's share price and the value of what it owns can differ; the gap is its discount or premium.",
    link: ["#finding-peers", "See the peer group"],
    tryIt: { label: "Share price", min: 7, max: 12, step: 0.1, value: 9.2, show: (value) => `£${value.toFixed(2)}`,
      how: "Drag to change the trust's share price. Its holdings stay worth £10.00 a share.",
      presets: [["Wide discount", 8], ["At NAV", 10], ["Premium", 11]],
      result: (value) => { const gap = value / 10 - 1;
        return [Math.abs(gap) < 0.0005 ? "At NAV: the share price equals the value of the holdings." : gap < 0 ? `A discount of ${percentText(-gap)}: you pay £${value.toFixed(2)} for £10.00 of holdings.` : `A premium of ${percentText(gap)}: you pay £${value.toFixed(2)} for £10.00 of holdings.`,
          "The price can move even when the holdings do not: a discount can widen or narrow on its own."]; },
      segments: (value) => (value <= 10
        ? [{ label: `Price: £${value.toFixed(2)}`, share: value, cls: "a" }, { label: `Discount: £${(10 - value).toFixed(2)}`, share: 10 - value, cls: "rest" }]
        : [{ label: "Holdings: £10.00", share: 10, cls: "b" }, { label: `Premium: £${(value - 10).toFixed(2)}`, share: value - 10, cls: "a" }]) },
  },
  {
    title: "Company shares",
    technical: { name: "Beta against the home market", equations: ["Beta = covariance(company, market) ÷ variance(market)"],
      steps: ["Line up the company's monthly returns with its home market's over the same months.", "Work out how much the two move together (covariance), and how much the market moves on its own (variance).", "Divide the first by the second. 1 means the share moved in line with its market; 1.5 means about 50% more."],
      example: "If the market rises 2% in a month and a share's beta is 1.5, the share would be expected to rise about 1.5 × 2% = 3%, before any news about the company itself." },
    intro: "A company share is a slice of one business. Its price moves with the market, but also on news about that one company, so it can rise or fall much further than a fund that holds hundreds of companies.",
    terms: [["Company share", "Part ownership of one company, bought and sold on a stock exchange."], ["Home market", "The broad index of the exchange a company is listed on, such as the S&P 500 for US shares or the FTSE All-Share for London."], ["Beta", "How far a share moves for each 1% move in its home market."]],
    example: ["You hold £1,000 in one company and £1,000 in a world tracker.", "The company warns on profits and its shares fall 30%: you lose £300.", "In a tracker holding thousands of companies, the same news moves your £1,000 by a few pence."],
    live: () => {
      const rows = analysis.kpi.companies;
      if (!rows?.length) return "Search for a company and add it to see its own figures here: its return against its home market, its beta and its volatility.";
      const row = rows[0];
      return `${row.key} returned ${percent(row.fundReturn, 1)} a year against ${percent(row.benchmarkReturn, 1)} for the ${row.market}, with a beta of ${fixed(row.beta)}. Its volatility was ${percent(row.volatility, 0)} against ${percent(row.marketVolatility, 0)} for the market.`;
    },
    check: { q: "A share has a beta of 1.5. Its home market falls 10%. What move would you expect, before any company news?", options: ["−5%", "−10%", "−15%"], answer: 2, why: "1.5 × −10% = −15%." },
    inShort: "One company can move far more than a market, because news about that business is not spread across hundreds of others.",
    link: ["#finding-companies", "See companies vs home market"],
    tryIt: { label: "Share of £10,000 in one company", min: 1, max: 50, step: 1, value: 10, show: (value) => `${value}%`,
      how: "Drag to change how much of £10,000 sits in one company. That company then falls 40% on bad news; the rest of the money stays where it is.",
      presets: [["A large fund holding", 3], ["A big bet", 20], ["Half", 50]],
      result: (value) => { const loss = 10000 * value / 100 * 0.4;
        return [`A 40% fall in that one company costs ${pounds(loss)}, ${percentText(loss / 10000)} of the whole £10,000.`,
          `The other ${pounds(10000 * (1 - value / 100))} is untouched by that company's news.`]; },
      segments: (value) => [{ label: `Lost: ${pounds(10000 * value / 100 * 0.4)}`, share: value * 0.4, cls: "loss" }, { label: `Left in the company: ${pounds(10000 * value / 100 * 0.6)}`, share: value * 0.6, cls: "a" },
        { label: `Everything else: ${pounds(10000 * (1 - value / 100))}`, share: 100 - value, cls: "rest" }] },
  },
  {
    title: "Factors",
    technical: { name: "Splitting a return into market, factors and alpha", equations: ["Fund's monthly return = alpha + beta × market return + Σ (lean × factor's lead over the market) + noise"],
      steps: ["Line up the fund's monthly returns with the world market's and with four factor trackers': value, quality, momentum and size.", "Fit a regression: find the alpha, beta and leans that best explain the fund's monthly returns.", "Read alpha as the return the market and factors do not explain, and its t statistic as how steady it was (2 or more: unlikely to be luck)."],
      example: "A fund beat the market by 2% a year. It leaned towards quality with a lean of 0.5, and quality beat the market by 3% a year: 0.5 × 3% = 1.5%. Alpha is the 0.5% left over." },
    intro: "Part of an active fund's lead can come from leaning towards types of company, called factors, that cheap factor trackers also buy. What is left after allowing for those leans is called alpha.",
    terms: [["Factor", "A trait linked to returns over long periods: value (cheaply priced shares), quality (steady profits), momentum (recent risers) or size (smaller companies)."], ["Lean", "How strongly a fund tilts towards a factor. Positive means towards it, negative away from it, 0 neither."], ["Alpha", "The yearly return left after the market and the factor leans are allowed for."]],
    example: ["A fund beat the world market by 2% a year.", "It held mostly high quality companies, and quality beat the market by 3% a year.", "A lean of 0.5 towards quality explains 0.5 × 3% = 1.5%, leaving alpha of 0.5%."],
    live: () => {
      const row = analysis.kpi.factors?.[0];
      if (!row) return "Switch on an active fund, such as Fundsmith Equity, to see its own split here.";
      return `${row.fund}'s alpha after allowing for factors is ${signedPercent(row.alpha, 1)} a year, with a t statistic of ${fixed(row.alphaT)}. The market and the four factors explain ${wholePercent(row.rSquared)} of its monthly ups and downs (R² ${fixed(row.rSquared)}).`;
    },
    check: { q: "A fund beat the market by 4% a year. Its factor leans explain 3%. What is its alpha?", options: ["1%", "3%", "7%"], answer: 0, why: "4% − 3% = 1% left over after the factor leans." },
    inShort: "A lead that factor leans explain could also come from cheap factor trackers; alpha is the part they do not explain.",
    link: ["#finding-factors", "See the factor check"],
    tryIt: { label: "Share of the lead explained by factor leans", min: 0, max: 100, step: 5, value: 60, show: (value) => `${value}%`,
      how: "Drag to change how much of a fund's 3% yearly lead over the market comes from its factor leans.",
      presets: [["None", 0], ["Half", 50], ["All of it", 100]],
      given: () => [["Fund's lead over the market", "3% a year"], ["Fund's ongoing charge", "0.90%"], ["A factor tracker's charge", "about 0.25%"]],
      result: (value) => { const fromFactors = 3 * value / 100;
        return [`Factor leans: ${fromFactors.toFixed(2)}% a year. Alpha left over: ${(3 - fromFactors).toFixed(2)}% a year.`,
          `The ${fromFactors.toFixed(2)}% from factor leans is the part factor trackers also aim to capture, at about 0.25% a year against the fund's 0.90%.`]; },
      segments: (value) => [{ label: `Factor leans: ${(3 * value / 100).toFixed(2)}%`, share: value, cls: "b" }, { label: `Alpha: ${(3 - 3 * value / 100).toFixed(2)}%`, share: 100 - value, cls: "a" }] },
  },
  {
    title: "Closet trackers",
    technical: { name: "Tracking error", equations: ["Tracking error = standard deviation of (fund's monthly return − index's monthly return) × √12"],
      steps: ["Take each month's gap between the fund's return and its index's return.", "Work out how much those gaps vary (their standard deviation).", "Multiply by √12, about 3.46, to turn it into a yearly figure."],
      example: "If the monthly gaps vary by 0.9%, tracking error is 0.9% × 3.46 ≈ 3.1% a year: under the 4% line, so the fund moves close to its index." },
    intro: "A closet tracker is an active fund that charges an active fee but moves almost exactly like its index. Its returns then differ little from a much cheaper tracker's, before the difference in fees.",
    terms: [["Tracking error", "How much a fund's monthly lead or lag on its index varies, turned into a yearly figure. A tracker's is close to 0%."], ["Closet tracker", "An active fund with tracking error under about 4% a year, the line used by Cremers and Petajisto (2009)."], ["Active share", "The share of a fund's holdings that differ from its index. It needs every holding, which funds rarely publish for free."]],
    example: ["Month 1: the fund beats its index by 0.5%. Month 2: it trails by 0.3%. Month 3: it beats it by 0.1%.", "The gaps are small and swing little from month to month.", "Over years that gives a low tracking error: the fund behaves much like its index."],
    live: () => {
      const row = analysis.kpi.closet?.[0];
      if (!row) return "Switch on an active fund, such as Fundsmith Equity, to see its own tracking error here.";
      return `${row.fund}'s tracking error against ${row.benchmark} is ${percent(row.trackingError, 1)} a year (${row.verdict.toLowerCase()}), and its R² with the index is ${fixed(row.rSquared)}.`;
    },
    check: { q: "Which tracking error is under the 4% closet tracker line?", options: ["2.5%", "6%", "9%"], answer: 0, why: "Only 2.5% is under 4%." },
    inShort: "A low tracking error at an active fee means returns close to a tracker's, less the extra charge.",
    link: ["#finding-closet", "See the closet tracker check"],
    tryIt: { label: "Tracking error", min: 0.5, max: 12, step: 0.5, value: 3, show: (value) => `${value.toFixed(1)}% a year`,
      how: "Drag to change how far a made up fund strays from its index. The chart shows 36 months of both.",
      presets: [["Like a tracker", 0.5], ["Closet tracker", 3], ["Clearly active", 9]],
      result: (value) => [value < 4 ? "Under 4%: the fund moves so closely with its index that its returns differ little from a tracker's." : value < 8 ? "Moderately active: it strays noticeably, but still follows its index broadly." : "Clearly active: its path often parts company with the index.",
        `At ${value.toFixed(1)}% a year, the fund's result lands within ${value.toFixed(1)}% of the index's in about 2 years out of 3.`],
      chart: (value) => { const index = [100], fund = [100];
        CORR_A.forEach((noise, i) => { const indexMove = 0.04 * noise; index.push(index.at(-1) * (1 + indexMove)); fund.push(fund.at(-1) * (1 + indexMove + value / 100 / Math.sqrt(12) * CORR_NOISE[i])); });
        return [{ d: sparkPath(index, 560, 96, [...index, ...fund]), cls: "b" }, { d: sparkPath(fund, 560, 96, [...index, ...fund]), cls: "a" }]; },
      legend: [["Active fund", "a"], ["Its index", "b"]] },
  },
  {
    title: "The all-in yearly cost",
    technical: { name: "Total yearly cost", equations: ["Yearly cost = amount × ongoing charge + platform fee + dealing charge × trades + amount × spread × trades"],
      steps: ["Take the fund's ongoing charge as a share of the amount you hold.", "Add the platform's fee: a percentage of what you hold, or a flat or capped amount.", "For ETFs, investment trusts and company shares, add a dealing charge and the spread for each trade."],
      example: "£10,000 in an ETF: 0.20% charge (£20) + 0.25% platform fee (£25) + 2 trades at £5 (£10) + a 0.10% spread on 2 trades (£20) = £75 a year, 0.75%." },
    intro: "A fund's ongoing charge is only one part of what it costs to hold. The platform you hold it on adds its own fee, and buying and selling on the stock exchange adds dealing charges and the spread.",
    terms: [["Ongoing charge (OCF)", "The fund's yearly running cost, taken out of its value, so you never see a bill for it."], ["Platform fee", "What the website or app you invest through charges to hold your investments, as a percentage or a flat fee."], ["Spread", "The gap between the price you can buy at and the lower price you can sell at."]],
    example: ["£10,000 in an ETF with a 0.20% ongoing charge: £20 a year.", "A 0.25% platform fee adds £25. Two £5 trades add £10. A 0.10% spread on each trade adds £20.", "Total: £75 a year, 0.75%, nearly four times the ongoing charge alone."],
    live: () => {
      const cost = analysis.kpi.trueCost;
      if (!cost?.amount) return "Build your Portfolio on the My Portfolio page to see its own yearly cost here.";
      return `Your Portfolio of ${pounds(cost.amount)} costs about ${pounds(cost.total)} a year (${percent(cost.total / cost.amount, 2)}) with the example platform charges on the Analysis page.`;
    },
    check: { q: "You hold £20,000 on a platform charging 0.30% a year. What is the platform fee?", options: ["£6", "£60", "£600"], answer: 1, why: "0.30% of £20,000 is £60." },
    inShort: "Add the platform fee, dealing charges and spread to the ongoing charge to see what holding an investment really costs.",
    link: ["#finding-true-cost", "See the all-in yearly cost"],
    tryIt: { label: "Platform fee", min: 0, max: 0.6, step: 0.05, value: 0.25, show: (value) => `${value.toFixed(2)}% a year`,
      how: "Drag to change the platform fee on £10,000 in an ETF. The other costs stay as in the worked example.",
      presets: [["No platform fee", 0], ["0.25%", 0.25], ["0.45%", 0.45]],
      result: (value) => { const total = 20 + 100 * value + 10 + 20;
        return [`Total: ${pounds(total)} a year, ${percentText(total / 10000, 2)} of £10,000.`,
          `Over 20 years at 6% a year before costs, £10,000 ends ${pounds(10000 * (1.06 ** 20 - (1.06 - total / 10000) ** 20))} lower than it would with no costs at all.`]; },
      segments: (value) => [{ label: "Ongoing charge: £20", share: 20, cls: "a" }, { label: `Platform: ${pounds(100 * value)}`, share: 100 * value, cls: "b" },
        { label: "Dealing: £10", share: 10, cls: "c" }, { label: "Spread: £20", share: 20, cls: "a" }] },
  },
  {
    title: "Looking back at a mix",
    technical: { name: "A monthly rebalanced backtest", equations: ["Mix's monthly return = Σ (holding's weight × holding's monthly return)"],
      steps: ["Take each holding's real monthly return in pounds, dividends included.", "Each month, combine them at your weights, such as 0.6 × return A + 0.4 × return B.", "Grow the money month by month, resetting to your weights each month (rebalancing), and track the biggest fall from a high point."],
      example: "60% in a fund up 2% and 40% in a fund down 1%: 0.6 × 2% + 0.4 × (−1%) = 0.8% for the month." },
    intro: "A backtest runs today's mix through real past prices, as if you had held it all along. It shows the ups and downs a mix has been through. It cannot show what happens next.",
    terms: [["Backtest", "Applying a mix of investments to past prices to see how it would have behaved."], ["Rebalancing", "Moving money back to your chosen weights after price moves have changed them."], ["Worst fall", "The largest drop from a high point to a later low."]],
    example: ["You hold 60% in a share fund and 40% in a bond fund.", "Shares rise 10% in a month and bonds stay flat: your mix is now about 62% shares.", "Rebalancing sells a little of the share fund and buys the bond fund to get back to 60/40."],
    live: () => {
      const replay = analysis.kpi.replay;
      if (!replay) return "Open My Portfolio, with at least one holding, to see your own mix run through the past here.";
      return `Your current mix, run through the last ${fixed(replay.years, 1)} years, averaged ${percent(replay.yearly, 1)} a year, with a worst fall of ${percent(replay.worst, 0)} from a high point.`;
    },
    check: { q: "A mix is 50% in a fund up 4% this month and 50% in a fund down 2%. What is the mix's return?", options: ["1%", "2%", "3%"], answer: 0, why: "0.5 × 4% + 0.5 × (−2%) = 1%." },
    inShort: "A backtest shows how a mix behaved in the past, including its falls. It is not a forecast.",
    link: ["#portfolio", "Open My Portfolio"],
    tryIt: { label: "In the share fund (the rest in bonds)", min: 0, max: 100, step: 10, value: 60, show: (value) => `${value}%`,
      how: "Drag to change the mix between a made up share fund and a made up bond fund. The chart replays the same 36 made up months each time.",
      presets: [["All bonds", 0], ["60/40", 60], ["All shares", 100]],
      result: (value) => { const mix = backtestPath(value / 100), shares = backtestPath(1);
        return [`This mix: ${pounds(mix.at(-1))} from £10,000, ${percentText(pathYearly(mix), 1)} a year, worst fall ${percentText(pathFall(mix), 0)}.`,
          `All in the share fund over the same months: ${pounds(shares.at(-1))}, ${percentText(pathYearly(shares), 1)} a year, worst fall ${percentText(pathFall(shares), 0)}.`]; },
      chart: (value) => { const mix = backtestPath(value / 100), shares = backtestPath(1), range = [...mix, ...shares, ...backtestPath(0)];
        return [{ d: sparkPath(shares, 560, 96, range), cls: "b" }, { d: sparkPath(mix, 560, 96, range), cls: "a" }]; },
      legend: [["Your mix", "a"], ["All in the share fund", "b"]] },
  },
];

// The chapters in four parts, simplest first. Old chapters keep their Try it by their old position.
OLD_LESSON_ORDER.forEach((title, i) => { BASE_LESSONS.find((lesson) => lesson.title === title).tryIt = TRY_IT[i]; });
const LESSON_PARTS = [
  ["The basics", ["What a fund is", "Trackers and active funds", "Investment trusts", "Company shares"]],
  ["Risk and diversification", ["Overlap", "Concentration", "Volatility and the worst fall", "Correlation"]],
  ["Judging an active fund", ["Beating the benchmark", "Factors", "Closet trackers", "The all-in yearly cost"]],
  ["Your Portfolio", ["Looking back at a mix", "Monte Carlo simulation"]],
];
const LESSONS = LESSON_PARTS.flatMap(([part, titles]) => titles.map((title) => ({ ...[...BASE_LESSONS, ...NEW_LESSONS].find((lesson) => lesson.title === title), part })));
if (lessonsDoneTitles.delete("The true cost of owning")) lessonsDoneTitles.add("The all-in yearly cost");   // the chapter's old name
lessonsDone = new Set(LESSONS.map((lesson, i) => (lessonsDoneTitles.has(lesson.title) ? i : -1)).filter((i) => i >= 0));
lessonIndex = (() => {
  try {
    const title = localStorage.getItem(LESSON_TITLE_KEY) ?? OLD_LESSON_ORDER[Number(localStorage.getItem(LESSON_KEY))];
    return Math.max(0, LESSONS.findIndex((lesson) => lesson.title === title));
  } catch { return 0; }
})();

function renderLearn() {
  if (!Number.isInteger(lessonIndex) || lessonIndex < 0 || lessonIndex >= LESSONS.length) lessonIndex = 0;
  try { localStorage.setItem(LESSON_TITLE_KEY, LESSONS[lessonIndex].title); } catch { /* remembering is only a convenience */ }
  // Opening a lesson marks it done once; after that the reader's own choice stands until they move to another lesson.
  saveLessonsDone();
  // The chapter list, in its four parts: one column each on wide screens.
  document.getElementById("lesson-list").replaceChildren(...LESSON_PARTS.map(([part]) => makeElement("div", { className: "lesson-part", role: "group", "aria-label": part }, [
    makeElement("span", { className: "lesson-part-name", text: part }),
    ...LESSONS.map((lesson, i) => [lesson, i]).filter(([lesson]) => lesson.part === part).map(([lesson, i]) => {
      const done = lessonsDone.has(i);
      const number = done && i !== lessonIndex
        ? makeElement("span", { className: "lesson-number", "aria-hidden": "true" }, tickIcon())
        : makeElement("span", { className: "lesson-number", "aria-hidden": "true", text: String(i + 1) });
      const item = makeElement("button", { type: "button", className: "lesson-item" + (done ? " done" : ""), "aria-current": String(i === lessonIndex),
        "aria-label": `Lesson ${i + 1}: ${lesson.title}${done ? ", completed" : ""}` }, [number, makeElement("span", { text: lesson.title })]);
      item.addEventListener("click", () => { lessonIndex = i; renderLearn(); });
      return item;
    }),
  ])));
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
  // One calm bar at the end: a line of text, then the two things to do next side by side.
  const finish = makeElement("div", { className: "chapter-finish" + (isDone ? " is-done" : "") }, [
    makeElement("p", { text: isDone ? "You have marked this chapter as completed." : "Done with this chapter and its check? Tick it off, or see it on the site's own data." }),
    makeElement("div", { className: "finish-actions" }, [
      Object.assign(makeElement("button", { type: "button", className: "finish-button" + (isDone ? " is-done" : "") },
        [isDone ? null : tickIcon(), makeElement("span", { text: isDone ? "Mark as not completed" : "Mark as completed" })].filter(Boolean)),
        { onclick: () => { if (isDone) lessonsDone.delete(lessonIndex); else lessonsDone.add(lessonIndex); renderLearn(); } }),
      makeElement("a", { className: "lesson-go", href: lesson.link[0], text: `${lesson.link[1]} →` }),
    ]),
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
      makeElement("div", { className: "chapter-head-text" }, [makeElement("span", { className: "caption", text: `${lesson.part} · Chapter ${lessonIndex + 1} of ${LESSONS.length}` }), makeElement("h2", { text: lesson.title }), doneRow]),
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
    tryItBox(lesson.tryIt, lessonIndex),
    lesson.technical ? technicalBox(lesson.technical) : null,
    live ? makeElement("div", { className: "lesson-live" }, [makeElement("strong", { text: "With the site's own data" }), makeElement("p", { text: live })]) : null,
    check,
    makeElement("p", { className: "in-short" }, [makeElement("strong", { text: "In short: " }), lesson.inShort]),
    finish,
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
  ["alpha", "The return left over after allowing for the market and for factor leans: the part that might be the manager's skill."],
  ["factor", "A trait that has paid off over long periods and can be bought cheaply in a tracker, such as value, quality, momentum or smaller size."],
  ["closet tracker", "An active fund that charges an active fee but moves almost exactly like its index."],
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
const TERM_SKIP = "button, a, summary, label, select, option, input, svg, h1, h2, h3, h4, th, .term, .term-pop, .field-examples, .page-steps, "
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
        // A span, not a button: browsers never split a button across lines, so long terms left ragged gaps in sentences.
        const term = makeElement("span", { role: "button", tabindex: "0", className: "term", "data-term": key, "aria-describedby": "term-pop", text: word });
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
document.addEventListener("keydown", (event) => {   // Enter or Space opens a term's meaning, as a button would
  const term = event.target.closest?.(".term");
  if (term && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); termPop.hidden ? showTerm(term) : hideTerm(); }
});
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
