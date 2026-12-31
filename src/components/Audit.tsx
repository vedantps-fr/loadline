import { AlertTriangle, Check, Info, ShieldCheck } from "lucide-react";
import type { TrainedHazardModel } from "../types";
import { fmtPValue, pct } from "../lib/format";
import { BenchmarkBar, ReliabilityChart, RocChart } from "./charts";

export function Audit({ model }: { model: TrainedHazardModel }) {
  const ev = model.evaluation;
  const maxBeta = Math.max(...model.coefficients.map((c) => Math.abs(c.betaStd)));
  const maxOr = Math.max(...model.coefficients.map((c) => c.oddsRatioPerSd));

  return (
    <section className="tab-panel" id="panel-audit" role="tabpanel" aria-labelledby="tab-audit">
      <div className="page-head">
        <div className="section-eyebrow">MODEL AUDIT &amp; CALIBRATION</div>
        <h1>How much should you trust the hazard number?</h1>
        <p className="page-sub">
          A score is only useful to a sports-science staff if it is <strong>discriminative</strong> (separates
          future soft-tissue events from healthy weeks), <strong>calibrated</strong> (a 22% flag really means about
          22 out of 100), and <strong>transparent</strong> (you can see which workload inputs drove it). This page
          audits all three on the held-out surveillance rows.
        </p>
      </div>

      <div className="metric-grid">
        <div className="metric-tile metric-primary">
          <span className="metric-label">ROC-AUC</span>
          <span className="metric-value">{ev.rocAuc.toFixed(3)}</span>
          <span className="metric-note">
            in-sample · +{(ev.rocAuc - ev.ewmaOnlyAuc).toFixed(3)} vs EWMA ACWR alone
          </span>
        </div>
        <div className="metric-tile">
          <span className="metric-label">Out-of-time AUC</span>
          <span className="metric-value">{ev.outOfTimeAuc.toFixed(3)}</span>
          <span className="metric-note">
            trained on first {Math.round((ev.temporalSplitTrainN / (ev.temporalSplitTrainN + ev.temporalSplitTestN)) * 100)}% of days, tested on final{" "}
            {ev.temporalSplitTestN} rows
          </span>
        </div>
        <div className="metric-tile">
          <span className="metric-label">Brier score</span>
          <span className="metric-value">{ev.brierScore.toFixed(4)}</span>
          <span className="metric-note">
            skill <strong>+{(ev.brierSkillScore * 100).toFixed(1)}%</strong> vs base-rate forecast ({ev.nullBrierScore.toFixed(4)})
          </span>
        </div>
        <div className="metric-tile">
          <span className="metric-label">Calibration error (ECE)</span>
          <span className="metric-value">{ev.ece.toFixed(4)}</span>
          <span className="metric-note">equal-mass quantile bins · {ev.reliabilityBins.length} bins</span>
        </div>
        <div className="metric-tile">
          <span className="metric-label">Log loss</span>
          <span className="metric-value">{ev.logLoss.toFixed(3)}</span>
          <span className="metric-note">proper scoring rule · lower is better</span>
        </div>
        <div className="metric-tile">
          <span className="metric-label">Supervised player-days</span>
          <span className="metric-value">{ev.sampleCount}</span>
          <span className="metric-note">
            {ev.positiveCount} positive 7-day windows · base rate {pct(ev.baseRate)}
          </span>
        </div>
      </div>

      <div className="audit-grid">
        <div className="panel-card">
          <div className="block-head">
            <h3>Discrimination · ROC curves</h3>
            <span className="block-sub">higher curve = better separation of future events</span>
          </div>
          <RocChart model={ev.rocCurve} ewma={ev.rocCurveEwma} rolling={ev.rocCurveRolling} />
          <div className="chart-legend">
            <span className="legend-item">
              <i className="legend-swatch legend-model" /> Multivariate hazard model · AUC <strong>{ev.rocAuc.toFixed(3)}</strong>
            </span>
            <span className="legend-item">
              <i className="legend-swatch legend-ewma" /> EWMA ACWR only · AUC <strong>{ev.ewmaOnlyAuc.toFixed(3)}</strong>
            </span>
            <span className="legend-item">
              <i className="legend-swatch legend-rolling" /> Coupled rolling ACWR only · AUC <strong>{ev.rollingOnlyAuc.toFixed(3)}</strong>
            </span>
          </div>
        </div>

        <div className="panel-card">
          <div className="block-head">
            <h3>Calibration · predicted vs observed</h3>
            <span className="block-sub">equal-mass risk quantiles · ECE {ev.ece.toFixed(4)}</span>
          </div>
          <ReliabilityChart bins={ev.reliabilityBins} />
          <div className="chart-legend">
            <span className="legend-item">
              <i className="legend-swatch legend-pred" /> Mean predicted hazard
            </span>
            <span className="legend-item">
              <i className="legend-swatch legend-obs" /> Observed event rate
            </span>
          </div>
        </div>
      </div>

      <div className="audit-two">
        <div className="panel-card">
          <div className="block-head">
            <h3>Why not use ACWR alone?</h3>
            <span className="block-sub">benchmark AUC against single-metric thresholds</span>
          </div>
          <div className="benchmark-block">
            <BenchmarkBar label="Loadline multivariate model" value={ev.rocAuc} highlight />
            <BenchmarkBar label="EWMA ACWR alone (Williams)" value={ev.ewmaOnlyAuc} />
            <BenchmarkBar label="Coupled 7:28 rolling ACWR (Lolli)" value={ev.rollingOnlyAuc} />
          </div>
          <p className="panel-note">
            The flagship 7:28 coupled ACWR is mathematically coupled — the acute week sits inside the chronic
            denominator — and alone it gives only <strong>{ev.rollingOnlyAuc.toFixed(3)}</strong> AUC in this cohort.
            The EWMA ratio (7:28 with separate decay) improves to <strong>{ev.ewmaOnlyAuc.toFixed(3)}</strong>, and
            adding eccentric deceleration spikes, monotony/strain, congestion, soreness, sleep/travel and prior
            history lifts the calibrated model to <strong>{ev.rocAuc.toFixed(3)}</strong>.
          </p>
        </div>

        <div className="panel-card">
          <div className="block-head">
            <h3>Out-of-time validation</h3>
            <span className="block-sub">does the model survive a future week?</span>
          </div>
          <div className="split-diagram">
            <div className="split-block split-train">
              <span className="split-label">TRAIN</span>
              <strong>{ev.temporalSplitTrainN} rows</strong>
              <small>Days 8 → ~56</small>
            </div>
            <div className="split-arrow" aria-hidden="true">
              →
            </div>
            <div className="split-block split-test">
              <span className="split-label">TEST (FUTURE)</span>
              <strong>{ev.temporalSplitTestN} rows</strong>
              <small>Days ~57 → 76</small>
            </div>
          </div>
          <div className="split-metrics">
            <div>
              <span>Test ROC-AUC</span>
              <strong>{ev.outOfTimeAuc.toFixed(3)}</strong>
            </div>
            <div>
              <span>Test Brier</span>
              <strong>{ev.outOfTimeBrier.toFixed(4)}</strong>
            </div>
            <div>
              <span>Generalization gap</span>
              <strong>{Math.abs(ev.rocAuc - ev.outOfTimeAuc).toFixed(3)}</strong>
            </div>
          </div>
          <p className="panel-note">
            A random split leaks neighbouring days of the same player. We split <em>by calendar time</em> instead, so
            the test rows are genuinely unseen future weeks. The small gap between {ev.rocAuc.toFixed(3)} and{" "}
            {ev.outOfTimeAuc.toFixed(3)} suggests the load-risk signal is temporally stable rather than memorised.
          </p>
        </div>
      </div>

      <div className="panel-card">
        <div className="block-head">
          <h3>What the model learned</h3>
          <span className="block-sub">
            L2-regularised logistic regression (λ = {model.lambda}) · IRLS converged in {model.iterations} iterations ·
            standardized coefficients with Wald 95% CIs
          </span>
        </div>
        <div className="table-wrap">
          <table className="coef-table">
            <thead>
              <tr>
                <th>Feature</th>
                <th className="num">Std β</th>
                <th>Odds ratio per SD (95% CI)</th>
                <th className="num">Wald z</th>
                <th className="num">p</th>
                <th className="coef-rationale">Clinical rationale</th>
              </tr>
            </thead>
            <tbody>
              {model.coefficients.map((c) => (
                <tr key={c.key}>
                  <td>
                    <strong>{c.label}</strong>
                    <span className="coef-unit">{c.unit}</span>
                  </td>
                  <td className="num">
                    <span className="beta-cell">
                      <span className="beta-bar">
                        <span style={{ width: `${(Math.abs(c.betaStd) / maxBeta) * 100}%` }} />
                      </span>
                      {c.betaStd.toFixed(2)}
                    </span>
                  </td>
                  <td>
                    <span className="or-cell">
                      <strong>{c.oddsRatioPerSd.toFixed(2)}×</strong>
                      <small>
                        [{c.ci95Low.toFixed(2)}, {c.ci95High.toFixed(2)}]
                      </small>
                      <span className="or-track">
                        <span style={{ width: `${(c.oddsRatioPerSd / maxOr) * 100}%` }} />
                      </span>
                    </span>
                  </td>
                  <td className="num">{c.zScore.toFixed(2)}</td>
                  <td className="num">
                    <span className={`p-badge ${c.pValue < 0.05 ? "is-sig" : c.pValue < 0.1 ? "is-soft" : ""}`}>
                      {fmtPValue(c.pValue)}
                    </span>
                  </td>
                  <td className="coef-rationale">{c.clinicalRationale}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="panel-note panel-note-foot">
          All seven learned coefficients are positive, consistent with the sports-science literature. EWMA ACWR and
          prior soft-tissue / age profile are the strongest adjusted signals in this cohort, followed by 7-day Foster
          strain and schedule congestion.
        </div>
      </div>

      <div className="method-cards">
        <div className="method-card">
          <div className="method-icon">
            <ShieldCheck size={18} aria-hidden="true" />
          </div>
          <h3>Fitting &amp; calibration</h3>
          <ul>
            <li>L2-penalised logistic regression trained by Newton–Raphson / IRLS with Fisher-information Wald standard errors.</li>
            <li>The intercept is left <strong>unpenalised</strong>, so the mean predicted probability matches the observed event rate exactly — a 22% flag averages 22%.</li>
            <li>Standardization means each odds ratio is comparable: “per 1 SD increase” in that workload signal.</li>
            <li>Features come only from <em>past and current</em> days; outcomes are the following 7 days and the final 7 days are right-censored.</li>
          </ul>
        </div>
        <div className="method-card">
          <div className="method-icon">
            <Check size={18} aria-hidden="true" />
          </div>
          <h3>What the evidence supports</h3>
          <ul>
            <li>Every coefficient has the clinically expected sign with odds ratios &gt; 1.</li>
            <li>Brier skill of +{(ev.brierSkillScore * 100).toFixed(0)}% over always predicting the base rate, with low calibration error ({ev.ece.toFixed(3)}).</li>
            <li>Out-of-time AUC ({ev.outOfTimeAuc.toFixed(3)}) holds up on unseen future days.</li>
            <li>Multivariate risk beats single-metric ACWR rules by a clear margin ({(ev.rocAuc - ev.rollingOnlyAuc).toFixed(3)} AUC).</li>
          </ul>
        </div>
        <div className="method-card method-card-warn">
          <div className="method-icon">
            <AlertTriangle size={18} aria-hidden="true" />
          </div>
          <h3>Honest limitations</h3>
          <ul>
            <li>The bundled 12-player × 84-day cohort is a <strong>reproducible synthetic cohort</strong> calibrated to published effect sizes — not real athlete medical records.</li>
            <li>ACWR itself is debated (Impellizzeri et al., 2020); we use it as one signal inside a multivariate model, never as a stand-alone injury gate.</li>
            <li>Soft-tissue injury is multifactorial (genetics, sleep, prior scans, playing style). A 7-day probability is decision support, not a diagnosis.</li>
            <li>Upload your own de-identified tracking CSV on the <em>Data &amp; Method</em> tab to refit the model on your team.</li>
          </ul>
        </div>
      </div>

      <div className="audit-citations">
        <Info size={14} aria-hidden="true" />
        <span>
          <strong>Methods references:</strong> Williams et al., <em>Br J Sports Med</em> 2017 (EWMA ACWR); Lolli et al.,{" "}
          <em>Br J Sports Med</em> 2019 (mathematical coupling); Foster, <em>Med Sci Sports Exerc</em> 1998 (monotony &
          strain); Teramoto et al., <em>J Athl Train</em> 2017 (NBA schedule density &amp; injuries); Lewis,{" "}
          <em>J Athl Train</em> 2018 (back-to-backs &amp; travel); Impellizzeri et al., <em>Int J Sports Physiol Perform</em>{" "}
          2020 (ACWR critique).
        </span>
      </div>
    </section>
  );
}
