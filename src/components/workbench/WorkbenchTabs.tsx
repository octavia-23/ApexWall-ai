"use client";

import React from "react";
import { Activity, Compass, Sliders, MapPin, Timer } from "lucide-react";

export type WorkbenchTabId = "traces" | "dynamics" | "suspension" | "map" | "strategy";

interface WorkbenchTabsProps {
  activeTab: WorkbenchTabId;
  onChangeTab: (tab: WorkbenchTabId) => void;
}

export const WorkbenchTabs: React.FC<WorkbenchTabsProps> = ({
  activeTab,
  onChangeTab,
}) => {
  const tabs: Array<{ id: WorkbenchTabId; label: string; icon: React.ReactNode }> = [
    { id: "traces", label: "Telemetry Traces", icon: <Activity className="w-3.5 h-3.5" /> },
    { id: "dynamics", label: "G-G Friction & Trail Braking", icon: <Compass className="w-3.5 h-3.5" /> },
    { id: "suspension", label: "Dampers & Aero Map", icon: <Sliders className="w-3.5 h-3.5" /> },
    { id: "map", label: "2D Track Map", icon: <MapPin className="w-3.5 h-3.5" /> },
    { id: "strategy", label: "Stint Consistency & Strategy", icon: <Timer className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="flex items-center gap-1 p-1 bg-white/[0.03] border border-white/[0.08] rounded-xl overflow-x-auto no-scrollbar">
      {tabs.map((t) => {
        const isActive = activeTab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeTab(t.id)}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs whitespace-nowrap transition-all ${
              isActive
                ? "bg-white/10 text-white font-medium border border-white/15 shadow-sm"
                : "text-slate-400 hover:text-white hover:bg-white/[0.03]"
            }`}
          >
            <span className="opacity-75">{t.icon}</span>
            <span>{t.label}</span>
          </button>
        );
      })}
    </div>
  );
};
