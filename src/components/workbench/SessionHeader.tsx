"use client";

import React, { useRef } from "react";
import { TELEMETRY_PRESETS } from "./presets-data";
import { Upload, Sliders, ArrowRight } from "lucide-react";

interface SessionHeaderProps {
  activePreset: string;
  onSelectPreset: (presetId: string) => void;
  onUploadFile: (file: File) => void;
  car: string;
  track: string;
  game: string;
  trackTemp: string;
  airTemp: string;
  weather: string;
  onApplyToSetup: () => void;
  hasTelemetry: boolean;
}

export const SessionHeader: React.FC<SessionHeaderProps> = ({
  activePreset,
  onSelectPreset,
  onUploadFile,
  car,
  track,
  game,
  trackTemp,
  airTemp,
  weather,
  onApplyToSetup,
  hasTelemetry,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
  };

  return (
    <div className="w-full bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-4 md:p-5 shadow-sm space-y-4">
      {/* Top Row: Session Identity & Core Actions */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1 text-[11px] text-slate-400 font-mono">
            <span>{game || "Simulation Engine"}</span>
            <span className="text-slate-600">/</span>
            <span>{weather}</span>
            <span className="text-slate-600">/</span>
            <span>Track {trackTemp}</span>
            <span className="text-slate-600">/</span>
            <span>Air {airTemp}</span>
          </div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-white flex items-center gap-2">
            <span>{car || "Select Vehicle"}</span>
            <span className="text-slate-600 font-light">/</span>
            <span className="text-slate-300 font-normal">{track || "Circuit"}</span>
          </h1>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2 flex-wrap">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.ld"
            className="hidden"
            onChange={handleFileChange}
          />

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/[0.04] border border-white/[0.1] text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.08] transition-all"
          >
            <Upload className="w-3.5 h-3.5 text-slate-400" />
            <span>Import CSV</span>
          </button>

          {hasTelemetry && (
            <button
              type="button"
              onClick={onApplyToSetup}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold shadow-sm transition-all"
            >
              <Sliders className="w-3.5 h-3.5" />
              <span>Apply to Setup</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Preset Sessions Bar */}
      <div className="pt-3 border-t border-white/[0.06] flex items-center gap-2 overflow-x-auto no-scrollbar">
        <span className="text-[11px] font-mono text-slate-500 whitespace-nowrap mr-1">
          Reference Sessions:
        </span>
        {TELEMETRY_PRESETS.map((p) => {
          const isSelected = activePreset === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onSelectPreset(p.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs whitespace-nowrap transition-all ${
                isSelected
                  ? "bg-white/10 text-white border border-white/20 font-medium"
                  : "bg-white/[0.02] text-slate-400 border border-white/[0.05] hover:text-slate-200 hover:bg-white/[0.05]"
              }`}
            >
              <span className="text-[10px] text-slate-500 font-mono">{p.badge}</span>
              <span>{p.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
