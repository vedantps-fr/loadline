# Loadline — Devpost submission copy (AQX Sports Analytics Data Bowl 5.0)

Status: **SUBMITTED 31 Dec 2026 13:36 IST** — Devpost project https://devpost.com/software/loadline-ag5ois (project id 1617520, slug `loadline-ag5ois`, submission 1373111, state `published`; `list_hackathons` shows `registered` + `submitted`). Event: AQX Sports Analytics Data Bowl 5.0 (`aqxanalyticsfive`), Devpost.
Deadline: **5 Jan 2027, 00:00 PT = 13:30 IST**. Registered solo on 31 Dec 2026 (`registration_id: 3584677`).
Required submission items: working prototype + public GitHub source + project description. **No video, no ZIP, no custom questions** (`fields: []`).

---

## Name

Loadline

## Tagline (under 200 characters)

The pre-game soft-tissue hazard board that shows its work: calibrated 7-day injury-risk modeling, transparent drivers, and a minute-cap simulator for basketball staffs.

## Links

- Live demo: https://vedantps-fr.github.io/loadline/
- GitHub repo: https://github.com/vedantps-fr/loadline
- Screenshots: `docs/screenshots/01-board.png`, `02-roster-dossier.png`, `03-audit.png`, `04-planner.png`, `05-data.png`, `06-mobile-board.png`, `07-mobile-planner.png`

## Built with

React, TypeScript, Vite, Vitest, SVG, CSS, lucide-react, Fraunces, Figtree, JetBrains Mono, GitHub Actions, GitHub Pages

## Description (markdown for Devpost)

Loadline is a browser-native sports-science workspace that turns raw daily basketball tracking and wellness data into a calibrated 7-day non-contact lower-extremity soft-tissue hazard estimate for every rotation player - and lets staff simulate a pre-game minute cap before lineups are locked.

### The problem

Non-contact lower-extremity soft-tissue injuries (hamstrings, adductors, calves, quads) are one of the most expensive and preventable injury classes in basketball. Load spikes, dense schedules (back-to-backs, 4-in-6, travel), high-intensity deceleration exposure, prior injury history, and poor sleep/soreness all raise risk. Yet many staffs still rely on a single weekly cell: the 7:28 rolling ACWR.

That single number has three practical failures:

1. **It is mathematically coupled.** The acute 7-day window sits inside the chronic 28-day denominator, which dampens real surges (Lolli et al., 2019).
2. **It throws away context.** Eccentric deceleration spikes, training monotony/strain, schedule congestion, athlete-specific soreness drift, sleep and travel debt, and prior injury history all matter.
3. **It is uncalibrated and does not answer the staff's real question.** "Is 1.31 dangerous for *this* player tomorrow?" and "What happens if we cap him at 20 minutes?" are the questions coaches actually ask.

Loadline closes that loop: a transparent multivariate hazard model with a published audit, an athlete dossier that quotes its drivers, and a counterfactual planner that rolls each athlete's real 84-day history forward under any planned minutes and practice load.

### What Loadline does

**1. Roster Board.** A pre-game availability board for a 12-player rotation on Day 84 of an 84-day tracking block, immediately before a road back-to-back vs BOS (2nd night of a back-to-back, 5th game in 7 nights after OT, 1,420 km travel, 1h time-zone shift). It shows flagged players (elevated or above), critical-band count, cohort base rate and model AUC, the next three fixtures with rest/travel context, and a sortable risk list (All / Flagged / Cleared) with 7-day hazard %, risk tier, relative risk vs base, 14-day hazard sparkline, top driver and recommended staff cap.

**2. Player dossier.** Radial hazard gauge, staff verdict note, recommended cap, core workload features (EWMA ACWR, 3-day deceleration spike, Foster 7-day strain, 7-day minutes), log-odds driver bars, 28-day hazard trajectory, daily load + EWMA ACWR chart, and the last six raw tracking days.

**3. Model Audit.** Discrimination, calibration, coefficients and out-of-time validation, all visible in the product:
- ROC-AUC **0.771** vs EWMA ACWR alone **0.718** and coupled rolling ACWR alone **0.682**.
- Out-of-time validation: trained on the first 70% of days (588 rows), tested on the final unseen 252 rows - **AUC 0.770**, Brier **0.1005**.
- Brier **0.1048** (skill **+17.3%** vs base-rate forecast), expected calibration error **0.0143** across six equal-mass quantile bins, reliability diagram, log loss **0.350**.
- Standardized coefficients with odds ratios per SD, Wald 95% CIs and p-values (table below).

**4. Minute-Cap Counterfactual Lab.** Pick any athlete, drag planned game minutes from 0 to 44, and choose practice/shootaround load (Rest 0 min / Walkthrough 12 min / Full practice 24 min). Loadline rolls the athlete's 84-day history forward with that plan, recomputes every EWMA, deceleration-spike, strain, soreness and sleep/travel feature, and returns the projected 7-day hazard plus the absolute and relative risk change vs the unmanaged baseline. It also shows projected EWMA ACWR, deceleration spike, Foster strain, a transparent illustrative net-points proxy, a full risk-vs-minutes curve (with markers for baseline plan, model staff cap and current plan), a scenario comparison table, and a downloadable Markdown pre-game staff brief. Saved staff caps persist in localStorage and flow into the brief.

**5. Data & Method.** Export the active cohort as CSV (1,008 player-days x 28 columns) and upload any team's de-identified tracking CSV to refit the model locally - no server, no accounts, no analytics, no API keys.

### How we built it

**Feature engineering (past and current days only).** Each player-day becomes seven features:
1. **EWMA ACWR (7:28)** - exponentially weighted composite load ratio (alpha = 2/(N+1)), with daily composite load = 0.60 x accelerometer player-load AU + 0.40 x session-RPE load (duration x RPE). We also compute the coupled rolling 7:28 ACWR and an uncoupled 7-vs-prior-21 ACWR for comparison.
2. **3-day deceleration spike** - mean high-intensity decelerations (< -3.0 m/s2) over the last 3 days divided by the player's prior 21-day baseline.
3. **Foster 7-day strain** - 7-day load sum x monotony (7-day mean / SD, capped at 4.0), scaled to kAU.
4. **Schedule congestion** - 1.5 x back-to-back indicator + 0.65 x max(0, games in 6 days - 2) + 7-day cumulative minutes / 140.
5. **Soreness above baseline** - today's 1-10 lower-body soreness minus the player's trailing 21-day mean (removes individual reporting bias).
6. **Sleep and circadian travel debt** - 0.85 x max(0, 7.6 - sleep) + 0.45 x (7-day travel km / 1,500 + 7-day timezone shifts x 0.45).
7. **Prior soft-tissue and age profile** - 0.75 x prior events + 0.14 x max(0, age - 24).

**Hazard model.** L2-penalised logistic regression (lambda = 1.2) on z-standardized features, fitted in-browser with Newton-Raphson / IRLS (5 iterations). Fisher-information covariance gives Wald standard errors, two-sided p-values and 95% CIs. The intercept is left unpenalised so predicted probabilities are mean-calibrated to the empirical event rate.

**Evaluation.** ROC-AUC, PR-AUC, Brier score and skill vs the base-rate forecast, log loss, expected calibration error across equal-mass quantile bins, a reliability diagram, and a temporal 70/30 hold-out split. The final 7 days are right-censored so the Day-84 board is genuinely prospective.

**Counterfactual simulator.** Builds a synthetic next-day log for the chosen athlete from the upcoming fixture's rest/travel context, planned minutes, practice load, and a transparent soreness/sleep response; appends it to the real 84-day history, re-runs the full feature pipeline, and feeds the calibrated model. Hazard falls monotonically as planned minutes drop; 0 minutes is not zero risk (residual chronic overload and non-modifiable history remain), which is realistic and shown honestly.

**Interface.** React 19 + TypeScript + Vite. All charts are hand-built responsive SVG (ROC curves, reliability diagram, trajectory area chart, dual-axis bars+line chart, log-odds driver bars, risk curve, gauge) with no chart dependency. Visual direction: warm court-paper and blueprint grid, deep navy panels, vermilion/teal risk palette, Fraunces + Figtree + JetBrains Mono.

### Evaluation results

| Metric | Value |
| --- | ---: |
| Supervised player-days | 840 |
| Positive 7-day windows | 125 (base rate 14.9%) |
| ROC-AUC (in-sample) | 0.771 |
| ROC-AUC (out-of-time future split, 588 -> 252 rows) | 0.770 |
| Brier score | 0.1048 (baseline 0.1267) |
| Brier skill score | +17.3% |
| Expected calibration error (6 quantile bins) | 0.0143 |
| Log loss | 0.350 |
| EWMA ACWR-only AUC | 0.718 |
| Coupled rolling ACWR-only AUC | 0.682 |

What the model learned (standardized beta, OR per SD with 95% CI, p):

| Feature | Std beta | OR per SD (95% CI) | p |
| --- | ---: | --- | ---: |
| EWMA ACWR (7:28) | 0.42 | 1.52 (1.20-1.94) | <0.001 |
| 3-Day Deceleration Spike | 0.10 | 1.11 (0.87-1.42) | 0.406 |
| Foster 7-Day Strain | 0.26 | 1.30 (1.07-1.58) | 0.009 |
| Schedule Congestion Index | 0.18 | 1.20 (0.95-1.50) | 0.123 |
| Soreness Above Baseline | 0.18 | 1.20 (0.91-1.57) | 0.193 |
| Sleep & Circadian Travel Debt | 0.16 | 1.18 (0.94-1.48) | 0.159 |
| Prior Soft-Tissue & Age Profile | 0.30 | 1.34 (1.08-1.67) | 0.008 |

All seven learned coefficients are positive, as expected clinically. The strongest adjusted signals are EWMA ACWR, prior history/age and Foster strain. Calibration is close across every risk quantile (Q1 predicted 3.8% vs observed 2.1%; Q5 predicted 17.8% vs observed 17.1%; Q6 predicted 42.6% vs observed 44.3%).

### Data honesty

The bundled cohort is a reproducible synthetic dataset - 12 rotation players x 84 consecutive days = 1,008 player-days - generated in the browser by a seeded Monte-Carlo simulation calibrated to published team-sport workload and injury literature (Williams et al. 2017; Lolli et al. 2019; Foster 1998; Teramoto et al. 2017; Lewis 2018; Impellizzeri et al. 2020). It contains no real athlete data. The data-generating weights are listed in `src/data/cohort.ts`.

Three deliberate Day-84 storylines let staff inspect real decisions: #4 Marcus Vance (PG, 29, 2 prior events, 39 mpg + OT + road back-to-back) is flagged **60.9% Critical** with a sit/recovery recommendation; #23 Darius Mercer (SF, 31, 3 prior) is **59.4% Critical** (cap 19 min); #7 Tomas Lindqvist (SG, 23, 1 prior) is thrust into starter minutes and flagged **52.5% Critical** (cap 15 min). Upload any de-identified team tracking CSV on the Data & Method tab to refit the same model locally.

### Practical application

- **Sports-science staff:** one morning screen that ranks the rotation by 7-day soft-tissue hazard, shows the specific driver for each flag and the raw tracking rows behind it, and recommends a minute cap.
- **Coaches / front office:** the counterfactual lab quantifies the risk cost of playing a starter 35 minutes vs capping him at 15 on a back-to-back, with a transparent illustrative points tradeoff.
- **Medical staff:** the downloadable brief packages flags, caps and clinical notes into a document that fits existing pre-game workflows.

### Limitations and what's next

- Not a medical device: a 7-day hazard estimate is decision support; clinical screening, imaging and player-reported symptoms always override the model.
- ACWR is contested (Impellizzeri et al., 2020); Loadline includes it as one signal inside a multivariate model with its weaknesses exposed.
- At n = 840 some features (decel spike, soreness, sleep/travel, congestion) have positive but not statistically significant coefficients; confidence intervals are shown rather than hidden.
- Next: real vendor exports (Catapult, Statsports, Kinexon), hierarchical partial pooling per player, recurrent-event survival models, a scheduling what-if simulator, and rolling prospective calibration monitoring.

### Built with

React 19, TypeScript, Vite 6, Vitest 4, hand-built SVG, CSS, Fontsource (Fraunces, Figtree, JetBrains Mono), lucide-react, GitHub Actions, GitHub Pages.

---

## Submission checklist

- [x] Register solo on Devpost (`registration_id: 3584677`, rules + eligibility accepted by user).
- [x] Build complete app; 9 unit tests pass; production build passes; desktop + mobile Firefox QA done.
- [x] Screenshots captured in `docs/screenshots/`.
- [x] Secret/PII scan of tree + history; repo created PRIVATE and pushed (`7f7b31e`).
- [x] Repo flipped public; GitHub Pages enabled; deploy workflow `52928248457` green; live URL https://vedantps-fr.github.io/loadline/ verified 200 + Firefox MCP smoke test.
- [x] Devpost project created via MCP (id 1617520, slug `loadline-ag5ois`; name, tagline, description, built_with, links, thumbnail + 6 gallery images all uploaded HTTP 200).
- [x] `submit_project` for `aqxanalyticsfive`: status **Submitted**, submission `1373111`, submitted_at `2026-12-31T03:06:38.159-05:00` (13:36 IST); `get_project` state `published`; `list_hackathons` relationships `["registered","submitted"]`; STATE.md updated.
