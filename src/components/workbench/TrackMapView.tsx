"use client";

import React, { useRef, useEffect, useState } from "react";
import { TrackMapData, LapComparisonSummary } from "@/types/telemetry";

interface TrackMapViewProps {
  data: TrackMapData;
  lapComparison?: LapComparisonSummary | null;
}

export const TrackMapView: React.FC<TrackMapViewProps> = ({
  data,
  lapComparison,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [selectedCornerId, setSelectedCornerId] = useState<string | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container || !data || !data.points || data.points.length === 0) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const rect = container.getBoundingClientRect();
    const width = rect.width;
    const height = 480;

    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const { minX, maxX, minY, maxY } = data.bounds;
    const padding = 48;
    const spanX = maxX - minX || 1;
    const spanY = maxY - minY || 1;
    const scale = Math.min((width - padding * 2) / spanX, (height - padding * 2) / spanY);

    const getX = (x: number) => padding + (x - minX) * scale;
    const getY = (y: number) => height - (padding + (y - minY) * scale);

    // 1. Draw Circuit Path
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const pts = data.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const p1 = pts[i];
      const p2 = pts[i + 1];

      // Speed color gradient: sky-400 (slow) to white (high speed)
      const spdNorm = Math.min(1, Math.max(0, ((p1.speed || 150) - 60) / 220));
      const r = Math.round(56 + spdNorm * (255 - 56));
      const g = Math.round(189 + spdNorm * (255 - 189));
      const b = Math.round(248 + spdNorm * (255 - 248));

      ctx.beginPath();
      ctx.moveTo(getX(p1.x), getY(p1.y));
      ctx.lineTo(getX(p2.x), getY(p2.y));
      ctx.strokeStyle = `rgb(${r}, ${g}, ${b})`;
      ctx.stroke();
    }

    // 2. Draw Start/Finish Line
    if (pts.length > 0) {
      const p0 = pts[0];
      ctx.fillStyle = "#ffffff";
      ctx.font = "bold 9px monospace";
      ctx.fillText("S/F", getX(p0.x) + 8, getY(p0.y) + 3);
    }

    // 3. Draw Corner Labels
    if (data.corners) {
      data.corners.forEach((c) => {
        const cx = getX(c.x);
        const cy = getY(c.y);

        // Turn box
        ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
        ctx.fillRect(cx - 12, cy - 8, 24, 16);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
        ctx.lineWidth = 1;
        ctx.strokeRect(cx - 12, cy - 8, 24, 16);

        ctx.fillStyle = "#e2e8f0";
        ctx.font = "bold 9px monospace";
        ctx.textAlign = "center";
        ctx.fillText(c.shortName || c.name || "T", cx, cy + 3);
      });
    }
  }, [data]);

  return (
    <div className="bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-4 md:p-5 shadow-sm space-y-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">Circuit Geometry</div>
          <div className="text-sm font-semibold text-white mt-0.5">
            {data.circuitName || "2D Track Telemetry"}
          </div>
        </div>
        <div className="text-xs font-mono text-slate-400">
          Length: <span className="text-white font-semibold">{Math.round(data.totalDistance)}m</span>
          {data.corners && (
            <span className="ml-3">
              Turns: <span className="text-white font-semibold">{data.corners.length}</span>
            </span>
          )}
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={containerRef}
        className="w-full relative h-[480px] bg-black/40 rounded-lg border border-white/[0.04] overflow-hidden"
      >
        <canvas ref={canvasRef} className="w-full h-full block" />
      </div>

      {/* Legend & Turns strip */}
      {data.corners && data.corners.length > 0 && (
        <div className="pt-2 border-t border-white/[0.06] flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs font-mono">
          <span className="text-slate-500 text-[10px] mr-1 uppercase">Turns:</span>
          {data.corners.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedCornerId(c.id)}
              className={`px-2 py-0.5 rounded text-[11px] whitespace-nowrap transition-colors ${
                selectedCornerId === c.id
                  ? "bg-white/10 text-white border border-white/20 font-bold"
                  : "bg-white/[0.02] text-slate-400 border border-white/[0.05] hover:text-white"
              }`}
            >
              {c.shortName || c.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
