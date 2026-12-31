import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CalendarDays, ChevronRight, MapPin, Plane } from "lucide-react";
import type { DatasetBundle, EngineeredRow, PlayerRiskAssessment, TrainedHazardModel } from "../types";
import { fmtDateShort, fmtDateWithWeekday, num, pct, TIER_LABEL } from "../lib/format";
import { predictRowProbability } from "../engine/model";
import {
  DriverBars,
  LoadAcwrChart,
  RiskGauge,
  RiskTrajectoryChart,
  Sparkline,
  tierColor,
} from "./charts";

type Filter = "all" | "flagged" | "cleared";

export function Board({
  dataset,
  assessments,
  byPlayer,
  model,
  selectedId,
  onSelect,
  onOpenPlanner,
}: {
  dataset: DatasetBundle;
  assessments: PlayerRiskAssessment[];
  byPlayer: Record<string, EngineeredRow[]>;
  model: TrainedHazardModel;
  selectedId: string;
  onSelect: (id: string) => void;
  onOpenPlanner: (id: string) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");

  const histories = useMemo(() => {
    const out: Record<string, number[]> = {};
    for (const p of dataset.players) {
      out[p.id] = (byPlayer[p.id] ?? []).map((r) => predictRowProbability(model, r.features));
    }
    return out;
  }, [dataset, byPlayer, model]);

  const selected = assessments.find((a) => a.player.id === selectedId) ?? assessments[0];
  const flaggedCount = assessments.filter((a) => a.tier !== "low").length;
  const criticalCount = assessments.filter((a) => a.tier === "critical").length;
  const medianHazard = [...assessments].sort((a, b) => a.probability7d - b.probability7d)[
    Math.floor(assessments.length / 2)
  ]?.probability7d ?? 0;

  const visible = assessments.filter((a) =>
    filter === "all" ? true : filter === "flagged" ? a.tier !== "low" : a.tier === "low"
  );

  const selSeries = byPlayer[selected.player.id] ?? [];
  const selHist = histories[selected.player.id] ?? [];
  const tail28 = selSeries.slice(-28);
  const hist28 = selHist.slice(-28);
  const tail6 = selSeries.slice(-6);
  const hist6 = selHist.slice(-6);
  const g = dataset.upcomingGame;

  const headline =
    g.restDaysBefore === 0 ? "One night before the road back-to-back." : "Pre-game tissue-overload watchlist.";
  const subline = `The ${dataset.teamName} ${g.isAway ? "travel to" : "host"} ${g.opponent} on ${fmtDateWithWeekday(
    g.date
  )} — ${g.note}. The calibrated hazard engine flags ${flaggedCount} rotation players above the elevated threshold, with ${criticalCount} in the critical band.`;

  return (
    <section className="tab-panel" id="panel-board" role="tabpanel" aria-labelledby="tab-board">
      <div className="board-top">
        <div className="hero-card">
          <div className="hero-eyebrow">
            PRE-GAME AVAILABILITY BOARD · AS OF {fmtDateWithWeekday(dataset.asOfDate).toUpperCase()}
          </div>
          <h1>{headline}</h1>
          <p className="hero-sub">{subline}</p>
          <div className="hero-kpis">
            <div className="kpi">
              <span className="kpi-label">Flagged · Elevated+</span>
              <span className="kpi-value">
                {flaggedCount}
                <small> / {assessments.length}</small>
              </span>
              <span className="kpi-note">above threshold</span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Critical band</span>
              <span className="kpi-value kpi-critical">{criticalCount}</span>
              <span className="kpi-note">≥ 36% 7-day hazard</span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Cohort base rate</span>
              <span className="kpi-value">{pct(model.evaluation.baseRate)}</span>
              <span className="kpi-note">median roster {pct(medianHazard)}</span>
            </div>
            <div className="kpi">
              <span className="kpi-label">Model ROC-AUC</span>
              <span className="kpi-value">{model.evaluation.rocAuc.toFixed(3)}</span>
              <span className="kpi-note">out-of-time {model.evaluation.outOfTimeAuc.toFixed(3)}</span>
            </div>
          </div>
        </div>

        <aside className="slate-card" aria-label="Upcoming fixtures">
          <div className="section-eyebrow">
            <CalendarDays size={13} aria-hidden="true" /> NEXT {dataset.nextThreeGames.length} FIXTURES
          </div>
          <div className="slate-list">
            {dataset.nextThreeGames.map((game, idx) => (
              <div className={`slate-item ${idx === 0 ? "is-next" : ""}`} key={`${game.date}-${game.opponent}`}>
                <div className="slate-date">
                  <span className="slate-month">{fmtDateShort(game.date).split(" ")[0]}</span>
                  <span className="slate-day">{fmtDateShort(game.date).split(" ")[1] ?? "—"}</span>
                </div>
                <div className="slate-info">
                  <div className="slate-opp">
                    <span className="slate-vs">{game.isAway ? "@" : "vs"}</span> {game.opponent}
                    {game.restDaysBefore === 0 && <span className="b2b-chip">B2B</span>}
                    {game.restDaysBefore > 0 && (
                      <span className="rest-chip">
                        {game.restDaysBefore} rest day{game.restDaysBefore > 1 ? "s" : ""}
                      </span>
                    )}
                  </div>
                  <div className="slate-note">{game.note}</div>
                  <div className="slate-travel">
                    {game.isAway ? <Plane size={11} aria-hidden="true" /> : <MapPin size={11} aria-hidden="true" />}
                    {game.isAway ? `Away · ${game.travelKm.toLocaleString()} km · TZ shift ${game.tzShiftHours}h` : "Home"}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>

      <div className="board-grid">
        <div className="roster-col">
          <div className="board-toolbar">
            <div>
              <div className="section-eyebrow">ROTATION RISK BOARD</div>
              <h2>7-day soft-tissue hazard · sorted by risk</h2>
            </div>
            <div className="filter-chips" role="group" aria-label="Filter roster">
              {(
                [
                  ["all", `All ${assessments.length}`],
                  ["flagged", `Flagged ${flaggedCount}`],
                  ["cleared", `Cleared ${assessments.length - flaggedCount}`],
                ] as [Filter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`filter-chip ${filter === key ? "is-active" : ""}`}
                  aria-pressed={filter === key}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="roster-list">
            {visible.map((a, idx) => {
              const isSel = a.player.id === selected.player.id;
              const spark = (histories[a.player.id] ?? []).slice(-14);
              const topDriver = a.topDrivers[0];
              return (
                <button
                  key={a.player.id}
                  type="button"
                  className={`player-row tier-${a.tier} ${isSel ? "is-selected" : ""}`}
                  onClick={() => onSelect(a.player.id)}
                  aria-pressed={isSel}
                  style={{ animationDelay: `${Math.min(idx * 35, 300)}ms` }}
                >
                  <span className="jersey-tile">
                    <span className="jersey-num">{String(a.player.jersey).padStart(2, "0")}</span>
                    <span className="jersey-pos">{a.player.position}</span>
                  </span>
                  <span className="player-id">
                    <span className="player-name">{a.player.name}</span>
                    <span className="player-meta">
                      {a.player.age}y · {a.player.role}
                      {a.player.priorSoftTissueEvents > 0 && (
                        <em className="prior-tag"> · {a.player.priorSoftTissueEvents} prior</em>
                      )}
                    </span>
                    <span className="player-driver">
                      Driver: {topDriver.label} · {num(topDriver.rawValue, topDriver.unit === "kAU" ? 1 : 2)} {topDriver.unit}
                    </span>
                  </span>
                  <span className="row-trend">
                    <Sparkline values={spark} color={tierColor(a.tier)} />
                    <span className="row-trend-label">14d hazard</span>
                  </span>
                  <span className="row-hazard">
                    <span className="hazard-num" style={{ color: tierColor(a.tier) }}>
                      {pct(a.probability7d)}
                    </span>
                    <span className={`tier-pill tier-${a.tier}`}>{TIER_LABEL[a.tier]}</span>
                  </span>
                  <span className="row-cap">
                    <span className="cap-num">
                      {a.recommendationTag === "Sit / Recovery Protocol" ? "Rest" : `${a.recommendedMaxMinutes} min`}
                    </span>
                    <span className="cap-label">staff {a.recommendationTag === "Sit / Recovery Protocol" ? "protocol" : "cap"}</span>
                  </span>
                  <ChevronRight size={16} className="row-chevron" aria-hidden="true" />
                </button>
              );
            })}
            {visible.length === 0 && <div className="empty-note">No players match this filter.</div>}
          </div>

          <div className="board-footnote">
            <AlertTriangle size={13} aria-hidden="true" />
            Hazard percentages are decision-support estimates from a synthetic demonstration cohort — not a medical
            diagnosis. Staff judgment and clinical screening always override the model.
          </div>
        </div>

        <aside className="dossier" aria-live="polite">
          <div className="dossier-head">
            <div className="dossier-jersey" style={{ background: tierColor(selected.tier) }}>
              {selected.player.jersey}
            </div>
            <div>
              <div className="section-eyebrow">PLAYER DOSSIER</div>
              <h2 className="dossier-name">{selected.player.name}</h2>
              <div className="dossier-meta">
                {selected.player.position} · {selected.player.age} yrs · {selected.player.heightCm} cm ·{" "}
                {selected.player.weightKg} kg · {selected.player.role}
              </div>
              <div className="chip-row">
                <span className={`tier-pill tier-${selected.tier}`}>{TIER_LABEL[selected.tier]}</span>
                <span className="soft-chip">
                  {selected.player.priorSoftTissueEvents} prior soft-tissue event
                  {selected.player.priorSoftTissueEvents === 1 ? "" : "s"}
                </span>
                <span className="soft-chip">Usage {Math.round(selected.player.usageRate * 100)}%</span>
              </div>
            </div>
          </div>

          <div className="dossier-gauge-row">
            <RiskGauge probability={selected.probability7d} tier={selected.tier} />
            <div className="dossier-verdict">
              <div className="verdict-rr">
                <strong>{selected.relativeRiskVsBase.toFixed(1)}×</strong> cohort base rate
              </div>
              <div className="verdict-action">{selected.recommendationTag}</div>
              <p className="verdict-note">{selected.staffNote}</p>
            </div>
          </div>

          <div className="dossier-action">
            <div>
              <span className="action-label">RECOMMENDED CAP</span>
              <span className="action-value">
                {selected.recommendationTag === "Sit / Recovery Protocol" ? "0" : selected.recommendedMaxMinutes}
                <small> min</small>
              </span>
            </div>
            <div className="action-base">
              baseline <strong>{selected.player.baselineMinutes}</strong> min
            </div>
            <button type="button" className="btn btn-accent" onClick={() => onOpenPlanner(selected.player.id)}>
              Open planner <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>

          <div className="dossier-metrics">
            <div>
              <span>EWMA ACWR</span>
              <strong>{num(selected.row.ewmaAcwr)}</strong>
            </div>
            <div>
              <span>3d Decel spike</span>
              <strong>{num(selected.row.decelSpikeRatio)}×</strong>
            </div>
            <div>
              <span>Strain 7d</span>
              <strong>{num(selected.row.strain7, 1)}</strong>
            </div>
            <div>
              <span>Min 7d</span>
              <strong>{Math.round(selected.row.cumMinutes7d)}</strong>
            </div>
          </div>

          <div className="dossier-block">
            <div className="block-head">
              <h3>What is driving the flag</h3>
              <span className="block-sub">log-odds contribution vs cohort</span>
            </div>
            <DriverBars contribs={selected.topDrivers} limit={5} />
          </div>

          <div className="dossier-block">
            <div className="block-head">
              <h3>7-day hazard trajectory</h3>
              <span className="block-sub">last 28 days · model probability</span>
            </div>
            <RiskTrajectoryChart
              probs={hist28}
              labels={tail28.map((r) => `D${r.log.dayIndex + 1}`)}
              tier={selected.tier}
            />
          </div>

          <div className="dossier-block">
            <div className="block-head">
              <h3>Daily load &amp; EWMA ACWR</h3>
              <span className="block-sub">bars = daily load (AU) · orange line = EWMA ACWR · shaded = 0.8–1.3</span>
            </div>
            <LoadAcwrChart
              loads={tail28.map((r) => r.totalDailyLoad)}
              acwrs={tail28.map((r) => r.ewmaAcwr)}
              labels={tail28.map((r) => `D${r.log.dayIndex + 1}`)}
              b2b={tail28.map((r) => r.isBackToBack)}
            />
          </div>

          <div className="dossier-block">
            <div className="block-head">
              <h3>Last 6 days</h3>
              <span className="block-sub">raw tracking inputs</span>
            </div>
            <div className="mini-table-wrap">
              <table className="mini-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Opp</th>
                    <th className="num">Min</th>
                    <th className="num">Load</th>
                    <th className="num">Decel</th>
                    <th className="num">Sleep</th>
                    <th className="num">Sore</th>
                    <th className="num">Hazard</th>
                  </tr>
                </thead>
                <tbody>
                  {tail6.map((r, i) => (
                    <tr key={r.log.dayIndex}>
                      <td>D{r.log.dayIndex + 1}</td>
                      <td>{r.log.isGameDay ? `${r.log.isAway ? "@" : "vs"} ${r.log.opponent ?? ""}` : "—"}</td>
                      <td className="num">{r.log.isGameDay ? r.log.minutes.toFixed(0) : "—"}</td>
                      <td className="num">{Math.round(r.totalDailyLoad)}</td>
                      <td className="num">{r.log.decelCount}</td>
                      <td className="num">{r.log.wellnessSleep.toFixed(1)}</td>
                      <td className="num">{r.log.wellnessSoreness.toFixed(1)}</td>
                      <td className="num">
                        <strong>{pct(hist6[i] ?? 0, 0)}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </aside>
      </div>
    </section>
  );
}
