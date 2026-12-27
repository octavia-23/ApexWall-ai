import { describe, expect, it } from "vitest";
import rawBundle from "@/lib/setup-engine/data/empirical-priors.json";
import {
  formatEmpiricalBriefForPrompt,
  getEmpiricalBundleStats,
  lookupEmpiricalPriors,
  normalizeEmpiricalGame,
  normalizeTrackSlug,
} from "@/lib/setup-engine/empirical-priors";
import { generateCalibratedSetup } from "@/lib/setup-engine/engine";

describe("empirical priors bundle invariants", () => {
  it("loads substantial deduplicated priors and reference specs", () => {
    const stats = getEmpiricalBundleStats();
    expect(stats.realSetupsUsed).toBeGreaterThan(3000);
    expect(stats.carTrackClusters).toBeGreaterThan(400);
    expect(stats.carClusters).toBeGreaterThan(100);
    expect(stats.iracingCarSpecs).toBeGreaterThan(70);
    expect(stats.ams2TyreClasses).toBeGreaterThanOrEqual(9);
    expect(stats.ams2Rules).toBeGreaterThanOrEqual(9);
  });

  it("enforces monotonic p25 <= med <= p75 and finite values across every cluster", () => {
    const allMaps = [rawBundle.carTrackPriors, rawBundle.carPriors] as const;
    for (const map of allMaps) {
      for (const [key, cluster] of Object.entries(map) as Array<[string, any]>) {
        expect(cluster.n, `n < 2 for ${key}`).toBeGreaterThanOrEqual(2);
        for (const [param, env] of Object.entries(cluster.params) as Array<[string, any]>) {
          expect(Number.isFinite(env.p25), `non-finite p25 ${key}.${param}`).toBe(true);
          expect(Number.isFinite(env.med), `non-finite med ${key}.${param}`).toBe(true);
          expect(Number.isFinite(env.p75), `non-finite p75 ${key}.${param}`).toBe(true);
          expect(env.p25, `p25 > med for ${key}.${param}`).toBeLessThanOrEqual(env.med);
          expect(env.med, `med > p75 for ${key}.${param}`).toBeLessThanOrEqual(env.p75);
        }
        if (cluster.deltas) {
          for (const [tr, entry] of Object.entries(cluster.deltas) as Array<[string, any]>) {
            expect(entry.clusters).toBeGreaterThanOrEqual(1);
            for (const [p, v] of Object.entries(entry.changes) as Array<[string, any]>) {
              expect(Number.isFinite(v), `non-finite delta ${key}.${tr}.${p}`).toBe(true);
            }
          }
        }
      }
    }
  });

  it("preserves textbook vehicle-dynamics directions in ACC global contrastive deltas", () => {
    const acc = (rawBundle.globalContrastiveDeltas as any).acc;
    expect(acc.dry_to_wet.changes.cold_psi_f).toBeGreaterThan(0);
    expect(acc.dry_to_wet.changes.cold_psi_r).toBeGreaterThan(0);
    expect(acc.dry_to_wet.changes.abs).toBeGreaterThan(0);
    expect(acc.dry_to_wet.changes.ride_height_f_idx).toBeGreaterThan(0);
    expect(acc.cool_to_hot.changes.cold_psi_f).toBeLessThan(0);
    expect(acc.cool_to_hot.changes.cold_psi_r).toBeLessThan(0);
    expect(acc.stable_to_fast.changes.rear_wing_idx).toBeLessThan(0);
    expect(acc.stable_to_fast.changes.tc1).toBeLessThan(0);
  });
});

describe("lookupEmpiricalPriors & normalization", () => {
  it("normalizes game and track aliases cleanly", () => {
    expect(normalizeEmpiricalGame("Assetto Corsa Competizione")).toBe("acc");
    expect(normalizeEmpiricalGame("Le Mans Ultimate")).toBe("lmu");
    expect(normalizeEmpiricalGame("Assetto Corsa")).toBe("assetto-corsa");
    expect(normalizeEmpiricalGame("Automobilista 2")).toBe("ams2");
    expect(normalizeTrackSlug("Circuit de Spa-Francorchamps")).toBe("spa");
    expect(normalizeTrackSlug("Mount Panorama")).toBe("bathurst");
    expect(normalizeTrackSlug("ks_silverstone")).toBe("silverstone");
  });

  it("resolves exact ACC car+track cluster and emits anti-copy-paste prompt brief", () => {
    const res = lookupEmpiricalPriors("Assetto Corsa Competizione", "Ferrari 296 GT3", "Circuit de Spa-Francorchamps");
    expect(res.matchScope).toBe("car_track");
    expect(res.matchedCar).toBe("ferrari_296_gt3");
    expect(res.matchedTrack).toBe("spa");
    expect(res.sampleCount).toBeGreaterThan(5);
    expect(res.contrastiveDeltas.length).toBeGreaterThan(0);

    const brief = formatEmpiricalBriefForPrompt(res);
    expect(brief).toContain("Do NOT copy-paste");
    expect(brief).toContain("p25 / median / p75");
    expect(brief).toContain("Empirical Condition Deltas");
  });

  it("falls back to car_only on unknown track for known car", () => {
    const res = lookupEmpiricalPriors("acc", "Porsche 992 GT3 R", "Fictional Test Track 2099");
    expect(res.matchScope).toBe("car_only");
    expect(res.matchedCar).toBe("porsche_992_gt3_r");
    expect(res.matchedTrack).toBeNull();
    expect(res.sampleCount).toBeGreaterThan(10);
  });

  it("prevents numeric model collisions (e.g., Ferrari 999 GT3 must not match 296/488)", () => {
    const res = lookupEmpiricalPriors("acc", "Ferrari 999 GT3", "Spa");
    expect(res.matchedCar).toBeNull();
    expect(res.matchScope).toBe("reference_only");
  });

  it("resolves LMU Bahrain cluster without false 'wet' misclassification", () => {
    const res = lookupEmpiricalPriors("Le Mans Ultimate", "Ford Mustang LMGT3", "Bahrain");
    expect(res.matchScope).toBe("car_track");
    expect(res.sessions.wet).toBeUndefined();
    expect(res.topCreators).toContain("osw_sim_sports");
  });

  it("resolves iRacing reference specs and AMS2 tyre windows + rules", () => {
    const ir = lookupEmpiricalPriors("iRacing", "Ferrari 296 GT3", "Spa");
    expect(ir.matchScope).toBe("reference_only");
    expect(ir.iracingSpec?.targetHotPsi).toBeDefined();
    expect(ir.iracingSpec?.techMinRideHeightMm).toBeDefined();
    expect(formatEmpiricalBriefForPrompt(ir)).toContain("Target Hot PSI");

    const ams2 = lookupEmpiricalPriors("Automobilista 2", "Mercedes AMG GT3", "Interlagos");
    expect(ams2.matchScope).toBe("reference_only");
    expect(ams2.ams2TyreWindow?.classKey).toBe("gt3");
    expect(ams2.ams2Principles?.length).toBeGreaterThanOrEqual(8);
    expect(formatEmpiricalBriefForPrompt(ams2)).toContain("AMS2 Tyre Temp Window");
  });

  it("returns matchScope none and empty brief for unknown simulator", () => {
    const res = lookupEmpiricalPriors("ArcadeKartX", "Kart 125", "Rainbow Road");
    expect(res.matchScope).toBe("none");
    expect(formatEmpiricalBriefForPrompt(res)).toBe("");
  });
});

describe("generateCalibratedSetup integration", () => {
  it("attaches empiricalPriors metadata without regressing baseline/fallback execution", async () => {
    const res = await generateCalibratedSetup({
      game: "Assetto Corsa Competizione",
      car: "Ferrari 296 GT3",
      track: "Spa-Francorchamps",
      handlingIssue: "mid-corner understeer",
      enableWebResearch: false,
    });
    expect(res.empiricalPriors).toBeDefined();
    expect(res.empiricalPriors?.matchScope).toBe("car_track");
    expect(res.empiricalPriors?.sampleCount).toBeGreaterThan(5);
    expect(res.empiricalPriors?.deltaTransitions.length).toBeGreaterThan(0);
    expect(res.sections.length).toBeGreaterThan(0);
  });
});
