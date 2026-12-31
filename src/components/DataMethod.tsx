import { useRef, useState } from "react";
import { AlertTriangle, BookOpen, Check, Database, Download, Lock, RotateCcw, Upload } from "lucide-react";
import type { DatasetBundle, TrainedHazardModel } from "../types";
import { exportDatasetToCsv, parseUploadedCsv } from "../engine/csv";
import { FEATURE_SPECS } from "../engine/features";
import { fmtDateWithWeekday, num, pct } from "../lib/format";

function downloadTextFile(filename: string, text: string, mime = "text/csv;charset=utf-8"): void {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

const CSV_COLUMNS: { col: string; req: string; desc: string }[] = [
  { col: "date", req: "required", desc: "ISO date (YYYY-MM-DD) of the player-day" },
  { col: "player_id / player_name", req: "required", desc: "Stable athlete identifier (or name if no ID column)" },
  { col: "minutes", req: "required", desc: "Game minutes played (0 on non-game days)" },
  { col: "player_load_au", req: "required", desc: "Accelerometer / IMU mechanical load in arbitrary units" },
  { col: "is_game_day, opponent, is_away, travel_km, tz_shift_hours", req: "optional", desc: "Schedule & travel context" },
  { col: "practice_minutes, high_speed_dist_m, decel_count, rpe, session_load_au", req: "optional", desc: "Session & high-intensity braking inputs (derived heuristically if absent)" },
  { col: "wellness_sleep, wellness_soreness", req: "optional", desc: "Daily 1–10 sleep quality and lower-body soreness" },
  { col: "soft_tissue_event_next7d", req: "target", desc: "1 if a non-contact lower-extremity soft-tissue event occurred in the following 7 days" },
  { col: "position, role, age, height_cm, weight_kg, prior_soft_tissue_events, baseline_minutes, usage_rate", req: "optional", desc: "Athlete profile fields (first row per player is used)" },
];

export function DataMethod({
  dataset,
  model,
  isCustom,
  onReplace,
  onReset,
}: {
  dataset: DatasetBundle;
  model: TrainedHazardModel;
  isCustom: boolean;
  onReplace: (bundle: DatasetBundle) => void;
  onReset: () => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedName, setLoadedName] = useState<string | null>(null);

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result ?? "");
        const parsed = parseUploadedCsv(text, file.name);
        onReplace(parsed);
        setLoadedName(file.name);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not parse that CSV file.");
      }
    };
    reader.onerror = () => setError("Could not read that file from disk.");
    reader.readAsText(file);
  };

  const eventsInCohort = dataset.logs.filter((l) => l.softTissueEventNext7d).length;

  return (
    <section className="tab-panel" id="panel-data" role="tabpanel" aria-labelledby="tab-data">
      <div className="page-head">
        <div className="section-eyebrow">DATA &amp; METHOD</div>
        <h1>Your data, your model, your browser.</h1>
        <p className="page-sub">
          Loadline ships with a reproducible 84-day demonstration cohort so you can explore the full workflow
          immediately — and accepts any team&rsquo;s de-identified tracking CSV to refit the same calibrated hazard
          model locally. Nothing is uploaded to a server.
        </p>
      </div>

      <div className="data-top">
        <div className="panel-card dataset-card">
          <div className="block-head">
            <h3>
              <Database size={16} aria-hidden="true" /> Active cohort
            </h3>
            <span className="block-sub">{isCustom ? "uploaded from your device" : "reproducible synthetic demonstration cohort"}</span>
          </div>
          <div className="dataset-title">{dataset.title}</div>
          <div className="dataset-sub">{dataset.subtitle}</div>
          <div className="dataset-stats">
            <div>
              <span>Team</span>
              <strong>{dataset.teamName}</strong>
            </div>
            <div>
              <span>Season window</span>
              <strong>{dataset.seasonLabel}</strong>
            </div>
            <div>
              <span>As of</span>
              <strong>{fmtDateWithWeekday(dataset.asOfDate)}</strong>
            </div>
            <div>
              <span>Players</span>
              <strong>{dataset.players.length}</strong>
            </div>
            <div>
              <span>Player-days</span>
              <strong>{dataset.logs.length.toLocaleString()}</strong>
            </div>
            <div>
              <span>Labeled windows</span>
              <strong>{eventsInCohort.toLocaleString()}</strong>
            </div>
          </div>
          {isCustom && (
            <div className="custom-note">
              <Check size={14} aria-hidden="true" /> Custom file loaded{loadedName ? `: ${loadedName}` : ""}. Model
              retrained on {model.evaluation.sampleCount} supervised rows (AUC {model.evaluation.rocAuc.toFixed(3)}).
              Reload the page to restore the demo cohort, or use the reset button.
            </div>
          )}
        </div>

        <div className="panel-card action-card">
          <div className="block-head">
            <h3>Bring your own tracking data</h3>
            <span className="block-sub">CSV stays on this device</span>
          </div>
          <div className="action-buttons">
            <button
              type="button"
              className="btn btn-accent"
              onClick={() => downloadTextFile(`loadline-cohort-${dataset.id}.csv`, exportDatasetToCsv(dataset))}
            >
              <Download size={14} aria-hidden="true" /> Export cohort CSV
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
              <Upload size={14} aria-hidden="true" /> Upload team CSV
            </button>
            {isCustom && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  onReset();
                  setLoadedName(null);
                  setError(null);
                }}
              >
                <RotateCcw size={14} aria-hidden="true" /> Restore demo cohort
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept=".csv,text/csv"
              className="visually-hidden"
              aria-label="Upload team tracking CSV"
              onChange={(e) => {
                handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          {error && (
            <div className="error-banner" role="alert">
              <AlertTriangle size={14} aria-hidden="true" /> {error}
            </div>
          )}
          <div className="privacy-strip">
            <Lock size={14} aria-hidden="true" />
            <div>
              <strong>Local inference.</strong> Feature engineering, model fitting, calibration and minute-cap
              simulation all run in this browser tab. No account, no backend, no analytics, no API keys.
            </div>
          </div>
          <p className="control-note">
            Uploading a file replaces the in-memory cohort for this session. Saved staff caps persist separately in
            localStorage.
          </p>
        </div>
      </div>

      <div className="panel-card">
        <div className="block-head">
          <h3>CSV schema</h3>
          <span className="block-sub">export the demo cohort to see a complete example</span>
        </div>
        <div className="table-wrap">
          <table className="schema-table">
            <thead>
              <tr>
                <th>Column</th>
                <th>Status</th>
                <th>Meaning</th>
              </tr>
            </thead>
            <tbody>
              {CSV_COLUMNS.map((c) => (
                <tr key={c.col}>
                  <td>
                    <code>{c.col}</code>
                  </td>
                  <td>
                    <span className={`req-badge req-${c.req}`}>{c.req}</span>
                  </td>
                  <td>{c.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="panel-card">
        <div className="block-head">
          <h3>Seven signals in the hazard model</h3>
          <span className="block-sub">each engineered from past &amp; current days only</span>
        </div>
        <div className="feature-grid">
          {FEATURE_SPECS.map((f, i) => (
            <div className="feature-card" key={f.key}>
              <div className="feature-index">{String(i + 1).padStart(2, "0")}</div>
              <div className="feature-body">
                <h4>
                  {f.label} <span className="feature-unit">{f.unit}</span>
                </h4>
                <p>{f.clinicalRationale}</p>
                <div className="feature-foot">
                  <span>
                    Odds ratio per SD <strong>{model.coefficients[i]?.oddsRatioPerSd.toFixed(2)}×</strong>
                  </span>
                  <span>
                    p = <strong>{model.coefficients[i] && model.coefficients[i].pValue < 0.001 ? "<0.001" : model.coefficients[i]?.pValue.toFixed(3)}</strong>
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="data-two">
        <div className="panel-card">
          <div className="block-head">
            <h3>
              <BookOpen size={16} aria-hidden="true" /> Pipeline &amp; formulas
            </h3>
          </div>
          <ol className="pipeline-list">
            <li>
              <strong>Daily composite load</strong> = 0.60 × accelerometer player-load AU + 0.40 × session-RPE load
              (duration × RPE).
            </li>
            <li>
              <strong>EWMA ACWR</strong> = EWMA<sub>7</sub> ÷ EWMA<sub>28</sub>, decay α = 2/(N+1). We also compute the
              coupled rolling 7:28 ratio, the uncoupled 7-vs-prior-21 ratio, and Foster monotony (weekly mean ÷ SD) &amp;
              strain (weekly sum × monotony) for comparison.
            </li>
            <li>
              <strong>3-day deceleration spike</strong> = mean high-intensity decelerations over the last 3 days ÷
              player&rsquo;s prior 21-day baseline.
            </li>
            <li>
              <strong>Schedule congestion</strong> = back-to-back indicator (1.5) + (games in 6 days − 2) × 0.65 +
              7-day cumulative minutes ÷ 140.
            </li>
            <li>
              <strong>Soreness above baseline</strong> = today&rsquo;s 1–10 lower-body soreness minus the player&rsquo;s
              trailing 21-day mean. <strong>Sleep &amp; travel debt</strong> = 0.85 × max(0, 7.6 − sleep) + 0.45 ×
              (weekly travel km ÷ 1,500 + 7-day timezone shifts × 0.45).
            </li>
            <li>
              <strong>Prior history &amp; age</strong> = 0.75 × prior soft-tissue events + 0.14 × max(0, age − 24).
            </li>
            <li>
              <strong>Model</strong> = logistic regression on standardized features with L2 penalty (λ = {model.lambda}),
              fitted by IRLS; probabilities calibrated by an unpenalized intercept. Final 7 days are right-censored to
              avoid outcome leakage.
            </li>
          </ol>
        </div>

        <div className="panel-card">
          <div className="block-head">
            <h3>Built with honesty</h3>
          </div>
          <ul className="honesty-list">
            <li>
              <strong>Synthetic demo cohort disclosed.</strong> The 12-player × 84-day dataset is generated by a
              documented, seeded simulation calibrated to published effect sizes — it contains no real athlete data.
              The data-generating weights are listed in <code>src/data/cohort.ts</code>.
            </li>
            <li>
              <strong>This is not a medical device.</strong> A 7-day hazard estimate supports staff judgment; it does
              not diagnose injuries. Clinical screening, imaging and player-reported symptoms always win.
            </li>
            <li>
              <strong>ACWR is one input, not a gate.</strong> The acute:chronic ratio literature is contested
              (Impellizzeri et al. 2020); Loadline uses it inside a multivariate model with uncertainty exposed
              (Wald CIs, calibration curve, out-of-time validation).
            </li>
            <li>
              <strong>No hidden uploads.</strong> Fonts and scripts are bundled locally; the app makes zero network
              requests after load and has no microphone, camera or account access.
            </li>
          </ul>
          <div className="stack-line">
            React 19 · TypeScript · Vite 6 · hand-built SVG charts · Vitest 4 · Fontsource (Fraunces, Figtree, JetBrains
            Mono) · lucide-react · GitHub Actions · GitHub Pages
          </div>
        </div>
      </div>

      <div className="footer-strip">
        <span>
          <strong>Loadline</strong> — sports-science workload &amp; soft-tissue hazard lab · built solo by Vedant for
          the AQX Sports Analytics Data Bowl 5.0
        </span>
        <span className="mono-dim">
          {num(model.evaluation.rocAuc, 3)} AUC · {pct(model.evaluation.baseRate)} base rate · {dataset.logs.length}{" "}
          player-days
        </span>
      </div>
    </section>
  );
}
