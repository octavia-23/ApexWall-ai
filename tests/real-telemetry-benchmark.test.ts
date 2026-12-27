import { readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { parseTelemetryCSV } from "@/lib/telemetry-parser";
import { computeGGFrictionCircle } from "@/lib/telemetry-friction-circle";
import { computeDamperHistograms, hasAuthenticSuspensionData } from "@/lib/damper-histogram-calculator";
import { computeTrailBrakingAnalysis } from "@/lib/trail-braking-profiler";

const FIXTURES_DIR = path.resolve(process.cwd(), "tests/fixtures/real-telemetry");

function loadFixture(name: string): string {
  return readFileSync(path.join(FIXTURES_DIR, name), "utf8");
}

function assertNoNaN(val: unknown, label: string) {
  if (typeof val === "number") {
    expect(Number.isFinite(val), `Non-finite number at ${label}: ${val}`).toBe(true);
  }
}

describe("real-telemetry benchmark: iRacing FIA F4 @ Mount Panorama (.ibt extract)", () => {
  const parsed = parseTelemetryCSV(loadFixture("iracing_f4_bathurst_real.csv"), "iracing_f4_bathurst_real.csv");

  it("parses speed, distance, pedals, G-forces, and real shock channels cleanly", () => {
    expect(parsed.rawCount).toBeGreaterThan(1500);
    expect(parsed.topSpeed).toBeGreaterThan(180);
    expect(parsed.topSpeed).toBeLessThan(300);
    assertNoNaN(parsed.maxLatG, "maxLatG");
    assertNoNaN(parsed.maxDecelG, "maxDecelG");
    expect(parsed.maxLatG).toBeGreaterThan(1.0);
    expect(parsed.maxDecelG).toBeGreaterThan(0.8);
    expect(hasAuthenticSuspensionData(parsed.points)).toBe(true);
  });

  it("computes G-G friction circle, authentic (non-synthesized) damper histograms, and trail-braking profile", () => {
    const gg = computeGGFrictionCircle(parsed);
    assertNoNaN(gg.peakCombinedG, "gg.peakCombinedG");
    assertNoNaN(gg.gripUtilizationPct, "gg.gripUtilizationPct");
    expect(gg.peakCombinedG).toBeGreaterThan(1.0);

    const dh = computeDamperHistograms(parsed.points);
    expect(dh.isSynthesized).toBe(false);
    expect(dh.corners.FL.bins.length).toBeGreaterThan(0);
    assertNoNaN(dh.corners.FL.bumpPct, "dh.FL.bumpPct");
    assertNoNaN(dh.corners.RL.bumpPct, "dh.RL.bumpPct");

    const tb = computeTrailBrakingAnalysis(parsed.points, "Mount Panorama");
    assertNoNaN(tb.overallTrailScore, "tb.overallTrailScore");
    expect(tb.overallTrailScore).toBeGreaterThanOrEqual(0);
    expect(tb.overallTrailScore).toBeLessThanOrEqual(100);
  });
});

describe("real-telemetry benchmark: Assetto Corsa Nissan GT-R GT3 @ Laguna Seca (Parquet extract)", () => {
  const parsed = parseTelemetryCSV(loadFixture("ac_laguna_seca_nissan_gt3_real.csv"), "ac_laguna_seca_nissan_gt3_real.csv");

  it("parses real AC-Datalogger headers (timestamp, g_lon, psi_*, temp_m_*, susp_*)", () => {
    expect(parsed.rawCount).toBeGreaterThan(800);
    expect(parsed.topSpeed).toBeGreaterThan(180);
    expect(parsed.topSpeed).toBeLessThan(260);
    expect(hasAuthenticSuspensionData(parsed.points)).toBe(true);

    const withLongG = parsed.points.filter((p) => p.longG != null).length;
    const withPressFL = parsed.points.filter((p) => p.pressFL != null).length;
    const withTime = parsed.points.filter((p) => p.time != null && p.time > 0).length;
    expect(withLongG, "g_lon column should be parsed").toBeGreaterThan(100);
    expect(withPressFL, "psi_fl column should be parsed").toBeGreaterThan(100);
    expect(withTime, "timestamp column should be parsed").toBeGreaterThan(100);
  });

  it("computes finite G-G, dampers, and trail-braking metrics on real AC GT3 lap", () => {
    const gg = computeGGFrictionCircle(parsed);
    assertNoNaN(gg.peakCombinedG, "ac.gg.peakCombinedG");
    assertNoNaN(gg.gripUtilizationPct, "ac.gg.gripUtilizationPct");

    const dh = computeDamperHistograms(parsed.points);
    expect(dh.isSynthesized).toBe(false);
    assertNoNaN(dh.corners.FL.bumpPct, "ac.dh.FL.bumpPct");

    const tb = computeTrailBrakingAnalysis(parsed.points, "Laguna Seca");
    assertNoNaN(tb.overallTrailScore, "ac.tb.overallTrailScore");
  });
});

describe("real-telemetry benchmark: F1 Verstappen @ Monza 2023 Q (FastF1 CSV)", () => {
  const parsed = parseTelemetryCSV(loadFixture("f1_ver_monza_2023q_real.csv"), "f1_ver_monza_2023q_real.csv");

  it("parses real F1 telemetry headers (time_s, distance_m, speed_kph) without NaN", () => {
    expect(parsed.rawCount).toBeGreaterThan(500);
    expect(parsed.topSpeed).toBeGreaterThan(320);
    expect(parsed.topSpeed).toBeLessThan(375);

    const maxTime = Math.max(...parsed.points.map((p) => p.time ?? 0));
    expect(maxTime, "time_s column should produce ~80s Monza lap time").toBeGreaterThan(70);
    expect(maxTime, "time_s column should produce ~80s Monza lap time").toBeLessThan(95);

    const maxDist = Math.max(...parsed.points.map((p) => p.dist ?? 0));
    expect(maxDist, "distance_m column should span ~5.7km Monza circuit").toBeGreaterThan(5400);
    expect(maxDist, "distance_m column should span ~5.7km Monza circuit").toBeLessThan(6000);

    const tb = computeTrailBrakingAnalysis(parsed.points, "Monza");
    assertNoNaN(tb.overallTrailScore, "f1.tb.overallTrailScore");
  });
});
