import type { DailyPlayerLog, DatasetBundle, EngineeredRow, FeatureSpec, PlayerMeta } from "../types";

export const FEATURE_SPECS: FeatureSpec[] = [
  {
    key: "ewmaAcwr",
    label: "EWMA ACWR (7:28)",
    unit: "ratio",
    clinicalRationale:
      "Exponentially weighted acute-to-chronic workload ratio (Williams et al., 2017); captures recent load surges without flat-window lag.",
    direction: "risk-up",
  },
  {
    key: "decelSpikeRatio",
    label: "3-Day Deceleration Spike",
    unit: "× baseline",
    clinicalRationale:
      "High-intensity braking (< -3.0 m/s²) imposes peak eccentric hamstring/quad/adductor force relative to player's 21-day norm.",
    direction: "risk-up",
  },
  {
    key: "strain7",
    label: "Foster 7-Day Strain",
    unit: "kAU",
    clinicalRationale:
      "Weekly composite load × training monotony (mean/SD); high load with zero low-load recovery days drives cumulative microtrauma.",
    direction: "risk-up",
  },
  {
    key: "scheduleDensity",
    label: "Schedule Congestion Index",
    unit: "pts",
    clinicalRationale:
      "Weighted back-to-back indicator + games played in trailing 6 days; neuromuscular glycogen & tendon recovery requires ≥48h.",
    direction: "risk-up",
  },
  {
    key: "sorenessDelta",
    label: "Soreness Above Baseline",
    unit: "+pts (1–10)",
    clinicalRationale:
      "Player-centered lower-body soreness elevation over trailing 21-day individual norm removes inter-athlete reporting bias.",
    direction: "risk-up",
  },
  {
    key: "sleepTravelDebt",
    label: "Sleep & Circadian Travel Debt",
    unit: "index",
    clinicalRationale:
      "Combines acute sleep shortfall (<7.5) with 7-day flight distance and timezone shifts linked to impaired tissue repair.",
    direction: "risk-up",
  },
  {
    key: "priorHistoryAge",
    label: "Prior Soft-Tissue & Age Profile",
    unit: "index",
    clinicalRationale:
      "Prior lower-extremity strain scar tissue + age > 26 baseline collagen stiffness remain top non-modifiable risk multipliers.",
    direction: "risk-up",
  },
];

export const FEATURE_KEYS_SAFE: string[] = FEATURE_SPECS.map((s) => s.key);

export function compositeLoad(log: DailyPlayerLog): number {
  return 0.6 * log.playerLoadAu + 0.4 * log.sessionLoadAu;
}

function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
  let s = 0;
  for (const v of arr) s += v;
  return s / arr.length;
}

function sampleStd(arr: number[]): number {
  if (arr.length < 2) return 0;
  const m = mean(arr);
  let s = 0;
  for (const v of arr) s += (v - m) * (v - m);
  return Math.sqrt(s / (arr.length - 1));
}

export function engineerPlayerSeries(player: PlayerMeta, sortedLogs: DailyPlayerLog[]): EngineeredRow[] {
  const alpha7 = 2 / (7 + 1);
  const alpha28 = 2 / (28 + 1);

  const initLoad = sortedLogs.length > 0 ? compositeLoad(sortedLogs[0]) : player.baselineMinutes * 15.5;
  let ewma7 = initLoad;
  let ewma28 = initLoad;

  const loads: number[] = [];
  const decels: number[] = [];
  const sorenesses: number[] = [];
  const rows: EngineeredRow[] = [];

  for (let i = 0; i < sortedLogs.length; i++) {
    const log = sortedLogs[i];
    const load = compositeLoad(log);
    loads.push(load);
    decels.push(log.decelCount);
    sorenesses.push(log.wellnessSoreness);

    ewma7 = i === 0 ? load : alpha7 * load + (1 - alpha7) * ewma7;
    ewma28 = i === 0 ? load : alpha28 * load + (1 - alpha28) * ewma28;
    const ewmaAcwr = ewma7 / Math.max(80, ewma28);

    const win7 = loads.slice(Math.max(0, i - 6), i + 1);
    const win28 = loads.slice(Math.max(0, i - 27), i + 1);
    const prior21 = loads.slice(Math.max(0, i - 27), Math.max(0, i - 6));

    const rollingAcute7 = mean(win7);
    const rollingChronic28 = mean(win28);
    const rollingAcwr = rollingAcute7 / Math.max(80, rollingChronic28);
    const uncoupledChronic = prior21.length > 0 ? mean(prior21) : rollingChronic28;
    const uncoupledAcwr = rollingAcute7 / Math.max(80, uncoupledChronic);

    const sd7 = sampleStd(win7);
    const monotony7 = win7.length >= 3 ? Math.min(4.0, rollingAcute7 / Math.max(35, sd7)) : 1.2;
    const sum7 = win7.reduce((a, b) => a + b, 0);
    const strain7 = (sum7 * monotony7) / 1000; // kAU

    const isBackToBack = i > 0 && log.isGameDay && sortedLogs[i - 1].isGameDay;
    let gamesIn4d = 0;
    let gamesIn6d = 0;
    let cumMinutes7d = 0;
    let travelKm7d = 0;
    let tz7d = 0;

    for (let k = Math.max(0, i - 6); k <= i; k++) {
      cumMinutes7d += sortedLogs[k].minutes;
      travelKm7d += sortedLogs[k].travelKm;
      tz7d += sortedLogs[k].tzShiftHours;
      if (k >= i - 5 && sortedLogs[k].isGameDay) gamesIn6d++;
      if (k >= i - 3 && sortedLogs[k].isGameDay) gamesIn4d++;
    }

    const decel3 = mean(decels.slice(Math.max(0, i - 2), i + 1));
    const decelBaseSlice = decels.slice(Math.max(0, i - 21), Math.max(1, i - 2));
    const decelBase = Math.max(8, mean(decelBaseSlice));
    const decelSpikeRatio = decel3 / decelBase;

    const soreBaseSlice = sorenesses.slice(Math.max(0, i - 21), Math.max(1, i));
    const soreBase = mean(soreBaseSlice);
    const sorenessDelta = log.wellnessSoreness - soreBase;

    const sleepDeficit = Math.max(0, 7.6 - log.wellnessSleep);
    const travelLoad7d = travelKm7d / 1500 + tz7d * 0.45;
    const sleepTravelDebt = sleepDeficit * 0.85 + travelLoad7d * 0.45;

    const scheduleDensity = (isBackToBack ? 1.5 : 0) + Math.max(0, gamesIn6d - 2) * 0.65 + (cumMinutes7d / 140);
    const priorHistoryAge = player.priorSoftTissueEvents * 0.75 + Math.max(0, player.age - 24) * 0.14;

    const features = [
      ewmaAcwr,
      decelSpikeRatio,
      strain7,
      scheduleDensity,
      sorenessDelta,
      sleepTravelDebt,
      priorHistoryAge,
    ];

    rows.push({
      log,
      player,
      totalDailyLoad: load,
      ewmaAcute7: ewma7,
      ewmaChronic28: ewma28,
      ewmaAcwr,
      rollingAcute7,
      rollingChronic28,
      rollingAcwr,
      uncoupledAcwr,
      monotony7,
      strain7,
      isBackToBack,
      gamesIn4d,
      gamesIn6d,
      cumMinutes7d,
      decelSpikeRatio,
      travelLoad7d,
      sorenessDelta,
      sleepDeficit,
      features,
    });
  }

  return rows;
}

export function engineerDataset(bundle: DatasetBundle): {
  byPlayer: Record<string, EngineeredRow[]>;
  allRows: EngineeredRow[];
  modelingRows: EngineeredRow[];
  latestByPlayer: Record<string, EngineeredRow>;
} {
  const playerMap = new Map<string, PlayerMeta>();
  for (const p of bundle.players) playerMap.set(p.id, p);

  const grouped: Record<string, DailyPlayerLog[]> = {};
  for (const l of bundle.logs) {
    if (!grouped[l.playerId]) grouped[l.playerId] = [];
    grouped[l.playerId].push(l);
  }

  const byPlayer: Record<string, EngineeredRow[]> = {};
  const allRows: EngineeredRow[] = [];
  const latestByPlayer: Record<string, EngineeredRow> = {};

  for (const p of bundle.players) {
    const logs = (grouped[p.id] ?? []).slice().sort((a, b) => a.dayIndex - b.dayIndex);
    const series = engineerPlayerSeries(p, logs);
    byPlayer[p.id] = series;
    for (const r of series) allRows.push(r);
    if (series.length > 0) latestByPlayer[p.id] = series[series.length - 1];
  }

  // Exclude initial 7-day burn-in and trailing 7-day right-censored window from supervised training
  const maxDay = allRows.reduce((m, r) => Math.max(m, r.log.dayIndex), 0);
  const modelingRows = allRows.filter((r) => r.log.dayIndex >= 7 && r.log.dayIndex <= Math.max(14, maxDay - 7));

  return { byPlayer, allRows, modelingRows, latestByPlayer };
}
