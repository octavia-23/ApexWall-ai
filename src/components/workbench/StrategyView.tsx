"use client";

import React from "react";
import { EnduranceStrategyAnalysis, StintConsistencyAnalysis } from "@/types/telemetry";

interface StrategyViewProps {
  endurance?: EnduranceStrategyAnalysis | null;
  stint?: StintConsistencyAnalysis | null;
}

export const StrategyView: React.FC<StrategyViewProps> = ({
  endurance,
  stint,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 1. Endurance Pit Strategy */}
      <div className="bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-4 md:p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">Fuel &amp; Pit Windows</div>
            <div className="text-sm font-semibold text-white mt-0.5">Endurance Stint Plan</div>
          </div>
          {endurance && (
            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-400 uppercase">Race Length</div>
              <div className="text-sm font-bold font-mono text-slate-200">
                {endurance.raceDurationMinutes} mins
              </div>
            </div>
          )}
        </div>

        {endurance ? (
          <div className="space-y-3 font-mono text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Burn Rate</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {endurance.fuelWindow.burnRatePerLapLiters.toFixed(2)} L/lap
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Max Stint Laps</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {endurance.fuelWindow.maxStintLaps} Laps
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Ideal Pit Lap</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  Lap {endurance.fuelWindow.idealPitLap}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] space-y-1">
              <div className="text-[10px] text-slate-400 uppercase">Executive Pit Strategy</div>
              <p className="text-xs text-slate-300 font-sans leading-relaxed">
                {endurance.executiveStrategyPlan}
              </p>
            </div>

            {endurance.stintForecast && endurance.stintForecast.length > 0 && (
              <div className="border border-white/[0.06] rounded-lg overflow-hidden">
                <div className="p-2 bg-white/[0.02] text-[10px] text-slate-400 uppercase border-b border-white/[0.06]">
                  Stint Forecast (Next 8 Laps)
                </div>
                <div className="divide-y divide-white/[0.04] text-xs">
                  {endurance.stintForecast.slice(0, 8).map((lap) => (
                    <div key={lap.lap} className="p-2 flex items-center justify-between hover:bg-white/[0.02]">
                      <span className="text-slate-300">Lap {lap.lap}</span>
                      <span className="text-slate-400">{lap.lapTime}</span>
                      <span className="text-slate-400">{lap.fuelRemainingLiters.toFixed(1)} L rem</span>
                      <span className={`text-[10px] px-1.5 py-0.5 rounded ${lap.isPitWindow ? "bg-amber-500/10 text-amber-300 border border-amber-500/20" : "text-slate-500"}`}>
                        {lap.isPitWindow ? "PIT WINDOW" : "TRACK"}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-xs font-mono">
            No endurance strategy data generated.
          </div>
        )}
      </div>

      {/* 2. Stint Consistency & Pace Decay */}
      <div className="bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-4 md:p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">Multi-Lap Telemetry</div>
            <div className="text-sm font-semibold text-white mt-0.5">Pace Decay &amp; Repeatability</div>
          </div>
          {stint && (
            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-400 uppercase">Consistency Index</div>
              <div className="text-base font-bold font-mono text-emerald-400">
                {stint.overallConsistencyRatingPct}%
              </div>
            </div>
          )}
        </div>

        {stint ? (
          <div className="space-y-3 font-mono text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Laps Analyzed</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {stint.stintLapsAnalyzed}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Best Lap</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {stint.bestLapTime}
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Std Deviation</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  ±{stint.lapTimeVarianceStdDev.toFixed(3)}s
                </div>
              </div>
            </div>

            <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] space-y-1">
              <div className="text-[10px] text-slate-400 uppercase">Consistency Diagnosis</div>
              <p className="text-xs text-slate-300 font-sans leading-relaxed">
                {stint.driverConsistencyVerdict}
              </p>
            </div>

            {stint.lapPaces && stint.lapPaces.length > 0 && (
              <div className="border border-white/[0.06] rounded-lg overflow-hidden">
                <div className="p-2 bg-white/[0.02] text-[10px] text-slate-400 uppercase border-b border-white/[0.06]">
                  Lap-by-Lap Stint Log
                </div>
                <div className="divide-y divide-white/[0.04] text-xs max-h-[220px] overflow-y-auto">
                  {stint.lapPaces.map((l) => (
                    <div key={l.lap} className="p-2 flex items-center justify-between hover:bg-white/[0.02]">
                      <span className="text-slate-300">Lap {l.lap}</span>
                      <span className="font-semibold text-white">{l.lapTime}</span>
                      <span className={`text-[11px] ${l.deltaFromBestSeconds === 0 ? "text-emerald-400" : "text-slate-400"}`}>
                        {l.deltaFromBestSeconds === 0 ? "Best" : `+${l.deltaFromBestSeconds.toFixed(3)}s`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-xs font-mono">
            No multi-lap stint telemetry recorded.
          </div>
        )}
      </div>
    </div>
  );
};
