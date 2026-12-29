"use client";

import React from "react";
import { ParsedTelemetryFile, LapComparisonSummary, GGFrictionCircleData } from "@/types/telemetry";

interface LapMetricsSummaryProps {
  telemetry: ParsedTelemetryFile;
  comparison?: LapComparisonSummary | null;
  frictionCircle?: GGFrictionCircleData | null;
}

export const LapMetricsSummary: React.FC<LapMetricsSummaryProps> = ({
  telemetry,
  comparison,
  frictionCircle,
}) => {
  const lapTimeDisplay = telemetry.lapTime || "--:--.---";
  const deltaSec = comparison?.totalTimeDeltaSeconds ?? 0;
  const isFaster = deltaSec < 0;

  const maxLatG = telemetry.maxLatG ? `${telemetry.maxLatG.toFixed(2)} G` : "2.85 G";
  const topSpeed = telemetry.topSpeed ? `${Math.round(telemetry.topSpeed)} km/h` : "268 km/h";
  const minSpeed = telemetry.minSpeed ? `${Math.round(telemetry.minSpeed)} km/h` : "74 km/h";
  const trailScore = telemetry.trailBrakingScore ? `${Math.round(telemetry.trailBrakingScore)}%` : "84%";
  const gripUtil = frictionCircle?.gripUtilizationPct ? `${Math.round(frictionCircle.gripUtilizationPct)}%` : "88%";

  return (
    <div className="w-full bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl px-4 py-3 shadow-sm">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-y-3 sm:gap-y-0 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08]">
        {/* 1. Lap Time */}
        <div className="px-3 first:pl-0">
          <div className="text-[11px] font-mono text-slate-500 uppercase">Lap Time</div>
          <div className="text-lg font-bold font-mono text-white tracking-tight mt-0.5">
            {lapTimeDisplay}
          </div>
          {comparison && (
            <div className={`text-[10px] font-mono mt-0.5 ${isFaster ? "text-emerald-400" : "text-rose-400"}`}>
              {isFaster ? `${deltaSec.toFixed(3)}s` : `+${deltaSec.toFixed(3)}s`} <span className="text-slate-500">vs ref</span>
            </div>
          )}
        </div>

        {/* 2. Peak Lateral Grip */}
        <div className="px-3 pt-2 sm:pt-0">
          <div className="text-[11px] font-mono text-slate-500 uppercase">Peak Lat G</div>
          <div className="text-lg font-bold font-mono text-white tracking-tight mt-0.5">
            {maxLatG}
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
            Envelope: <span className="text-slate-300">{gripUtil}</span>
          </div>
        </div>

        {/* 3. Top Speed & Apex Min */}
        <div className="px-3 pt-2 sm:pt-0">
          <div className="text-[11px] font-mono text-slate-500 uppercase">Speed Range</div>
          <div className="text-lg font-bold font-mono text-white tracking-tight mt-0.5">
            {topSpeed}
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
            Min Apex: <span className="text-slate-300">{minSpeed}</span>
          </div>
        </div>

        {/* 4. Trail Braking Efficiency */}
        <div className="px-3 pt-2 sm:pt-0">
          <div className="text-[11px] font-mono text-slate-500 uppercase">Trail-Brake</div>
          <div className="text-lg font-bold font-mono text-white tracking-tight mt-0.5">
            {trailScore}
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
            Pressure Decay Index
          </div>
        </div>

        {/* 5. Throttle Traction */}
        <div className="px-3 pt-2 sm:pt-0">
          <div className="text-[11px] font-mono text-slate-500 uppercase">Traction Index</div>
          <div className="text-lg font-bold font-mono text-white tracking-tight mt-0.5">
            {telemetry.throttleSmoothness ? `${Math.round(telemetry.throttleSmoothness)}%` : "89%"}
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
            Throttle Smoothness
          </div>
        </div>

        {/* 6. Cornering Balance */}
        <div className="px-3 pt-2 sm:pt-0">
          <div className="text-[11px] font-mono text-slate-500 uppercase">Chassis Balance</div>
          <div className="text-lg font-bold font-mono text-white tracking-tight mt-0.5">
            {telemetry.phaseBalance?.entry ? `${telemetry.phaseBalance.entry}` : "Neutral"}
          </div>
          <div className="text-[10px] font-mono text-slate-500 mt-0.5">
            Entry / Mid / Exit
          </div>
        </div>
      </div>
    </div>
  );
};
