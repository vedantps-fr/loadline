# Loadline

**The pre-game soft-tissue hazard board that shows its work.**

Loadline is a browser-native sports-science workspace for basketball coaching and medical staffs. It turns raw daily tracking and wellness feeds into a calibrated 7-day non-contact lower-extremity soft-tissue hazard estimate per rotation player, shows exactly which workload signals drive every flag, and lets staffers simulate a pre-game minute cap and export a clean availability brief before lineups are locked.

Built solo for the **AQX Sports Analytics Data Bowl 5.0** by **Vedant**.

**Live demo:** https://vedantps-fr.github.io/loadline/
**Repo:** https://github.com/vedantps-fr/loadline
**Devpost:** https://devpost.com/software/loadline-ag5ois

## Screenshots

| Pre-game availability board | Roster risk board + player dossier |
| --- | --- |
| ![Board](./docs/screenshots/01-board.png) | ![Roster and dossier](./docs/screenshots/02-roster-dossier.png) |

| Model audit & calibration | Minute-cap counterfactual lab |
| --- | --- |
| ![Audit](./docs/screenshots/03-audit.png) | ![Planner](./docs/screenshots/04-planner.png) |

| Data & method | Mobile |
| --- | --- |
| ![Data](./docs/screenshots/05-data.png) | ![Mobile](./docs/screenshots/06-mobile-board.png) |

## The problem

Non-contact lower-extremity soft-tissue injuries (hamstrings, adductors, calves, quads) are one of the most expensive and preventable injury classes in basketball. The workload evidence is clear that sudden spikes in acute load, dense schedules (back-to-backs, 4-in-6, travel), high-intensity deceleration exposure, prior injury history, and poor recovery sleep/soreness all raise risk — **but the tools most staffs use stop at a single weekly spread-sheet cell: the 7:28 rolling ACWR.**

That single number has three practical failures:

1. **It is mathematically coupled.** The acute 7-day window sits inside the chronic 28-day denominator, which dampens real surges and has been criticised in the literature (Lolli et al., 2019).
2. **It throws away context.** Eccentric deceleration spikes, training monotony/strain, schedule congestion, athlete-specific soreness drift, sleep and travel debt, and prior injury history all matter.
3. **It is uncalibrated and does not answer the staff's real question.** “Is 1.31 dangerous for *this* player tomorrow?” and “What happens if we cap him at 20 minutes?” are the questions coaches actually ask.

Loadline closes that loop: a transparent multivariate hazard model with a published audit, an athlete dossier that quotes its drivers, and a counterfactual planner that rolls each athlete's real 84-day history forward under any planned minutes/practice load.

## What it does

### 1. Roster Board
- Pre-game availability board for a 12-player rotation on Day 84 of an 84-day tracking block, immediately before a road back-to-back vs BOS (2nd night of a B2B, 5th game in 7 nights after OT, 1,420 km travel, 1h time-zone shift).
- KPI strip: flagged players (elevated or above), critical-band count, cohort base rate, model ROC-AUC and out-of-time AUC.
- Next three fixtures with rest-day and travel context.
- Sortable/filterable risk list (All / Flagged / Cleared) with 7-day hazard %, risk tier, relative risk vs base, 14-day hazard sparkline, top driver, and recommended staff cap.
- Player dossier: radial gauge, staff verdict note, recommended cap, core workload features (EWMA ACWR, 3-day deceleration spike, Foster 7-day strain, 7-day minutes), log-odds driver bars, 28-day hazard trajectory, daily load + EWMA ACWR chart, and the last six raw tracking days.

### 2. Model Audit
- **Discrimination:** ROC-AUC **0.771** vs EWMA ACWR alone **0.718** and coupled rolling ACWR alone **0.682**.
- **Out-of-time validation:** trained on the first 70% of days (588 rows), tested on the final unseen 252 rows — **AUC 0.770**, Brier **0.1005**.
- **Calibration:** Brier **0.1048** (skill **+17.3%** vs base-rate forecast), expected calibration error **0.0143** across 6 equal-mass quantile bins; reliability diagram.
- **Coefficients:** standardized β, odds ratio per SD with Wald 95% CIs, z-scores, p-values and a plain-English clinical rationale for each of the 7 features.
- **Honest limits** panel and references.

### 3. Minute-Cap Counterfactual Lab
- Pick any athlete, drag planned game minutes 0 → 44, and choose practice/shootaround load (Rest / Walkthrough / Full practice).
- Loadline rolls the athlete's 84-day history forward with that plan, recomputes every EWMA, deceleration-spike, strain, soreness and sleep/travel feature, and returns the projected 7-day hazard — plus the absolute and relative risk change vs the unmanaged baseline.
- Projected EWMA ACWR, deceleration spike, Foster strain, and a transparent illustrative “net points” minutes-to-margin proxy.
- Full risk-vs-minutes curve with markers for the baseline plan, model staff cap and your current plan.
- Scenario comparison table (play full baseline / staff cap + walkthrough / your plan / full rest).
- Save a staff cap in-browser; it flows into the **downloadable pre-game staff brief** (Markdown).

### 4. Data & Method
- **Export the active cohort as CSV** (1,008 player-days × 28 columns) and **upload any team's de-identified tracking CSV** to refit the model locally.
- Full CSV schema, feature definitions and formulas, pipeline description, references and limitations.

## Built-in demonstration cohort

The shipped cohort is a **reproducible synthetic dataset** — 12 rotation players × 84 consecutive days = **1,008 player-days** — generated in the browser by a seeded Monte-Carlo simulation in `src/data/cohort.ts`. It contains **no real athlete data** and is calibrated to published team-sport workload/injury literature:

- **Williams et al. (2017), Br J Sports Med** — exponentially weighted acute:chronic workload ratio.
- **Lolli et al. (2019), Br J Sports Med** — mathematical coupling in the 7:28 rolling ACWR.
- **Foster (1998), Med Sci Sports Exerc** — session-RPE load, training monotony and strain.
- **Teramoto et al. (2017), J Athl Train / Lewis (2018), J Athl Train** — NBA schedule density, back-to-backs, travel and soft-tissue injuries.
- **Impellizzeri et al. (2020), Int J Sports Physiol Perform** — critique of ACWR as a stand-alone injury gate.

The synthetic cohort includes three deliberate late-window storylines so coaches can inspect real decisions on Day 84:

| Player | Profile | Situation | Day-84 hazard |
| --- | --- | --- | --- |
| #4 Marcus Vance (PG, 29, 2 prior events) | Primary creator, 35 mpg baseline | 39 mpg + OT + road B2B + heavy practices | **60.9% — Critical (Sit / recovery protocol)** |
| #23 Darius Mercer (SF, 31, 3 prior events) | Two-way wing, 34 mpg baseline | 36.5 mpg + 4-in-6 congestion + road travel | **59.4% — Critical (cap 19 min)** |
| #7 Tomas Lindqvist (SG, 23, 1 prior event) | Sixth man, 27 mpg baseline | Thrust into 33.5 mpg starter load | **52.5% — Critical (cap 15 min)** |
| #14 Mateo Alvarez (SF, 28, 2 prior) | Two-way wing | Deceleration spike without late-minute surge | **27.2% — High (cap 19 min)** |
| #11 Jalen Sato (SG, 25, 1 prior) | POA guard | Elevated soreness delta | **17.1% — Elevated (30 min)** |
| Remaining 7 rotation players | Well-managed chronic base | — | 6.4–11.4% — Low |

The data-generating process for the 7-day outcome is a logistic hazard on standardized engineered features (documented in `cohort.ts`), with the final 7 days right-censored so the Day-84 risk board is genuinely prospective. **Every number in the audit comes from fitting the same publicly documented model to that synthetic cohort.**

## How the modelling works

All intelligence lives in `src/engine/` as pure TypeScript functions — no server, no external API.

### Feature engineering (`features.ts`)
Each player-day is turned into 7 features using only past and current days:

1. **EWMA ACWR (7:28)** — exponentially weighted composite load ratio (α = 2/(N+1)), where daily composite load = 0.60 × player-load AU + 0.40 × session-RPE load (duration × RPE). We also compute the coupled rolling 7:28 ACWR and uncoupled 7-vs-prior-21 ACWR for comparison.
2. **3-day deceleration spike** — mean high-intensity decelerations (< −3.0 m/s²) over the last 3 days ÷ the player's prior 21-day baseline.
3. **Foster 7-day strain** — 7-day load sum × monotony (7-day mean ÷ SD, capped at 4.0), scaled to kAU.
4. **Schedule congestion** — 1.5 × back-to-back indicator + 0.65 × max(0, games in 6 days − 2) + 7-day cumulative minutes ÷ 140.
5. **Soreness above baseline** — today's 1–10 lower-body soreness minus the player's trailing 21-day mean (removes individual reporting bias).
6. **Sleep & circadian travel debt** — 0.85 × max(0, 7.6 − sleep) + 0.45 × (7-day travel km ÷ 1,500 + 7-day timezone shifts × 0.45).
7. **Prior soft-tissue & age profile** — 0.75 × prior events + 0.14 × max(0, age − 24).

### Hazard model (`model.ts`)
- L2-penalised logistic regression (λ = 1.2) on features standardized to z-scores, fitted with Newton–Raphson / IRLS (5 iterations).
- Fisher-information covariance gives Wald standard errors, two-sided p-values and 95% confidence intervals for each odds ratio.
- The **intercept is unpenalised**, so predicted probabilities are mean-calibrated to the empirical event rate.
- Evaluation: ROC-AUC, PR-AUC, Brier score and Brier skill vs the base-rate forecast, log loss, expected calibration error (ECE) across equal-mass quantile bins, reliability diagram, and a temporal 70/30 hold-out split.

### Day-84 audit results (final build)

| Metric | Value |
| --- | ---: |
| Supervised player-days (Days 8–77) | 840 |
| Positive 7-day windows | 125 (base rate 14.9%) |
| ROC-AUC (in-sample) | **0.771** |
| ROC-AUC (out-of-time future split, 588 → 252 rows) | **0.770** |
| Brier score | **0.1048** (baseline 0.1267) |
| Brier skill score | **+17.3%** |
| Expected calibration error (6 quantile bins) | **0.0143** |
| Log loss | **0.350** |
| EWMA ACWR-only AUC | 0.718 |
| Coupled rolling ACWR-only AUC | 0.682 |

| Feature | Std β | OR per SD (95% CI) | p |
| --- | ---: | --- | ---: |
| EWMA ACWR (7:28) | 0.42 | 1.52× (1.20–1.94) | <0.001 |
| 3-Day Deceleration Spike | 0.10 | 1.11× (0.87–1.42) | 0.406 |
| Foster 7-Day Strain | 0.26 | 1.30× (1.07–1.58) | 0.009 |
| Schedule Congestion Index | 0.18 | 1.20× (0.95–1.50) | 0.123 |
| Soreness Above Baseline | 0.18 | 1.20× (0.91–1.57) | 0.193 |
| Sleep & Circadian Travel Debt | 0.16 | 1.18× (0.94–1.48) | 0.159 |
| Prior Soft-Tissue & Age Profile | 0.30 | 1.34× (1.08–1.67) | 0.008 |

All seven learned coefficients are positive, as expected clinically. The strongest adjusted signals are EWMA ACWR, prior history/age, and Foster strain.

### Counterfactual simulator (`simulateUpcomingGameCounterfactual`)
- Builds a synthetic next-day log for the selected athlete from the upcoming fixture's rest/travel context, the chosen planned minutes, practice load (0 / 12 / 24 practice minutes), a transparent soreness/sleep response, and deterministic load fields.
- Appends that day to the athlete's real 84-day history, re-runs the full feature pipeline (EWMA, deceleration spike, strain, congestion, soreness delta, sleep/travel debt) and feeds the calibrated model.
- Hazard falls monotonically as planned minutes decrease; 0 min + rest is not zero risk (residual chronic overload and non-modifiable history remain), which is realistic and shown honestly.

## Privacy & security

- **100% client-side.** No backend, no accounts, no analytics, no API keys, no cookies. Feature engineering, IRLS fitting, calibration and simulation all happen in the browser tab.
- **CSV import/export stays local.** Uploaded tracking files are read with `FileReader` in memory and never transmitted.
- Only saved state is staff-cap overrides in `localStorage` (`loadline:staff-caps:v1`), which can be reset per athlete.

## Tech stack

- **App:** React 19, TypeScript 5.7, Vite 6
- **Charts:** hand-built responsive SVG components (ROC, reliability diagram, trajectory area chart, dual-axis bars+line chart, log-odds driver bars, risk curve, gauge) — no chart dependency
- **Styling:** hand-written CSS design system — warm court-paper + dark navy + vermilion/teal risk palette, blueprint grid background; Fraunces Variable, Figtree Variable and JetBrains Mono Variable via Fontsource; lucide-react icons
- **Tests:** Vitest 4 (9 test suites in `src/engine/engine.test.ts`)
- **Deploy:** GitHub Actions → GitHub Pages with relative asset paths (works from any subfolder)

## Project structure

```
src/
  App.tsx                     tab state, dataset/model memoisation, saved staff caps
  main.tsx                    entry + font imports
  types.ts                    Player, DailyLog, EngineeredRow, model & evaluation types
  data/
    cohort.ts                 seeded 12 × 84 synthetic tracking + wellness cohort generator
  engine/
    features.ts               FEATURE_SPECS + EWMA/ACWR/strain/congestion feature pipeline
    model.ts                  IRLS logistic hazard model, calibration, ROC/Brier/ECE, counterfactual simulator
    csv.ts                    CSV export/import + pre-game staff brief generator
    engine.test.ts            9 tests — determinism, features, IRLS, metrics, risk tiers, caps, CSV round-trip
  components/
    Header.tsx                brand, tab navigation, local-only + flagged chips
    Board.tsx                 pre-game board, roster list, filter, player dossier
    Audit.tsx                 model audit, coefficients, temporal holdout, limitations
    Planner.tsx               minute-cap simulator, scenario table, staff brief download/copy
    DataMethod.tsx            cohort summary, CSV upload/export, schema, features, references
    charts.tsx                all SVG chart components
  lib/
    format.ts                 display formatting helpers
    storage.ts                localStorage staff-cap persistence (defensive)
  styles/
    base.css, board.css, audit.css, planner.css, data.css
scripts/                      (none required)
docs/
  devpost-submission.md       Devpost write-up copy + submission checklist
  screenshots/                desktop + mobile captures
.github/workflows/deploy.yml  test → build → GitHub Pages
```

## Run locally

```bash
npm install
npm run dev        # http://127.0.0.1:5173
npm test           # 9 engine tests
npm run build      # type-check + production bundle in dist/
npm run preview    # serve the production build
```

No environment variables or secrets are needed.

## Tests

`npm test` runs 9 tests in `src/engine/engine.test.ts` covering:

- Deterministic cohort generation (12 players × 84 days = 1,008 player-days, identical across runs).
- Feature engineering: 7 finite features, burn-in/right-censor filtering (840 supervised rows), EWMA vs coupled rolling ACWR behaviour under acute surges.
- Linear algebra: matrix inversion accuracy.
- Metric sanity: sigmoid, Wald p-values, perfect ROC, Brier skill.
- Model fit: IRLS convergence, all seven coefficients clinically positive, ≥3 significant 95% CIs, AUC > 0.75, out-of-time AUC > 0.72, Brier skill > 0.12, ECE < 0.06, mean predicted probability equals base rate.
- Day-84 scenario behaviour: overloaded starter Marcus Vance is flagged high/critical above Nikola Kovac, and projected hazard decreases monotonically as minutes drop (38 → 24 → 0).
- CSV round-trip export/parse (roles, heights, prior history, row counts) and staff brief content.
- Risk tier boundaries.

## Limitations & honest notes

- **The bundled cohort is synthetic** and generated in-browser; it is designed to demonstrate the full methodology and is calibrated to published effect sizes. It is not derived from real athletes or a proprietary medical dataset.
- **Not a medical device.** A 7-day hazard estimate is decision support for trained staff; clinical screening, imaging and player-reported symptoms always override the model.
- **ACWR is contested.** It is included as one signal in a multivariate model, with its weaknesses made explicit (coupled vs EWMA comparison, benchmark AUCs, references).
- **Deceleration spikes, soreness, sleep/travel and congestion are individually weak in this cohort.** Their coefficients are positive but not all statistically significant at n = 840; the model keeps them because they are a priori clinically relevant, and the confidence intervals are shown rather than hidden.
- **The illustrative net-points proxy** is a simple transparent minutes-to-margin heuristic, not a win probability or a causal estimate.
- **Only the bundled synthetic cohort and a same-cohort CSV round-trip were validated in Firefox** (desktop 1440 px and mobile 390 px); custom CSV uploads from other vendors' column formats are handled by a best-effort schema mapper.
- The synthetic cohort spans 84 days for 12 players (small by NBA data standards); on real team data the same code refits automatically, but calibration should be re-audited.

## What's next

- Real longitudinal data integrations (Catapult/Statsports/Kinexon exports, force-plate asymmetries, GPS sprint thresholds, athlete self-report questionnaires).
- Hierarchical / partial-pooling logistic model so individual players and seasons share strength instead of one global vector.
- Survival model with recurrent-event frailty and time-varying covariates (instead of fixed 7-day windows).
- What-if calendar simulator for back-to-back scheduling and travel decisions.
- Automated PDF brief export and multi-day lineup planner; coach-facing mobile PWA with offline cache.
- Prospective calibration monitoring: rolling Brier/ECE tracking as new labelled weeks arrive.

## References

1. Williams S, Trewartha G, Cross T, Kemp S, Stokes K. Monitoring what matters: a systematic process for selecting training-load measures. *Br J Sports Med.* 2017;51:209–213.
2. Lolli L, Batterham AM, Hawkins R, et al. Mathematical coupling causes spurious correlation within the conventional acute-to-chronic workload ratio calculations. *Br J Sports Med.* 2019;53:921–922.
3. Foster C, Florhaug JA, Franklin J, et al. A new approach to monitoring exercise training. *J Strength Cond Res.* 2001;15:109–115.
4. Teramoto M, Cross CL, Cushman DM. The relationship between back-to-back game scheduling and injury in the NBA. *J Athl Train.* 2017.
5. Lewis M. It's a hard-knock life: game load, fatigue, and injury risk in the National Basketball Association. *J Athl Train.* 2018;53:503–509.
6. Impellizzeri FM, Tenan MS, Kempton T, Novak A, Coutts AJ. Acute:chronic workload ratio: conceptual issues and fundamental pitfalls. *Int J Sports Physiol Perform.* 2020;15:907–913.

## Built with

React 19 · TypeScript · Vite 6 · hand-built SVG charts · Vitest 4 · Fontsource (Fraunces, Figtree, JetBrains Mono) · lucide-react · GitHub Actions · GitHub Pages

## License

MIT — see [`LICENSE`](./LICENSE). Fonts are SIL OFL; lucide icons are ISC.
