import { NextRequest, NextResponse } from "next/server";
import { callGroqWithFallback } from "@/lib/groq";
import { detectChassisArchetype, getCalibratedAdaptiveSetup } from "@/lib/chassis-archetypes";
import { getCircuitAeroProfile } from "@/lib/circuit-aero-profiles";
import {
  AnalyzeTelemetryRequestSchema,
  MAX_TELEMETRY_PAYLOAD_BYTES,
  MemoryRateLimiter,
  getClientIp,
} from "@/lib/api-schemas";

const analyzeTelemetryLimiter = new MemoryRateLimiter(10, 60 * 1000);

function getDefaultAdaptiveSetup(car: string, track: string, driverStyle: string, balancePreference: string, game?: string) {
  return getCalibratedAdaptiveSetup(car, track, driverStyle, balancePreference, game);
}

export async function POST(req: NextRequest) {
  try {
    // 1. In-memory rate limiting
    const clientIp = getClientIp(req.headers);
    if (!analyzeTelemetryLimiter.check(clientIp).allowed) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Try again in a minute." },
        { status: 429 }
      );
    }

    // 2. Payload size cap (early header check + exact byte check)
    const contentLength = req.headers.get("content-length");
    if (contentLength && parseInt(contentLength, 10) > MAX_TELEMETRY_PAYLOAD_BYTES) {
      return NextResponse.json(
        { error: "Payload too large. Maximum allowed size is 512KB." },
        { status: 413 }
      );
    }

    let rawBodyText: string;
    try {
      rawBodyText = await req.text();
    } catch {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }

    if (Buffer.byteLength(rawBodyText, "utf8") > MAX_TELEMETRY_PAYLOAD_BYTES) {
      return NextResponse.json(
        { error: "Payload too large. Maximum allowed size is 512KB." },
        { status: 413 }
      );
    }

    let jsonBody: unknown;
    try {
      jsonBody = JSON.parse(rawBodyText);
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body." }, { status: 400 });
    }

    // 3. Schema validation
    const parseResult = AnalyzeTelemetryRequestSchema.safeParse(jsonBody);
    if (!parseResult.success) {
      const issueMessages = parseResult.error.issues.map((i) => i.message).join("; ");
      return NextResponse.json(
        { error: `Validation error: ${issueMessages}` },
        { status: 400 }
      );
    }

    const body = parseResult.data;
    const {
      game,
      car,
      track,
      sessionType,
      weather,
      trackTemp,
      airTemp,
      tyreCompound,
      fuelLoad,
      driverStyle,
      balancePreference,
      setupTarget,
      driverComplaint,
      summaryMetrics,
      sampledPoints,
      anomalies,
      lapComparison,
      frictionCircle,
      damperHistograms,
      aeroMap,
      enduranceStrategy,
      stintConsistency,
    } = body;

    const comparisonText = lapComparison
      ? `
=== BENCHMARK COMPARISON ===
Ref Lap: ${lapComparison.refLapTime}, Pace Gap: +${lapComparison.totalTimeDeltaSeconds}s
Top Speed Delta: ${lapComparison.topSpeedDeltaKmh > 0 ? "+" : ""}${lapComparison.topSpeedDeltaKmh} km/h
Corners:
${(lapComparison.cornerComparisons || [])
  .slice(0, 8)
  .map(
    (c: any) =>
      `- ${c.corner}: Apex ${c.driverMinSpeed} km/h (Ref ${c.refMinSpeed}), Brk: ${c.brakingPointDeltaMeters}m, Δt: ${c.timeDelta > 0 ? "+" : ""}${c.timeDelta}s`
  )
  .join("\n")}
`
      : "";

    const frictionCircleText = frictionCircle
      ? `
=== G-G FRICTION CIRCLE ===
Grip Util: ${frictionCircle.gripUtilizationPct}%, Trail-Brk Eff: ${frictionCircle.trailBrakingTransitionEfficiency}/100, Peak Comb: ${frictionCircle.peakCombinedG}G, Peak Decel: ${frictionCircle.peakDecelG}G, Lat: ${frictionCircle.peakLatG}G
Quadrants: Entry-L=${frictionCircle.quadrantStats?.trailBrakingLeftGripPct ?? "N/A"}%, Entry-R=${frictionCircle.quadrantStats?.trailBrakingRightGripPct ?? "N/A"}%, Exit-L=${frictionCircle.quadrantStats?.powerDownLeftGripPct ?? "N/A"}%, Exit-R=${frictionCircle.quadrantStats?.powerDownRightGripPct ?? "N/A"}%
Diagnosis: ${frictionCircle.verdict || "Standard envelope"}
`
      : "";

    const damperHistogramsText = damperHistograms?.corners
      ? `
=== MOTEC-GRADE DAMPER HISTOGRAMS ===
FL: ${damperHistograms.corners.FL?.bumpPct != null ? `${damperHistograms.corners.FL.bumpPct.toFixed(1)}% Bump / ${damperHistograms.corners.FL.reboundPct?.toFixed(1)}% Rebound` : "N/A"} (${damperHistograms.corners.FL?.isPackingDown ? "PACKING DOWN" : "Nominal"})
FR: ${damperHistograms.corners.FR?.bumpPct != null ? `${damperHistograms.corners.FR.bumpPct.toFixed(1)}% Bump / ${damperHistograms.corners.FR.reboundPct?.toFixed(1)}% Rebound` : "N/A"} (${damperHistograms.corners.FR?.isPackingDown ? "PACKING DOWN" : "Nominal"})
RL: ${damperHistograms.corners.RL?.bumpPct != null ? `${damperHistograms.corners.RL.bumpPct.toFixed(1)}% Bump / ${damperHistograms.corners.RL.reboundPct?.toFixed(1)}% Rebound` : "N/A"} (${damperHistograms.corners.RL?.isPackingDown ? "PACKING DOWN" : "Nominal"})
RR: ${damperHistograms.corners.RR?.bumpPct != null ? `${damperHistograms.corners.RR.bumpPct.toFixed(1)}% Bump / ${damperHistograms.corners.RR.reboundPct?.toFixed(1)}% Rebound` : "N/A"} (${damperHistograms.corners.RR?.isPackingDown ? "PACKING DOWN" : "Nominal"})
Verdict: ${damperHistograms.overallVerdict || "Standard damping balance"}
`
      : "";

    const aeroMapText = aeroMap
      ? `
=== DYNAMIC AERO & RIDE HEIGHT MAP ===
Min Front Ride Height: ${aeroMap.minFrontRideHeightMm != null ? `${aeroMap.minFrontRideHeightMm.toFixed(1)} mm` : "N/A"} | Max Rear: ${aeroMap.maxRearRideHeightMm != null ? `${aeroMap.maxRearRideHeightMm.toFixed(1)} mm` : "N/A"} | Dynamic Rake: ${aeroMap.staticRakeMm != null ? `${aeroMap.staticRakeMm.toFixed(1)} mm` : "N/A"}
Avg Aero Balance Front: ${aeroMap.averageAeroBalanceFrontPct != null ? `${aeroMap.averageAeroBalanceFrontPct.toFixed(1)}%` : "N/A"} (Static: ${aeroMap.staticAeroBalancePct != null ? `${aeroMap.staticAeroBalancePct.toFixed(1)}%` : "N/A"})
Grounding Events: ${aeroMap.groundingEvents?.length ?? 0} (${(aeroMap.groundingEvents?.length ?? 0) > 0 ? "CRITICAL SPLITTER BOTTOMING" : "Clear clearance"})
Verdict: ${aeroMap.overallVerdict || "Stable platform"}
`
      : "";

    const enduranceText = enduranceStrategy
      ? `
=== ENDURANCE PIT STRATEGY & TYRE DEGRADATION ===
Burn Rate: ${enduranceStrategy.fuelWindow?.burnRatePerLapLiters != null ? `${enduranceStrategy.fuelWindow.burnRatePerLapLiters.toFixed(2)} L/lap` : "N/A"} | Ideal Pit Lap: ${enduranceStrategy.fuelWindow?.idealPitLap ?? "N/A"}
Tyre Deg Rate: ${enduranceStrategy.tyreDegradation?.degradationRatePerLapSeconds != null ? `${enduranceStrategy.tyreDegradation.degradationRatePerLapSeconds.toFixed(3)} s/lap` : "N/A"} | Limiting Corner: ${enduranceStrategy.tyreDegradation?.limitingTyreCorner ?? "N/A"}
Lift-and-Coast: ${enduranceStrategy.liftAndCoast?.isRecommended ? `Recommended (${enduranceStrategy.liftAndCoast.verdict})` : "Not required"}
`
      : "";

    const consistencyText = stintConsistency
      ? `
=== STINT CONSISTENCY & BRAKING DRIFT ===
Consistency: ${stintConsistency.overallConsistencyRatingPct != null ? `${stintConsistency.overallConsistencyRatingPct.toFixed(1)}%` : "N/A"} | Pace StdDev: ±${stintConsistency.lapTimeVarianceStdDev != null ? `${stintConsistency.lapTimeVarianceStdDev.toFixed(3)}s` : "N/A"}
Thermal Equilibrium Plateau: Lap ${stintConsistency.thermalEquilibrium?.plateauLap ?? "4"}
Braking Migration: ${(stintConsistency.brakingMigration || []).slice(0, 4).map((b: any) => `${b.cornerName}: ${b.verdict}`).join(", ") || "Stable"}
`
      : "";

    // Compact telemetry slice (12 key telemetry points)
    const compactTelemetrySlice = (sampledPoints || [])
      .filter((_: any, idx: number) => idx % 3 === 0)
      .slice(0, 14)
      .map(
        (p: any) =>
          `[${p.dist}m: v=${p.speed}, thr=${p.throttle}%, brk=${p.brake}%, str=${p.steer}°, g=${p.latG}/${p.longG}]`
      )
      .join(", ");

    const telemetryReport = `
=== TELEMETRY INGEST SESSION ===
Sim: ${game} | Car: ${car} | Track: ${track} | Weather: ${weather || "Not specified"} (${trackTemp || "N/A"} track, ${airTemp || "N/A"} air) | Fuel: ${fuelLoad || "N/A"}
Driver Style: ${driverStyle || "Not specified"} | Balance Target: ${balancePreference || "Neutral Balance"} | Target: ${setupTarget || "Not specified"}
Driver Complaint: ${driverComplaint || "Analyze overall lap pace, entry stability, and apex rotation"}

=== METRICS (Do NOT invent values marked N/A) ===
Lap Time: ${summaryMetrics?.lapTime || "N/A"} | Top Speed: ${summaryMetrics?.topSpeed != null ? `${summaryMetrics.topSpeed} km/h` : "N/A"}
Trail-Braking Score: ${summaryMetrics?.trailBrakingScore != null ? `${summaryMetrics.trailBrakingScore}/100` : "N/A"} | Throttle Score: ${summaryMetrics?.throttleSmoothness != null ? `${summaryMetrics.throttleSmoothness}/100` : "N/A"} | Scrub Index: ${summaryMetrics?.steeringScrub != null ? `${summaryMetrics.steeringScrub}/100` : "N/A"}
Peak Braking Decel: ${summaryMetrics?.maxDecelG != null ? `${summaryMetrics.maxDecelG} G` : "N/A"} | Peak Lat Accel: ${summaryMetrics?.maxLatG != null ? `${summaryMetrics.maxLatG} G` : "N/A"}
Tyres (FL/FR/RL/RR): ${summaryMetrics?.tyres?.FL?.temp || "N/A"}/${summaryMetrics?.tyres?.FR?.temp || "N/A"}/${summaryMetrics?.tyres?.RL?.temp || "N/A"}/${summaryMetrics?.tyres?.RR?.temp || "N/A"}
${comparisonText}
${frictionCircleText}
${damperHistogramsText}
${aeroMapText}
${enduranceText}
${consistencyText}
Telemetry Traces: ${compactTelemetrySlice}
`.trim();

    const archetype = detectChassisArchetype(car, game);
    const aeroProfile = getCircuitAeroProfile(track);
    const calibratedBaseline = getCalibratedAdaptiveSetup(car, track, driverStyle, balancePreference, game);

    const systemPrompt = `You are a World-Class Chief Performance & Race Telemetry Engineer (F1, Prototype & GT vehicle dynamics expert).
Analyze the telemetry metrics and synthesize an in-depth diagnosis plus a COMPLETE, CALIBRATED CAR SETUP tailored to the driver's natural driving style (${driverStyle || 'Heavy Trail-Braker'}) and balance preference (${balancePreference || 'Neutral Balance'}).

CRITICAL VEHICLE PHYSICS ARCHETYPE CONSTRAINTS FOR "${car}" (${archetype.displayName}):
${archetype.promptGuidance}

CRITICAL CIRCUIT AERODYNAMIC DOWNFORCE & WING CONSTRAINTS FOR "${track}" (${aeroProfile.tierName}):
${aeroProfile.promptGuidance}

CLOSED-LOOP TELEMETRY INTEGRATION DIRECTIVES:
1. DAMPER HISTOGRAMS: If compression bump exceeds 56% or packing down is flagged, recommend softening slow bump by 1-2 clicks or stiffening rebound.
2. DYNAMIC AERO MAP: If min front ride height is below 5.5mm or splitter grounding occurs, prioritize raising front static ride height (+1 to +2mm) or stiffening front packers to prevent splitter stall.
3. ENDURANCE DEGRADATION: If tyre degradation exceeds 0.07s/lap or front scrub is excessive, recommend trimming front camber or softening front anti-roll bar to protect the tread.

Output ONLY valid JSON matching this schema:
{
  "overallScore": number (1-100),
  "verdictTitle": "string",
  "lapTimeObserved": "${summaryMetrics?.lapTime || "N/A"}",
  "estimatedTimeLost": "string (only estimate from benchmark comparison if provided; otherwise 'N/A')",
  "primaryLimiter": "string",
  "executiveSummary": "2-3 authoritative sentences analyzing pace, tyre loading, G-G envelope utilization, and handling flaws.",
  "kpiRatings": [
    { "name": "Trail Braking", "score": number, "status": "Needs Work"|"Fair"|"Good"|"Optimal", "feedback": "string" },
    { "name": "Throttle Traction", "score": number, "status": "string", "feedback": "string" },
    { "name": "Steering Efficiency", "score": number, "status": "string", "feedback": "string" },
    { "name": "Tyre Management", "score": number, "status": "string", "feedback": "string" },
    { "name": "Chassis Balance", "score": number, "status": "string", "feedback": "string" }
  ],
  "cornerBreakdowns": [
    {
      "corner": "Corner name",
      "timeDelta": "+0.XXs",
      "driverInput": "Driver pedal/wheel action",
      "chassisResponse": "Chassis pitch/roll/slip reaction",
      "actionableFix": "Coaching cue"
    }
  ],
  "driverCoaching": [
    { "phase": "Braking & Entry", "icon": "brake", "tip": "string" },
    { "phase": "Apex & Rotation", "icon": "steer", "tip": "string" },
    { "phase": "Exit & Power Delivery", "icon": "throttle", "tip": "string" }
  ],
  "setupAdjustments": [
    { "category": "Anti-Roll Bars", "component": "string", "adjustment": "string", "rationale": "string" },
    { "category": "Dampers", "component": "string", "adjustment": "string", "rationale": "string" },
    { "category": "Brakes", "component": "string", "adjustment": "string", "rationale": "string" }
  ],
  "adaptiveSetup": ${JSON.stringify(calibratedBaseline, null, 2)},
  "pitRadioMessage": "Radio message from Chief Race Engineer to driver."
}`;

    try {
      const analysis = await callGroqWithFallback(
        [
          { role: "system", content: systemPrompt },
          { role: "user", content: telemetryReport },
        ],
        1800,
        0.4
      );
      if (!analysis.adaptiveSetup || !analysis.adaptiveSetup.sections || analysis.adaptiveSetup.sections.length === 0) {
        analysis.adaptiveSetup = getDefaultAdaptiveSetup(car, track, driverStyle, balancePreference, game);
      }
      if (!analysis.pitRadioMessage) {
        analysis.pitRadioMessage = `“Box this lap, telemetry confirmed. We've applied your ${driverStyle} setup calibration. Attack the entries with confidence.”`;
      }
      return NextResponse.json({ ...analysis, isFallback: false });
    } catch (apiErr: any) {
      console.warn("Groq API error encountered, activating deterministic telemetry synthesis:", apiErr?.message);
      
      // Deterministic fallback synthesis — ONLY uses actually provided metrics (no fake defaults)
      const trailScore: number | null =
        typeof summaryMetrics?.trailBrakingScore === "number" ? summaryMetrics.trailBrakingScore : null;
      const throttleScore: number | null =
        typeof summaryMetrics?.throttleSmoothness === "number" ? summaryMetrics.throttleSmoothness : null;
      const scrubScore: number | null =
        typeof summaryMetrics?.steeringScrub === "number" ? summaryMetrics.steeringScrub : null;
      const gripPct: number | null =
        typeof frictionCircle?.gripUtilizationPct === "number" ? frictionCircle.gripUtilizationPct : null;
      const transitionEff: number | null =
        typeof frictionCircle?.trailBrakingTransitionEfficiency === "number"
          ? frictionCircle.trailBrakingTransitionEfficiency
          : null;

      const availableComponents = [
        trailScore != null ? { val: trailScore, w: 0.35 } : null,
        throttleScore != null ? { val: throttleScore, w: 0.25 } : null,
        scrubScore != null ? { val: scrubScore, w: 0.2 } : null,
        gripPct != null ? { val: gripPct, w: 0.2 } : null,
      ].filter((x): x is { val: number; w: number } => x !== null);
      const totalWeight = availableComponents.reduce((acc, c) => acc + c.w, 0);
      const overallScore =
        totalWeight > 0
          ? Math.round(availableComponents.reduce((acc, c) => acc + c.val * (c.w / totalWeight), 0))
          : null;

      const flPress = summaryMetrics?.tyres?.FL?.pressure || null;
      const frPress = summaryMetrics?.tyres?.FR?.pressure || null;
      const hasTyrePressure = Boolean(flPress || frPress);
      const decelText = summaryMetrics?.maxDecelG != null ? `${summaryMetrics.maxDecelG}G` : "N/A";

      const fallbackResult = {
        overallScore,
        verdictTitle:
          trailScore == null
            ? "AI Unavailable — Partial Deterministic Summary"
            : trailScore < 75
              ? "Abrupt Trail-Braking Decay Detected"
              : "Deterministic Telemetry Summary",
        lapTimeObserved: summaryMetrics?.lapTime || "N/A",
        estimatedTimeLost:
          lapComparison?.totalTimeDeltaSeconds != null
            ? `+${lapComparison.totalTimeDeltaSeconds}s vs reference`
            : "N/A",
        primaryLimiter:
          trailScore == null
            ? "Insufficient telemetry metrics (AI offline)"
            : trailScore < 75
              ? "Braking Release Rate"
              : "Traction / Exit Optimization",
        executiveSummary: `Deterministic fallback (AI service unavailable). Peak braking decel: ${decelText}. Grip utilization: ${gripPct != null ? `${gripPct}%` : "N/A"}. Steering scrub score: ${scrubScore != null ? `${scrubScore}/100` : "N/A"}. Missing channels are reported as N/A rather than estimated.`,
        kpiRatings: [
          {
            name: "Trail Braking",
            score: trailScore,
            status:
              trailScore == null
                ? "No Data"
                : trailScore >= 80
                  ? "Optimal"
                  : trailScore >= 70
                    ? "Fair"
                    : "Needs Work",
            feedback:
              trailScore == null
                ? "No trail-braking score provided in telemetry payload."
                : `Measured trail-braking score: ${trailScore}/100${transitionEff != null ? ` (transition efficiency ${transitionEff}/100)` : ""}.`,
          },
          {
            name: "Throttle Traction",
            score: throttleScore,
            status:
              throttleScore == null
                ? "No Data"
                : throttleScore >= 80
                  ? "Good"
                  : "Fair",
            feedback:
              throttleScore == null
                ? "No throttle smoothness score provided in telemetry payload."
                : `Measured throttle progression score: ${throttleScore}/100.`,
          },
          {
            name: "Steering Efficiency",
            score: scrubScore,
            status:
              scrubScore == null
                ? "No Data"
                : scrubScore >= 80
                  ? "Optimal"
                  : "Needs Work",
            feedback:
              scrubScore == null
                ? "No steering scrub score provided in telemetry payload."
                : `Measured steering efficiency score: ${scrubScore}/100.`,
          },
          {
            name: "Tyre Management",
            score: null,
            status: hasTyrePressure ? "Partial Data" : "No Data",
            feedback: hasTyrePressure
              ? `Reported pressures — FL: ${flPress || "N/A"}, FR: ${frPress || "N/A"}. No AI thermal verdict generated while offline.`
              : "No tyre pressure or temperature channels provided.",
          },
          {
            name: "Chassis Balance",
            score: null,
            status: "No Data",
            feedback: "Balance score requires live AI synthesis or measured yaw/slip telemetry.",
          },
        ],
        cornerBreakdowns: (lapComparison?.cornerComparisons || []).slice(0, 4).map((c: any) => ({
          corner: c.corner,
          timeDelta: c.timeDelta > 0 ? `+${c.timeDelta}s` : `${c.timeDelta}s`,
          driverInput: c.speedDelta < -3 ? "Lower apex speed vs reference" : "Closer to reference apex speed",
          chassisResponse: "Measured against loaded benchmark lap (AI commentary offline).",
          actionableFix:
            c.speedDelta != null
              ? `Compare braking release and minimum speed (Δ ${Math.abs(c.speedDelta)} km/h vs reference).`
              : "Compare trace against reference lap.",
        })),
        driverCoaching: [
          {
            phase: "Braking & Entry",
            icon: "brake",
            tip: "Trail the brake pedal smoothly past turn-in to avoid abrupt front pitch unloading.",
          },
          {
            phase: "Apex & Rotation",
            icon: "steer",
            tip: "Unwind steering lock progressively as you approach the exit kerb to reduce front scrub.",
          },
          {
            phase: "Exit & Power Delivery",
            icon: "throttle",
            tip: "Apply throttle smoothly once steering begins unwinding to maximize exit traction.",
          },
        ],
        setupAdjustments: [
          {
            category: "Anti-Roll Bars",
            component: "Front Anti-Roll Bar",
            adjustment: "-1 click (Softer)",
            rationale: "General starting adjustment if mid-corner understeer is observed (confirm on track).",
          },
          {
            category: "Brakes & Electronics",
            component: "Brake Bias",
            adjustment: "-0.5% (Rearward)",
            rationale: "General starting adjustment for extra entry rotation if rear remains stable under braking.",
          },
          {
            category: "Dampers",
            component: "Front Low-Speed Bump",
            adjustment: "-1 click",
            rationale: "General compliance adjustment if front skips over entry kerbs.",
          },
        ],
        adaptiveSetup: getDefaultAdaptiveSetup(car, track, driverStyle, balancePreference, game),
        pitRadioMessage: `“AI debrief service is currently unavailable, so this is a deterministic summary of the metrics you uploaded (${summaryMetrics?.lapTime || "no lap time provided"}). No missing channels were fabricated — verify live telemetry before making big changes.”`,
        isFallback: true,
      };

      return NextResponse.json(fallbackResult);
    }
  } catch (fatalErr: any) {
    console.error("Fatal telemetry route error:", fatalErr);
    return NextResponse.json(
      { error: "Could not process telemetry dataset." },
      { status: 500 }
    );
  }
}
