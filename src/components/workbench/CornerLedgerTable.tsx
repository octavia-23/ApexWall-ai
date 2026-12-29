"use client";

import React, { useState } from "react";
import { CornerLedgerAnalysis, CornerLedgerItem } from "@/types/telemetry";

interface CornerLedgerTableProps {
  ledger?: CornerLedgerAnalysis;
  activeCornerId?: string | null;
  onSelectCorner?: (corner: CornerLedgerItem) => void;
}

export const CornerLedgerTable: React.FC<CornerLedgerTableProps> = ({
  ledger,
  activeCornerId,
  onSelectCorner,
}) => {
  const [filter, setFilter] = useState<"all" | "loss" | "gain">("all");
  const [sortBy, setSortBy] = useState<"corner" | "netDelta" | "apexSpeed" | "braking">("corner");
  const [sortDesc, setSortDesc] = useState<boolean>(false);

  if (!ledger || !ledger.corners || ledger.corners.length === 0) {
    return (
      <div className="bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-8 text-center text-slate-400 text-xs font-mono">
        No corner telemetry data available for the active session.
      </div>
    );
  }

  const filtered = ledger.corners.filter((c) => {
    if (filter === "loss") return c.totalCornerTimeDeltaSeconds > 0.03;
    if (filter === "gain") return c.totalCornerTimeDeltaSeconds < -0.03;
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    let diff = 0;
    if (sortBy === "corner") diff = a.cornerNumber - b.cornerNumber;
    else if (sortBy === "netDelta") diff = a.totalCornerTimeDeltaSeconds - b.totalCornerTimeDeltaSeconds;
    else if (sortBy === "apexSpeed") diff = (a.apexSpeedDeltaKmh || 0) - (b.apexSpeedDeltaKmh || 0);
    else if (sortBy === "braking") diff = (a.brakeDeltaMeters || 0) - (b.brakeDeltaMeters || 0);
    return sortDesc ? -diff : diff;
  });

  const handleSort = (field: "corner" | "netDelta" | "apexSpeed" | "braking") => {
    if (sortBy === field) {
      setSortDesc(!sortDesc);
    } else {
      setSortBy(field);
      setSortDesc(field === "netDelta");
    }
  };

  const getVerdictBadge = (badge: string) => {
    if (badge.includes("Optimal") || badge.includes("Advantage")) {
      return "text-emerald-400 bg-emerald-500/10 border-emerald-500/20";
    }
    if (badge.includes("Early Braking") || badge.includes("Overslowed")) {
      return "text-amber-400 bg-amber-500/10 border-amber-500/20";
    }
    if (badge.includes("Late Braking") || badge.includes("Delayed") || badge.includes("Deficit")) {
      return "text-rose-400 bg-rose-500/10 border-rose-500/20";
    }
    return "text-slate-300 bg-white/[0.05] border-white/10";
  };

  return (
    <div className="w-full bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl overflow-hidden shadow-sm">
      {/* Header & Controls */}
      <div className="p-4 border-b border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="text-xs font-mono text-slate-400 uppercase tracking-wider">Corner Telemetry Ledger</div>
          <div className="text-sm font-semibold text-white mt-0.5">Phase-by-Phase Turn Performance</div>
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-white/[0.04] border border-white/[0.08] rounded-lg">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`px-3 py-1 rounded text-xs transition-all ${
              filter === "all"
                ? "bg-white/10 text-white font-medium border border-white/10"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            All Turns ({ledger.corners.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter("loss")}
            className={`px-3 py-1 rounded text-xs transition-all ${
              filter === "loss"
                ? "bg-rose-500/15 text-rose-300 font-medium border border-rose-500/25"
                : "text-slate-400 hover:text-rose-300"
            }`}
          >
            Deficit
          </button>
          <button
            type="button"
            onClick={() => setFilter("gain")}
            className={`px-3 py-1 rounded text-xs transition-all ${
              filter === "gain"
                ? "bg-emerald-500/15 text-emerald-300 font-medium border border-emerald-500/25"
                : "text-slate-400 hover:text-emerald-300"
            }`}
          >
            Advantage
          </button>
        </div>
      </div>

      {/* Summary Band */}
      <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-b border-white/[0.08] bg-white/[0.01]">
        <div className="p-3">
          <div className="text-[10px] font-mono text-slate-500 uppercase">Net Corner Loss</div>
          <div className={`text-base font-bold font-mono mt-0.5 ${ledger.totalTimeLostInCornersSeconds > 0 ? "text-rose-400" : "text-emerald-400"}`}>
            {ledger.totalTimeLostInCornersSeconds > 0 ? `+${ledger.totalTimeLostInCornersSeconds.toFixed(3)}s` : `${ledger.totalTimeLostInCornersSeconds.toFixed(3)}s`}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] font-mono text-slate-500 uppercase">Biggest Loss</div>
          <div className="text-base font-bold text-rose-400 truncate mt-0.5">
            {ledger.biggestLossCorner || "None"}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] font-mono text-slate-500 uppercase">Strongest Gain</div>
          <div className="text-base font-bold text-emerald-400 truncate mt-0.5">
            {ledger.biggestGainCorner || "None"}
          </div>
        </div>
        <div className="p-3">
          <div className="text-[10px] font-mono text-slate-500 uppercase">Brake Repeatability</div>
          <div className="text-base font-bold font-mono text-slate-200 mt-0.5">
            {ledger.brakingConsistencyScore}/100
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs font-mono">
          <thead className="border-b border-white/[0.08] bg-white/[0.02] text-[11px] text-slate-400">
            <tr>
              <th onClick={() => handleSort("corner")} className="cursor-pointer py-2.5 px-3 hover:text-white">
                Turn {sortBy === "corner" && (sortDesc ? "▼" : "▲")}
              </th>
              <th onClick={() => handleSort("braking")} className="cursor-pointer py-2.5 px-3 hover:text-white">
                Entry Decel & Point {sortBy === "braking" && (sortDesc ? "▼" : "▲")}
              </th>
              <th onClick={() => handleSort("apexSpeed")} className="cursor-pointer py-2.5 px-3 hover:text-white">
                Apex Min Speed {sortBy === "apexSpeed" && (sortDesc ? "▼" : "▲")}
              </th>
              <th className="py-2.5 px-3">Exit Throttle Commit</th>
              <th onClick={() => handleSort("netDelta")} className="cursor-pointer py-2.5 px-3 hover:text-white">
                Net Delta {sortBy === "netDelta" && (sortDesc ? "▼" : "▲")}
              </th>
              <th className="py-2.5 px-3 text-right">Engineering Diagnosis</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.04]">
            {sorted.map((item) => {
              const isSelected = activeCornerId === item.id || activeCornerId === item.name;
              const delta = item.totalCornerTimeDeltaSeconds;
              const isGain = delta < -0.01;
              const isLoss = delta > 0.01;

              return (
                <tr
                  key={item.id}
                  onClick={() => onSelectCorner?.(item)}
                  className={`cursor-pointer transition-colors hover:bg-white/[0.03] ${
                    isSelected ? "bg-white/[0.06] border-l-2 border-sky-400" : ""
                  }`}
                >
                  <td className="py-3 px-3">
                    <div className="font-semibold text-white flex items-center gap-1.5 font-sans">
                      <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] font-mono text-slate-300">
                        T{item.cornerNumber}
                      </span>
                      <span>{item.name}</span>
                    </div>
                    <div className="text-[10px] text-slate-500 font-mono mt-0.5">{Math.round(item.dist)}m</div>
                  </td>

                  <td className="py-3 px-3">
                    <div className="text-slate-200">
                      <span className="font-semibold text-white">{item.entryPeakDecelG.toFixed(2)}G</span> decel
                    </div>
                    <div className="text-[10px] mt-0.5">
                      {item.brakeDeltaMeters !== 0 ? (
                        item.brakeDeltaMeters > 3 ? (
                          <span className="text-amber-400">+{Math.round(item.brakeDeltaMeters)}m early</span>
                        ) : item.brakeDeltaMeters < -3 ? (
                          <span className="text-rose-400">{Math.round(item.brakeDeltaMeters)}m late</span>
                        ) : (
                          <span className="text-slate-400">On target</span>
                        )
                      ) : (
                        <span className="text-slate-500">{Math.round(item.brakeStartDistMeters)}m</span>
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-3">
                    <div className="text-white font-medium">
                      {Math.round(item.driverApexSpeedKmh)} km/h
                      {item.apexSpeedDeltaKmh !== 0 && (
                        <span className={`ml-1 text-[11px] ${item.apexSpeedDeltaKmh >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          ({item.apexSpeedDeltaKmh > 0 ? `+${item.apexSpeedDeltaKmh.toFixed(1)}` : item.apexSpeedDeltaKmh.toFixed(1)})
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">{item.apexLatG.toFixed(2)}G lat</div>
                  </td>

                  <td className="py-3 px-3">
                    <div className="text-slate-200">
                      Exit <span className="font-semibold text-white">{Math.round(item.exitSpeedKmh)} km/h</span>
                    </div>
                    <div className="text-[10px] mt-0.5">
                      {item.throttleCommitDeltaMeters !== 0 ? (
                        item.throttleCommitDeltaMeters < -5 ? (
                          <span className="text-rose-400">{Math.round(item.throttleCommitDeltaMeters)}m delayed</span>
                        ) : item.throttleCommitDeltaMeters > 5 ? (
                          <span className="text-emerald-400">+{Math.round(item.throttleCommitDeltaMeters)}m early</span>
                        ) : (
                          <span className="text-slate-400">On target</span>
                        )
                      ) : (
                        <span className="text-slate-500">{Math.round(item.throttleCommitDistMeters)}m</span>
                      )}
                    </div>
                  </td>

                  <td className="py-3 px-3">
                    <div className={`text-sm font-bold ${isLoss ? "text-rose-400" : isGain ? "text-emerald-400" : "text-slate-300"}`}>
                      {delta > 0 ? `+${delta.toFixed(3)}s` : `${delta.toFixed(3)}s`}
                    </div>
                    <div className="text-[10px] text-slate-500 mt-0.5">
                      E:{item.entryTimeDeltaSeconds >= 0 ? `+${item.entryTimeDeltaSeconds.toFixed(2)}` : item.entryTimeDeltaSeconds.toFixed(2)} / A:{item.apexTimeDeltaSeconds >= 0 ? `+${item.apexTimeDeltaSeconds.toFixed(2)}` : item.apexTimeDeltaSeconds.toFixed(2)} / X:{item.exitTimeDeltaSeconds >= 0 ? `+${item.exitTimeDeltaSeconds.toFixed(2)}` : item.exitTimeDeltaSeconds.toFixed(2)}
                    </div>
                  </td>

                  <td className="py-3 px-3 text-right">
                    <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-sans font-medium border ${getVerdictBadge(item.verdictBadge)}`}>
                      {item.verdictBadge}
                    </span>
                    <div className="text-[10px] text-slate-400 font-sans mt-0.5 truncate max-w-xs ml-auto">
                      {item.coachingCue}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
