import { existsSync, readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { TELEMETRY_PRESETS } from "@/components/workbench/presets-data";
import { parseTelemetryCSV } from "@/lib/telemetry-parser";
import { computeLapComparison } from "@/lib/telemetry-comparison";
import { computeGGFrictionCircle } from "@/lib/telemetry-friction-circle";
import { computeDamperHistograms, hasAuthenticSuspensionData } from "@/lib/damper-histogram-calculator";
import { computeTrailBrakingAnalysis } from "@/lib/trail-braking-profiler";

const PUBLIC_DIR = path.resolve(process.cwd(), "public");

function assertFinite(val: unknown, label: string) {
  if (typeof val === "number") {
    expect(Number.isFinite(val), `Non-finite value at ${label}: ${val}`).toBe(true);
  }
}

describe("public/sample-telemetry real preset integrity", () => {
  it("loads, parses, and analyzes every configured preset without NaNs or missing files", () => {
    expect(TELEMETRY_PRESETS.length).toBeGreaterThanOrEqual(6);

    for (const preset of TELEMETRY_PRESETS) {
      const driverPath = path.join(PUBLIC_DIR, preset.file.replace(/^\//, ""));
      expect(existsSync(driverPath), `Missing driver file for ${preset.id}: ${driverPath}`).toBe(true);

      const driverCsv = readFileSync(driverPath, "utf8");
      const driver = parseTelemetryCSV(driverCsv, path.basename(driverPath));

      expect(driver.rawCount, `${preset.id} rawCount`).toBeGreaterThan(500);
      expect(driver.topSpeed, `${preset.id} topSpeed`).toBeGreaterThan(180);
      assertFinite(driver.topSpeed, `${preset.id}.topSpeed`);
      assertFinite(driver.minSpeed, `${preset.id}.minSpeed`);

      let ref = null;
      if (preset.refFile) {
        const refPath = path.join(PUBLIC_DIR, preset.refFile.replace(/^\//, ""));
        expect(existsSync(refPath), `Missing ref file for ${preset.id}: ${refPath}`).toBe(true);
        const refCsv = readFileSync(refPath, "utf8");
        ref = parseTelemetryCSV(refCsv, path.basename(refPath));
        expect(ref.rawCount, `${preset.id} ref rawCount`).toBeGreaterThan(500);
      }

      const comp = computeLapComparison(driver, ref, preset.track);
      assertFinite(comp.totalTimeDeltaSeconds, `${preset.id}.totalTimeDeltaSeconds`);

      const tb = computeTrailBrakingAnalysis(driver.points, preset.track);
      assertFinite(tb.overallTrailScore, `${preset.id}.overallTrailScore`);
      expect(tb.overallTrailScore).toBeGreaterThanOrEqual(0);
      expect(tb.overallTrailScore).toBeLessThanOrEqual(100);

      // All AC & iRacing presets must carry real measured suspension channels
      if (preset.id !== "monza-f1") {
        expect(hasAuthenticSuspensionData(driver.points), `${preset.id} authentic suspension`).toBe(true);
        const dh = computeDamperHistograms(driver.points);
        expect(dh.isSynthesized, `${preset.id} damper synthesized`).toBe(false);
        assertFinite(dh.corners.FL.bumpPct, `${preset.id}.dh.FL.bumpPct`);
        assertFinite(dh.corners.RL.bumpPct, `${preset.id}.dh.RL.bumpPct`);

        const gg = computeGGFrictionCircle(driver, ref);
        assertFinite(gg.peakCombinedG, `${preset.id}.gg.peakCombinedG`);
        assertFinite(gg.gripUtilizationPct, `${preset.id}.gg.gripUtilizationPct`);
        expect(gg.peakCombinedG, `${preset.id}.gg.peakCombinedG`).toBeGreaterThan(1.0);
        expect(gg.estimated.gripUtilizationPct, `${preset.id} grip estimated`).toBe(false);
      }
    }
  });
});
