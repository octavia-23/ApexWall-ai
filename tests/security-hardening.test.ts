import path from "path";
import { describe, expect, it } from "vitest";
import {
  assertSafePublicUrl,
  getSafeRelativeRedirect,
  isPrivateOrReservedIp,
  resolveContainedPath,
  sanitizePathSegment,
  sanitizeSetupFilename,
} from "@/lib/security-utils";
import { AnalyzeTelemetryRequestSchema } from "@/lib/api-schemas";
import { getAuthoritativeCatalog } from "@/lib/setup-engine/parameter-catalog";
import { buildBaselineSetup } from "@/lib/setup-engine/baseline-generator";
import { validateAndRepairSetup } from "@/lib/setup-engine/validator";
import { callGroqWithFallback } from "@/lib/groq";

describe("security-utils: path traversal guards", () => {
  it("accepts safe car, track, and setup filenames", () => {
    expect(sanitizePathSegment("ferrari_296_gt3")).toBe("ferrari_296_gt3");
    expect(sanitizePathSegment("Spa-Francorchamps")).toBe("Spa-Francorchamps");
    expect(sanitizeSetupFilename("porsche_992_spa_quali.json")).toBe("porsche_992_spa_quali.json");
    expect(sanitizeSetupFilename("OSW_RACE_FORD_Bahrain.svm")).toBe("OSW_RACE_FORD_Bahrain.svm");
  });

  it("rejects traversal sequences, separators, null bytes, and Windows reserved names", () => {
    for (const bad of ["..", "../etc", "..\\Windows", "a/b", "a\\b", "evil\0.ini", "CON", "NUL.txt", "COM1"]) {
      expect(() => sanitizePathSegment(bad)).toThrow();
    }
    expect(() => sanitizeSetupFilename("")).toThrow();
    expect(() => sanitizeSetupFilename("../../Startup/evil.bat")).toThrow();
  });

  it("strictly enforces base directory containment", () => {
    const base = path.resolve("C:/tmp/apexwall_setups");
    const ok = resolveContainedPath(base, "ferrari_296_gt3", "spa", "setup.json");
    expect(ok.startsWith(base + path.sep)).toBe(true);
    expect(() => resolveContainedPath(base, "..", "escape.json")).toThrow();
    expect(() => resolveContainedPath(base, "ferrari", "..", "..", "outside.bat")).toThrow();
  });
});

describe("security-utils: open-redirect guard", () => {
  it("allows safe relative paths and rejects off-origin redirects", () => {
    expect(getSafeRelativeRedirect("/dash")).toBe("/dash");
    expect(getSafeRelativeRedirect("/setup/abc123?tab=aero")).toBe("/setup/abc123?tab=aero");
    expect(getSafeRelativeRedirect("//evil.com")).toBe("/");
    expect(getSafeRelativeRedirect("https://evil.com/phish")).toBe("/");
    expect(getSafeRelativeRedirect("/\\evil.com")).toBe("/");
    expect(getSafeRelativeRedirect("/ok\r\nLocation: https://evil.com")).toBe("/");
    expect(getSafeRelativeRedirect(null)).toBe("/");
  });
});

describe("security-utils: SSRF guards", () => {
  it("blocks private, loopback, metadata, CGNAT, and reserved IP ranges", () => {
    for (const ip of [
      "127.0.0.1",
      "127.255.255.254",
      "10.0.0.1",
      "172.16.0.5",
      "172.31.255.255",
      "192.168.1.10",
      "169.254.169.254",
      "100.64.0.1",
      "0.0.0.0",
      "::1",
      "::",
      "fe80::1",
      "fc00::1",
      "fd12:3456::1",
      "::ffff:127.0.0.1",
      "::ffff:169.254.169.254",
    ]) {
      expect(isPrivateOrReservedIp(ip), `expected blocked: ${ip}`).toBe(true);
    }

    for (const pub of ["1.1.1.1", "8.8.8.8", "93.184.216.34", "2606:2800:220:1:248:1893:25c8:1946"]) {
      expect(isPrivateOrReservedIp(pub), `expected allowed: ${pub}`).toBe(false);
    }
  });

  it("blocks dangerous outbound URLs without hitting the network", async () => {
    await expect(assertSafePublicUrl("http://127.0.0.1:9001/api/health")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://localhost:3000")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://169.254.169.254/latest/meta-data/")).rejects.toThrow();
    await expect(assertSafePublicUrl("file:///etc/passwd")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://user:pass@example.com/")).rejects.toThrow();
    await expect(assertSafePublicUrl("http://printer.local/")).rejects.toThrow();
  });
});

describe("API schemas & Groq env handling", () => {
  it("validates /api/analyze-telemetry requests strictly", () => {
    expect(AnalyzeTelemetryRequestSchema.safeParse({ game: "ACC", car: "296 GT3", track: "Spa" }).success).toBe(true);
    expect(AnalyzeTelemetryRequestSchema.safeParse({ game: "", car: "296 GT3", track: "Spa" }).success).toBe(false);
    expect(AnalyzeTelemetryRequestSchema.safeParse({ game: "ACC", car: "296 GT3" }).success).toBe(false);
    expect(
      AnalyzeTelemetryRequestSchema.safeParse({
        game: "ACC",
        car: "296 GT3",
        track: "Spa",
        sampledPoints: new Array(2001).fill({ speed: 100 }),
      }).success
    ).toBe(false);
  });

  it("reads GROQ_API_KEY dynamically and fails clearly when missing", async () => {
    const prev = process.env.GROQ_API_KEY;
    try {
      delete process.env.GROQ_API_KEY;
      await expect(callGroqWithFallback([{ role: "user", content: "ping" }])).rejects.toThrow(
        "GROQ_API_KEY is not configured"
      );
    } finally {
      if (prev !== undefined) process.env.GROQ_API_KEY = prev;
    }
  });
});

describe("validator regression invariants", () => {
  it("enforces maxDeltas even when caller supplies a parameter alias", () => {
    const catalog = getAuthoritativeCatalog("acc", "Ferrari 296 GT3");
    const baseline = buildBaselineSetup("acc", "Ferrari 296 GT3", "Spa", {});
    const arbDef = catalog.find((c) => c.id === "ARB_FRONT");
    expect(arbDef).toBeDefined();

    const alias = arbDef!.aliases[0] || arbDef!.label;
    const baseNum = baseline.parameterMap.get(arbDef!.id.toLowerCase())?.numericVal ?? arbDef!.defaultValue;
    const extreme = Math.min(arbDef!.max, baseNum + 10 * arbDef!.step);

    const { report } = validateAndRepairSetup(
      [{ title: "MECHANICAL", items: [{ label: alias, value: `${extreme}` }] }],
      {
        game: "acc",
        car: "Ferrari 296 GT3",
        catalog,
        baseline,
        allowedTargetParams: ["ARB_FRONT"],
        maxDeltas: { ARB_FRONT: { maxSteps: 1, maxAbsDelta: arbDef!.step } },
      }
    );

    expect(report.repairs.some((r) => r.reason.includes("conservative delta limit"))).toBe(true);
  });

  it("warns when rear slow bump exceeds rear slow rebound", () => {
    const catalog = getAuthoritativeCatalog("acc", "Ferrari 296 GT3");
    const baseline = buildBaselineSetup("acc", "Ferrari 296 GT3", "Spa", {});
    const { report } = validateAndRepairSetup(
      [
        {
          title: "DAMPERS",
          items: [
            { label: "Bump Slow Rear", value: "10" },
            { label: "Rebound Slow Rear", value: "4" },
          ],
        },
      ],
      {
        game: "acc",
        car: "Ferrari 296 GT3",
        catalog,
        baseline,
        allowedTargetParams: ["BUMP_SLOW_R", "REBOUND_SLOW_R"],
      }
    );

    expect(report.coherenceWarnings.some((w) => w.toLowerCase().includes("rear slow bump"))).toBe(true);
  });
});
