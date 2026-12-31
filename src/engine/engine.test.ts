import { describe, expect, it } from "vitest";
import { buildDefaultDataset } from "../data/cohort";
import { buildPreGameStaffBriefMarkdown, exportDatasetToCsv, parseUploadedCsv } from "./csv";
import { engineerDataset, FEATURE_SPECS } from "./features";
import {
  assessPlayerRow,
  classifyRiskTier,
  computeBrierAndCalibration,
  computeRocAndAuc,
  invertMatrix,
  normalTwoSidedPValue,
  predictRowProbability,
  sigmoid,
  simulateUpcomingGameCounterfactual,
  trainHazardModel,
} from "./model";

describe("Loadline statistical & sports-science engine", () => {
  const bundle = buildDefaultDataset();
  const engineered = engineerDataset(bundle);
  const model = trainHazardModel(engineered.modelingRows);

  it("generates a deterministic 12-player × 84-day (1,008 player-day) cohort", () => {
    expect(bundle.players.length).toBe(12);
    expect(bundle.logs.length).toBe(12 * 84);
    const b2 = buildDefaultDataset();
    expect(b2.logs[500]).toEqual(bundle.logs[500]);
  });

  it("engineers 7 clinically grounded features with finite values and burn-in/censor filtering", () => {
    expect(FEATURE_SPECS.length).toBe(7);
    expect(engineered.allRows.length).toBe(1008);
    // Days 7..76 inclusive = 70 days × 12 players = 840 supervised rows
    expect(engineered.modelingRows.length).toBe(840);
    for (const r of engineered.allRows) {
      expect(r.features.length).toBe(7);
      for (const v of r.features) {
        expect(Number.isFinite(v)).toBe(true);
      }
      expect(r.ewmaAcwr).toBeGreaterThan(0.2);
      expect(r.ewmaAcwr).toBeLessThan(3.0);
    }
  });

  it("distinguishes EWMA ACWR from coupled 7:28 rolling ACWR during acute workload spikes", () => {
    // Player p06 Tomas Lindqvist has an acute late-window starter-minutes surge (days 78-83)
    const p06 = engineered.byPlayer["p06"];
    const latest = p06[p06.length - 1];
    expect(latest.ewmaAcwr).toBeGreaterThan(1.18);
    // Coupled rolling 7:28 includes the 7-day spike inside the 28-day denominator, damping the ratio (< uncoupled)
    expect(latest.uncoupledAcwr).toBeGreaterThan(latest.rollingAcwr);
  });

  it("inverts symmetric positive-definite matrices accurately", () => {
    const M = [
      [4, 1, 0],
      [1, 3, 1],
      [0, 1, 2],
    ];
    const inv = invertMatrix(M);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 3; j++) {
        let dot = 0;
        for (let k = 0; k < 3; k++) dot += M[i][k] * inv[k][j];
        expect(dot).toBeCloseTo(i === j ? 1 : 0, 6);
      }
    }
  });

  it("computes exact ROC-AUC, Brier skill, and normal Wald p-values on synthetic sanity checks", () => {
    expect(sigmoid(0)).toBeCloseTo(0.5, 8);
    expect(normalTwoSidedPValue(1.96)).toBeCloseTo(0.05, 2);
    expect(normalTwoSidedPValue(0)).toBeCloseTo(1.0, 4);

    const perfect = computeRocAndAuc([0.9, 0.8, 0.2, 0.1], [true, true, false, false]);
    expect(perfect.auc).toBeCloseTo(1.0, 6);

    const cal = computeBrierAndCalibration([0.9, 0.85, 0.1, 0.05], [true, true, false, false], 2);
    expect(cal.brier).toBeLessThan(0.02);
    expect(cal.skill).toBeGreaterThan(0.9);
  });

  it("converges via IRLS, recovers positive clinical effects, beats single-metric ACWR baselines, and generalizes out-of-time", () => {
    expect(model.converged).toBe(true);
    expect(model.iterations).toBeLessThanOrEqual(20);
    expect(model.evaluation.positiveCount).toBeGreaterThan(70);
    expect(model.evaluation.baseRate).toBeGreaterThan(0.08);
    expect(model.evaluation.baseRate).toBeLessThan(0.25);

    // Every learned standardized coefficient must have the clinically expected positive sign
    for (const c of model.coefficients) {
      expect(c.betaStd).toBeGreaterThan(0);
      expect(c.oddsRatioPerSd).toBeGreaterThan(1);
      expect(c.ci95Low).toBeGreaterThan(0.75);
    }
    // The headline signals should be clearly distinguishable from no-effect
    const significantCount = model.coefficients.filter((c) => c.ci95Low > 1).length;
    expect(significantCount).toBeGreaterThanOrEqual(3);

    // Multivariate calibrated model outperforms single ACWR heuristics
    expect(model.evaluation.rocAuc).toBeGreaterThan(0.75);
    expect(model.evaluation.rocAuc).toBeGreaterThan(model.evaluation.ewmaOnlyAuc);
    expect(model.evaluation.rocAuc).toBeGreaterThan(model.evaluation.rollingOnlyAuc);
    expect(model.evaluation.outOfTimeAuc).toBeGreaterThan(0.72);
    expect(model.evaluation.brierSkillScore).toBeGreaterThan(0.12);
    expect(model.evaluation.ece).toBeLessThan(0.06);

    // Unpenalized intercept guarantees mean predicted probability matches empirical base rate
    const meanPred =
      engineered.modelingRows.reduce((s, r) => s + predictRowProbability(model, r.features), 0) /
      engineered.modelingRows.length;
    expect(meanPred).toBeCloseTo(model.evaluation.baseRate, 3);
  });

  it("identifies overloaded starters on Day 84 and monotonically reduces hazard under minute caps", () => {
    const assessments = bundle.players.map((p) => assessPlayerRow(model, engineered.latestByPlayer[p.id]));
    const vance = assessments.find((a) => a.player.id === "p01")!;
    const kovac = assessments.find((a) => a.player.id === "p04")!;

    expect(vance.probability7d).toBeGreaterThan(kovac.probability7d);
    expect(["high", "critical"]).toContain(vance.tier);
    expect(vance.recommendedMaxMinutes).toBeLessThan(vance.player.baselineMinutes);

    const full38 = simulateUpcomingGameCounterfactual(
      vance.player,
      engineered.byPlayer["p01"],
      bundle.upcomingGame,
      model,
      38,
      "normal"
    );
    const cap24 = simulateUpcomingGameCounterfactual(
      vance.player,
      engineered.byPlayer["p01"],
      bundle.upcomingGame,
      model,
      24,
      "walkthrough"
    );
    const rest0 = simulateUpcomingGameCounterfactual(
      vance.player,
      engineered.byPlayer["p01"],
      bundle.upcomingGame,
      model,
      0,
      "rest"
    );

    expect(cap24.projectedProbability7d).toBeLessThan(full38.projectedProbability7d);
    expect(rest0.projectedProbability7d).toBeLessThan(cap24.projectedProbability7d);
    expect(rest0.projectedEwmaAcwr).toBeLessThan(full38.projectedEwmaAcwr);
  });

  it("round-trips CSV export/import and generates a clean pre-game staff brief", () => {
    const csv = exportDatasetToCsv(bundle);
    const parsed = parseUploadedCsv(csv, "Hawks Roundtrip.csv");
    expect(parsed.players.length).toBe(12);
    expect(parsed.logs.length).toBe(1008);
    expect(parsed.isCustomUpload).toBe(true);
    expect(parsed.players[0].role).toBe(bundle.players[0].role);
    expect(parsed.players[0].heightCm).toBe(bundle.players[0].heightCm);
    expect(parsed.players[2].priorSoftTissueEvents).toBe(bundle.players[2].priorSoftTissueEvents);

    const assessments = bundle.players
      .map((p) => assessPlayerRow(model, engineered.latestByPlayer[p.id]))
      .sort((a, b) => b.probability7d - a.probability7d);
    const brief = buildPreGameStaffBriefMarkdown(bundle, assessments, model, { p01: 22 });
    expect(brief).toContain("Marcus Vance");
    expect(brief).toContain("22 min");
    expect(brief).toContain("ROC-AUC");
  });

  it("classifies risk tiers monotonically", () => {
    expect(classifyRiskTier(0.05)).toBe("low");
    expect(classifyRiskTier(0.15)).toBe("elevated");
    expect(classifyRiskTier(0.28)).toBe("high");
    expect(classifyRiskTier(0.45)).toBe("critical");
  });
});
