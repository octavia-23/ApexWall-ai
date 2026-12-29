"use client";

import React, { useRef, useEffect } from "react";
import { GGFrictionCircleData, TrailBrakingAnalysis } from "@/types/telemetry";

interface DynamicsViewProps {
  frictionCircle?: GGFrictionCircleData | null;
  trailBraking?: TrailBrakingAnalysis | null;
}

export const DynamicsView: React.FC<DynamicsViewProps> = ({
  frictionCircle,
  trailBraking,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render G-G Friction Circle Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !frictionCircle || !frictionCircle.points) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const size = 320;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = `${size}px`;
    canvas.style.height = `${size}px`;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;
    const maxG = 3.5;
    const scale = (size / 2 - 24) / maxG;

    // Draw Concentric G-Rings
    [1.0, 2.0, 3.0].forEach((g) => {
      ctx.beginPath();
      ctx.arc(cx, cy, g * scale, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255, 255, 255, 0.08)";
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = "#64748b";
      ctx.font = "9px monospace";
      ctx.textAlign = "center";
      ctx.fillText(`${g}G`, cx, cy - g * scale + 10);
    });

    // Crosshairs
    ctx.beginPath();
    ctx.moveTo(24, cy);
    ctx.lineTo(size - 24, cy);
    ctx.moveTo(cx, 24);
    ctx.lineTo(cx, size - 24);
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 1;
    ctx.stroke();

    // Axis Labels
    ctx.fillStyle = "#94a3b8";
    ctx.font = "10px monospace";
    ctx.textAlign = "center";
    ctx.fillText("ACCEL", cx, 16);
    ctx.fillText("BRAKE", cx, size - 8);
    ctx.textAlign = "left";
    ctx.fillText("LEFT", 6, cy - 4);
    ctx.textAlign = "right";
    ctx.fillText("RIGHT", size - 6, cy - 4);

    // Plot G-G points
    const points = frictionCircle.points;
    const stride = Math.max(1, Math.floor(points.length / 1500));

    ctx.fillStyle = "rgba(56, 189, 248, 0.4)";
    for (let i = 0; i < points.length; i += stride) {
      const p = points[i];
      const px = cx + (p.latG || 0) * scale;
      const py = cy - (p.longG || 0) * scale;
      ctx.fillRect(px - 1, py - 1, 2, 2);
    }
  }, [frictionCircle]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* 1. G-G Polar Friction Circle */}
      <div className="bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-4 md:p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">Traction Polar Ellipse</div>
            <div className="text-sm font-semibold text-white mt-0.5">G-G Friction Boundary</div>
          </div>
          {frictionCircle && (
            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-400 uppercase">Grip Utilization</div>
              <div className="text-base font-bold font-mono text-sky-400">
                {Math.round(frictionCircle.gripUtilizationPct || 0)}%
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-center items-center py-2">
          <canvas ref={canvasRef} className="block rounded-lg bg-black/40 border border-white/[0.04]" />
        </div>

        {frictionCircle?.quadrantStats && (
          <div className="grid grid-cols-2 gap-2 text-xs font-mono pt-2 border-t border-white/[0.06]">
            <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
              <div className="text-[10px] text-slate-500 uppercase">Left Trail-Brake</div>
              <div className="text-sm font-semibold text-white mt-0.5">
                {Math.round(frictionCircle.quadrantStats.trailBrakingLeftGripPct || 0)}%
              </div>
            </div>
            <div className="p-2.5 rounded-lg bg-white/[0.02] border border-white/[0.05]">
              <div className="text-[10px] text-slate-500 uppercase">Right Trail-Brake</div>
              <div className="text-sm font-semibold text-white mt-0.5">
                {Math.round(frictionCircle.quadrantStats.trailBrakingRightGripPct || 0)}%
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 2. Trail Braking & Brake Bias Calibration */}
      <div className="bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-4 md:p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">Deceleration Dynamics</div>
            <div className="text-sm font-semibold text-white mt-0.5">Trail-Braking & Balance</div>
          </div>
          {trailBraking && (
            <div className="text-right">
              <div className="text-[10px] font-mono text-slate-400 uppercase">Trail Score</div>
              <div className="text-base font-bold font-mono text-emerald-400">
                {trailBraking.overallTrailScore}/100
              </div>
            </div>
          )}
        </div>

        {trailBraking ? (
          <div className="space-y-3">
            {/* Recommendation Box */}
            <div className="p-3.5 rounded-lg bg-white/[0.02] border border-white/[0.08]">
              <div className="flex items-center justify-between text-xs mb-1">
                <span className="font-mono text-slate-400 uppercase text-[10px]">Bias Calibration</span>
                <span className="font-mono font-semibold text-white">
                  {trailBraking.recommendedBrakeBiasDirection === "optimal"
                    ? "Bias Balanced"
                    : `${trailBraking.recommendedBrakeBiasDeltaPct > 0 ? "+" : ""}${trailBraking.recommendedBrakeBiasDeltaPct}% ${trailBraking.recommendedBrakeBiasDirection}`}
                </span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed font-sans">
                {trailBraking.biasRecommendationRationale || trailBraking.techniqueSummary}
              </p>
            </div>

            {/* Braking Zones Table */}
            <div className="border border-white/[0.06] rounded-lg overflow-hidden">
              <div className="p-2 bg-white/[0.02] text-[10px] font-mono text-slate-400 uppercase border-b border-white/[0.06]">
                Braking Zones Breakdown
              </div>
              <div className="divide-y divide-white/[0.04] max-h-[220px] overflow-y-auto font-mono text-xs">
                {trailBraking.brakingZones.map((z) => (
                  <div key={z.id} className="p-2.5 flex items-center justify-between hover:bg-white/[0.02]">
                    <div>
                      <div className="font-semibold text-white">{z.cornerName}</div>
                      <div className="text-[10px] text-slate-500">
                        {Math.round(z.entrySpeedKmh)} → {Math.round(z.minSpeedKmh)} km/h
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-slate-200">{z.peakDecelG.toFixed(2)}G peak</div>
                      <div className="text-[10px] text-slate-400">Score {z.trailBrakingScore}/100</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="p-8 text-center text-slate-400 text-xs font-mono">
            No braking analysis computed for this lap.
          </div>
        )}
      </div>
    </div>
  );
};
