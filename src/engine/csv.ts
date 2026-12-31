import type {
  DailyPlayerLog,
  DatasetBundle,
  PlayerMeta,
  PlayerRiskAssessment,
  Position,
  TrainedHazardModel,
} from "../types";

const VALID_POS: Set<string> = new Set(["PG", "SG", "SF", "PF", "C"]);

const VALID_ROLES = [
  "Primary Creator",
  "Two-Way Wing",
  "Stretch Big",
  "Rim Anchor",
  "Sixth-Man Scorer",
  "Point-of-Attack Guard",
  "Rotation Forward",
] as const;

function parseRole(raw: string): PlayerMeta["role"] {
  const match = VALID_ROLES.find((r) => r.toLowerCase() === raw.trim().toLowerCase());
  return match ?? "Rotation Forward";
}

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export function exportDatasetToCsv(bundle: DatasetBundle): string {
  const pMap = new Map(bundle.players.map((p) => [p.id, p]));
  const header = [
    "date",
    "day_index",
    "player_id",
    "player_name",
    "jersey",
    "position",
    "role",
    "age",
    "height_cm",
    "weight_kg",
    "prior_soft_tissue_events",
    "baseline_minutes",
    "usage_rate",
    "is_game_day",
    "opponent",
    "is_away",
    "travel_km",
    "tz_shift_hours",
    "minutes",
    "practice_minutes",
    "player_load_au",
    "high_speed_dist_m",
    "decel_count",
    "rpe",
    "session_load_au",
    "wellness_sleep",
    "wellness_soreness",
    "soft_tissue_event_next7d",
    "actual_event_on_day",
  ].join(",");

  const lines = [header];
  for (const l of bundle.logs) {
    const p = pMap.get(l.playerId);
    if (!p) continue;
    lines.push(
      [
        l.date,
        l.dayIndex,
        p.id,
        `"${p.name.replace(/"/g, '""')}"`,
        p.jersey,
        p.position,
        `"${p.role}"`,
        p.age,
        p.heightCm,
        p.weightKg,
        p.priorSoftTissueEvents,
        p.baselineMinutes,
        p.usageRate,
        l.isGameDay ? 1 : 0,
        l.opponent ?? "",
        l.isAway ? 1 : 0,
        l.travelKm,
        l.tzShiftHours,
        l.minutes,
        l.practiceMinutes,
        l.playerLoadAu,
        l.highSpeedDistM,
        l.decelCount,
        l.rpe,
        l.sessionLoadAu,
        l.wellnessSleep,
        l.wellnessSoreness,
        l.softTissueEventNext7d ? 1 : 0,
        l.actualEventOnDay ? 1 : 0,
      ].join(",")
    );
  }
  return lines.join("\n");
}

export function parseUploadedCsv(csvText: string, fileLabel = "Custom Team Upload"): DatasetBundle {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length < 30) {
    throw new Error("CSV must contain a header row and at least 30 player-day tracking rows.");
  }

  const headers = splitCsvLine(rawLines[0]).map((h) => h.toLowerCase());
  const col = (names: string[]): number => {
    for (const n of names) {
      const idx = headers.indexOf(n);
      if (idx >= 0) return idx;
    }
    return -1;
  };

  const iDate = col(["date"]);
  const iPid = col(["player_id", "playerid", "id"]);
  const iName = col(["player_name", "name", "player"]);
  const iMinutes = col(["minutes", "game_minutes", "min"]);
  const iLoad = col(["player_load_au", "player_load", "load"]);

  if (iDate < 0 || (iPid < 0 && iName < 0) || iMinutes < 0 || iLoad < 0) {
    throw new Error(
      "Missing required columns. Expected at least: date, player_id (or player_name), minutes, player_load_au."
    );
  }

  const iDay = col(["day_index", "day"]);
  const iJersey = col(["jersey", "number"]);
  const iPos = col(["position", "pos"]);
  const iRole = col(["role"]);
  const iHeight = col(["height_cm", "height"]);
  const iWeight = col(["weight_kg", "weight"]);
  const iAge = col(["age"]);
  const iPrior = col(["prior_soft_tissue_events", "prior_injuries", "prior_events"]);
  const iBaseMin = col(["baseline_minutes", "target_minutes"]);
  const iUsage = col(["usage_rate", "usage"]);
  const iGame = col(["is_game_day", "is_game", "game"]);
  const iOpp = col(["opponent", "opp"]);
  const iAway = col(["is_away", "away"]);
  const iTravel = col(["travel_km", "travel"]);
  const iTz = col(["tz_shift_hours", "tz_shift"]);
  const iPrac = col(["practice_minutes", "practice_min"]);
  const iHsd = col(["high_speed_dist_m", "hsd_m"]);
  const iDecel = col(["decel_count", "decels"]);
  const iRpe = col(["rpe"]);
  const iSLoad = col(["session_load_au", "srpe_load"]);
  const iSleep = col(["wellness_sleep", "sleep"]);
  const iSore = col(["wellness_soreness", "soreness"]);
  const iTarget = col(["soft_tissue_event_next7d", "injury_next_7d", "event_next7d"]);
  const iOnset = col(["actual_event_on_day", "injury_on_day"]);

  const playersMap = new Map<string, PlayerMeta>();
  const tempLogs: DailyPlayerLog[] = [];
  const allDates = new Set<string>();

  for (let r = 1; r < rawLines.length; r++) {
    const cells = splitCsvLine(rawLines[r]);
    if (cells.length < 4) continue;
    const date = cells[iDate] || `2026-10-${String((r % 28) + 1).padStart(2, "0")}`;
    allDates.add(date);

    const pid = (iPid >= 0 ? cells[iPid] : cells[iName]).trim() || `p_${r}`;
    const pname = (iName >= 0 ? cells[iName] : pid).trim() || pid;
    const minutes = Math.max(0, Number(cells[iMinutes]) || 0);
    const playerLoadAu = Math.max(0, Number(cells[iLoad]) || 0);

    if (!playersMap.has(pid)) {
      const rawPos = iPos >= 0 ? cells[iPos].toUpperCase() : "SF";
      const position: Position = VALID_POS.has(rawPos) ? (rawPos as Position) : "SF";
      playersMap.set(pid, {
        id: pid,
        name: pname,
        jersey: iJersey >= 0 ? Number(cells[iJersey]) || playersMap.size + 1 : playersMap.size + 1,
        position,
        age: iAge >= 0 ? Number(cells[iAge]) || 25 : 25,
        heightCm: iHeight >= 0 ? Number(cells[iHeight]) || 198 : 198,
        weightKg: iWeight >= 0 ? Number(cells[iWeight]) || 96 : 96,
        role: iRole >= 0 && cells[iRole] ? parseRole(cells[iRole]) : "Rotation Forward",
        priorSoftTissueEvents: iPrior >= 0 ? Number(cells[iPrior]) || 0 : 0,
        baselineMinutes: iBaseMin >= 0 ? Number(cells[iBaseMin]) || 28 : 28,
        usageRate: iUsage >= 0 ? Number(cells[iUsage]) || 0.2 : 0.2,
      });
    }

    const prac = iPrac >= 0 ? Math.max(0, Number(cells[iPrac]) || 0) : minutes > 0 ? 16 : 45;
    const rpe = iRpe >= 0 ? Math.max(1, Math.min(10, Number(cells[iRpe]) || 6)) : minutes > 0 ? 7.2 : 5.0;
    const sLoad = iSLoad >= 0 ? Math.max(0, Number(cells[iSLoad]) || 0) : Math.round((minutes + prac) * rpe);
    const isGameDay = iGame >= 0 ? cells[iGame] === "1" || cells[iGame].toLowerCase() === "true" : minutes > 0;

    tempLogs.push({
      dayIndex: iDay >= 0 && cells[iDay] !== "" ? Number(cells[iDay]) || 0 : -1,
      date,
      playerId: pid,
      isGameDay,
      opponent: iOpp >= 0 && cells[iOpp] ? cells[iOpp] : undefined,
      isAway: iAway >= 0 ? cells[iAway] === "1" || cells[iAway].toLowerCase() === "true" : false,
      travelKm: iTravel >= 0 ? Math.max(0, Number(cells[iTravel]) || 0) : 0,
      tzShiftHours: iTz >= 0 ? Math.max(0, Number(cells[iTz]) || 0) : 0,
      minutes,
      practiceMinutes: prac,
      playerLoadAu,
      highSpeedDistM: iHsd >= 0 ? Number(cells[iHsd]) || Math.round(minutes * 25) : Math.round(minutes * 25),
      decelCount: iDecel >= 0 ? Number(cells[iDecel]) || Math.round(minutes * 1.15) : Math.round(minutes * 1.15),
      rpe,
      sessionLoadAu: sLoad,
      wellnessSleep: iSleep >= 0 ? Number(cells[iSleep]) || 7.5 : 7.5,
      wellnessSoreness: iSore >= 0 ? Number(cells[iSore]) || 3.5 : 3.5,
      softTissueEventNext7d:
        iTarget >= 0 ? cells[iTarget] === "1" || cells[iTarget].toLowerCase() === "true" : false,
      actualEventOnDay:
        iOnset >= 0 ? cells[iOnset] === "1" || cells[iOnset].toLowerCase() === "true" : false,
    });
  }

  const sortedDates = Array.from(allDates).sort();
  const dateIdx = new Map(sortedDates.map((d, idx) => [d, idx]));
  for (const l of tempLogs) {
    if (l.dayIndex < 0) l.dayIndex = dateIdx.get(l.date) ?? 0;
  }

  const asOfDate = sortedDates[sortedDates.length - 1] ?? "2026-12-31";
  return {
    id: "custom-upload",
    title: fileLabel,
    subtitle: `${playersMap.size} players · ${tempLogs.length} player-day logs uploaded locally (zero server transfer)`,
    teamName: fileLabel.replace(/\.csv$/i, ""),
    seasonLabel: `${sortedDates[0] ?? ""} → ${asOfDate}`,
    asOfDate,
    upcomingGame: {
      date: "Next Game",
      opponent: "OPP",
      isAway: false,
      travelKm: 0,
      tzShiftHours: 0,
      restDaysBefore: 1,
      note: "Counterfactual minute-cap projection on uploaded tracking cohort",
    },
    nextThreeGames: [
      {
        date: "Next Game",
        opponent: "OPP",
        isAway: false,
        travelKm: 0,
        tzShiftHours: 0,
        restDaysBefore: 1,
        note: "Uploaded cohort next fixture",
      },
    ],
    players: Array.from(playersMap.values()),
    logs: tempLogs,
    isCustomUpload: true,
  };
}

export function buildPreGameStaffBriefMarkdown(
  bundle: DatasetBundle,
  assessments: PlayerRiskAssessment[],
  model: TrainedHazardModel,
  customCaps: Record<string, number>
): string {
  const g = bundle.upcomingGame;
  const ev = model.evaluation;
  const flagged = assessments.filter((a) => a.tier !== "low");

  const lines: string[] = [
    `# ${bundle.teamName} — Pre-Game Sports-Science Availability & Minute-Cap Brief`,
    ``,
    `- **As of:** ${bundle.asOfDate} · **Upcoming Fixture:** ${g.isAway ? "@" : "vs"} ${g.opponent} (${g.date})`,
    `- **Schedule Context:** ${g.note}`,
    `- **Hazard Engine:** L2-Regularized Calibrated Logistic Model · ROC-AUC **${ev.rocAuc.toFixed(3)}** (Out-of-time **${ev.outOfTimeAuc.toFixed(3)}**) · Brier **${ev.brierScore.toFixed(4)}** (Skill **+${(ev.brierSkillScore * 100).toFixed(1)}%** vs base rate ${(ev.baseRate * 100).toFixed(1)}%)`,
    ``,
    `## Priority Action List (Elevated / High / Critical 7-Day Soft-Tissue Hazard)`,
    ``,
    `| Player | Pos | 7d Hazard | vs Cohort Base | EWMA ACWR | 3d Decel Spike | Base Min | Staff Cap | Action |`,
    `| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |`,
  ];

  for (const a of flagged) {
    const cap = customCaps[a.player.id] ?? a.recommendedMaxMinutes;
    lines.push(
      `| **#${a.player.jersey} ${a.player.name}** | ${a.player.position} | **${(a.probability7d * 100).toFixed(1)}%** (${a.tier.toUpperCase()}) | ${a.relativeRiskVsBase.toFixed(1)}× | ${a.row.ewmaAcwr.toFixed(2)} | ${a.row.decelSpikeRatio.toFixed(2)}× | ${a.player.baselineMinutes} | **${cap} min** | ${a.recommendationTag} |`
    );
  }

  lines.push(``, `## Cleared Full-Rotation Cohort`, ``);
  for (const a of assessments.filter((x) => x.tier === "low")) {
    const cap = customCaps[a.player.id] ?? a.recommendedMaxMinutes;
    lines.push(
      `- **#${a.player.jersey} ${a.player.name}** (${a.player.position}) — 7d hazard ${(a.probability7d * 100).toFixed(1)}%, EWMA ACWR ${a.row.ewmaAcwr.toFixed(2)}, cleared up to **${cap} min**.`
    );
  }

  lines.push(
    ``,
    `## Clinical Notes`,
    ...flagged.map((a) => {
      const cap = customCaps[a.player.id];
      const override = cap !== undefined && cap !== a.recommendedMaxMinutes ? ` (staff override: ${cap} min)` : "";
      return `- **${a.player.name}${override}:** ${a.staffNote} Primary driver: *${a.topDrivers[0]?.label}* (${a.topDrivers[0]?.rawValue.toFixed(2)} ${a.topDrivers[0]?.unit}).`;
    }),
    ``,
    `*Generated locally in-browser by Loadline (AQX Sports Analytics Data Bowl 5.0).*`
  );

  return lines.join("\n");
}
