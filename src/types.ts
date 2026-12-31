export type Position = "PG" | "SG" | "SF" | "PF" | "C";

export interface PlayerMeta {
  id: string;
  name: string;
  jersey: number;
  position: Position;
  age: number;
  heightCm: number;
  weightKg: number;
  role: "Primary Creator" | "Two-Way Wing" | "Stretch Big" | "Rim Anchor" | "Sixth-Man Scorer" | "Point-of-Attack Guard" | "Rotation Forward";
  priorSoftTissueEvents: number; // career / trailing 24-mo lower-extremity soft-tissue history
  baselineMinutes: number; // target healthy game minutes
  usageRate: number; // 0.14 - 0.34
}

export interface DailyPlayerLog {
  dayIndex: number; // 0..N-1 chronological
  date: string; // YYYY-MM-DD
  playerId: string;
  isGameDay: boolean;
  opponent?: string;
  isAway: boolean;
  travelKm: number;
  tzShiftHours: number; // absolute timezone crossing in last 48h
  minutes: number; // game minutes (0 on practice/rest days)
  practiceMinutes: number; // court/conditioning minutes on non-game or shootaround
  playerLoadAu: number; // accelerometer mechanical load (arbitrary units, ~0-850)
  highSpeedDistM: number; // distance > 19.8 km/h (meters)
  decelCount: number; // high-intensity decelerations (< -3.0 m/s^2)
  rpe: number; // Borg CR-10 session RPE (1-10)
  sessionLoadAu: number; // sRPE * total duration
  wellnessSleep: number; // 1-10 subjective sleep quality (higher = better)
  wellnessSoreness: number; // 1-10 lower-body muscle soreness (higher = worse)
  softTissueEventNext7d: boolean; // non-contact lower-extremity soft-tissue strain/tightness event in next 7 days
  eventLabel?: string; // e.g., "Left hamstring grade-1 strain (missed 6 games)"
  actualEventOnDay: boolean; // whether the injury onset occurred on this specific day
}

export interface EngineeredRow {
  log: DailyPlayerLog;
  player: PlayerMeta;
  totalDailyLoad: number; // combined mechanical + sRPE weighted load
  ewmaAcute7: number;
  ewmaChronic28: number;
  ewmaAcwr: number; // Williams et al. (2017) EWMA ACWR
  rollingAcute7: number;
  rollingChronic28: number;
  rollingAcwr: number; // coupled 7:28 rolling ratio (for comparison)
  uncoupledAcwr: number; // Lolli et al. (2019) uncoupled 7 vs prior 21 days
  monotony7: number; // Foster (1998) 7-day mean / sd (capped)
  strain7: number; // 7-day load sum * monotony
  isBackToBack: boolean;
  gamesIn4d: number;
  gamesIn6d: number;
  cumMinutes7d: number;
  decelSpikeRatio: number; // 3-day decel load vs 21-day baseline
  travelLoad7d: number; // 7-day weighted travel km + tz shift penalty
  sorenessDelta: number; // soreness above player's 21-day baseline
  sleepDeficit: number; // sleep below 7.5h/10 reference
  features: number[]; // ordered feature vector matching FEATURE_SPECS
}

export interface FeatureSpec {
  key: string;
  label: string;
  unit: string;
  clinicalRationale: string;
  direction: "risk-up" | "protective";
}

export interface CoefficientSummary {
  key: string;
  label: string;
  unit: string;
  clinicalRationale: string;
  betaStd: number; // standardized log-odds coefficient (per 1 SD)
  seStd: number; // Wald standard error from Fisher information inverse
  zScore: number;
  pValue: number;
  oddsRatioPerSd: number;
  ci95Low: number;
  ci95High: number;
}

export interface ReliabilityBin {
  binIndex: number;
  rangeLabel: string;
  count: number;
  meanPredicted: number;
  observedRate: number;
}

export interface RocPoint {
  threshold: number;
  fpr: number;
  tpr: number;
  precision: number;
}

export interface ModelEvaluation {
  sampleCount: number;
  positiveCount: number;
  baseRate: number;
  rocAuc: number;
  prAuc: number;
  brierScore: number;
  nullBrierScore: number;
  brierSkillScore: number; // 1 - Brier / Brier_null
  logLoss: number;
  ece: number; // expected calibration error
  ewmaOnlyAuc: number; // single-predictor benchmark: EWMA ACWR
  rollingOnlyAuc: number; // single-predictor benchmark: Rolling ACWR (coupled)
  rocCurve: RocPoint[];
  rocCurveEwma: RocPoint[];
  rocCurveRolling: RocPoint[];
  reliabilityBins: ReliabilityBin[];
  temporalSplitTrainN: number;
  temporalSplitTestN: number;
  outOfTimeAuc: number;
  outOfTimeBrier: number;
}

export interface TrainedHazardModel {
  intercept: number;
  weightsStd: number[]; // standardized weights
  means: number[];
  stds: number[];
  lambda: number;
  iterations: number;
  converged: boolean;
  coefficients: CoefficientSummary[];
  evaluation: ModelEvaluation;
}

export type RiskTier = "low" | "elevated" | "high" | "critical";

export interface FeatureContribution {
  key: string;
  label: string;
  rawValue: number;
  unit: string;
  zValue: number;
  logOddsContribution: number;
}

export interface PlayerRiskAssessment {
  player: PlayerMeta;
  row: EngineeredRow;
  probability7d: number; // 0..1 calibrated 7-day soft-tissue hazard
  relativeRiskVsBase: number; // prob / cohort baseRate
  tier: RiskTier;
  topDrivers: FeatureContribution[];
  recommendedMaxMinutes: number;
  recommendationTag: "Full Go" | "Monitor Decels" | "Cap Minutes" | "Sit / Recovery Protocol";
  staffNote: string;
}

export interface CounterfactualOption {
  plannedMinutes: number;
  practiceIntensity: "rest" | "walkthrough" | "normal";
  projectedEwmaAcwr: number;
  projectedDecelRatio: number;
  projectedStrain7: number;
  projectedProbability7d: number;
  absoluteRiskReduction: number; // baselineProb - projectedProb
  relativeRiskReductionPct: number;
  tier: RiskTier;
  expectedWinImpactPts: number; // simple transparent tradeoff: marginal net-rating value of minutes
}

export interface UpcomingSlateGame {
  date: string;
  opponent: string;
  isAway: boolean;
  travelKm: number;
  tzShiftHours: number;
  restDaysBefore: number;
  note: string;
}

export interface DatasetBundle {
  id: string;
  title: string;
  subtitle: string;
  teamName: string;
  seasonLabel: string;
  asOfDate: string;
  upcomingGame: UpcomingSlateGame;
  nextThreeGames: UpcomingSlateGame[];
  players: PlayerMeta[];
  logs: DailyPlayerLog[];
  isCustomUpload?: boolean;
}
