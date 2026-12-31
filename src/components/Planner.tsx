import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Check, Copy, Download, FileText, RotateCcw } from "lucide-react";
import type {
  CounterfactualOption,
  DatasetBundle,
  EngineeredRow,
  PlayerRiskAssessment,
  TrainedHazardModel,
} from "../types";
import { buildPreGameStaffBriefMarkdown } from "../engine/csv";
import { simulateUpcomingGameCounterfactual } from "../engine/model";
import { num, pct, TIER_LABEL } from "../lib/format";
import { RiskCurveChart, RiskGauge } from "./charts";

type PracticeIntensity = CounterfactualOption["practiceIntensity"];

const PRACTICE_OPTIONS: { id: PracticeIntensity; label: string; desc: string }[] = [
  { id: "rest", label: "Rest / rehab", desc: "0 practice min" },
  { id: "walkthrough", label: "Walkthrough", desc: "12 practice min" },
  { id: "normal", label: "Full practice", desc: "24 practice min" },
];

const PRACTICE_LABEL: Record<PracticeIntensity, string> = {
  rest: "Rest / rehab",
  walkthrough: "Walkthrough",
  normal: "Full practice",
};

function downloadTextFile(filename: string, text: string): void {
  const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function Planner({
  dataset,
  model,
  assessments,
  byPlayer,
  selectedId,
  onSelectPlayer,
  customCaps,
  onSaveCap,
  onResetCap,
}: {
  dataset: DatasetBundle;
  model: TrainedHazardModel;
  assessments: PlayerRiskAssessment[];
  byPlayer: Record<string, EngineeredRow[]>;
  selectedId: string;
  onSelectPlayer: (id: string) => void;
  customCaps: Record<string, number>;
  onSaveCap: (id: string, minutes: number) => void;
  onResetCap: (id: string) => void;
}) {
  const selected = assessments.find((a) => a.player.id === selectedId) ?? assessments[0];
  const player = selected.player;
  const series = byPlayer[player.id] ?? [];

  const capFor = (a: PlayerRiskAssessment): number => customCaps[a.player.id] ?? a.recommendedMaxMinutes;

  const recommendedCap = capFor(selected);
  const [minutes, setMinutes] = useState<number>(recommendedCap);
  const [practice, setPractice] = useState<PracticeIntensity>(recommendedCap === 0 ? "rest" : "walkthrough");
  const [copied, setCopied] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  useEffect(() => {
    const a = assessments.find((x) => x.player.id === selectedId) ?? assessments[0];
    const cap = customCaps[a.player.id] ?? a.recommendedMaxMinutes;
    setMinutes(cap);
    setPractice(cap === 0 ? "rest" : "walkthrough");
    setCopied(false);
    setSavedFlash(false);
    // Only reset when the athlete changes (not when a cap is saved).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  const simulate = (m: number, intensity: PracticeIntensity) =>
    simulateUpcomingGameCounterfactual(player, series, dataset.upcomingGame, model, m, intensity);

  const unmanaged = useMemo(() => simulate(player.baselineMinutes, "normal"), [player, series, dataset, model]);
  const current = useMemo(() => simulate(minutes, practice), [minutes, practice, player, series, dataset, model]);
  const capPlan = useMemo(
    () => simulate(recommendedCap, recommendedCap === 0 ? "rest" : "walkthrough"),
    [recommendedCap, player, series, dataset, model]
  );
  const restPlan = useMemo(() => simulate(0, "rest"), [player, series, dataset, model]);

  const absReduction = unmanaged.projectedProbability7d - current.projectedProbability7d;
  const relReductionPct =
    unmanaged.projectedProbability7d > 1e-6 ? (absReduction / unmanaged.projectedProbability7d) * 100 : 0;

  const maxSlider = Math.max(44, player.baselineMinutes + 4);
  const curvePoints = useMemo(() => {
    const pts: { minutes: number; probability: number }[] = [];
    for (let m = 0; m <= maxSlider; m += 1) {
      pts.push({
        minutes: m,
        probability: simulateUpcomingGameCounterfactual(player, series, dataset.upcomingGame, model, m, practice)
          .projectedProbability7d,
      });
    }
    return pts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [player, series, dataset, model, practice, maxSlider]);

  const staffBrief = useMemo(
    () =>
      buildPreGameStaffBriefMarkdown(
        dataset,
        assessments,
        model,
        customCaps
      ),
    [dataset, assessments, model, customCaps]
  );

  const hasCustomCap = Object.prototype.hasOwnProperty.call(customCaps, player.id);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(staffBrief);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const applyPreset = (m: number, inten: PracticeIntensity) => {
    setMinutes(Math.max(0, Math.min(maxSlider, m)));
    setPractice(inten);
  };

  const scenarios: { name: string; plan: CounterfactualOption; highlight?: boolean }[] = [
    { name: "Play full baseline", plan: unmanaged },
    { name: "Staff cap + walkthrough", plan: capPlan },
    { name: "Your current plan", plan: current, highlight: true },
    { name: "Full rest / recovery", plan: restPlan },
  ];

  return (
    <section className="tab-panel" id="panel-planner" role="tabpanel" aria-labelledby="tab-planner">
      <div className="page-head">
        <div className="section-eyebrow">MINUTE-CAP COUNTERFACTUAL LAB</div>
        <h1>
          {minutes === 0
            ? `What if we sit ${player.name.split(" ")[0]} for this one?`
            : `What if we cap ${player.name.split(" ")[0]} at ${minutes} minutes?`}
        </h1>
        <p className="page-sub">
          Project tomorrow&rsquo;s 7-day soft-tissue hazard under any game-minute and practice plan. The simulator
          rolls the athlete&rsquo;s real 84-day load history forward with the chosen game exposure, recomputes every
          EWMA, deceleration-spike, strain and soreness feature, and feeds the calibrated model — so you can see the
          trade-off before the starting lineup is locked.
        </p>
      </div>

      <div className="planner-grid">
        <div className="panel-card planner-controls">
          <div className="block-head">
            <h3>Plan builder</h3>
            <span className="block-sub">
              next fixture: {dataset.upcomingGame.isAway ? "@" : "vs"} {dataset.upcomingGame.opponent} ·{" "}
              {dataset.upcomingGame.date}
            </span>
          </div>

          <label className="field-label" htmlFor="planner-player">
            Athlete
          </label>
          <select
            id="planner-player"
            className="select-input"
            value={selected.player.id}
            onChange={(e) => onSelectPlayer(e.target.value)}
          >
            {assessments.map((a) => (
              <option key={a.player.id} value={a.player.id}>
                #{a.player.jersey} {a.player.name} · {a.player.position} · {pct(a.probability7d)} ({TIER_LABEL[a.tier]})
              </option>
            ))}
          </select>

          <div className="athlete-snapshot">
            <div>
              <span>Unmanaged plan</span>
              <strong>
                {player.baselineMinutes} min · full practice → {pct(unmanaged.projectedProbability7d)}
              </strong>
            </div>
            <span className={`tier-pill tier-${unmanaged.tier}`}>{TIER_LABEL[unmanaged.tier]}</span>
          </div>

          <div className="slider-head">
            <label className="field-label" htmlFor="planner-minutes">
              Planned game minutes
            </label>
            <output className="slider-output" htmlFor="planner-minutes">
              {minutes} min
            </output>
          </div>
          <input
            id="planner-minutes"
            className="range-input"
            type="range"
            min={0}
            max={maxSlider}
            step={1}
            value={minutes}
            onChange={(e) => setMinutes(Number(e.target.value))}
            aria-valuetext={`${minutes} minutes`}
          />
          <div className="range-ticks" aria-hidden="true">
            <span>0</span>
            <span>12</span>
            <span>24</span>
            <span>36</span>
            <span>{maxSlider}</span>
          </div>

          <div className="field-label">Practice / shootaround load</div>
          <div className="segment" role="group" aria-label="Practice intensity">
            {PRACTICE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`segment-btn ${practice === opt.id ? "is-active" : ""}`}
                aria-pressed={practice === opt.id}
                onClick={() => setPractice(opt.id)}
              >
                <strong>{opt.label}</strong>
                <small>{opt.desc}</small>
              </button>
            ))}
          </div>

          <div className="preset-row">
            <button type="button" className="btn btn-ghost" onClick={() => applyPreset(player.baselineMinutes, "normal")}>
              Full baseline
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => applyPreset(recommendedCap, recommendedCap === 0 ? "rest" : "walkthrough")}>
              Staff cap ({recommendedCap}m)
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => applyPreset(0, "rest")}>
              Rest
            </button>
          </div>

          <div className="save-cap-row">
            <button
              type="button"
              className="btn btn-accent btn-block"
              onClick={() => {
                onSaveCap(player.id, minutes);
                setSavedFlash(true);
                window.setTimeout(() => setSavedFlash(false), 1800);
              }}
            >
              {savedFlash ? (
                <>
                  <Check size={15} aria-hidden="true" /> Saved {minutes} min cap
                </>
              ) : (
                <>Save {minutes} min as staff cap</>
              )}
            </button>
            {hasCustomCap && (
              <button
                type="button"
                className="btn btn-link"
                onClick={() => {
                  onResetCap(player.id);
                  setMinutes(selected.recommendedMaxMinutes);
                }}
              >
                <RotateCcw size={13} aria-hidden="true" /> Reset to model cap
              </button>
            )}
          </div>
          <p className="control-note">
            Saved caps are stored only in this browser and flow into the exportable pre-game staff brief below.
          </p>
        </div>

        <div className="planner-results">
          <div className="result-hero">
            <div className="result-gauge">
              <RiskGauge probability={current.projectedProbability7d} tier={current.tier} label="projected hazard" />
            </div>
            <div className="result-summary">
              <span className="section-eyebrow">PROJECTED 7-DAY HAZARD · YOUR PLAN</span>
              <div className="result-compare">
                <span className={`tier-pill tier-${current.tier}`}>{TIER_LABEL[current.tier]}</span>
                <span className="result-from">
                  unmanaged <strong>{pct(unmanaged.projectedProbability7d)}</strong> → now{" "}
                  <strong>{pct(current.projectedProbability7d)}</strong>
                </span>
              </div>
              <div className={`delta-callout ${absReduction >= 0 ? "is-good" : "is-bad"}`}>
                <strong>
                  {absReduction >= 0 ? "−" : "+"}
                  {Math.abs(absReduction * 100).toFixed(1)} pts
                </strong>
                <span>
                  absolute hazard {absReduction >= 0 ? "reduction" : "increase"} (
                  {relReductionPct >= 0 ? "−" : "+"}
                  {Math.abs(relReductionPct).toFixed(0)}% relative)
                </span>
              </div>
              <p className="result-note">
                {absReduction > 0.005
                  ? current.tier === unmanaged.tier
                    ? `${player.name.split(" ")[0]} stays ${TIER_LABEL[current.tier]}, but projected hazard falls from ${pct(unmanaged.projectedProbability7d)} to ${pct(current.projectedProbability7d)} under ${minutes} min + ${PRACTICE_LABEL[practice].toLowerCase()}.`
                    : `${player.name.split(" ")[0]} moves from ${TIER_LABEL[unmanaged.tier]} to ${TIER_LABEL[current.tier]} under ${minutes} min + ${PRACTICE_LABEL[practice].toLowerCase()}.`
                  : absReduction < -0.005
                    ? `This plan pushes ${player.name.split(" ")[0]} above the unmanaged hazard — consider a lower minute cap or a walkthrough-only day.`
                    : "This plan is roughly equivalent to the unmanaged baseline. Move the slider to find a safer minute band."}
              </p>
            </div>
          </div>

          <div className="result-metrics">
            <div>
              <span>Projected EWMA ACWR</span>
              <strong>{num(current.projectedEwmaAcwr)}</strong>
              <small className={current.projectedEwmaAcwr > 1.3 ? "metric-bad" : "metric-ok"}>
                {current.projectedEwmaAcwr > 1.3 ? "above 1.30 surge zone" : "inside 0.80–1.30 band"}
              </small>
            </div>
            <div>
              <span>3d decel spike</span>
              <strong>{num(current.projectedDecelRatio)}×</strong>
              <small className={current.projectedDecelRatio > 1.35 ? "metric-bad" : "metric-ok"}>
                baseline 21-day reference = 1.00×
              </small>
            </div>
            <div>
              <span>Foster 7-day strain</span>
              <strong>{num(current.projectedStrain7, 1)}</strong>
              <small className="metric-neutral">kAU · weekly load × monotony</small>
            </div>
            <div>
              <span>Illustrative net points</span>
              <strong>
                {current.expectedWinImpactPts > 0 ? "+" : ""}
                {current.expectedWinImpactPts.toFixed(1)}
              </strong>
              <small className="metric-neutral">transparent minutes → margin proxy</small>
            </div>
          </div>
        </div>
      </div>

      <div className="panel-card curve-card">
        <div className="block-head">
          <h3>Projected hazard vs planned minutes</h3>
          <span className="block-sub">
            practice load held at <strong>{PRACTICE_LABEL[practice]}</strong> · marker = your current plan
          </span>
        </div>
        <RiskCurveChart
          points={curvePoints}
          baselineMinutes={player.baselineMinutes}
          currentMinutes={minutes}
          capMinutes={recommendedCap}
        />
      </div>

      <div className="planner-two">
        <div className="panel-card">
          <div className="block-head">
            <h3>Scenario comparison</h3>
            <span className="block-sub">same athlete, same opponent, different staff decisions</span>
          </div>
          <div className="table-wrap">
            <table className="scenario-table">
              <thead>
                <tr>
                  <th>Plan</th>
                  <th className="num">Min</th>
                  <th>Practice</th>
                  <th className="num">Hazard</th>
                  <th className="num">Δ vs full</th>
                  <th className="num">ACWR</th>
                  <th className="num">Decel</th>
                  <th className="num">Strain</th>
                </tr>
              </thead>
              <tbody>
                {scenarios.map(({ name, plan, highlight }) => {
                  const delta = plan.projectedProbability7d - unmanaged.projectedProbability7d;
                  return (
                    <tr key={name} className={highlight ? "is-highlight" : ""}>
                      <td>
                        <strong>{name}</strong>
                        {highlight && <span className="your-chip">YOUR PLAN</span>}
                      </td>
                      <td className="num">{plan.plannedMinutes}</td>
                      <td>{PRACTICE_LABEL[plan.practiceIntensity]}</td>
                      <td className="num">
                        <span className={`tier-text tier-${plan.tier}`}>{pct(plan.projectedProbability7d)}</span>
                      </td>
                      <td className={`num ${delta <= 0 ? "delta-good" : "delta-bad"}`}>
                        {delta === 0 ? "—" : `${delta > 0 ? "+" : "−"}${Math.abs(delta * 100).toFixed(1)} pts`}
                      </td>
                      <td className="num">{num(plan.projectedEwmaAcwr)}</td>
                      <td className="num">{num(plan.projectedDecelRatio)}×</td>
                      <td className="num">{num(plan.projectedStrain7, 1)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="panel-note panel-note-foot">
            <AlertTriangle size={13} aria-hidden="true" /> Scenario projections assume the athlete&rsquo;s modelled
            response to acute load; pain, medical imaging and in-game movement quality always take precedence. The
            &ldquo;illustrative net points&rdquo; proxy is a transparent minutes-to-margin heuristic, not a win
            probability.
          </div>
        </div>

        <div className="panel-card brief-card">
          <div className="block-head">
            <h3>
              <FileText size={16} aria-hidden="true" /> Pre-game staff brief
            </h3>
            <span className="block-sub">auto-generated from current caps</span>
          </div>
          <div className="brief-actions">
            <button
              type="button"
              className="btn btn-accent"
              onClick={() =>
                downloadTextFile(
                  `loadline-staff-brief-${dataset.teamName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${dataset.asOfDate}.md`,
                  staffBrief
                )
              }
            >
              <Download size={14} aria-hidden="true" /> Download .md
            </button>
            <button type="button" className="btn btn-ghost" onClick={handleCopy}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copied ? "Copied" : "Copy brief"}
            </button>
          </div>
          <pre className="brief-preview">{staffBrief}</pre>
        </div>
      </div>
    </section>
  );
}
