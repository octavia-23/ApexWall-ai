"use client";

import React, { useState } from "react";
import { DamperHistogramAnalysis, DynamicAeroMapAnalysis, DamperCorner } from "@/types/telemetry";

interface SuspensionAeroViewProps {
  dampers?: DamperHistogramAnalysis | null;
  aero?: DynamicAeroMapAnalysis | null;
}

export const SuspensionAeroView: React.FC<SuspensionAeroViewProps> = ({
  dampers,
  aero,
}) => {
  const [selectedCorner, setSelectedCorner] = useState<DamperCorner>("FL");

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 1. Damper Velocity Distributions */}
      <div className="bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-4 md:p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">Hydraulic Dissipation</div>
            <div className="text-sm font-semibold text-white mt-0.5">Damper Velocity Distributions</div>
          </div>
          {dampers && (
            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-400 uppercase">Axle Low-Speed Balance</div>
              <div className="text-xs font-bold font-mono text-slate-200">
                F {dampers.frontRearLowSpeedBalance.frontPct}% / R {dampers.frontRearLowSpeedBalance.rearPct}%
              </div>
            </div>
          )}
        </div>

        {dampers ? (
          <div className="space-y-4">
            {/* Corner Selector */}
            <div className="grid grid-cols-4 gap-1.5 p-1 bg-white/[0.02] border border-white/[0.06] rounded-lg text-xs font-mono">
              {(["FL", "FR", "RL", "RR"] as DamperCorner[]).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setSelectedCorner(c)}
                  className={`py-1.5 rounded transition-all text-center ${
                    selectedCorner === c
                      ? "bg-white/10 text-white font-semibold border border-white/10"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Selected Corner Stats */}
            {dampers.corners[selectedCorner] && (
              <div className="space-y-3 font-mono text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                  <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                    <div className="text-[10px] text-slate-500 uppercase">Low Bump</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {dampers.corners[selectedCorner].lowSpeedBumpPct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                    <div className="text-[10px] text-slate-500 uppercase">Low Rebound</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {dampers.corners[selectedCorner].lowSpeedReboundPct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                    <div className="text-[10px] text-slate-500 uppercase">High Bump</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {dampers.corners[selectedCorner].highSpeedBumpPct.toFixed(1)}%
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                    <div className="text-[10px] text-slate-500 uppercase">High Rebound</div>
                    <div className="text-sm font-bold text-white mt-0.5">
                      {dampers.corners[selectedCorner].highSpeedReboundPct.toFixed(1)}%
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] text-xs space-y-1.5 font-sans">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-slate-400">Bump/Rebound Ratio</span>
                    <span className="text-white font-semibold">{dampers.corners[selectedCorner].bumpReboundRatio.toFixed(2)}</span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-slate-400">Peak Bump Velocity</span>
                    <span className="text-white font-semibold">{Math.round(dampers.corners[selectedCorner].minRecordedVelocity)} mm/s</span>
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-slate-400">Peak Rebound Velocity</span>
                    <span className="text-white font-semibold">+{Math.round(dampers.corners[selectedCorner].maxRecordedVelocity)} mm/s</span>
                  </div>
                </div>

                {dampers.engineerRecommendations.length > 0 && (
                  <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] space-y-1">
                    <div className="text-[10px] font-mono text-slate-400 uppercase">Setup Recommendations</div>
                    <div className="text-xs text-slate-300 font-sans leading-relaxed">
                      {dampers.engineerRecommendations[0]}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-xs font-mono">
            No damper telemetry recorded.
          </div>
        )}
      </div>

      {/* 2. Dynamic Aero Map & Ride Heights */}
      <div className="bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-4 md:p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">Aero Platform Balance</div>
            <div className="text-sm font-semibold text-white mt-0.5">Dynamic Ride Height &amp; Rake</div>
          </div>
          {aero && (
            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-400 uppercase">Aero Balance</div>
              <div className="text-base font-bold font-mono text-sky-400">
                {aero.averageAeroBalanceFrontPct.toFixed(1)}% F
              </div>
            </div>
          )}
        </div>

        {aero ? (
          <div className="space-y-3 font-mono text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-center">
              <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Static Rake</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {aero.staticRakeMm.toFixed(1)} mm
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Min Splitter Clear</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {aero.minFrontRideHeightMm.toFixed(1)} mm
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
                <div className="text-[10px] text-slate-500 uppercase">Peak Downforce</div>
                <div className="text-sm font-bold text-white mt-0.5">
                  {Math.round(aero.peakDownforceKg)} kg
                </div>
              </div>
            </div>

            {/* Speed Bins Table */}
            {aero.speedBins && aero.speedBins.length > 0 && (
              <div className="border border-white/[0.06] rounded-lg overflow-hidden">
                <div className="p-2 bg-white/[0.02] text-[10px] font-mono text-slate-400 uppercase border-b border-white/[0.06]">
                  Aero Map by Speed Bin
                </div>
                <div className="divide-y divide-white/[0.04] text-xs font-mono">
                  {aero.speedBins.slice(0, 5).map((b, idx) => (
                    <div key={idx} className="p-2 flex items-center justify-between hover:bg-white/[0.02]">
                      <span className="text-slate-300">{b.speedRange} km/h</span>
                      <span className="text-slate-400">Front {b.avgFrontRideHeightMm.toFixed(1)}mm / Rear {b.avgRearRideHeightMm.toFixed(1)}mm</span>
                      <span className="font-semibold text-white">{Math.round(b.avgDownforceKg)} kg</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Aero Verdict */}
            <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] space-y-1">
              <div className="text-[10px] font-mono text-slate-400 uppercase">Aerodynamic Stability</div>
              <div className="text-xs text-slate-300 font-sans leading-relaxed">
                {aero.overallVerdict}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-xs font-mono">
            No aerodynamic telemetry calculated.
          </div>
        )}
      </div>
    </div>
  );
};
