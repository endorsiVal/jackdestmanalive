// Diamond Math — calculator registry.
// Shared by the static site generator (Node) and the browser runtime.
// Every compute() receives an object of numeric inputs and returns
// an array of { label, value, fmt, primary? } results.

/** Parse baseball innings notation: 6.1 = 6 1/3, 6.2 = 6 2/3. */
export function parseIP(v) {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return NaN;
  const whole = Math.floor(n + 1e-9);
  const frac = Math.round((n - whole) * 10);
  if (frac === 0) return whole;
  if (frac === 1) return whole + 1 / 3;
  if (frac === 2) return whole + 2 / 3;
  return n; // treat any other decimal as a true decimal
}

export function fmt(value, kind) {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  switch (kind) {
    case 'avg': {
      // Baseball style: .312, 1.045
      const s = value.toFixed(3);
      return value < 1 && value >= 0 ? s.replace(/^0/, '') : s;
    }
    case 'dec1': return value.toFixed(1);
    case 'dec2': return value.toFixed(2);
    case 'pct1': return (value * 100).toFixed(1) + '%';
    case 'int': return Math.round(value).toLocaleString('en-US');
    case 'plus': return Math.round(value).toString();
    case 'ip': {
      const whole = Math.floor(value + 1e-9);
      const outs = Math.round((value - whole) * 3);
      return outs === 3 ? `${whole + 1}.0` : `${whole}.${outs}`;
    }
    default: return String(value);
  }
}

const div = (a, b) => (b > 0 ? a / b : NaN);

export const categories = [
  { id: 'hitting', name: 'Hitting', blurb: 'Rate stats and run value for batters.' },
  { id: 'pitching', name: 'Pitching', blurb: 'Run prevention, peripherals and starts.' },
  { id: 'team', name: 'Team & Standings', blurb: 'Pennant races, records and expectations.' },
  { id: 'fielding', name: 'Fielding & Baserunning', blurb: 'Defense and the running game.' },
];

const I = (id, label, value, extra = {}) => ({ id, label, value, step: 1, min: 0, ...extra });

export const calcs = [
  // ───────────────────────── HITTING ─────────────────────────
  {
    slug: 'batting-average',
    category: 'hitting',
    name: 'Batting Average',
    title: 'Batting Average Calculator (AVG)',
    description: 'Calculate batting average from hits and at-bats instantly, with a scale showing what makes an average good, great or elite.',
    inputs: [I('h', 'Hits (H)', 172), I('ab', 'At-bats (AB)', 560)],
    compute: ({ h, ab }) => [{ label: 'Batting average', value: div(h, ab), fmt: 'avg', primary: true }],
    formula: 'AVG = H ÷ AB',
    intro: 'Batting average is the oldest rate stat in baseball: the share of official at-bats that end in a hit. Walks, hit-by-pitches, sacrifice flies and sacrifice bunts are not at-bats, so they do not change AVG.',
    scale: { metric: 0, rows: [['Elite', '.300+', 0.300], ['Great', '.280', 0.280], ['Above average', '.260', 0.260], ['Average', '.245', 0.245], ['Below average', '.230', 0.230], ['Poor', '.210 or less', 0]] },
    faq: [
      ['Do walks count as at-bats?', 'No. Walks, hit-by-pitches, sacrifice bunts, sacrifice flies and catcher\'s interference are plate appearances but not at-bats, so they never lower (or raise) batting average.'],
      ['Is batting average still useful?', 'It is a fine description of how often a hitter gets a hit, but it ignores walks and power. On-base percentage and wOBA describe offensive value much better.'],
    ],
    related: ['on-base-percentage', 'slugging-percentage', 'hits-needed-for-average', 'babip'],
  },
  {
    slug: 'on-base-percentage',
    category: 'hitting',
    name: 'On-Base Percentage',
    title: 'On-Base Percentage Calculator (OBP)',
    description: 'Free OBP calculator: enter hits, walks, hit-by-pitches, at-bats and sacrifice flies to get on-base percentage with the official formula.',
    inputs: [I('h', 'Hits (H)', 160), I('bb', 'Walks (BB)', 70), I('hbp', 'Hit by pitch (HBP)', 6), I('ab', 'At-bats (AB)', 540), I('sf', 'Sacrifice flies (SF)', 5)],
    compute: ({ h, bb, hbp, ab, sf }) => [{ label: 'On-base percentage', value: div(h + bb + hbp, ab + bb + hbp + sf), fmt: 'avg', primary: true }],
    formula: 'OBP = (H + BB + HBP) ÷ (AB + BB + HBP + SF)',
    intro: 'On-base percentage measures how often a batter reaches base on his own merit. It counts hits, walks and hit-by-pitches, and divides by plate appearances minus sacrifice bunts and catcher\'s interference. Reaching on an error or fielder\'s choice does not count.',
    scale: { metric: 0, rows: [['Elite', '.390+', 0.390], ['Great', '.360', 0.360], ['Above average', '.335', 0.335], ['Average', '.315', 0.315], ['Below average', '.300', 0.300], ['Poor', '.290 or less', 0]] },
    faq: [
      ['Why are sacrifice flies in the denominator?', 'MLB counts a sac fly as a plate appearance where the batter failed to reach base, so it is included. Sacrifice bunts are excluded because they are treated as intentional, team-first outs.'],
      ['Does reaching on an error raise OBP?', 'No. Reaching on an error counts as an at-bat without a hit, so it actually lowers OBP.'],
    ],
    related: ['ops', 'batting-average', 'woba', 'walk-and-strikeout-rate'],
  },
  {
    slug: 'slugging-percentage',
    category: 'hitting',
    name: 'Slugging Percentage',
    title: 'Slugging Percentage Calculator (SLG)',
    description: 'Calculate slugging percentage from hits, doubles, triples, home runs and at-bats. Shows total bases and singles automatically.',
    inputs: [I('h', 'Hits (H)', 165), I('d', 'Doubles (2B)', 34), I('t', 'Triples (3B)', 3), I('hr', 'Home runs (HR)', 30), I('ab', 'At-bats (AB)', 560)],
    compute: ({ h, d, t, hr, ab }) => {
      const singles = h - d - t - hr;
      const tb = singles + 2 * d + 3 * t + 4 * hr;
      return [
        { label: 'Slugging percentage', value: div(tb, ab), fmt: 'avg', primary: true },
        { label: 'Total bases', value: tb, fmt: 'int' },
        { label: 'Singles', value: singles, fmt: 'int' },
      ];
    },
    formula: 'SLG = (1B + 2×2B + 3×3B + 4×HR) ÷ AB',
    intro: 'Slugging percentage is total bases per at-bat. Despite the name it is not a percentage: a hitter who homers in every at-bat would slug 4.000. It rewards extra-base hits, which is why it pairs so well with OBP.',
    scale: { metric: 0, rows: [['Elite', '.550+', 0.550], ['Great', '.500', 0.500], ['Above average', '.450', 0.450], ['Average', '.410', 0.410], ['Below average', '.380', 0.380], ['Poor', '.350 or less', 0]] },
    faq: [
      ['What is the maximum slugging percentage?', '4.000 — a home run in every official at-bat.'],
      ['How do I get singles if I only know hits?', 'Singles = Hits − Doubles − Triples − Home runs. This calculator does it for you.'],
    ],
    related: ['ops', 'isolated-power', 'total-bases', 'batting-average'],
  },
  {
    slug: 'ops',
    category: 'hitting',
    name: 'OPS',
    title: 'OPS Calculator — On-Base Plus Slugging',
    description: 'Calculate OPS (on-base plus slugging) along with AVG, OBP and SLG from a standard batting line. Includes an OPS rating scale.',
    inputs: [I('ab', 'At-bats (AB)', 550), I('h', 'Hits (H)', 160), I('d', 'Doubles (2B)', 32), I('t', 'Triples (3B)', 2), I('hr', 'Home runs (HR)', 28), I('bb', 'Walks (BB)', 65), I('hbp', 'Hit by pitch (HBP)', 5), I('sf', 'Sacrifice flies (SF)', 5)],
    compute: ({ ab, h, d, t, hr, bb, hbp, sf }) => {
      const tb = (h - d - t - hr) + 2 * d + 3 * t + 4 * hr;
      const obp = div(h + bb + hbp, ab + bb + hbp + sf);
      const slg = div(tb, ab);
      return [
        { label: 'OPS', value: obp + slg, fmt: 'avg', primary: true },
        { label: 'AVG', value: div(h, ab), fmt: 'avg' },
        { label: 'OBP', value: obp, fmt: 'avg' },
        { label: 'SLG', value: slg, fmt: 'avg' },
      ];
    },
    formula: 'OPS = OBP + SLG',
    intro: 'OPS adds on-base percentage and slugging percentage into a single number that tracks run scoring surprisingly well. It slightly undervalues OBP (getting on base is worth roughly 1.7× a point of slugging), which is why analysts prefer wOBA, but OPS is everywhere and easy to compute.',
    scale: { metric: 0, rows: [['MVP caliber', '.950+', 0.950], ['Excellent', '.850', 0.850], ['Above average', '.770', 0.770], ['Average', '.720', 0.720], ['Below average', '.680', 0.680], ['Poor', '.640 or less', 0]] },
    faq: [
      ['What is a good OPS?', 'Around .720 is roughly league average in today\'s game. .800+ is a very good regular, and .900+ is star territory.'],
      ['What is OPS+?', 'OPS+ compares a hitter\'s OBP and SLG to the league (and park). 100 is average; 150 means 50% better than average. Try our OPS+ calculator.'],
    ],
    related: ['ops-plus', 'woba', 'on-base-percentage', 'slugging-percentage'],
  },
  {
    slug: 'ops-plus',
    category: 'hitting',
    name: 'OPS+',
    title: 'OPS+ Calculator (Adjusted OPS)',
    description: 'Estimate OPS+ by comparing a hitter\'s OBP and SLG to league averages, with optional park factor. 100 is league average.',
    inputs: [I('obp', 'Player OBP', 0.36, { step: 0.001 }), I('slg', 'Player SLG', 0.5, { step: 0.001 }), I('lgobp', 'League OBP', 0.315, { step: 0.001 }), I('lgslg', 'League SLG', 0.405, { step: 0.001 }), I('pf', 'Park factor (100 = neutral)', 100, { step: 1 })],
    compute: ({ obp, slg, lgobp, lgslg, pf }) => {
      const p = pf > 0 ? pf / 100 : 1;
      return [{ label: 'OPS+', value: 100 * (div(obp, lgobp * p) + div(slg, lgslg * p) - 1), fmt: 'plus', primary: true }];
    },
    formula: 'OPS+ = 100 × (OBP ÷ lgOBP* + SLG ÷ lgSLG* − 1), where lg* is park-adjusted',
    intro: 'OPS+ puts OPS on a scale where 100 is league average, adjusting for the run environment and the player\'s home park. A 130 OPS+ means the hitter was about 30% better than an average hitter. Use the park factor if the player\'s home park inflates (above 100) or suppresses (below 100) offense.',
    scale: { metric: 0, rows: [['Elite', '160+', 160], ['Great', '135', 135], ['Above average', '115', 115], ['Average', '100', 100], ['Below average', '85', 85], ['Poor', '70 or less', 0]] },
    faq: [
      ['Is OPS+ the same as wRC+?', 'They answer the same question on the same scale, but wRC+ is built on wOBA, which weights each event by its true run value. They usually agree within 5–10 points.'],
      ['Where do I find league OBP and SLG?', 'Any season stats page lists league totals. Recent MLB seasons sit near .315 OBP and .400–.410 SLG.'],
    ],
    related: ['ops', 'woba', 'era-plus', 'on-base-percentage'],
  },
  {
    slug: 'woba',
    category: 'hitting',
    name: 'wOBA',
    title: 'wOBA Calculator — Weighted On-Base Average',
    description: 'Calculate weighted on-base average (wOBA) from a batting line using modern linear weights. Scaled like OBP, but values each event correctly.',
    inputs: [I('bb', 'Walks (BB)', 60), I('ibb', 'Intentional walks (IBB)', 4), I('hbp', 'Hit by pitch (HBP)', 6), I('h', 'Hits (H)', 155), I('d', 'Doubles (2B)', 30), I('t', 'Triples (3B)', 3), I('hr', 'Home runs (HR)', 25), I('ab', 'At-bats (AB)', 540), I('sf', 'Sacrifice flies (SF)', 5)],
    compute: ({ bb, ibb, hbp, h, d, t, hr, ab, sf }) => {
      const ubb = bb - ibb;
      const singles = h - d - t - hr;
      const num = 0.69 * ubb + 0.72 * hbp + 0.89 * singles + 1.27 * d + 1.62 * t + 2.1 * hr;
      return [{ label: 'wOBA', value: div(num, ab + ubb + sf + hbp), fmt: 'avg', primary: true }];
    },
    formula: 'wOBA = (0.69×uBB + 0.72×HBP + 0.89×1B + 1.27×2B + 1.62×3B + 2.10×HR) ÷ (AB + BB − IBB + SF + HBP)',
    intro: 'wOBA gives every way of reaching base credit in proportion to the runs it actually produces, then scales the result to look like OBP. A home run is worth a little over twice a single — not four times, as slugging implies. The weights here are typical of recent MLB seasons; exact weights shift slightly every year with the run environment.',
    scale: { metric: 0, rows: [['Elite', '.400+', 0.400], ['Great', '.370', 0.370], ['Above average', '.340', 0.340], ['Average', '.315', 0.315], ['Below average', '.300', 0.300], ['Poor', '.290 or less', 0]] },
    faq: [
      ['Why are intentional walks removed?', 'An intentional walk reflects the defense\'s strategy more than the hitter\'s skill, so wOBA excludes them from both the numerator and denominator.'],
      ['How is wOBA related to wRC+?', 'wRC+ converts wOBA into runs created, adjusts for park and league, and scales it so that 100 is average.'],
    ],
    related: ['ops', 'ops-plus', 'runs-created', 'on-base-percentage'],
  },
  {
    slug: 'isolated-power',
    category: 'hitting',
    name: 'Isolated Power (ISO)',
    title: 'Isolated Power Calculator (ISO)',
    description: 'Calculate isolated power (ISO = SLG − AVG) to measure a hitter\'s raw power, from a standard batting line.',
    inputs: [I('h', 'Hits (H)', 150), I('d', 'Doubles (2B)', 30), I('t', 'Triples (3B)', 2), I('hr', 'Home runs (HR)', 32), I('ab', 'At-bats (AB)', 550)],
    compute: ({ h, d, t, hr, ab }) => {
      const iso = div(d + 2 * t + 3 * hr, ab);
      return [
        { label: 'Isolated power', value: iso, fmt: 'avg', primary: true },
        { label: 'SLG', value: div(h + d + 2 * t + 3 * hr, ab), fmt: 'avg' },
        { label: 'AVG', value: div(h, ab), fmt: 'avg' },
      ];
    },
    formula: 'ISO = SLG − AVG = (2B + 2×3B + 3×HR) ÷ AB',
    intro: 'Isolated power strips singles out of slugging percentage to show only extra bases per at-bat. It separates a slap hitter with a high average from a true power threat.',
    scale: { metric: 0, rows: [['Elite', '.250+', 0.250], ['Great', '.200', 0.200], ['Above average', '.170', 0.170], ['Average', '.150', 0.150], ['Below average', '.120', 0.120], ['Poor', '.100 or less', 0]] },
    faq: [['Is ISO a skill?', 'Yes — ISO stabilizes relatively quickly (a few hundred plate appearances) and is one of the more reliable indicators of a hitter\'s true power.']],
    related: ['slugging-percentage', 'babip', 'at-bats-per-home-run', 'ops'],
  },
  {
    slug: 'babip',
    category: 'hitting',
    name: 'BABIP',
    title: 'BABIP Calculator — Batting Average on Balls in Play',
    description: 'Calculate BABIP for hitters or pitchers to spot luck: hits minus homers over balls put in play. Includes the ~.300 league baseline.',
    inputs: [I('h', 'Hits (H)', 150), I('hr', 'Home runs (HR)', 20), I('ab', 'At-bats (AB)', 520), I('k', 'Strikeouts (K)', 120), I('sf', 'Sacrifice flies (SF)', 5)],
    compute: ({ h, hr, ab, k, sf }) => [{ label: 'BABIP', value: div(h - hr, ab - k - hr + sf), fmt: 'avg', primary: true }],
    formula: 'BABIP = (H − HR) ÷ (AB − K − HR + SF)',
    intro: 'BABIP measures how often balls in play (excluding home runs) fall for hits. League average hovers around .290–.300. Pitchers have limited control over it, so an extreme BABIP for a pitcher often signals luck. Hitters have more control — speed and hard contact raise it — so compare a hitter to his own career norm.',
    scale: { metric: 0, rows: [['Very high (regression risk)', '.350+', 0.350], ['High', '.320', 0.320], ['Typical', '.290', 0.290], ['Low', '.270', 0.270], ['Very low (likely unlucky)', '.250 or less', 0]] },
    faq: [['Can I use this for pitchers?', 'Yes. Use hits, home runs, strikeouts and at-bats (or batters faced minus walks, HBP and sacrifices) allowed by the pitcher.']],
    related: ['batting-average', 'isolated-power', 'fip', 'lob-percentage'],
  },
  {
    slug: 'runs-created',
    category: 'hitting',
    name: 'Runs Created',
    title: 'Runs Created Calculator (Bill James)',
    description: 'Estimate how many runs a hitter created with Bill James\'s basic Runs Created formula, plus runs created per 27 outs.',
    inputs: [I('ab', 'At-bats (AB)', 550), I('h', 'Hits (H)', 160), I('d', 'Doubles (2B)', 32), I('t', 'Triples (3B)', 2), I('hr', 'Home runs (HR)', 28), I('bb', 'Walks (BB)', 65)],
    compute: ({ ab, h, d, t, hr, bb }) => {
      const tb = h + d + 2 * t + 3 * hr;
      const rc = div((h + bb) * tb, ab + bb);
      const outs = ab - h;
      return [
        { label: 'Runs created', value: rc, fmt: 'dec1', primary: true },
        { label: 'Runs created per 27 outs', value: div(rc * 27, outs), fmt: 'dec2' },
        { label: 'Total bases', value: tb, fmt: 'int' },
      ];
    },
    formula: 'RC = (H + BB) × TB ÷ (AB + BB)',
    intro: 'Runs Created multiplies a hitter\'s ability to get on base by his ability to advance runners, divided by opportunities. This basic version is remarkably accurate at the team level and a great quick estimate for individuals. RC/27 tells you how many runs per game a lineup of nine copies of this player would score.',
    faq: [['How accurate is Runs Created?', 'For full team seasons, basic RC usually lands within about 5% of actual runs scored. More advanced versions add steals, HBP and situational hitting.']],
    related: ['woba', 'ops', 'total-bases', 'pythagorean-expectation'],
  },
  {
    slug: 'total-bases',
    category: 'hitting',
    name: 'Total Bases',
    title: 'Total Bases Calculator',
    description: 'Calculate total bases from singles, doubles, triples and home runs — useful for slugging, fantasy and prop bets.',
    inputs: [I('h', 'Hits (H)', 2), I('d', 'Doubles (2B)', 1), I('t', 'Triples (3B)', 0), I('hr', 'Home runs (HR)', 1)],
    compute: ({ h, d, t, hr }) => [
      { label: 'Total bases', value: (h - d - t - hr) + 2 * d + 3 * t + 4 * hr, fmt: 'int', primary: true },
      { label: 'Extra-base hits', value: d + t + hr, fmt: 'int' },
    ],
    formula: 'TB = 1B + 2×2B + 3×3B + 4×HR',
    intro: 'Total bases count every base a batter reaches through hits: one for a single up to four for a home run. Walks and stolen bases do not count. Total bases is the numerator of slugging percentage and a common fantasy category.',
    faq: [['Do walks count toward total bases?', 'No. Only hits produce total bases.']],
    related: ['slugging-percentage', 'isolated-power', 'runs-created', 'stat-pace'],
  },
  {
    slug: 'walk-and-strikeout-rate',
    category: 'hitting',
    name: 'BB% and K%',
    title: 'Walk Rate & Strikeout Rate Calculator (BB%, K%)',
    description: 'Calculate walk percentage (BB%), strikeout percentage (K%) and BB/K ratio per plate appearance for hitters or pitchers.',
    inputs: [I('bb', 'Walks (BB)', 60), I('k', 'Strikeouts (K)', 130), I('pa', 'Plate appearances (PA) or batters faced', 620)],
    compute: ({ bb, k, pa }) => [
      { label: 'Strikeout rate (K%)', value: div(k, pa), fmt: 'pct1', primary: true },
      { label: 'Walk rate (BB%)', value: div(bb, pa), fmt: 'pct1' },
      { label: 'K% − BB%', value: div(k - bb, pa), fmt: 'pct1' },
      { label: 'BB/K', value: div(bb, k), fmt: 'dec2' },
    ],
    formula: 'K% = K ÷ PA   ·   BB% = BB ÷ PA',
    intro: 'Per-plate-appearance rates are the cleanest way to describe plate discipline. They stabilize faster than almost any other stat, so they are among the first numbers analysts check early in a season. For pitchers, use batters faced: K% − BB% is one of the best simple indicators of pitching skill.',
    faq: [['What is a good strikeout rate for a hitter?', 'League average is about 22%. Under 15% is excellent contact; over 28% is a red flag unless it comes with big power.'], ['What is a good K−BB% for a pitcher?', 'About 14% is average for a starter. 20%+ is elite.']],
    related: ['on-base-percentage', 'pitcher-rate-stats', 'fip', 'babip'],
  },
  {
    slug: 'at-bats-per-home-run',
    category: 'hitting',
    name: 'AB per Home Run',
    title: 'At-Bats per Home Run Calculator (AB/HR)',
    description: 'Calculate at-bats per home run and home run rate per plate appearance to compare power hitters fairly.',
    inputs: [I('ab', 'At-bats (AB)', 560), I('hr', 'Home runs (HR)', 40), I('pa', 'Plate appearances (PA)', 650)],
    compute: ({ ab, hr, pa }) => [
      { label: 'At-bats per HR', value: div(ab, hr), fmt: 'dec1', primary: true },
      { label: 'HR per plate appearance', value: div(hr, pa), fmt: 'pct1' },
      { label: 'HR per 600 PA', value: div(hr * 600, pa), fmt: 'dec1' },
    ],
    formula: 'AB/HR = AB ÷ HR',
    intro: 'At-bats per home run tells you how often a hitter leaves the yard; lower is better. Babe Ruth\'s career mark was about 11.8 and Mark McGwire holds the career record near 10.6. Today, anything under 15 is elite power.',
    faq: [['What is a good AB/HR?', 'Under 15 is elite, 15–20 is strong power, and 25+ is about average for a regular.']],
    related: ['isolated-power', 'stat-pace', 'slugging-percentage', 'total-bases'],
  },
  {
    slug: 'stat-pace',
    category: 'hitting',
    name: 'Stat Pace',
    title: 'Home Run Pace Calculator (Any Stat, Full Season)',
    description: 'Project any stat over a full season: home run pace, hit pace, strikeout pace and more, based on games played so far.',
    inputs: [I('stat', 'Current total (e.g. HR)', 21), I('gp', 'Team games played', 70), I('season', 'Games in season', 162)],
    compute: ({ stat, gp, season }) => [
      { label: 'Full-season pace', value: div(stat * season, gp), fmt: 'dec1', primary: true },
      { label: 'Per game', value: div(stat, gp), fmt: 'dec2' },
      { label: 'Remaining at current rate', value: div(stat * (season - gp), gp), fmt: 'dec1' },
    ],
    formula: 'Pace = Current total × (Season games ÷ Games played)',
    intro: 'Pace projects a running total over a full schedule at the current rate. Use team games played (not the player\'s) if you want a pace that accounts for missed games, or the player\'s games for a per-game rate. Early-season paces regress heavily — treat April numbers with care.',
    faq: [['Should I use player games or team games?', 'Team games gives the realistic season total if the player keeps missing time at the same rate. Player games tells you the pace if he plays every game from here on.']],
    related: ['at-bats-per-home-run', 'total-bases', 'hits-needed-for-average', 'magic-number'],
  },
  {
    slug: 'hits-needed-for-average',
    category: 'hitting',
    name: 'Hits Needed for Average',
    title: 'Hits Needed to Reach a Batting Average Calculator',
    description: 'Find out how many hits a player needs to reach .300 (or any target average) over his remaining at-bats.',
    inputs: [I('h', 'Current hits (H)', 140), I('ab', 'Current at-bats (AB)', 480), I('rem', 'Remaining at-bats', 80), I('target', 'Target average', 0.3, { step: 0.001 })],
    compute: ({ h, ab, rem, target }) => {
      const need = Math.max(0, Math.ceil(target * (ab + rem) - h - 1e-9));
      return [
        { label: 'Hits needed', value: need, fmt: 'int', primary: true },
        { label: 'Required average the rest of the way', value: div(need, rem), fmt: 'avg' },
        { label: 'Current average', value: div(h, ab), fmt: 'avg' },
      ];
    },
    formula: 'Hits needed = ⌈Target × (AB + Remaining AB) − H⌉',
    intro: 'Chasing .300 in September? This calculator shows exactly how many hits are needed in the remaining at-bats to finish at or above a target average, and the batting average required to get there.',
    faq: [['What if the required average is over 1.000?', 'Then the target is mathematically out of reach in the at-bats remaining.']],
    related: ['batting-average', 'stat-pace', 'on-base-percentage', 'babip'],
  },
  {
    slug: 'secondary-average',
    category: 'hitting',
    name: 'Secondary Average',
    title: 'Secondary Average Calculator (SecA)',
    description: 'Calculate Bill James\'s secondary average: extra bases, walks and net steals per at-bat — the value batting average misses.',
    inputs: [I('ab', 'At-bats (AB)', 550), I('h', 'Hits (H)', 150), I('d', 'Doubles (2B)', 30), I('t', 'Triples (3B)', 3), I('hr', 'Home runs (HR)', 25), I('bb', 'Walks (BB)', 70), I('sb', 'Stolen bases (SB)', 15), I('cs', 'Caught stealing (CS)', 4)],
    compute: ({ ab, h, d, t, hr, bb, sb, cs }) => {
      const tb = h + d + 2 * t + 3 * hr;
      return [{ label: 'Secondary average', value: div(tb - h + bb + sb - cs, ab), fmt: 'avg', primary: true }];
    },
    formula: 'SecA = (TB − H + BB + SB − CS) ÷ AB',
    intro: 'Secondary average captures everything batting average ignores: extra bases on hits, walks, and net stolen bases. League secondary average usually lands near league batting average, so you can read the two side by side.',
    faq: [['What is a good secondary average?', 'Roughly .250 is average; .350+ is excellent and .400+ is elite.']],
    related: ['isolated-power', 'on-base-percentage', 'stolen-base-percentage', 'runs-created'],
  },

  // ───────────────────────── PITCHING ─────────────────────────
  {
    slug: 'era',
    category: 'pitching',
    name: 'ERA',
    title: 'ERA Calculator — Earned Run Average',
    description: 'Calculate earned run average from earned runs and innings pitched. Handles baseball innings notation like 6.2 (6⅔ innings).',
    inputs: [I('er', 'Earned runs (ER)', 62), I('ip', 'Innings pitched (IP)', 180.1, { step: 0.1, ip: true })],
    compute: ({ er, ip }) => [{ label: 'ERA', value: div(9 * er, parseIP(ip)), fmt: 'dec2', primary: true }],
    formula: 'ERA = 9 × ER ÷ IP',
    intro: 'Earned run average is the number of earned runs a pitcher allows per nine innings. Enter innings exactly as they appear in box scores — 180.1 means 180⅓ innings and 6.2 means 6⅔. Runs that score because of errors or passed balls are unearned and are excluded.',
    scale: { metric: 0, lowerIsBetter: true, rows: [['Elite', 'under 2.75', 2.75], ['Great', '3.25', 3.25], ['Above average', '3.75', 3.75], ['Average', '4.10', 4.10], ['Below average', '4.50', 4.50], ['Poor', '5.00+', Infinity]] },
    faq: [['What does 6.2 innings mean?', 'Six innings and two outs, or 6⅔ innings. Each out is one-third of an inning, which is why you never see .3 in innings notation.'], ['Why is ERA multiplied by 9?', 'To express runs allowed per nine-inning game.']],
    related: ['era-plus', 'fip', 'whip', 'innings-pitched'],
  },
  {
    slug: 'whip',
    category: 'pitching',
    name: 'WHIP',
    title: 'WHIP Calculator — Walks + Hits per Inning Pitched',
    description: 'Calculate WHIP (walks plus hits per inning pitched) with proper innings notation. Includes a WHIP rating scale.',
    inputs: [I('bb', 'Walks (BB)', 50), I('h', 'Hits allowed (H)', 160), I('ip', 'Innings pitched (IP)', 180.2, { step: 0.1, ip: true })],
    compute: ({ bb, h, ip }) => [{ label: 'WHIP', value: div(bb + h, parseIP(ip)), fmt: 'dec2', primary: true }],
    formula: 'WHIP = (BB + H) ÷ IP',
    intro: 'WHIP measures how many baserunners a pitcher allows per inning through walks and hits. Hit batters and errors are not included. It is one of the standard 5×5 fantasy categories.',
    scale: { metric: 0, lowerIsBetter: true, rows: [['Elite', 'under 1.00', 1.0], ['Great', '1.10', 1.10], ['Above average', '1.20', 1.20], ['Average', '1.30', 1.30], ['Below average', '1.40', 1.40], ['Poor', '1.50+', Infinity]] },
    faq: [['Does WHIP include hit batters?', 'No — only walks and hits. Intentional walks do count as walks.']],
    related: ['era', 'fip', 'pitcher-rate-stats', 'innings-pitched'],
  },
  {
    slug: 'fip',
    category: 'pitching',
    name: 'FIP',
    title: 'FIP Calculator — Fielding Independent Pitching',
    description: 'Calculate FIP from home runs, walks, hit batters, strikeouts and innings. Scaled to ERA so you can compare directly.',
    inputs: [I('hr', 'Home runs allowed (HR)', 20), I('bb', 'Walks (BB)', 50), I('hbp', 'Hit batters (HBP)', 6), I('k', 'Strikeouts (K)', 190), I('ip', 'Innings pitched (IP)', 180, { step: 0.1, ip: true }), I('c', 'FIP constant', 3.1, { step: 0.01 })],
    compute: ({ hr, bb, hbp, k, ip, c }) => [{ label: 'FIP', value: div(13 * hr + 3 * (bb + hbp) - 2 * k, parseIP(ip)) + c, fmt: 'dec2', primary: true }],
    formula: 'FIP = (13×HR + 3×(BB + HBP) − 2×K) ÷ IP + constant',
    intro: 'FIP estimates what a pitcher\'s ERA should have been based only on outcomes he controls — strikeouts, walks, hit batters and home runs — removing the influence of defense and luck on balls in play. The constant (usually 3.0–3.2) scales FIP to league ERA for the season.',
    scale: { metric: 0, lowerIsBetter: true, rows: [['Elite', 'under 2.90', 2.90], ['Great', '3.30', 3.30], ['Above average', '3.75', 3.75], ['Average', '4.10', 4.10], ['Below average', '4.50', 4.50], ['Poor', '5.00+', Infinity]] },
    faq: [['What FIP constant should I use?', 'It is set each season so league FIP equals league ERA; it has been between about 3.0 and 3.2 in recent years. 3.10 is a safe default.'], ['ERA much higher than FIP — what does it mean?', 'Often bad luck or poor defense. Pitchers with a big ERA−FIP gap tend to see their ERA move toward their FIP.']],
    related: ['era', 'babip', 'lob-percentage', 'walk-and-strikeout-rate'],
  },
  {
    slug: 'era-plus',
    category: 'pitching',
    name: 'ERA+',
    title: 'ERA+ Calculator (Adjusted ERA)',
    description: 'Calculate ERA+ by comparing a pitcher\'s ERA to the league average, with optional park factor. 100 is average, higher is better.',
    inputs: [I('era', 'Pitcher ERA', 3.2, { step: 0.01 }), I('lgera', 'League ERA', 4.1, { step: 0.01 }), I('pf', 'Park factor (100 = neutral)', 100)],
    compute: ({ era, lgera, pf }) => [{ label: 'ERA+', value: 100 * div(lgera * (pf > 0 ? pf / 100 : 1), era), fmt: 'plus', primary: true }],
    formula: 'ERA+ = 100 × (lgERA × PF) ÷ ERA',
    intro: 'ERA+ adjusts ERA for the league and ballpark so pitchers from different eras and parks can be compared. Unlike ERA, higher is better: 150 means the pitcher was 50% better than league average.',
    scale: { metric: 0, rows: [['Elite', '160+', 160], ['Great', '130', 130], ['Above average', '110', 110], ['Average', '100', 100], ['Below average', '90', 90], ['Poor', '80 or less', 0]] },
    faq: [['What is the best single-season ERA+?', 'Tim Keefe\'s 293 in 1880 and Pedro Martinez\'s 291 in 2000 top the list among qualified pitchers.']],
    related: ['era', 'fip', 'ops-plus', 'whip'],
  },
  {
    slug: 'pitcher-rate-stats',
    category: 'pitching',
    name: 'K/9, BB/9, HR/9',
    title: 'K/9, BB/9, HR/9 & K/BB Calculator',
    description: 'Calculate strikeouts per nine (K/9), walks per nine (BB/9), hits per nine, home runs per nine and strikeout-to-walk ratio.',
    inputs: [I('k', 'Strikeouts (K)', 200), I('bb', 'Walks (BB)', 50), I('h', 'Hits allowed (H)', 150), I('hr', 'Home runs allowed (HR)', 20), I('ip', 'Innings pitched (IP)', 185.1, { step: 0.1, ip: true })],
    compute: ({ k, bb, h, hr, ip }) => {
      const inn = parseIP(ip);
      return [
        { label: 'K/9', value: div(9 * k, inn), fmt: 'dec2', primary: true },
        { label: 'BB/9', value: div(9 * bb, inn), fmt: 'dec2' },
        { label: 'H/9', value: div(9 * h, inn), fmt: 'dec2' },
        { label: 'HR/9', value: div(9 * hr, inn), fmt: 'dec2' },
        { label: 'K/BB', value: div(k, bb), fmt: 'dec2' },
      ];
    },
    formula: 'K/9 = 9 × K ÷ IP   ·   BB/9 = 9 × BB ÷ IP   ·   K/BB = K ÷ BB',
    intro: 'Per-nine rates express how many strikeouts, walks, hits or homers a pitcher allows in a full game\'s worth of innings. K/BB (strikeout-to-walk ratio) is a quick read on command; 3.0 or better is strong.',
    faq: [['K/9 or K%?', 'K% (per batter faced) is better because pitchers who allow lots of baserunners face more batters per inning, inflating K/9. Both are shown on our BB% & K% calculator.']],
    related: ['walk-and-strikeout-rate', 'fip', 'whip', 'era'],
  },
  {
    slug: 'lob-percentage',
    category: 'pitching',
    name: 'LOB%',
    title: 'LOB% Calculator — Left On Base Percentage',
    description: 'Calculate a pitcher\'s strand rate (LOB%) to see whether his ERA is being helped or hurt by sequencing luck.',
    inputs: [I('h', 'Hits allowed (H)', 160), I('bb', 'Walks (BB)', 55), I('hbp', 'Hit batters (HBP)', 6), I('r', 'Runs allowed (R)', 75), I('hr', 'Home runs allowed (HR)', 22)],
    compute: ({ h, bb, hbp, r, hr }) => [{ label: 'LOB%', value: div(h + bb + hbp - r, h + bb + hbp - 1.4 * hr), fmt: 'pct1', primary: true }],
    formula: 'LOB% = (H + BB + HBP − R) ÷ (H + BB + HBP − 1.4×HR)',
    intro: 'Strand rate is the share of baserunners a pitcher keeps from scoring. League average is about 72%. Elite strikeout pitchers can sustain 75–80%, but extreme values usually regress — a key reason ERA fluctuates year to year.',
    scale: { metric: 0, rows: [['Very high (regression risk)', '80%+', 0.80], ['High', '76%', 0.76], ['Average', '72%', 0.72], ['Low', '68%', 0.68], ['Very low (likely unlucky)', '65% or less', 0]] },
    faq: [['Why subtract 1.4 × HR?', 'Home runs clear the bases and the batter himself scores, so they are removed from the pool of runners who could have been stranded.']],
    related: ['fip', 'babip', 'era', 'whip'],
  },
  {
    slug: 'game-score',
    category: 'pitching',
    name: 'Game Score',
    title: 'Game Score Calculator (Bill James)',
    description: 'Calculate Bill James\'s Game Score for any start: rate a pitching performance on a 0–100 scale from its box score line.',
    inputs: [I('ip', 'Innings pitched (IP)', 7, { step: 0.1, ip: true }), I('h', 'Hits (H)', 4), I('r', 'Runs (R)', 1), I('er', 'Earned runs (ER)', 1), I('bb', 'Walks (BB)', 2), I('k', 'Strikeouts (K)', 9)],
    compute: ({ ip, h, r, er, bb, k }) => {
      const inn = parseIP(ip);
      const outs = Math.round(inn * 3);
      const fullInningsAfter4 = Math.max(0, Math.floor(inn + 1e-9) - 4);
      const gs = 50 + outs + 2 * fullInningsAfter4 + k - 2 * h - 4 * er - 2 * (r - er) - bb;
      return [{ label: 'Game Score', value: gs, fmt: 'int', primary: true }, { label: 'Outs recorded', value: outs, fmt: 'int' }];
    },
    formula: 'GS = 50 + outs + 2×(full innings after the 4th) + K − 2×H − 4×ER − 2×unearned R − BB',
    intro: 'Game Score rates a single start. 50 is a decent outing, 70+ is a gem, and 90+ is historic. Kerry Wood\'s 20-strikeout, one-hit shutout in 1998 scored a 105 — the highest ever for a nine-inning game.',
    scale: { metric: 0, rows: [['Historic', '90+', 90], ['Dominant', '75', 75], ['Very good', '60', 60], ['Average', '50', 50], ['Rough', '35', 35], ['Disaster', 'under 35', -Infinity]] },
    faq: [['What is a perfect Game Score?', 'There is no hard maximum, but a 27-strikeout perfect game would score 114.']],
    related: ['era', 'innings-pitched', 'pitcher-rate-stats', 'whip'],
  },
  {
    slug: 'innings-pitched',
    category: 'pitching',
    name: 'Innings Pitched Converter',
    title: 'Innings Pitched Converter (Outs, Thirds & Decimals)',
    description: 'Convert baseball innings notation (6.1, 6.2) to outs and true decimals, and add innings together correctly.',
    inputs: [I('a', 'Innings (notation)', 6.2, { step: 0.1, ip: true }), I('b', 'Add innings (notation)', 5.2, { step: 0.1, ip: true })],
    compute: ({ a, b }) => {
      const x = parseIP(a), y = parseIP(b);
      return [
        { label: 'Total innings (notation)', value: x + y, fmt: 'ip', primary: true },
        { label: 'Total as a true decimal', value: x + y, fmt: 'dec2' },
        { label: 'Total outs', value: Math.round((x + y) * 3), fmt: 'int' },
        { label: 'First entry as decimal', value: x, fmt: 'dec2' },
      ];
    },
    formula: 'Decimal innings = whole innings + outs ÷ 3   (6.2 → 6.667)',
    intro: 'In box scores the digit after the decimal point counts outs, not tenths: 6.1 is 6⅓ innings and 6.2 is 6⅔. That means you cannot add innings like normal decimals — 6.2 + 5.2 is 12.1, not 11.4. This converter does the math correctly.',
    faq: [['Why is there never a .3?', 'Three outs complete the inning, so 6.3 would be written as 7.0.']],
    related: ['era', 'whip', 'pitcher-rate-stats', 'game-score'],
  },

  // ───────────────────────── TEAM ─────────────────────────
  {
    slug: 'pythagorean-expectation',
    category: 'team',
    name: 'Pythagorean Record',
    title: 'Pythagorean Win Expectation Calculator',
    description: 'Calculate a team\'s Pythagorean expected winning percentage and record from runs scored and allowed (Pythagenpat & classic 1.83 exponent).',
    inputs: [I('rs', 'Runs scored (RS)', 780), I('ra', 'Runs allowed (RA)', 690), I('g', 'Games played', 162), I('w', 'Actual wins (optional)', 0)],
    compute: ({ rs, ra, g, w }) => {
      const x = 1.83;
      const pct = div(rs ** x, rs ** x + ra ** x);
      const rpg = div(rs + ra, g);
      const xp = rpg ** 0.287;
      const pp = div(rs ** xp, rs ** xp + ra ** xp);
      const out = [
        { label: 'Expected winning %', value: pct, fmt: 'avg', primary: true },
        { label: 'Expected wins', value: pct * g, fmt: 'dec1' },
        { label: 'Expected losses', value: (1 - pct) * g, fmt: 'dec1' },
        { label: 'Pythagenpat winning %', value: pp, fmt: 'avg' },
        { label: 'Run differential', value: rs - ra, fmt: 'int' },
      ];
      if (w > 0) out.push({ label: 'Wins above expectation (luck)', value: w - pct * g, fmt: 'dec1' });
      return out;
    },
    formula: 'Win% = RS^1.83 ÷ (RS^1.83 + RA^1.83)',
    intro: 'Bill James noticed that a team\'s winning percentage closely follows the ratio of runs scored to runs allowed. Teams that beat their Pythagorean record by many games — usually thanks to one-run wins and bullpen luck — tend to regress the next season. Pythagenpat uses a dynamic exponent based on the run environment for a slightly better fit.',
    faq: [['Why 1.83 instead of 2?', 'James\'s original formula used 2. Later research found 1.83 fits MLB history more accurately.'], ['How many runs is a win worth?', 'Roughly 10 runs of run differential equal one win in a typical run environment.']],
    related: ['magic-number', 'winning-percentage', 'runs-created', 'stat-pace'],
  },
  {
    slug: 'magic-number',
    category: 'team',
    name: 'Magic Number',
    title: 'Magic Number Calculator (and Elimination Number)',
    description: 'Calculate the magic number to clinch a division or wild card — and the elimination (tragic) number for the trailing team.',
    inputs: [I('season', 'Games in season', 162), I('wl', 'Leader wins', 90), I('lt', 'Trailing team losses', 66)],
    compute: ({ season, wl, lt }) => [{ label: 'Magic number', value: Math.max(0, season + 1 - wl - lt), fmt: 'int', primary: true }],
    formula: 'Magic number = Games in season + 1 − Leader wins − Trailing team losses',
    intro: 'The magic number is the combination of leader wins and trailing-team losses needed to clinch. Every leader win or trailing-team loss reduces it by one; when it hits zero, the race is over. Seen from the other side, the same number is the trailing team\'s elimination ("tragic") number. Tiebreakers can lower it by one — the +1 assumes the leader must finish strictly ahead.',
    faq: [['What if the teams play each other?', 'A head-to-head win by the leader counts twice: it adds a leader win and a trailing-team loss.'], ['Does the magic number account for tiebreakers?', 'No. If the leader owns the tiebreaker, subtract one, because finishing tied is enough.']],
    related: ['games-behind', 'winning-percentage', 'pythagorean-expectation', 'stat-pace'],
  },
  {
    slug: 'games-behind',
    category: 'team',
    name: 'Games Behind',
    title: 'Games Behind Calculator (GB)',
    description: 'Calculate how many games back a team is in the standings from both teams\' wins and losses.',
    inputs: [I('wl', 'Leader wins', 88), I('ll', 'Leader losses', 60), I('wt', 'Trailing team wins', 83), I('lt', 'Trailing team losses', 64)],
    compute: ({ wl, ll, wt, lt }) => [
      { label: 'Games behind', value: ((wl - wt) + (lt - ll)) / 2, fmt: 'dec1', primary: true },
      { label: 'Leader win %', value: div(wl, wl + ll), fmt: 'avg' },
      { label: 'Trailing team win %', value: div(wt, wt + lt), fmt: 'avg' },
    ],
    formula: 'GB = ((Leader W − Team W) + (Team L − Leader L)) ÷ 2',
    intro: 'Games behind averages the gap in wins and the gap in losses. A half game appears when the teams have played a different number of games. Because it ignores games remaining, winning percentage ultimately decides the standings.',
    faq: [['Can a team lead while being "behind"?', 'Yes — if it has a higher winning percentage after playing fewer games, the standings can show a negative games-behind value.']],
    related: ['magic-number', 'winning-percentage', 'pythagorean-expectation', 'stat-pace'],
  },
  {
    slug: 'winning-percentage',
    category: 'team',
    name: 'Winning Percentage',
    title: 'Winning Percentage Calculator',
    description: 'Calculate winning percentage from wins, losses and ties, plus the full-season pace over 162 games.',
    inputs: [I('w', 'Wins', 50), I('l', 'Losses', 38), I('t', 'Ties', 0), I('season', 'Games in season', 162)],
    compute: ({ w, l, t, season }) => {
      const pct = div(w + t / 2, w + l + t);
      return [
        { label: 'Winning percentage', value: pct, fmt: 'avg', primary: true },
        { label: 'Full-season win pace', value: pct * season, fmt: 'dec1' },
        { label: 'Games over .500', value: w - l, fmt: 'int' },
      ];
    },
    formula: 'Win% = (W + ½T) ÷ (W + L + T)',
    intro: 'Winning percentage is wins divided by games played, written baseball-style to three decimals (.568). Ties — rare in modern MLB but common in youth leagues — count as half a win.',
    faq: [['How many wins does it take to make the playoffs?', 'Typically 87–90 wins (.537–.556) for a wild card in a 162-game season, though it varies year to year.']],
    related: ['pythagorean-expectation', 'games-behind', 'magic-number', 'stat-pace'],
  },

  // ───────────────────────── FIELDING / RUNNING ─────────────────────────
  {
    slug: 'fielding-percentage',
    category: 'fielding',
    name: 'Fielding Percentage',
    title: 'Fielding Percentage & Range Factor Calculator',
    description: 'Calculate fielding percentage from putouts, assists and errors, plus range factor per nine innings and per game.',
    inputs: [I('po', 'Putouts (PO)', 230), I('a', 'Assists (A)', 410), I('e', 'Errors (E)', 12), I('inn', 'Innings in the field', 1250, { step: 0.1, ip: true }), I('g', 'Games', 145)],
    compute: ({ po, a, e, inn, g }) => [
      { label: 'Fielding percentage', value: div(po + a, po + a + e), fmt: 'avg', primary: true },
      { label: 'Range factor / 9 innings', value: div(9 * (po + a), parseIP(inn)), fmt: 'dec2' },
      { label: 'Range factor / game', value: div(po + a, g), fmt: 'dec2' },
    ],
    formula: 'FPCT = (PO + A) ÷ (PO + A + E)   ·   RF/9 = 9 × (PO + A) ÷ Innings',
    intro: 'Fielding percentage is the share of chances a fielder handles cleanly. It ignores range — a fielder who reaches fewer balls makes fewer errors — so pair it with range factor, which counts successful plays per nine innings.',
    faq: [['What is a good fielding percentage?', 'It depends heavily on position: first basemen sit near .995, while shortstops around .975 are solid.']],
    related: ['stolen-base-percentage', 'innings-pitched', 'game-score', 'winning-percentage'],
  },
  {
    slug: 'stolen-base-percentage',
    category: 'fielding',
    name: 'Stolen Base %',
    title: 'Stolen Base Percentage Calculator (SB%)',
    description: 'Calculate stolen base success rate and net steals, and compare against the roughly 72% break-even rate.',
    inputs: [I('sb', 'Stolen bases (SB)', 30), I('cs', 'Caught stealing (CS)', 6), I('be', 'Break-even rate', 0.72, { step: 0.01 })],
    compute: ({ sb, cs, be }) => {
      const pct = div(sb, sb + cs);
      return [
        { label: 'Stolen base success rate', value: pct, fmt: 'pct1', primary: true },
        { label: 'Net steals (SB − CS)', value: sb - cs, fmt: 'int' },
        { label: 'Attempts above break-even', value: sb - be * (sb + cs), fmt: 'dec1' },
      ];
    },
    formula: 'SB% = SB ÷ (SB + CS)',
    intro: 'A caught stealing costs about twice as many runs as a successful steal gains, so runners need to succeed roughly 70–75% of the time to help their team. Since the 2023 rule changes (bigger bases, pickoff limits) league success rates have climbed near 80%.',
    faq: [['What is the break-even stolen base rate?', 'Historically about 70–75% depending on the run environment and base-out state. 72% is a reasonable default.']],
    related: ['secondary-average', 'fielding-percentage', 'runs-created', 'stat-pace'],
  },
  {
    slug: 'caught-stealing-percentage',
    category: 'fielding',
    name: 'Caught Stealing % (Catchers)',
    title: 'Caught Stealing Percentage Calculator (Catcher CS%)',
    description: 'Calculate a catcher\'s caught stealing percentage (CS%) — the share of stolen base attempts he throws out — with a rating scale.',
    inputs: [I('cs', 'Runners caught stealing (CS)', 22), I('sb', 'Stolen bases allowed (SB)', 68)],
    compute: ({ cs, sb }) => [
      { label: 'Caught stealing %', value: div(cs, cs + sb), fmt: 'pct1', primary: true },
      { label: 'Attempts against', value: cs + sb, fmt: 'int' },
    ],
    formula: 'CS% = CS ÷ (CS + SB)',
    intro: 'Caught stealing percentage is the share of stolen base attempts a catcher stops. It also depends on the pitchers\' ability to hold runners, so it is a team stat as much as a catcher stat. League CS% fell to around 20% after the 2023 rule changes made stealing easier.',
    scale: { metric: 0, rows: [['Elite', '35%+', 0.35], ['Great', '28%', 0.28], ['Above average', '23%', 0.23], ['Average', '19%', 0.19], ['Below average', '15%', 0.15], ['Poor', 'under 15%', 0]] },
    faq: [['Do pickoffs count?', 'Runners picked off do not count as caught stealing unless they try to advance during the play and are thrown out. Most sites track pickoffs separately.']],
    related: ['stolen-base-percentage', 'fielding-percentage', 'secondary-average', 'game-score'],
  },
  {
    slug: 'power-speed-number',
    category: 'hitting',
    name: 'Power-Speed Number',
    title: 'Power-Speed Number Calculator (Bill James)',
    description: 'Calculate Bill James\'s Power-Speed Number, the harmonic mean of home runs and stolen bases that rewards true 30-30 and 40-40 players.',
    inputs: [I('hr', 'Home runs (HR)', 41), I('sb', 'Stolen bases (SB)', 73)],
    compute: ({ hr, sb }) => [{ label: 'Power-Speed Number', value: div(2 * hr * sb, hr + sb), fmt: 'dec1', primary: true }],
    formula: 'PSN = 2 × HR × SB ÷ (HR + SB)',
    intro: 'The Power-Speed Number is the harmonic mean of home runs and stolen bases, so it is only high when a player excels at both. A 30-30 season produces a PSN of exactly 30; a 50-homer, 2-steal slugger scores under 4. Ronald Acuña Jr.\'s 41-homer, 73-steal 2023 season produced a PSN of 52.5.',
    scale: { metric: 0, rows: [['Historic', '45+', 45], ['Elite (40-40 range)', '38', 38], ['30-30 caliber', '30', 30], ['Strong', '22', 22], ['Average regular', '12', 12], ['Low', 'under 12', 0]] },
    faq: [['Why a harmonic mean?', 'It punishes imbalance. Averaging 50 homers and 0 steals normally would give 25, but the harmonic mean gives 0 — the player has no speed component at all.']],
    related: ['at-bats-per-home-run', 'stolen-base-percentage', 'isolated-power', 'secondary-average'],
  },
  {
    slug: 'pitches-per-inning',
    category: 'pitching',
    name: 'Pitches per Inning',
    title: 'Pitches per Inning Calculator (P/IP & P/PA)',
    description: 'Calculate pitches per inning and pitches per batter to measure a pitcher\'s efficiency and project how deep he can go into games.',
    inputs: [I('p', 'Pitches thrown', 98), I('ip', 'Innings pitched (IP)', 6.1, { step: 0.1, ip: true }), I('bf', 'Batters faced', 25), I('limit', 'Pitch limit', 100)],
    compute: ({ p, ip, bf, limit }) => {
      const inn = parseIP(ip);
      const ppi = div(p, inn);
      return [
        { label: 'Pitches per inning', value: ppi, fmt: 'dec1', primary: true },
        { label: 'Pitches per batter', value: div(p, bf), fmt: 'dec2' },
        { label: 'Projected innings at pitch limit', value: div(limit, ppi), fmt: 'ip' },
      ];
    },
    formula: 'P/IP = Pitches ÷ IP   ·   P/PA = Pitches ÷ Batters faced',
    intro: 'Efficient pitchers get outs quickly. Around 15–16 pitches per inning is typical for a starter; at 15 per inning a 100-pitch limit gets you through six and two-thirds. Pitches per plate appearance sits near 3.9 league-wide.',
    scale: { metric: 0, lowerIsBetter: true, rows: [['Very efficient', 'under 14', 14], ['Efficient', '15', 15], ['Average', '16', 16], ['Inefficient', '17.5', 17.5], ['Laboring', '18+', Infinity]] },
    faq: [['How many pitches per inning is good?', 'Under 15 is efficient. Over 17 usually means deep counts, walks or lots of foul balls, and an early exit.']],
    related: ['innings-pitched', 'game-score', 'pitcher-rate-stats', 'whip'],
  },
  {
    slug: 'era-needed',
    category: 'pitching',
    name: 'ERA Needed',
    title: 'ERA Needed Calculator — Max Earned Runs for a Target ERA',
    description: 'Find the most earned runs a pitcher can allow over his remaining innings to finish the season at or under a target ERA.',
    inputs: [I('er', 'Current earned runs (ER)', 55), I('ip', 'Current innings (IP)', 160.2, { step: 0.1, ip: true }), I('rem', 'Remaining innings', 30, { step: 0.1, ip: true }), I('target', 'Target ERA', 3, { step: 0.01 })],
    compute: ({ er, ip, rem, target }) => {
      const a = parseIP(ip), b = parseIP(rem);
      const maxEr = Math.floor((target * (a + b)) / 9 - er + 1e-9);
      return [
        { label: 'Max earned runs allowed', value: maxEr, fmt: 'int', primary: true },
        { label: 'Required ERA the rest of the way', value: div(9 * Math.max(0, maxEr), b), fmt: 'dec2' },
        { label: 'Current ERA', value: div(9 * er, a), fmt: 'dec2' },
      ];
    },
    formula: 'Max ER = ⌊Target ERA × (IP + Remaining IP) ÷ 9 − ER⌋',
    intro: 'Chasing a sub-3.00 ERA or the ERA title? This calculator shows how many earned runs a pitcher can still give up over his remaining innings and the ERA he must post the rest of the way. A negative answer means the target is out of reach even with scoreless innings.',
    faq: [['What if the result is negative?', 'Then even perfect, scoreless innings would not bring the ERA down to the target in the innings remaining.']],
    related: ['era', 'innings-pitched', 'era-plus', 'hits-needed-for-average'],
  },
];

export const bySlug = Object.fromEntries(calcs.map((c) => [c.slug, c]));

/** Default input values as an object (used for examples and tests). */
export function defaults(calc) {
  return Object.fromEntries(calc.inputs.map((i) => [i.id, Number(i.value)]));
}
