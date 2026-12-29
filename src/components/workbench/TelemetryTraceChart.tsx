"use client";

import React, { useRef, useEffect, useState } from "react";
import { ParsedTelemetryFile, LapComparisonSummary } from "@/types/telemetry";

interface TelemetryTraceChartProps {
  telemetry: ParsedTelemetryFile;
  comparison?: LapComparisonSummary | null;
}

export const TelemetryTraceChart: React.FC<TelemetryTraceChartProps> = ({
  telemetry,
  comparison,
}) => {
  const [activeChannel, setActiveChannel] = useState<"speed" | "pedals" | "steering" | "delta">("speed");
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const points = telemetry.points;
  const deltaPoints = comparison?.deltaPoints || [];

  // Draw telemetry curves
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !points || points.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    const width = rect.width;
    const height = 280;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    // Grid lines
    const padding = { top: 24, bottom: 32, left: 52, right: 24 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    // Draw horizontal grid
    ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
    ctx.lineWidth = 1;
    const numHGrid = 4;
    for (let i = 0; i <= numHGrid; i++) {
      const y = padding.top + (chartH / numHGrid) * i;
      ctx.beginPath();
      ctx.moveTo(padding.left, y);
      ctx.lineTo(width - padding.right, y);
      ctx.stroke();
    }

    // Determine scale based on active channel
    const maxDist = points[points.length - 1].dist || 1;

    const getX = (dist: number) => padding.left + (dist / maxDist) * chartW;

    if (activeChannel === "speed") {
      const maxSpeed = 320;
      const getY = (spd: number) => padding.top + chartH - (spd / maxSpeed) * chartH;

      // Draw Y axis labels
      ctx.fillStyle = "#64748b";
      ctx.font = "10px monospace";
      ctx.textAlign = "right";
      [0, 80, 160, 240, 320].forEach((spd) => {
        ctx.fillText(`${spd}`, padding.left - 8, getY(spd) + 3);
      });

      // Draw Reference Speed (if available from deltaPoints)
      if (deltaPoints.length > 0) {
        ctx.beginPath();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.4)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 4]);
        deltaPoints.forEach((p, i) => {
          if (p.refSpeed != null) {
            const x = getX(p.dist);
            const y = getY(p.refSpeed);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        });
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Draw Driver Speed
      ctx.beginPath();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      points.forEach((p, i) => {
        const x = getX(p.dist);
        const y = getY(p.speed);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    } else if (activeChannel === "pedals") {
      const getY = (pct: number) => padding.top + chartH - (pct / 100) * chartH;

      ctx.fillStyle = "#64748b";
      ctx.font = "10px monospace";
      ctx.textAlign = "right";
      [0, 25, 50, 75, 100].forEach((pct) => {
        ctx.fillText(`${pct}%`, padding.left - 8, getY(pct) + 3);
      });

      // Throttle (Green)
      ctx.beginPath();
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 2;
      points.forEach((p, i) => {
        const x = getX(p.dist);
        const y = getY(p.throttle);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Brake (Rose)
      ctx.beginPath();
      ctx.strokeStyle = "#f43f5e";
      ctx.lineWidth = 2;
      points.forEach((p, i) => {
        const x = getX(p.dist);
        const y = getY(p.brake);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    } else if (activeChannel === "steering") {
      const maxSteer = 120;
      const getY = (deg: number) => padding.top + chartH / 2 - (deg / maxSteer) * (chartH / 2);

      ctx.fillStyle = "#64748b";
      ctx.font = "10px monospace";
      ctx.textAlign = "right";
      [-100, -50, 0, 50, 100].forEach((deg) => {
        ctx.fillText(`${deg}°`, padding.left - 8, getY(deg) + 3);
      });

      // Centerline
      ctx.strokeStyle = "rgba(255, 255, 255, 0.15)";
      ctx.beginPath();
      ctx.moveTo(padding.left, getY(0));
      ctx.lineTo(width - padding.right, getY(0));
      ctx.stroke();

      // Steering Angle Curve
      ctx.beginPath();
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      points.forEach((p, i) => {
        const x = getX(p.dist);
        const y = getY(p.steer || 0);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
    } else if (activeChannel === "delta") {
      const deltaPoints = comparison?.deltaPoints || [];
      const maxDelta = 1.5;
      const getY = (d: number) => padding.top + chartH / 2 - (d / maxDelta) * (chartH / 2);

      ctx.fillStyle = "#64748b";
      ctx.font = "10px monospace";
      ctx.textAlign = "right";
      [-1.0, -0.5, 0, 0.5, 1.0].forEach((d) => {
        ctx.fillText(`${d > 0 ? `+${d}` : d}s`, padding.left - 8, getY(d) + 3);
      });

      // Centerline
      ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
      ctx.beginPath();
      ctx.moveTo(padding.left, getY(0));
      ctx.lineTo(width - padding.right, getY(0));
      ctx.stroke();

      if (deltaPoints.length > 0) {
        ctx.beginPath();
        ctx.strokeStyle = "#a78bfa";
        ctx.lineWidth = 2;
        deltaPoints.forEach((p, i) => {
          const x = getX(p.dist);
          const y = getY(Math.max(-maxDelta, Math.min(maxDelta, p.timeDelta)));
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }
    }

    // Hover Cursor Indicator
    if (hoverIndex !== null && hoverIndex >= 0 && hoverIndex < points.length) {
      const hp = points[hoverIndex];
      const hx = getX(hp.dist);

      ctx.beginPath();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.4)";
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2]);
      ctx.moveTo(hx, padding.top);
      ctx.lineTo(hx, padding.top + chartH);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }, [points, deltaPoints, activeChannel, hoverIndex, comparison]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !points || points.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left - 52;
    const chartW = rect.width - 52 - 24;
    const pct = Math.max(0, Math.min(1, x / chartW));
    const idx = Math.floor(pct * (points.length - 1));
    setHoverIndex(idx);
  };

  const handleMouseLeave = () => {
    setHoverIndex(null);
  };

  const hoveredPoint = hoverIndex !== null && points[hoverIndex] ? points[hoverIndex] : null;

  return (
    <div className="bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-4 md:p-5 shadow-sm space-y-4">
      {/* Header Bar: Channel Selector & Live Scrubber Readout */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-0.5 bg-white/[0.04] border border-white/[0.08] rounded-lg">
          <button
            type="button"
            onClick={() => setActiveChannel("speed")}
            className={`px-3 py-1 rounded-md text-xs transition-all ${
              activeChannel === "speed"
                ? "bg-white/10 text-white font-medium border border-white/15"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Speed
          </button>
          <button
            type="button"
            onClick={() => setActiveChannel("pedals")}
            className={`px-3 py-1 rounded-md text-xs transition-all ${
              activeChannel === "pedals"
                ? "bg-white/10 text-white font-medium border border-white/15"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Pedals
          </button>
          <button
            type="button"
            onClick={() => setActiveChannel("steering")}
            className={`px-3 py-1 rounded-md text-xs transition-all ${
              activeChannel === "steering"
                ? "bg-white/10 text-white font-medium border border-white/15"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Steering
          </button>
          {comparison && (
            <button
              type="button"
              onClick={() => setActiveChannel("delta")}
              className={`px-3 py-1 rounded-md text-xs transition-all ${
                activeChannel === "delta"
                  ? "bg-white/10 text-white font-medium border border-white/15"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Delta
            </button>
          )}
        </div>

        {/* Live Scrubber Telemetry Values */}
        {hoveredPoint ? (
          <div className="flex items-center gap-4 text-xs font-mono text-slate-300">
            <div>
              <span className="text-slate-500">DIST: </span>
              <span className="text-white font-semibold">{Math.round(hoveredPoint.dist)}m</span>
            </div>
            <div>
              <span className="text-slate-500">SPEED: </span>
              <span className="text-[#38bdf8] font-semibold">{Math.round(hoveredPoint.speed)} km/h</span>
            </div>
            <div>
              <span className="text-slate-500">THR: </span>
              <span className="text-[#10b981] font-semibold">{Math.round(hoveredPoint.throttle)}%</span>
            </div>
            <div>
              <span className="text-slate-500">BRK: </span>
              <span className="text-[#f43f5e] font-semibold">{Math.round(hoveredPoint.brake)}%</span>
            </div>
            <div>
              <span className="text-slate-500">STEER: </span>
              <span className="text-[#f59e0b] font-semibold">{Math.round(hoveredPoint.steer || 0)}°</span>
            </div>
          </div>
        ) : (
          <div className="text-xs font-mono text-slate-500">
            Hover cursor over telemetry trace to inspect channels
          </div>
        )}
      </div>

      {/* Canvas Chart Area */}
      <div
        ref={containerRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="w-full relative h-[280px] bg-black/40 rounded-lg border border-white/[0.04] cursor-crosshair overflow-hidden"
      >
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>
    </div>
  );
};
