import rawData from "./data/empirical-priors.json";

/**
 * ============================================================================
 * EMPIRICAL PRIORS & CONTRASTIVE DELTAS // APEXWALL AI
 * ============================================================================
 * Zero-copy-paste grounding layer compiled from 3,362 deduplicated,
 * high-quality real setups (ACC, AC, LMU), 75 iRacing car physics specs,
 * and 9 AMS2 tyre/tuning reference classes.
 *
 * Supplies the LLM with:
 *   1. Empirical operating envelopes (p25 / median / p75) per (game, car, track)
 *      or (game, car) fallback — never raw copy-paste files.
 *   2. Real contrastive condition deltas (race→quali, dry→wet, stable→fast,
 *      cool→hot) so Qwen reasons about HOW setups move across conditions.
 *   3. Game-specific physical reference targets (iRacing hot PSI / tech min RH,
 *      AMS2 per-class tyre windows & safety rules).
 * ============================================================================
 */

export interface ParamEnvelope {
  p25: number;
  med: number;
  p75: number;
  unit: string;
}

export interface ContrastiveDeltaEntry {
  clusters: number;
  changes: Record<string, number>;
}

export interface PriorCluster {
  game: string;
  car: string;
  track?: string;
  n: number;
  creatorCount: number;
  topCreators: string[];
  sessions: Record<string, number>;
  params: Record<string, ParamEnvelope>;
  deltas?: Record<string, ContrastiveDeltaEntry>;
}

export interface IRacingCarSpec {
  name: string;
  class: string;
  targetHotPsi?: Record<string, number> | null;
  tempMinC?: number | null;
  tempMaxC?: number | null;
  techMinRideHeightMm?: Record<string, number> | null;
  optimalRideHeightMm?: Record<string, number> | null;
  notes?: string | null;
}

export interface AMS2Reference {
  tyreTempWindowsC: Record<string, { optimal_low_c: number; optimal_high_c: number; overheat_c: number }>;
  setupPrinciples: Array<{ topic: string; rule: string }>;
}

interface EmpiricalBundle {
  version: string;
  generatedFrom: {
    realSetupsUsed: number;
    carTrackClusters: number;
    carClusters: number;
    iracingCarSpecs: number;
    ams2TyreClasses: number;
    ams2Rules: number;
  };
  carTrackPriors: Record<string, PriorCluster>;
  carPriors: Record<string, PriorCluster>;
  globalContrastiveDeltas: Record<string, Record<string, ContrastiveDeltaEntry>>;
  iracingSpecs: Record<string, IRacingCarSpec>;
  ams2Reference: AMS2Reference;
}

const BUNDLE = rawData as unknown as EmpiricalBundle;

export interface ScopedContrastiveDelta {
  transition: string;
  scope: "car_track" | "car_only" | "game_global";
  clusters: number;
  changes: Record<string, number>;
}

export type EmpiricalConfidence = "HIGH" | "MEDIUM" | "LOW" | "NONE";

export interface EmpiricalPriorLookupResult {
  matchScope: "car_track" | "car_only" | "reference_only" | "none";
  confidence: EmpiricalConfidence;
  caveats: string[];
  normalizedGame: string;
  matchedCar: string | null;
  matchedTrack: string | null;
  sampleCount: number;
  creatorCount: number;
  topCreators: string[];
  sessions: Record<string, number>;
  params: Record<string, ParamEnvelope>;
  contrastiveDeltas: ScopedContrastiveDelta[];
  iracingSpec?: IRacingCarSpec;
  ams2TyreWindow?: { classKey: string; optimal_low_c: number; optimal_high_c: number; overheat_c: number };
  ams2Principles?: Array<{ topic: string; rule: string }>;
}

function assessClusterConfidence(
  n: number,
  creatorCount: number,
  sessions: Record<string, number>
): { confidence: EmpiricalConfidence; caveats: string[] } {
  const caveats: string[] = [];
  let confidence: EmpiricalConfidence;

  if (n >= 10 || (n >= 6 && creatorCount >= 2)) {
    confidence = "HIGH";
  } else if (n >= 4) {
    confidence = "MEDIUM";
  } else if (n >= 2) {
    confidence = "LOW";
    caveats.push(`Small sample size (n=${n}): treat envelope as a weak prior only, not a definitive benchmark.`);
  } else {
    confidence = "NONE";
  }

  if (n >= 2 && creatorCount === 0) {
    caveats.push("No attributed creator setups in this cluster (unknown driver pace/patch).");
  }
  const sessionKeys = Object.keys(sessions);
  if (n >= 2 && sessionKeys.length === 1 && sessionKeys[0] === "unknown") {
    caveats.push("All setups in this cluster have unknown session type (may mix qualifying, race, or wet trims).");
  }
  return { confidence, caveats };
}

const TRACK_ALIASES: Record<string, string> = {
  spa_francorchamps: "spa",
  circuit_de_spa_francorchamps: "spa",
  ks_spa: "spa",
  monza_gp: "monza",
  autodromo_nazionale_monza: "monza",
  brands_hatch_gp: "brands_hatch",
  mount_panorama: "bathurst",
  mt_panorama: "bathurst",
  circuit_de_barcelona_catalunya: "barcelona",
  catalunya: "barcelona",
  silverstone_gp: "silverstone",
  nordschleife: "nurburgring_24h",
  nurburgring_gp: "nurburgring",
  cota: "circuit_of_the_americas",
  paulricard: "paul_ricard",
  le_mans: "lemans",
  circuit_de_la_sarthe: "lemans",
  sebring_international: "sebring",
  watkins_glen_gp: "watkins_glen",
  watkinsglen: "watkins_glen",
  kyalami_gp: "kyalami",
  misano_world_circuit: "misano",
  imola_gp: "imola",
  autodromo_enzo_e_dino_ferrari: "imola",
  snetterton_300: "snetterton",
  oulton_park_international: "oulton_park",
  donington_park: "donington",
  valencia_ricardo_tormo: "valencia",
  ricardo_tormo: "valencia",
};

const PARAM_LABELS: Record<string, string> = {
  cold_psi_f: "Cold PSI Front",
  cold_psi_r: "Cold PSI Rear",
  camber_f: "Static Camber Front (internal)",
  camber_r: "Static Camber Rear (internal)",
  tc1: "TC1",
  tc2: "TC2",
  abs: "ABS",
  ecu_map: "ECU Map",
  arb_f: "ARB Front",
  arb_r: "ARB Rear",
  wheel_rate_f: "Wheel Rate Front",
  wheel_rate_r: "Wheel Rate Rear",
  bumpstop_up_f: "Bumpstop Rate Up Front",
  bumpstop_up_r: "Bumpstop Rate Up Rear",
  bumpstop_win_f: "Bumpstop Range Front",
  bumpstop_win_r: "Bumpstop Range Rear",
  brake_bias_idx: "Brake Bias (raw idx)",
  preload_idx: "Diff Preload (raw idx)",
  ride_height_f_idx: "Ride Height Front (raw idx)",
  ride_height_r_idx: "Ride Height Rear (raw idx)",
  splitter_idx: "Splitter (raw idx)",
  rear_wing_idx: "Rear Wing (raw idx)",
  brake_duct_f: "Brake Duct Front",
  brake_duct_r: "Brake Duct Rear",
  bump_slow_f: "Slow Bump Front",
  bump_slow_r: "Slow Bump Rear",
  rebound_slow_f: "Slow Rebound Front",
  rebound_slow_r: "Slow Rebound Rear",
  bump_fast_f: "Fast Bump Front",
  bump_fast_r: "Fast Bump Rear",
  rebound_fast_f: "Fast Rebound Front",
  rebound_fast_r: "Fast Rebound Rear",
  rear_wing_deg: "Rear Wing",
  brake_duct_f_pct: "Brake Duct Front",
  brake_duct_r_pct: "Brake Duct Rear",
  arb_f_idx: "ARB Front (raw idx)",
  arb_r_idx: "ARB Rear (raw idx)",
  brake_bias_pct: "Brake Bias",
  brake_pressure_pct: "Brake Pressure",
  tc_map: "TC Map",
  abs_map: "ABS Map",
  ac_pressure_f: "Tyre Pressure Front (raw)",
  ac_pressure_r: "Tyre Pressure Rear (raw)",
  ac_camber_f: "Camber Front (raw)",
  ac_camber_r: "Camber Rear (raw)",
  ac_arb_f: "ARB Front",
  ac_arb_r: "ARB Rear",
  ac_wing_0: "Wing 0 (Front/Main)",
  ac_wing_1: "Wing 1 (Rear)",
  ac_diff_power: "Diff Power",
  ac_diff_coast: "Diff Coast",
  ac_diff_preload: "Diff Preload",
  ac_brake_bias: "Brake Bias",
};

function toSlug(s: string): string {
  return (s || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function normalizeEmpiricalGame(game: string): string {
  const g = (game || "").toLowerCase();
  if (g.includes("competizione") || g === "acc") return "acc";
  if (g.includes("le mans ultimate") || g === "lmu") return "lmu";
  if (g.includes("iracing") || g === "ir") return "iracing";
  if (g.includes("automobilista") || g === "ams2") return "ams2";
  if (g.includes("assetto") && !g.includes("evo") && !g.includes("competizione")) return "assetto-corsa";
  if (g === "ac") return "assetto-corsa";
  return toSlug(game);
}

export function normalizeTrackSlug(track: string): string {
  let v = toSlug(track);
  if (TRACK_ALIASES[v]) return TRACK_ALIASES[v];
  for (const prefix of ["ks_", "rt_", "lilski_", "acu_", "fn_"]) {
    if (v.startsWith(prefix)) {
      const stripped = v.slice(prefix.length);
      return TRACK_ALIASES[stripped] || stripped;
    }
  }
  return v;
}

/**
 * Match a car name against known slugs in a specific map WITHOUT allowing
 * different numeric model identifiers to collide (e.g. 296 !== 488, 992 !== 991).
 */
function matchCarSlug(inputCar: string, candidateSlugs: string[]): string | null {
  const target = toSlug(inputCar);
  if (!target) return null;
  if (candidateSlugs.includes(target)) return target;

  // Also try stripping common simulator prefix ks_
  if (candidateSlugs.includes(`ks_${target}`)) return `ks_${target}`;
  if (target.startsWith("ks_") && candidateSlugs.includes(target.slice(3))) return target.slice(3);

  const targetTokens = new Set(target.split("_").filter(Boolean));
  const targetNumbers = [...targetTokens].filter((t) => /^\d+$/.test(t));

  let best: string | null = null;
  let bestScore = 0;

  for (const cand of candidateSlugs) {
    const candTokens = new Set(cand.split("_").filter(Boolean));
    const candNumbers = [...candTokens].filter((t) => /^\d+$/.test(t));

    // Reject if model numbers conflict (prevents matching 296 <-> 488 or 992 <-> 991)
    if (targetNumbers.length > 0 && candNumbers.length > 0) {
      const allTargetNumsInCand = targetNumbers.every((num) => candTokens.has(num));
      if (!allTargetNumsInCand) continue;
    }

    let overlap = 0;
    for (const tok of targetTokens) {
      if (candTokens.has(tok)) overlap++;
    }
    if (overlap < 2) continue;

    // Require high Jaccard-like precision
    const score = overlap / Math.max(targetTokens.size, candTokens.size);
    if (score > bestScore && score >= 0.6) {
      bestScore = score;
      best = cand;
    }
  }

  return best;
}

function getCarSlugsForGame(game: string, map: Record<string, PriorCluster>): string[] {
  const prefix = `${game}::`;
  const cars = new Set<string>();
  for (const key of Object.keys(map)) {
    if (key.startsWith(prefix)) {
      const parts = key.split("::");
      if (parts[1]) cars.add(parts[1]);
    }
  }
  return [...cars];
}

function mergeDeltas(
  carTrack?: Record<string, ContrastiveDeltaEntry>,
  carOnly?: Record<string, ContrastiveDeltaEntry>,
  globalGame?: Record<string, ContrastiveDeltaEntry>
): ScopedContrastiveDelta[] {
  const order = ["race_to_qualifying", "dry_to_wet", "stable_to_fast", "cool_to_hot"];
  const out: ScopedContrastiveDelta[] = [];

  for (const tr of order) {
    if (carTrack?.[tr]) {
      out.push({ transition: tr, scope: "car_track", ...carTrack[tr] });
    } else if (carOnly?.[tr]) {
      out.push({ transition: tr, scope: "car_only", ...carOnly[tr] });
    } else if (globalGame?.[tr]) {
      out.push({ transition: tr, scope: "game_global", ...globalGame[tr] });
    }
  }
  return out;
}

function matchAms2TyreWindow(car: string) {
  const lower = (car || "").toLowerCase();
  const orderedKeys = ["vintage", "classic", "grupo_a", "copa_truck", "stock_car", "gt4", "gt3", "lmp", "formula"];
  for (const k of orderedKeys) {
    const needle = k.replace("_", " ");
    if (lower.includes(needle) || lower.includes(k)) {
      const win = BUNDLE.ams2Reference.tyreTempWindowsC[k];
      if (win) return { classKey: k, ...win };
    }
  }
  return undefined;
}

export function lookupEmpiricalPriors(
  game: string,
  car: string,
  track: string
): EmpiricalPriorLookupResult {
  const normalizedGame = normalizeEmpiricalGame(game);
  const normalizedTrack = normalizeTrackSlug(track);

  // iRacing reference specs
  if (normalizedGame === "iracing") {
    const specKeys = Object.keys(BUNDLE.iracingSpecs);
    const matched = matchCarSlug(car, specKeys);
    if (matched) {
      return {
        matchScope: "reference_only",
        confidence: "MEDIUM",
        caveats: ["Car physics target spec only — no raw iRacing .sto setup cluster included."],
        normalizedGame,
        matchedCar: matched,
        matchedTrack: normalizedTrack || null,
        sampleCount: 0,
        creatorCount: 0,
        topCreators: [],
        sessions: {},
        params: {},
        contrastiveDeltas: [],
        iracingSpec: BUNDLE.iracingSpecs[matched],
      };
    }
  }

  // AMS2 reference windows & tuning principles
  if (normalizedGame === "ams2") {
    return {
      matchScope: "reference_only",
      confidence: "LOW",
      caveats: ["AMS2 tyre windows and tuning rules only — no raw AMS2 setup files in dataset."],
      normalizedGame,
      matchedCar: toSlug(car) || null,
      matchedTrack: normalizedTrack || null,
      sampleCount: 0,
      creatorCount: 0,
      topCreators: [],
      sessions: {},
      params: {},
      contrastiveDeltas: [],
      ams2TyreWindow: matchAms2TyreWindow(car),
      ams2Principles: BUNDLE.ams2Reference.setupPrinciples,
    };
  }

  const carSlugs = getCarSlugsForGame(normalizedGame, BUNDLE.carPriors);
  const ctCarSlugs = getCarSlugsForGame(normalizedGame, BUNDLE.carTrackPriors);
  const allCarSlugs = [...new Set([...ctCarSlugs, ...carSlugs])];
  const matchedCar = matchCarSlug(car, allCarSlugs);
  const globalDeltas = BUNDLE.globalContrastiveDeltas[normalizedGame];

  if (matchedCar) {
    const ctKey = `${normalizedGame}::${matchedCar}::${normalizedTrack}`;
    const ctCluster = BUNDLE.carTrackPriors[ctKey];
    const carCluster = BUNDLE.carPriors[`${normalizedGame}::${matchedCar}`];

    if (ctCluster) {
      const { confidence, caveats } = assessClusterConfidence(
        ctCluster.n,
        ctCluster.creatorCount,
        ctCluster.sessions
      );
      if (normalizedGame === "acc") {
        caveats.push("Most ACC fields are raw click indices (idx), not physical units (mm/Nm/N/mm).");
      }
      return {
        matchScope: "car_track",
        confidence,
        caveats,
        normalizedGame,
        matchedCar,
        matchedTrack: normalizedTrack,
        sampleCount: ctCluster.n,
        creatorCount: ctCluster.creatorCount,
        topCreators: ctCluster.topCreators,
        sessions: ctCluster.sessions,
        params: ctCluster.params,
        contrastiveDeltas: mergeDeltas(ctCluster.deltas, carCluster?.deltas, globalDeltas),
      };
    }

    if (carCluster) {
      const { confidence, caveats } = assessClusterConfidence(
        carCluster.n,
        carCluster.creatorCount,
        carCluster.sessions
      );
      caveats.push("Track not found in dataset; using cross-track car fallback envelope.");
      return {
        matchScope: "car_only",
        confidence,
        caveats,
        normalizedGame,
        matchedCar,
        matchedTrack: null,
        sampleCount: carCluster.n,
        creatorCount: carCluster.creatorCount,
        topCreators: carCluster.topCreators,
        sessions: carCluster.sessions,
        params: carCluster.params,
        contrastiveDeltas: mergeDeltas(undefined, carCluster.deltas, globalDeltas),
      };
    }
  }

  if (globalDeltas) {
    return {
      matchScope: "reference_only",
      confidence: "LOW",
      caveats: ["No matching car cluster; providing game-wide contrastive deltas only."],
      normalizedGame,
      matchedCar: null,
      matchedTrack: null,
      sampleCount: 0,
      creatorCount: 0,
      topCreators: [],
      sessions: {},
      params: {},
      contrastiveDeltas: mergeDeltas(undefined, undefined, globalDeltas),
    };
  }

  return {
    matchScope: "none",
    confidence: "NONE",
    caveats: [],
    normalizedGame,
    matchedCar: null,
    matchedTrack: null,
    sampleCount: 0,
    creatorCount: 0,
    topCreators: [],
    sessions: {},
    params: {},
    contrastiveDeltas: [],
  };
}

function fmtSigned(val: number): string {
  return val > 0 ? `+${val}` : `${val}`;
}

/**
 * Formats empirical envelopes & contrastive deltas into a concise,
 * anti-copy-paste physics-prior brief for the LLM prompt.
 */
export function formatEmpiricalBriefForPrompt(res: EmpiricalPriorLookupResult): string {
  if (res.matchScope === "none") return "";

  const lines: string[] = [];
  lines.push("EMPIRICAL PRIORS & CONTRASTIVE CONDITION DELTAS (FROM REAL COMMUNITY SETUPS):");
  lines.push(
    "CRITICAL: Do NOT copy-paste a static setup. Use these IQR envelopes and real condition deltas as physics priors to reason about the trade-offs for this specific driver, weather, and handling complaint."
  );

  if (res.matchScope === "car_track" || res.matchScope === "car_only") {
    const scopeLabel =
      res.matchScope === "car_track"
        ? `${res.matchedCar} @ ${res.matchedTrack} (n=${res.sampleCount} unique real setups)`
        : `${res.matchedCar} across all tracks — fallback car envelope (n=${res.sampleCount} unique real setups)`;
    const creatorNote = res.topCreators.length > 0 ? ` | attributed creators: ${res.topCreators.join(", ")}` : "";
    lines.push(`• Scope: ${scopeLabel} | Confidence: ${res.confidence}${creatorNote}`);
    if (res.caveats.length > 0) {
      lines.push(`• Data Quality Caveats: ${res.caveats.join(" ")}`);
    }

    const priorityKeys = [
      "cold_psi_f", "cold_psi_r", "camber_f", "camber_r", "arb_f", "arb_r",
      "rear_wing_idx", "rear_wing_deg", "ride_height_f_idx", "ride_height_r_idx",
      "preload_idx", "brake_bias_idx", "brake_bias_pct", "tc1", "abs",
      "bump_slow_f", "bump_slow_r", "rebound_slow_f", "rebound_slow_r",
      "ac_pressure_f", "ac_pressure_r", "ac_arb_f", "ac_arb_r", "ac_wing_1",
      "ac_diff_power", "ac_diff_coast", "ac_brake_bias",
    ];
    const picked = priorityKeys.filter((k) => res.params[k]).slice(0, 14);
    if (picked.length > 0) {
      lines.push("• Empirical Operating Envelope (p25 / median / p75):");
      for (const k of picked) {
        const e = res.params[k];
        const label = PARAM_LABELS[k] || k;
        const unit = e.unit && e.unit !== "idx" ? ` ${e.unit}` : "";
        lines.push(`   - ${label}: ${e.p25} / ${e.med} / ${e.p75}${unit}`);
      }
    }
  }

  if (res.contrastiveDeltas.length > 0) {
    lines.push("• Real Empirical Condition Deltas (median shift across matched car/track pairs):");
    for (const d of res.contrastiveDeltas) {
      const entries = Object.entries(d.changes)
        .slice(0, 8)
        .map(([k, v]) => `${PARAM_LABELS[k] || k} ${fmtSigned(v)}`);
      if (entries.length > 0) {
        lines.push(`   - ${d.transition} [${d.scope}, ${d.clusters} cluster(s)]: ${entries.join(", ")}`);
      }
    }
  }

  if (res.iracingSpec) {
    const s = res.iracingSpec;
    lines.push(`• iRacing Car Reference Spec (${s.name}, ${s.class}):`);
    if (s.targetHotPsi) lines.push(`   - Target Hot PSI: ${JSON.stringify(s.targetHotPsi)}`);
    if (s.tempMinC != null && s.tempMaxC != null) lines.push(`   - Tyre Operating Temp Window: ${s.tempMinC}°C–${s.tempMaxC}°C`);
    if (s.techMinRideHeightMm) lines.push(`   - Tech Inspection Min Ride Height (mm): ${JSON.stringify(s.techMinRideHeightMm)}`);
    if (s.optimalRideHeightMm) lines.push(`   - Optimal Ride Height Window (mm): ${JSON.stringify(s.optimalRideHeightMm)}`);
    if (s.notes) lines.push(`   - Chassis Note: ${s.notes}`);
  }

  if (res.ams2TyreWindow) {
    const w = res.ams2TyreWindow;
    lines.push(`• AMS2 Tyre Temp Window (${w.classKey}): optimal ${w.optimal_low_c}°C–${w.optimal_high_c}°C, overheat > ${w.overheat_c}°C`);
  }

  if (res.ams2Principles && res.ams2Principles.length > 0) {
    lines.push("• AMS2 Vehicle-Dynamics Rules:");
    for (const rule of res.ams2Principles.slice(0, 6)) {
      lines.push(`   - [${rule.topic}] ${rule.rule}`);
    }
  }

  return lines.join("\n");
}

export function getEmpiricalBundleStats() {
  return BUNDLE.generatedFrom;
}
