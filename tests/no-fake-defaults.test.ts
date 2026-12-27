import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";
import { POST as analyzeTelemetryPost } from "@/app/api/analyze-telemetry/route";
import { POST as raceEngineerPost } from "@/app/api/race-engineer/route";
import {
  formatEmpiricalBriefForPrompt,
  lookupEmpiricalPriors,
} from "@/lib/setup-engine/empirical-priors";

describe("anti-slop: zero silent fake telemetry defaults", () => {
  it("contains no hardcoded fake lap times, temps, or pressures in API route files", () => {
    const analyzeSrc = readFileSync(
      path.resolve(process.cwd(), "src/app/api/analyze-telemetry/route.ts"),
      "utf8"
    );
    const engineerSrc = readFileSync(
      path.resolve(process.cwd(), "src/app/api/race-engineer/route.ts"),
      "utf8"
    );
    for (const banned of ["2:17.482", "84°C", "27.2 psi FL", "0.65s - 0.95s", "bleeding 3 tenths"]) {
      expect(analyzeSrc, `banned literal in analyze-telemetry: ${banned}`).not.toContain(banned);
    }
    for (const banned of ['"26.8 psi"', '"27.1 psi"', "26.8–27.2 psi hot"]) {
      expect(engineerSrc, `banned literal in race-engineer: ${banned}`).not.toContain(banned);
    }
  });

  it("returns explicit N/A / null metrics instead of fake numbers when /api/analyze-telemetry falls back", async () => {
    const prev = process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY;
    try {
      const req = new NextRequest("http://localhost/api/analyze-telemetry", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.10" },
        body: JSON.stringify({
          game: "Assetto Corsa Competizione",
          car: "Ferrari 296 GT3",
          track: "Spa",
        }),
      });
      const res = await analyzeTelemetryPost(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.isFallback).toBe(true);
      expect(data.lapTimeObserved).toBe("N/A");
      expect(data.estimatedTimeLost).toBe("N/A");
      expect(data.overallScore).toBeNull();
      const tyreKpi = data.kpiRatings.find((k: any) => k.name === "Tyre Management");
      expect(tyreKpi.score).toBeNull();
      expect(tyreKpi.status).toBe("No Data");
    } finally {
      if (prev !== undefined) process.env.GROQ_API_KEY = prev;
    }
  });

  it("does not fabricate GT3 tyre pressures in /api/race-engineer fallback for non-GT3 cars", async () => {
    const prev = process.env.GROQ_API_KEY;
    delete process.env.GROQ_API_KEY;
    try {
      const req = new NextRequest("http://localhost/api/race-engineer", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "198.51.100.11" },
        body: JSON.stringify({
          activeSim: "Assetto Corsa",
          enableWebResearch: false,
          setupContext: { car: "RSS Formula Hybrid 2024", track: "Silverstone" },
          messages: [{ role: "user", content: "What tyre pressure should I run?" }],
        }),
      });
      const res = await raceEngineerPost(req);
      expect(res.status).toBe(200);
      const data = await res.json();
      expect(data.isFallback).toBe(true);
      expect(data.reply).not.toContain("26.8 psi");
      expect(data.reply).not.toContain("27.1 psi");
      expect(data.reply).not.toContain("GT3 slicks");
      expect(data.reply).toContain("No tyre pressure readings were provided");
    } finally {
      if (prev !== undefined) process.env.GROQ_API_KEY = prev;
    }
  });
});

describe("empirical priors confidence gating", () => {
  it("labels large clusters HIGH and warns on small n=2..3 clusters as LOW", () => {
    const big = lookupEmpiricalPriors("Assetto Corsa Competizione", "Ferrari 296 GT3", "Spa-Francorchamps");
    expect(big.confidence).toBe("HIGH");
    expect(formatEmpiricalBriefForPrompt(big)).toContain("Confidence: HIGH");

    const small = lookupEmpiricalPriors("Le Mans Ultimate", "Ford Mustang LMGT3", "Bahrain");
    expect(small.sampleCount).toBe(3);
    expect(small.confidence).toBe("LOW");
    expect(small.caveats.some((c) => c.toLowerCase().includes("small sample size"))).toBe(true);
    expect(formatEmpiricalBriefForPrompt(small)).toContain("Data Quality Caveats:");

    const none = lookupEmpiricalPriors("ArcadeKartX", "Kart 125", "Rainbow Road");
    expect(none.confidence).toBe("NONE");
  });
});
