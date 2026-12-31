import type {
  CoefficientSummary,
  CounterfactualOption,
  DailyPlayerLog,
  EngineeredRow,
  FeatureContribution,
  ModelEvaluation,
  PlayerMeta,
  PlayerRiskAssessment,
  ReliabilityBin,
  RiskTier,
  RocPoint,
  TrainedHazardModel,
  UpcomingSlateGame,
} from "../types";
import { engineerPlayerSeries, FEATURE_SPECS } from "./features";

export function sigmoid(z: number): number {
  if (z >= 35) return 1 - 1e-15;
  if (z <= -35) return 1e-15;
  return 1 / (1 + Math.exp(-z));
}

/** Abramowitz & Stegun 7.1.26 normal survival tail for two-sided Wald p-values */
export function normalTwoSidedPValue(z: number): number {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1 - ((((a5 * t + a4) * t + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);
  return Math.max(0, Math.min(1, 1 - erf));
}

/** Gauss-Jordan matrix inversion for symmetric positive-definite Hessian (d <= 12) */
export function invertMatrix(mat: number[][]): number[][] {
  const n = mat.length;
  const a = mat.map((row, i) => {
    const ext = new Array<number>(2 * n).fill(0);
    for (let j = 0; j < n; j++) ext[j] = row[j];
    ext[n + i] = 1;
    return ext;
  });

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(a[r][col]) > Math.abs(a[pivot][col])) pivot = r;
    }
    if (pivot !== col) {
      const tmp = a[col];
      a[col] = a[pivot];
      a[pivot] = tmp;
    }
    const diag = Math.abs(a[col][col]) < 1e-10 ? 1e-10 : a[col][col];
    for (let j = 0; j < 2 * n; j++) a[col][j] /= diag;

    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = a[r][col];
      if (factor === 0) continue;
      for (let j = 0; j < 2 * n; j++) a[r][j] -= factor * a[col][j];
    }
  }

  return a.map((row) => row.slice(n));
}

/** Solve A x = b via Gaussian elimination with partial pivoting */
function solveLinearSystem(A: number[][], b: number[]): number[] {
  const inv = invertMatrix(A);
  const n = b.length;
  const x = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += inv[i][j] * b[j];
    x[i] = s;
  }
  return x;
}

export function computeRocAndAuc(scores: number[], labels: boolean[]): {
  auc: number;
  prAuc: number;
  curve: RocPoint[];
} {
  const n = scores.length;
  let pos = 0;
  let neg = 0;
  for (const y of labels) {
    if (y) pos++;
    else neg++;
  }
  if (pos === 0 || neg === 0) {
    return {
      auc: 0.5,
      prAuc: pos / Math.max(1, n),
      curve: [
        { threshold: 1, fpr: 0, tpr: 0, precision: 1 },
        { threshold: 0, fpr: 1, tpr: 1, precision: pos / Math.max(1, n) },
      ],
    };
  }

  const idx = scores.map((s, i) => ({ s, y: labels[i] })).sort((a, b) => b.s - a.s);

  let tp = 0;
  let fp = 0;
  let prevFpr = 0;
  let prevTpr = 0;
  let prevRec = 0;
  let prevPrec = 1;
  let auc = 0;
  let prAuc = 0;

  const rawCurve: RocPoint[] = [{ threshold: 1.0, fpr: 0, tpr: 0, precision: 1 }];

  let i = 0;
  while (i < n) {
    const thresh = idx[i].s;
    while (i < n && idx[i].s === thresh) {
      if (idx[i].y) tp++;
      else fp++;
      i++;
    }
    const tpr = tp / pos;
    const fpr = fp / neg;
    const prec = tp / Math.max(1, tp + fp);

    auc += (fpr - prevFpr) * (tpr + prevTpr) * 0.5;
    prAuc += (tpr - prevRec) * (prec + prevPrec) * 0.5;

    rawCurve.push({ threshold: thresh, fpr, tpr, precision: prec });
    prevFpr = fpr;
    prevTpr = tpr;
    prevRec = tpr;
    prevPrec = prec;
  }

  // Downsample curve cleanly to ~40 points for SVG plotting while keeping endpoints
  const step = Math.max(1, Math.floor(rawCurve.length / 40));
  const curve: RocPoint[] = [];
  for (let k = 0; k < rawCurve.length; k += step) curve.push(rawCurve[k]);
  if (curve[curve.length - 1] !== rawCurve[rawCurve.length - 1]) {
    curve.push(rawCurve[rawCurve.length - 1]);
  }

  return { auc, prAuc, curve };
}

export function computeBrierAndCalibration(probs: number[], labels: boolean[], numBins = 6): {
  brier: number;
  nullBrier: number;
  skill: number;
  logLoss: number;
  ece: number;
  bins: ReliabilityBin[];
} {
  const n = Math.max(1, probs.length);
  const pos = labels.filter(Boolean).length;
  const baseRate = pos / n;

  let brierSum = 0;
  let nullSum = 0;
  let llSum = 0;

  for (let i = 0; i < probs.length; i++) {
    const y = labels[i] ? 1 : 0;
    const p = Math.max(1e-7, Math.min(1 - 1e-7, probs[i]));
    brierSum += (p - y) * (p - y);
    nullSum += (baseRate - y) * (baseRate - y);
    llSum += -(y * Math.log(p) + (1 - y) * Math.log(1 - p));
  }

  const brier = brierSum / n;
  const nullBrier = nullSum / n;
  const skill = nullBrier > 1e-9 ? 1 - brier / nullBrier : 0;
  const logLoss = llSum / n;

  // Equal-mass quantile bins for honest reliability diagram on skewed base rates
  const paired = probs.map((p, i) => ({ p, y: labels[i] ? 1 : 0 })).sort((a, b) => a.p - b.p);
  const bins: ReliabilityBin[] = [];
  let ece = 0;

  const actualBins = Math.min(numBins, Math.max(2, Math.floor(paired.length / 20)));
  for (let b = 0; b < actualBins; b++) {
    const lo = Math.floor((b * paired.length) / actualBins);
    const hi = Math.floor(((b + 1) * paired.length) / actualBins);
    const slice = paired.slice(lo, hi);
    if (slice.length === 0) continue;
    const mp = slice.reduce((a, x) => a + x.p, 0) / slice.length;
    const obs = slice.reduce((a, x) => a + x.y, 0) / slice.length;
    ece += (slice.length / n) * Math.abs(mp - obs);
    const minPct = (slice[0].p * 100).toFixed(1);
    const maxPct = (slice[slice.length - 1].p * 100).toFixed(1);
    bins.push({
      binIndex: b + 1,
      rangeLabel: `Q${b + 1} (${minPct}–${maxPct}%)`,
      count: slice.length,
      meanPredicted: mp,
      observedRate: obs,
    });
  }

  return { brier, nullBrier, skill, logLoss, ece, bins };
}

interface FitCore {
  intercept: number;
  weightsStd: number[];
  means: number[];
  stds: number[];
  hessianInv: number[][];
  iterations: number;
  converged: boolean;
}

function fitPenalizedLogisticCore(X: number[][], y: boolean[], lambda = 1.5, maxIter = 35): FitCore {
  const n = X.length;
  const d = X[0]?.length ?? 0;

  const means = new Array<number>(d).fill(0);
  const stds = new Array<number>(d).fill(1);

  for (let j = 0; j < d; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += X[i][j];
    means[j] = s / Math.max(1, n);

    let v = 0;
    for (let i = 0; i < n; i++) {
      const diff = X[i][j] - means[j];
      v += diff * diff;
    }
    stds[j] = Math.max(1e-6, Math.sqrt(v / Math.max(1, n - 1)));
  }

  const Z = X.map((row) => row.map((val, j) => (val - means[j]) / stds[j]));

  // Parameter vector theta = [intercept, w_1, ..., w_d]
  const pDim = d + 1;
  const posRate = Math.max(0.01, Math.min(0.99, y.filter(Boolean).length / Math.max(1, n)));
  const theta = new Array<number>(pDim).fill(0);
  theta[0] = Math.log(posRate / (1 - posRate));

  let converged = false;
  let iter = 0;
  let H: number[][] = Array.from({ length: pDim }, (_, i) =>
    Array.from({ length: pDim }, (__, j) => (i === j ? 1 : 0))
  );

  for (iter = 1; iter <= maxIter; iter++) {
    const grad = new Array<number>(pDim).fill(0);
    H = Array.from({ length: pDim }, () => new Array<number>(pDim).fill(0));

    for (let i = 0; i < n; i++) {
      let z = theta[0];
      for (let j = 0; j < d; j++) z += theta[j + 1] * Z[i][j];
      const p = sigmoid(z);
      const err = p - (y[i] ? 1 : 0);
      const w = Math.max(1e-6, p * (1 - p));

      grad[0] += err;
      H[0][0] += w;
      for (let j = 0; j < d; j++) {
        const xj = Z[i][j];
        grad[j + 1] += err * xj;
        H[0][j + 1] += w * xj;
        H[j + 1][0] += w * xj;
        for (let k = j; k < d; k++) {
          const v = w * xj * Z[i][k];
          H[j + 1][k + 1] += v;
          if (k !== j) H[k + 1][j + 1] += v;
        }
      }
    }

    // L2 ridge penalty on feature weights (never penalize intercept -> preserves exact mean calibration!)
    for (let j = 1; j < pDim; j++) {
      grad[j] += lambda * theta[j];
      H[j][j] += lambda;
    }
    H[0][0] += 1e-6;

    const delta = solveLinearSystem(H, grad);
    let maxStep = 0;
    for (let j = 0; j < pDim; j++) {
      theta[j] -= delta[j];
      if (Math.abs(delta[j]) > maxStep) maxStep = Math.abs(delta[j]);
    }
    if (maxStep < 1e-6) {
      converged = true;
      break;
    }
  }

  const hessianInv = invertMatrix(H);
  return {
    intercept: theta[0],
    weightsStd: theta.slice(1),
    means,
    stds,
    hessianInv,
    iterations: iter,
    converged,
  };
}

export function predictRowProbability(model: Pick<TrainedHazardModel, "intercept" | "weightsStd" | "means" | "stds">, features: number[]): number {
  let z = model.intercept;
  for (let j = 0; j < model.weightsStd.length; j++) {
    const zVal = (features[j] - model.means[j]) / model.stds[j];
    z += model.weightsStd[j] * zVal;
  }
  return sigmoid(z);
}

export function trainHazardModel(modelingRows: EngineeredRow[], lambda = 1.2): TrainedHazardModel {
  const X = modelingRows.map((r) => r.features);
  const y = modelingRows.map((r) => r.log.softTissueEventNext7d);

  const core = fitPenalizedLogisticCore(X, y, lambda);

  const coefficients: CoefficientSummary[] = FEATURE_SPECS.map((spec, j) => {
    const beta = core.weightsStd[j];
    const variance = Math.max(1e-10, core.hessianInv[j + 1][j + 1]);
    const se = Math.sqrt(variance);
    const zScore = beta / se;
    const pValue = normalTwoSidedPValue(zScore);
    return {
      key: spec.key,
      label: spec.label,
      unit: spec.unit,
      clinicalRationale: spec.clinicalRationale,
      betaStd: beta,
      seStd: se,
      zScore,
      pValue,
      oddsRatioPerSd: Math.exp(beta),
      ci95Low: Math.exp(beta - 1.96 * se),
      ci95High: Math.exp(beta + 1.96 * se),
    };
  });

  const probs = modelingRows.map((r) =>
    predictRowProbability(
      { intercept: core.intercept, weightsStd: core.weightsStd, means: core.means, stds: core.stds },
      r.features
    )
  );

  const { auc, prAuc, curve } = computeRocAndAuc(probs, y);
  const cal = computeBrierAndCalibration(probs, y, 6);

  // Benchmark single-metric rules (EWMA ACWR alone vs Coupled Rolling ACWR alone)
  const ewmaOnly = computeRocAndAuc(
    modelingRows.map((r) => r.ewmaAcwr),
    y
  );
  const rollingOnly = computeRocAndAuc(
    modelingRows.map((r) => r.rollingAcwr),
    y
  );

  // Out-of-time temporal holdout validation (train first 70% chronological days, test final 30%)
  const sortedByDay = modelingRows.slice().sort((a, b) => a.log.dayIndex - b.log.dayIndex);
  const splitIdx = Math.floor(sortedByDay.length * 0.7);
  const trainSplit = sortedByDay.slice(0, splitIdx);
  const testSplit = sortedByDay.slice(splitIdx);

  let outOfTimeAuc = auc;
  let outOfTimeBrier = cal.brier;
  if (trainSplit.length >= 40 && testSplit.length >= 20) {
    const ootCore = fitPenalizedLogisticCore(
      trainSplit.map((r) => r.features),
      trainSplit.map((r) => r.log.softTissueEventNext7d),
      lambda
    );
    const ootProbs = testSplit.map((r) =>
      predictRowProbability(
        { intercept: ootCore.intercept, weightsStd: ootCore.weightsStd, means: ootCore.means, stds: ootCore.stds },
        r.features
      )
    );
    const ootY = testSplit.map((r) => r.log.softTissueEventNext7d);
    outOfTimeAuc = computeRocAndAuc(ootProbs, ootY).auc;
    outOfTimeBrier = computeBrierAndCalibration(ootProbs, ootY, 4).brier;
  }

  const positiveCount = y.filter(Boolean).length;
  const evaluation: ModelEvaluation = {
    sampleCount: modelingRows.length,
    positiveCount,
    baseRate: positiveCount / Math.max(1, modelingRows.length),
    rocAuc: auc,
    prAuc,
    brierScore: cal.brier,
    nullBrierScore: cal.nullBrier,
    brierSkillScore: cal.skill,
    logLoss: cal.logLoss,
    ece: cal.ece,
    ewmaOnlyAuc: ewmaOnly.auc,
    rollingOnlyAuc: rollingOnly.auc,
    rocCurve: curve,
    rocCurveEwma: ewmaOnly.curve,
    rocCurveRolling: rollingOnly.curve,
    reliabilityBins: cal.bins,
    temporalSplitTrainN: trainSplit.length,
    temporalSplitTestN: testSplit.length,
    outOfTimeAuc,
    outOfTimeBrier,
  };

  return {
    intercept: core.intercept,
    weightsStd: core.weightsStd,
    means: core.means,
    stds: core.stds,
    lambda,
    iterations: core.iterations,
    converged: core.converged,
    coefficients,
    evaluation,
  };
}

export function classifyRiskTier(prob7d: number): RiskTier {
  if (prob7d >= 0.36) return "critical";
  if (prob7d >= 0.22) return "high";
  if (prob7d >= 0.12) return "elevated";
  return "low";
}

export function assessPlayerRow(model: TrainedHazardModel, row: EngineeredRow): PlayerRiskAssessment {
  const prob = predictRowProbability(model, row.features);
  const tier = classifyRiskTier(prob);
  const base = Math.max(0.01, model.evaluation.baseRate);

  const contribs: FeatureContribution[] = FEATURE_SPECS.map((spec, j) => {
    const rawValue = row.features[j];
    const zValue = (rawValue - model.means[j]) / model.stds[j];
    return {
      key: spec.key,
      label: spec.label,
      rawValue,
      unit: spec.unit,
      zValue,
      logOddsContribution: model.weightsStd[j] * zValue,
    };
  }).sort((a, b) => b.logOddsContribution - a.logOddsContribution);

  let recommendedMaxMinutes = row.player.baselineMinutes;
  let recommendationTag: PlayerRiskAssessment["recommendationTag"] = "Full Go";
  let staffNote = "Chronic base supports normal rotation load.";

  if (tier === "critical") {
    if (prob >= 0.6) {
      recommendedMaxMinutes = 0;
      recommendationTag = "Sit / Recovery Protocol";
      staffNote = `Acute load & eccentric decels far above chronic tissue ceiling (${contribs[0].label}). Recommend proactive rest / medical scratch and re-screen after 48h recovery.`;
    } else {
      recommendedMaxMinutes = Math.round(row.player.baselineMinutes * 0.55);
      recommendationTag = "Cap Minutes";
      staffNote = `Cap at ${recommendedMaxMinutes} min (vs ${row.player.baselineMinutes} base), split stints ≤5 min, walkthrough only pre-game. Primary driver: ${contribs[0].label}.`;
    }
  } else if (tier === "high") {
    recommendedMaxMinutes = Math.round(row.player.baselineMinutes * 0.74);
    recommendationTag = "Cap Minutes";
    staffNote = `Cap at ${recommendedMaxMinutes} min (vs ${row.player.baselineMinutes} base), split stints ≤6 min, walkthrough only pre-game.`;
  } else if (tier === "elevated") {
    recommendedMaxMinutes = Math.round(row.player.baselineMinutes * 0.9);
    recommendationTag = "Monitor Decels";
    staffNote = `Cleared up to ${recommendedMaxMinutes} min; monitor live 2nd-half deceleration drop-off and post-game soreness.`;
  }

  return {
    player: row.player,
    row,
    probability7d: prob,
    relativeRiskVsBase: prob / base,
    tier,
    topDrivers: contribs,
    recommendedMaxMinutes,
    recommendationTag,
    staffNote,
  };
}

/**
 * Counterfactual Pre-Game Planner:
 * Projects tomorrow's exact engineered state (EWMA ACWR, 3-day decel spike, 7-day Foster strain,
 * schedule congestion, and expected soreness/sleep response) if the coaching staff plays the athlete
 * `plannedMinutes` with `practiceIntensity` in the upcoming game.
 */
export function simulateUpcomingGameCounterfactual(
  player: PlayerMeta,
  historySeries: EngineeredRow[],
  upcoming: UpcomingSlateGame,
  model: TrainedHazardModel,
  plannedMinutes: number,
  practiceIntensity: CounterfactualOption["practiceIntensity"] = "walkthrough"
): CounterfactualOption {
  const rawLogs = historySeries.map((r) => r.log);
  const lastRow = historySeries[historySeries.length - 1];
  const baselineProb = lastRow ? predictRowProbability(model, lastRow.features) : 0.1;

  const practiceMins = practiceIntensity === "rest" ? 0 : practiceIntensity === "walkthrough" ? 12 : 24;
  const posSpeedFactor =
    player.position === "PG" || player.position === "SG" ? 1.18 : player.position === "SF" ? 1.06 : 0.86;

  const activeMins = plannedMinutes + 0.55 * practiceMins;
  const playerLoadAu =
    plannedMinutes === 0 && practiceMins === 0
      ? 65
      : Math.round(activeMins * (13.6 + 5.5 * player.usageRate));
  const highSpeedDistM = Math.round((plannedMinutes * 26 + practiceMins * 9.5) * posSpeedFactor);
  const decelCount =
    plannedMinutes === 0 && practiceMins === 0
      ? 3
      : Math.round((plannedMinutes * 1.18 + practiceMins * 0.36) * posSpeedFactor * (0.85 + 0.7 * player.usageRate));

  const isB2B = upcoming.restDaysBefore === 0;
  const rpe =
    plannedMinutes === 0
      ? practiceMins === 0
        ? 1.5
        : 3.0
      : Math.min(9.6, (6.1 + (plannedMinutes / 40) * 2.4) * (isB2B ? 1.08 : 1.0));
  const sessionLoadAu = Math.round((plannedMinutes + practiceMins) * rpe);

  const prevSoreness = lastRow?.log.wellnessSoreness ?? 3.5;
  const prevSleep = lastRow?.log.wellnessSleep ?? 7.6;

  const loadRelief = (player.baselineMinutes - plannedMinutes) / Math.max(15, player.baselineMinutes);
  const projectedSoreness = Math.max(
    1.5,
    Math.min(9.5, prevSoreness - loadRelief * 0.95 + (isB2B && plannedMinutes > 24 ? 0.45 : -0.15))
  );
  const projectedSleep = Math.max(
    4.2,
    Math.min(9.2, prevSleep + (practiceIntensity === "rest" ? 0.45 : 0.1) - upcoming.tzShiftHours * 0.25)
  );

  const syntheticNextLog: DailyPlayerLog = {
    dayIndex: (lastRow?.log.dayIndex ?? 83) + 1,
    date: upcoming.date,
    playerId: player.id,
    isGameDay: plannedMinutes > 0,
    opponent: upcoming.opponent,
    isAway: upcoming.isAway,
    travelKm: upcoming.travelKm,
    tzShiftHours: upcoming.tzShiftHours,
    minutes: plannedMinutes,
    practiceMinutes: practiceMins,
    playerLoadAu,
    highSpeedDistM,
    decelCount,
    rpe: Math.round(rpe * 10) / 10,
    sessionLoadAu,
    wellnessSleep: Math.round(projectedSleep * 10) / 10,
    wellnessSoreness: Math.round(projectedSoreness * 10) / 10,
    softTissueEventNext7d: false,
    actualEventOnDay: false,
  };

  const extended = engineerPlayerSeries(player, [...rawLogs, syntheticNextLog]);
  const projectedRow = extended[extended.length - 1];
  const projectedProb = predictRowProbability(model, projectedRow.features);

  const absRed = baselineProb - projectedProb;
  const relRedPct = baselineProb > 1e-6 ? (absRed / baselineProb) * 100 : 0;

  // Transparent basketball value tradeoff: star/high-usage rotation minutes vs replacement bench level
  const marginalPerMin = 0.085 + (player.usageRate - 0.18) * 0.55;
  const minuteDelta = plannedMinutes - player.baselineMinutes;
  // Fatigue diminishes efficiency past baselineMinutes on a B2B
  const fatigueDrag = plannedMinutes > player.baselineMinutes ? (plannedMinutes - player.baselineMinutes) * (isB2B ? 0.09 : 0.04) : 0;
  const expectedWinImpactPts = Math.round((minuteDelta * marginalPerMin - fatigueDrag) * 10) / 10;

  return {
    plannedMinutes,
    practiceIntensity,
    projectedEwmaAcwr: projectedRow.ewmaAcwr,
    projectedDecelRatio: projectedRow.decelSpikeRatio,
    projectedStrain7: projectedRow.strain7,
    projectedProbability7d: projectedProb,
    absoluteRiskReduction: absRed,
    relativeRiskReductionPct: relRedPct,
    tier: classifyRiskTier(projectedProb),
    expectedWinImpactPts,
  };
}
