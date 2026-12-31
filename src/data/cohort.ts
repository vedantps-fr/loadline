import type { DailyPlayerLog, DatasetBundle, PlayerMeta, UpcomingSlateGame } from "../types";
import { engineerPlayerSeries, FEATURE_KEYS_SAFE } from "../engine/features";

/**
 * Deterministic PRNG (Mulberry32) so the published 12-player × 84-day (1,008 player-day)
 * basketball tracking + wellness cohort is 100% reproducible, unit-testable, and free of
 * non-deterministic drift across builds.
 *
 * This is a synthetic demonstration cohort, calibrated to published team-sport load-monitoring
 * and basketball soft-tissue injury literature:
 *  - Williams et al. (2017) Br J Sports Med — EWMA vs rolling ACWR in team-sport load monitoring
 *  - Lolli et al. (2019) Br J Sports Med — Mathematical coupling artifact in 7:28 rolling ACWR
 *  - Foster (1998) Med Sci Sports Exerc — Session-RPE training load, monotony, and strain
 *  - Teramoto et al. (2017) / Lewis (2018) J Athl Train — NBA back-to-back, schedule density,
 *    travel/circadian disruption, and non-contact lower-extremity injury incidence
 *
 * The cohort contains two deliberate late-window (Days 77–83) workload storylines so coaches can
 * inspect real minute-cap decisions before Day 84 (a road Back-to-Back vs BOS):
 *  - #4 Marcus Vance (PG, 29, 2 prior soft-tissue events): 42 mpg + OT + B2B + full practices
 *  - #23 Darius Mercer (SF, 31, 3 prior events): 39.5 mpg + road travel + 4-in-6 congestion
 *  - #7 Tomas Lindqvist (SG, 23): thrust from 22 mpg bench role to 38 mpg starter minutes
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rng: () => number, mean = 0, sd = 1): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * sd;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function addDays(isoStart: string, offset: number): string {
  const [y, m, d] = isoStart.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offset));
  return dt.toISOString().slice(0, 10);
}

function sigmoid(z: number): number {
  if (z >= 35) return 1 - 1e-15;
  if (z <= -35) return 1e-15;
  return 1 / (1 + Math.exp(-z));
}

export const ROSTER: PlayerMeta[] = [
  {
    id: "p01",
    name: "Marcus Vance",
    jersey: 4,
    position: "PG",
    age: 29,
    heightCm: 191,
    weightKg: 88,
    role: "Primary Creator",
    priorSoftTissueEvents: 2,
    baselineMinutes: 35,
    usageRate: 0.31,
  },
  {
    id: "p02",
    name: "Jalen Sato",
    jersey: 11,
    position: "SG",
    age: 25,
    heightCm: 196,
    weightKg: 93,
    role: "Point-of-Attack Guard",
    priorSoftTissueEvents: 1,
    baselineMinutes: 33,
    usageRate: 0.21,
  },
  {
    id: "p03",
    name: "Darius Mercer",
    jersey: 23,
    position: "SF",
    age: 31,
    heightCm: 201,
    weightKg: 102,
    role: "Two-Way Wing",
    priorSoftTissueEvents: 3,
    baselineMinutes: 34,
    usageRate: 0.24,
  },
  {
    id: "p04",
    name: "Nikola Kovac",
    jersey: 17,
    position: "PF",
    age: 27,
    heightCm: 208,
    weightKg: 111,
    role: "Stretch Big",
    priorSoftTissueEvents: 0,
    baselineMinutes: 31,
    usageRate: 0.22,
  },
  {
    id: "p05",
    name: "Amari Okafor",
    jersey: 42,
    position: "C",
    age: 26,
    heightCm: 213,
    weightKg: 116,
    role: "Rim Anchor",
    priorSoftTissueEvents: 1,
    baselineMinutes: 29,
    usageRate: 0.18,
  },
  {
    id: "p06",
    name: "Tomas Lindqvist",
    jersey: 7,
    position: "SG",
    age: 23,
    heightCm: 198,
    weightKg: 91,
    role: "Sixth-Man Scorer",
    priorSoftTissueEvents: 1,
    baselineMinutes: 27,
    usageRate: 0.27,
  },
  {
    id: "p07",
    name: "Kendrick Brooks",
    jersey: 1,
    position: "PG",
    age: 22,
    heightCm: 188,
    weightKg: 84,
    role: "Point-of-Attack Guard",
    priorSoftTissueEvents: 0,
    baselineMinutes: 22,
    usageRate: 0.19,
  },
  {
    id: "p08",
    name: "Mateo Alvarez",
    jersey: 14,
    position: "SF",
    age: 28,
    heightCm: 203,
    weightKg: 99,
    role: "Two-Way Wing",
    priorSoftTissueEvents: 2,
    baselineMinutes: 26,
    usageRate: 0.17,
  },
  {
    id: "p09",
    name: "Caleb Hollins",
    jersey: 33,
    position: "PF",
    age: 32,
    heightCm: 206,
    weightKg: 109,
    role: "Rotation Forward",
    priorSoftTissueEvents: 2,
    baselineMinutes: 21,
    usageRate: 0.15,
  },
  {
    id: "p10",
    name: "Rohan Deshmukh",
    jersey: 9,
    position: "SG",
    age: 24,
    heightCm: 195,
    weightKg: 89,
    role: "Two-Way Wing",
    priorSoftTissueEvents: 0,
    baselineMinutes: 19,
    usageRate: 0.16,
  },
  {
    id: "p11",
    name: "Isaiah Boone",
    jersey: 55,
    position: "C",
    age: 30,
    heightCm: 211,
    weightKg: 118,
    role: "Rim Anchor",
    priorSoftTissueEvents: 1,
    baselineMinutes: 18,
    usageRate: 0.15,
  },
  {
    id: "p12",
    name: "Lucas Moreau",
    jersey: 20,
    position: "PF",
    age: 21,
    heightCm: 205,
    weightKg: 103,
    role: "Rotation Forward",
    priorSoftTissueEvents: 0,
    baselineMinutes: 15,
    usageRate: 0.16,
  },
];

interface ScheduleDay {
  isGame: boolean;
  opponent?: string;
  isAway: boolean;
  travelKm: number;
  tzShiftHours: number;
  overtime?: boolean;
}

const OPPONENTS = [
  "BOS", "MIL", "PHI", "NYK", "CLE", "MIA", "IND", "ORL",
  "DEN", "MIN", "OKC", "LAC", "DAL", "PHX", "SAC", "NOP",
];

function buildTeamSchedule(totalDays: number, rng: () => number): ScheduleDay[] {
  const days: ScheduleDay[] = [];
  let oppIdx = 0;

  // Realistic NBA-style 84-day (12-week) slate with ~43 games, including 8 back-to-backs
  // and two dense road trips culminating in a brutal closing 6-day stretch (4 games in 6 nights).
  const forcedGameDays = new Set<number>([
    1, 3, 5, 7, 8, // early B2B
    10, 12, 14, 16,
    18, 19, 21, 23, // B2B
    25, 27, 29, 30, // B2B
    33, 35, 37, 39,
    41, 42, 44, 46, // west-coast road swing + B2B
    48, 50, 52, 53, // B2B
    56, 58, 60, 62,
    64, 65, 67, 69, // B2B
    72, 74, 76,
    78, 79, 81, 83, // closing 4-in-6 condense + Day 84 road B2B
  ]);

  const roadBlocks = [
    { start: 7, end: 11 },
    { start: 18, end: 22 },
    { start: 41, end: 47 },
    { start: 64, end: 68 },
    { start: 79, end: 83 },
  ];

  for (let d = 0; d < totalDays; d++) {
    const isGame = forcedGameDays.has(d);
    const inRoad = roadBlocks.some((b) => d >= b.start && d <= b.end);
    const prevRoad = d > 0 && roadBlocks.some((b) => d - 1 >= b.start && d - 1 <= b.end);

    let travelKm = 0;
    let tzShiftHours = 0;
    if (isGame && inRoad) {
      travelKm = Math.round(650 + rng() * 1750);
      tzShiftHours = travelKm > 1700 ? 2 : travelKm > 1100 ? 1 : 0;
    } else if (!inRoad && prevRoad) {
      travelKm = Math.round(900 + rng() * 1200);
      tzShiftHours = 1;
    }

    if (isGame) {
      const opp = OPPONENTS[oppIdx % OPPONENTS.length];
      oppIdx++;
      days.push({
        isGame: true,
        opponent: opp,
        isAway: inRoad,
        travelKm,
        tzShiftHours,
        overtime: d === 42 || d === 81 || d === 83,
      });
    } else {
      days.push({
        isGame: false,
        isAway: inRoad,
        travelKm,
        tzShiftHours,
      });
    }
  }
  return days;
}

const EVENT_DESCRIPTIONS = [
  "Left hamstring grade-1 strain / tightness (missed 4 games)",
  "Right adductor / groin overload soreness (missed 3 games)",
  "Soleus / calf myofascial tightness (2-game minute restriction)",
  "Rectus femoris / quad deceleration strain (missed 5 games)",
  "Posterior chain acute tightness — pulled mid-3Q (missed 3 games)",
];

/**
 * Published standardized log-hazard weights for the synthetic data-generating process.
 * Order matches FEATURE_SPECS: [EWMA ACWR, 3-day Decel Spike, Foster Strain 7d,
 * Schedule Congestion, Soreness Above Baseline, Sleep & Travel Debt, Prior History & Age]
 */
const DATA_GENERATING_BETAS = [0.30, 0.22, 0.18, 0.16, 0.20, 0.16, 0.42];

export function buildDefaultDataset(): DatasetBundle {
  const rng = mulberry32(20270105);
  const totalDays = 84;
  const startIso = "2026-10-09";
  const schedule = buildTeamSchedule(totalDays, rng);

  // ---- Pass 1: simulate daily mechanical + physiological workload & wellness (labels pending) ----
  const byPlayer: Record<string, DailyPlayerLog[]> = {};

  for (const p of ROSTER) {
    const pLogs: DailyPlayerLog[] = [];
    let ewma7 = p.baselineMinutes * 16;
    let ewma28 = p.baselineMinutes * 15.5;
    let recoveryDebt = 0;

    for (let d = 0; d < totalDays; d++) {
      const s = schedule[d];
      const date = addDays(startIso, d);
      const isB2B = d > 0 && s.isGame && schedule[d - 1].isGame;

      let minutes = 0;
      let practiceMinutes = 0;

      // Historical overload blocks across the cohort (days 10..70) + late-window crunch (days 77..83)
      const isHistoricalSurge =
        (p.id === "p01" && ((d >= 16 && d <= 20) || (d >= 49 && d <= 53))) ||
        (p.id === "p02" && d >= 40 && d <= 45) ||
        (p.id === "p03" && ((d >= 23 && d <= 28) || (d >= 62 && d <= 66))) ||
        (p.id === "p05" && d >= 50 && d <= 54) ||
        (p.id === "p06" && d >= 32 && d <= 36) ||
        (p.id === "p08" && ((d >= 17 && d <= 22) || (d >= 56 && d <= 60))) ||
        (p.id === "p09" && ((d >= 27 && d <= 31) || (d >= 63 && d <= 67))) ||
        (p.id === "p11" && d >= 41 && d <= 45);

      const isLateCrunch = d >= 77 && (p.id === "p01" || p.id === "p03" || p.id === "p06");

      if (s.isGame) {
        let target = p.baselineMinutes + normal(rng, 0, 2.8);
        if (s.overtime && p.baselineMinutes >= 26) target += 6.5;
        if (isB2B && p.age >= 30 && d < 75 && !isHistoricalSurge) target -= 2.5;

        if (isHistoricalSurge) target += 9.5;

        // Late-window (days 77..83) pre-game crunch for current roster decisions
        if (p.id === "p01" && d >= 77) target = 39.0 + normal(rng, 0, 0.8);
        if (p.id === "p03" && d >= 77) target = 36.5 + normal(rng, 0, 0.8);
        if (p.id === "p06" && d >= 77) target = 33.5 + normal(rng, 0, 0.9); // 6th man -> 33.5 mpg starter load
        if (p.id === "p02" && d >= 79) target = 34.0 + normal(rng, 0, 0.9);
        if (p.id === "p04" && d >= 78) target = 28.5 + normal(rng, 0, 1.0);
        if (p.id === "p05" && d >= 78) target = 26.5 + normal(rng, 0, 1.0);

        minutes = Math.round(clamp(target, 8, 44) * 10) / 10;
        practiceMinutes = Math.round(
          clamp(normal(rng, isLateCrunch ? 38 : isHistoricalSurge ? 24 : 14, 3), 8, 56)
        );
      } else {
        // Non-game day: either a true recovery day or a full practice / scrimmage block.
        const prevGame = d > 0 && schedule[d - 1].isGame;
        if (isLateCrunch) {
          practiceMinutes = Math.round(clamp(normal(rng, 38, 6), 28, 52));
        } else if (isHistoricalSurge) {
          practiceMinutes = Math.round(clamp(normal(rng, 48, 8), 34, 68));
        } else if (prevGame) {
          practiceMinutes = Math.round(clamp(normal(rng, 11, 4), 0, 22));
        } else {
          const isFullPractice = rng() < 0.48;
          practiceMinutes = isFullPractice
            ? Math.round(clamp(normal(rng, 44, 8), 30, 64))
            : Math.round(clamp(normal(rng, 5, 3), 0, 13));
        }
      }

      const posSpeedFactor =
        p.position === "PG" || p.position === "SG" ? 1.18 : p.position === "SF" ? 1.06 : 0.86;
      const intensityBoost = isHistoricalSurge ? 1.28 : isLateCrunch ? 1.09 : 1.0;

      const activeMins = minutes + 0.55 * practiceMinutes;
      const playerLoadAu = Math.round(
        clamp(activeMins * (13.6 + 5.5 * p.usageRate) * intensityBoost + normal(rng, 0, 24), 60, 920)
      );
      const highSpeedDistM = Math.round(
        clamp(
          (minutes * 26 + practiceMinutes * 9.5) * posSpeedFactor * intensityBoost + normal(rng, 0, 55),
          45,
          1650
        )
      );
      const decelCount = Math.round(
        clamp(
          (minutes * 1.18 + practiceMinutes * 0.36) * posSpeedFactor * (0.85 + 0.7 * p.usageRate) * intensityBoost +
            normal(rng, 0, 3),
          3,
          82
        )
      );

      const totalDuration = minutes + practiceMinutes;
      const rawRpe =
        (s.isGame ? 6.4 + (minutes / 40) * 2.4 : 4.1 + (practiceMinutes / 75) * 2.3) *
          (isB2B ? 1.1 : 1.0) *
          (intensityBoost > 1 ? 1.08 : 1.0) +
        normal(rng, 0, 0.4);
      const rpe = Math.round(clamp(rawRpe, 2, 9.8) * 10) / 10;
      const sessionLoadAu = Math.round(totalDuration * rpe);

      const alpha7 = 2 / (7 + 1);
      const alpha28 = 2 / (28 + 1);
      const composite = 0.6 * playerLoadAu + 0.4 * sessionLoadAu;
      ewma7 = alpha7 * composite + (1 - alpha7) * ewma7;
      ewma28 = alpha28 * composite + (1 - alpha28) * ewma28;
      const acwr = ewma7 / Math.max(120, ewma28);

      recoveryDebt = clamp(
        0.66 * recoveryDebt +
          (acwr - 1.0) * 1.6 +
          (isB2B ? 0.85 : 0) +
          s.tzShiftHours * 0.4 +
          s.travelKm / 2600 -
          (!s.isGame ? 0.32 : 0),
        -1.2,
        4.8
      );

      const wellnessSleep =
        Math.round(
          clamp(7.9 - 0.36 * Math.max(0, recoveryDebt) - s.tzShiftHours * 0.45 + normal(rng, 0, 0.42), 3.9, 9.6) * 10
        ) / 10;
      const wellnessSoreness =
        Math.round(
          clamp(
            3.0 +
              0.8 * Math.max(0, recoveryDebt) +
              (p.age >= 30 ? 0.4 : 0) +
              p.priorSoftTissueEvents * 0.22 +
              normal(rng, 0, 0.45),
            1.3,
            9.6
          ) * 10
        ) / 10;

      pLogs.push({
        dayIndex: d,
        date,
        playerId: p.id,
        isGameDay: s.isGame,
        opponent: s.opponent,
        isAway: s.isAway,
        travelKm: s.travelKm,
        tzShiftHours: s.tzShiftHours,
        minutes,
        practiceMinutes,
        playerLoadAu,
        highSpeedDistM,
        decelCount,
        rpe,
        sessionLoadAu,
        wellnessSleep,
        wellnessSoreness,
        softTissueEventNext7d: false,
        actualEventOnDay: false,
      });
    }

    byPlayer[p.id] = pLogs;
  }

  // ---- Pass 2: evaluate engineered features & sample realistic 7-day forward soft-tissue outcomes ----
  const engineeredByPlayer: Record<string, ReturnType<typeof engineerPlayerSeries>> = {};
  for (const p of ROSTER) {
    engineeredByPlayer[p.id] = engineerPlayerSeries(p, byPlayer[p.id]);
  }

  // Standardize features across all player-days from Day 7 onward (feature distribution reference)
  const dCount = FEATURE_KEYS_SAFE.length;
  const sums = new Array<number>(dCount).fill(0);
  const sqSums = new Array<number>(dCount).fill(0);
  let refN = 0;
  for (const p of ROSTER) {
    for (const row of engineeredByPlayer[p.id]) {
      if (row.log.dayIndex < 7) continue;
      refN++;
      for (let j = 0; j < dCount; j++) {
        sums[j] += row.features[j];
        sqSums[j] += row.features[j] * row.features[j];
      }
    }
  }
  const means = sums.map((s) => s / refN);
  const sds = sqSums.map((sq, j) => Math.sqrt(Math.max(1e-8, sq / refN - means[j] * means[j])));

  const linearPredictor = (features: number[]): number => {
    let z = 0;
    for (let j = 0; j < dCount; j++) {
      z += DATA_GENERATING_BETAS[j] * ((features[j] - means[j]) / sds[j]);
    }
    return z;
  };

  // Choose intercept so the mean predicted 7-day soft-tissue hazard across the supervised
  // surveillance rows (Days 7–76) is ~13.5% — a realistic condensed professional season rate.
  const supervisedDays: number[] = [];
  for (let d = 7; d <= 76; d++) supervisedDays.push(d);
  const targetMeanHazard = 0.135;
  let lo = -7;
  let hi = 1;
  for (let it = 0; it < 50; it++) {
    const mid = (lo + hi) / 2;
    let meanP = 0;
    for (const p of ROSTER) {
      for (const d of supervisedDays) {
        meanP += sigmoid(mid + linearPredictor(engineeredByPlayer[p.id][d].features));
      }
    }
    meanP /= ROSTER.length * supervisedDays.length;
    if (meanP < targetMeanHazard) lo = mid;
    else hi = mid;
  }
  const intercept = (lo + hi) / 2;

  for (const p of ROSTER) {
    const logs = byPlayer[p.id];
    for (const d of supervisedDays) {
      const row = engineeredByPlayer[p.id][d];
      const pHazard = sigmoid(intercept + linearPredictor(row.features));
      if (rng() < pHazard) {
        logs[d].softTissueEventNext7d = true;
        logs[d].eventLabel = EVENT_DESCRIPTIONS[(p.jersey + d) % EVENT_DESCRIPTIONS.length];
      }
    }
    // Late-window surveillance rows (Days 77–83) remain unlabelled (right-censored) so the
    // last-week pre-game risk is genuinely prospective, not leakage from a future outcome.
  }

  // Chronological interleave across players
  const logs: DailyPlayerLog[] = [];
  for (let d = 0; d < totalDays; d++) {
    for (const p of ROSTER) {
      logs.push(byPlayer[p.id][d]);
    }
  }

  const asOfDate = addDays(startIso, totalDays - 1); // 2026-12-31
  const upcomingSlate: UpcomingSlateGame[] = [
    {
      date: addDays(startIso, totalDays), // 2027-01-01
      opponent: "BOS",
      isAway: true,
      travelKm: 1420,
      tzShiftHours: 1,
      restDaysBefore: 0,
      note: "2nd night of road Back-to-Back · 5th game in 7 nights after OT vs NOP",
    },
    {
      date: addDays(startIso, totalDays + 2),
      opponent: "MIL",
      isAway: true,
      travelKm: 1380,
      tzShiftHours: 1,
      restDaysBefore: 1,
      note: "Road trip finale vs top-5 transition pace opponent",
    },
    {
      date: addDays(startIso, totalDays + 5),
      opponent: "NYK",
      isAway: false,
      travelKm: 1150,
      tzShiftHours: 1,
      restDaysBefore: 2,
      note: "Home return · two recovery days prior",
    },
  ];

  return {
    id: "metro-hawks-2026",
    title: "2026–27 Pro Basketball Tracking & Wellness Cohort",
    subtitle: "12 rotation players × 84 consecutive days (1,008 player-days) · Optical/IMU workload + sRPE + wellness",
    teamName: "Metro City Hawks",
    seasonLabel: "2026–27 Regular Season · Days 1–84",
    asOfDate,
    upcomingGame: upcomingSlate[0],
    nextThreeGames: upcomingSlate,
    players: ROSTER,
    logs,
  };
}
