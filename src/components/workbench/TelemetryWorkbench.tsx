"use client";

import React, { useState, useEffect, useMemo } from "react";
import { TELEMETRY_PRESETS, TelemetryPreset } from "./presets-data";
import { SessionHeader } from "./SessionHeader";
import { LapMetricsSummary } from "./LapMetricsSummary";
import { TelemetryTraceChart } from "./TelemetryTraceChart";
import { WorkbenchTabs, WorkbenchTabId } from "./WorkbenchTabs";
import { CornerLedgerTable } from "./CornerLedgerTable";
import { DynamicsView } from "./DynamicsView";
import { SuspensionAeroView } from "./SuspensionAeroView";
import { TrackMapView } from "./TrackMapView";
import { StrategyView } from "./StrategyView";
import { parseTelemetryCSV } from "@/lib/telemetry-parser";
import { computeLapComparison } from "@/lib/telemetry-comparison";
import { computeGGFrictionCircle } from "@/lib/telemetry-friction-circle";
import { generateTrackMapData } from "@/lib/track-map-generator";
import {
  ParsedTelemetryFile,
  TelemetryAnalysisResult,
  LapComparisonSummary,
  GGFrictionCircleData,
  TrackMapData,
} from "@/types/telemetry";

export interface TelemetryWorkbenchProps {
  onLoadingChange?: (loading: boolean) => void;
  onApplyToSetup: (setupContext: {
    game: string;
    car: string;
    track: string;
    trackTemp: string;
    airTemp: string;
    tyreCompound: string;
    fuelLoad: string;
    handlingIssue: string;
    telemetryContext?: any;
    baselineSetup?: any;
  }) => void;
  onTelemetryAnalyzed?: (result: TelemetryAnalysisResult, file: ParsedTelemetryFile | null) => void;
  onDiscussWithEngineer?: () => void;
  onSessionChange?: (session: { car: string; track: string; game?: string }) => void;
}

export const TelemetryWorkbench: React.FC<TelemetryWorkbenchProps> = ({
  onLoadingChange,
  onApplyToSetup,
  onTelemetryAnalyzed,
  onDiscussWithEngineer,
  onSessionChange,
}) => {
  const [activePreset, setActivePreset] = useState<string>("spa");
  const [activeTab, setActiveTab] = useState<WorkbenchTabId>("traces");

  // Session State
  const [game, setGame] = useState<string>("Assetto Corsa");
  const [car, setCar] = useState<string>("Corvette C7.R");
  const [track, setTrack] = useState<string>("Spa-Francorchamps GP");
  const [weather, setWeather] = useState<string>("Dry");
  const [trackTemp, setTrackTemp] = useState<string>("34°C");
  const [airTemp, setAirTemp] = useState<string>("26°C");
  const [tyres, setTyres] = useState<string>("GT Slick (Medium)");
  const [fuel, setFuel] = useState<string>("23 L");
  const [complaint, setComplaint] = useState<string>(
    "Compare real laps (2:38.885 vs 2:35.728) — front-end rotation and braking consistency into Les Combes and Bus Stop chicane"
  );

  // Telemetry Data
  const [telemetry, setTelemetry] = useState<ParsedTelemetryFile | null>(null);
  const [comparison, setComparison] = useState<LapComparisonSummary | null>(null);
  const [frictionCircle, setFrictionCircle] = useState<GGFrictionCircleData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // 2D Track Map Data
  const trackMapData: TrackMapData | null = useMemo(() => {
    if (!telemetry) return null;
    try {
      return generateTrackMapData(telemetry, track, comparison);
    } catch {
      return null;
    }
  }, [telemetry, track, comparison]);

  // Load Preset
  const handleLoadPreset = async (presetId: string) => {
    const cfg = TELEMETRY_PRESETS.find((p) => p.id === presetId);
    if (!cfg) return;

    setActivePreset(presetId);
    setGame(cfg.game);
    setCar(cfg.car);
    setTrack(cfg.track);
    setWeather(cfg.weather);
    setTrackTemp(cfg.trackTemp);
    setAirTemp(cfg.airTemp);
    setTyres(cfg.tyres);
    setFuel(cfg.fuel);
    setComplaint(cfg.complaint);

    onSessionChange?.({ car: cfg.car, track: cfg.track, game: cfg.game });

    setIsLoading(true);
    onLoadingChange?.(true);

    try {
      const [resDriver, resRef] = await Promise.all([
        fetch(cfg.file),
        cfg.refFile ? fetch(cfg.refFile) : Promise.resolve(null),
      ]);

      if (resDriver.ok) {
        const textDriver = await resDriver.text();
        const parsedDriver = parseTelemetryCSV(textDriver, `${presetId}-driver.csv`);
        setTelemetry(parsedDriver);

        let parsedRefData: ParsedTelemetryFile | null = null;
        if (resRef && resRef.ok) {
          const textRef = await resRef.text();
          parsedRefData = parseTelemetryCSV(textRef, `${presetId}-ref.csv`);
        }

        const comp = computeLapComparison(parsedDriver, parsedRefData, cfg.track);
        setComparison(comp);

        try {
          const gg = computeGGFrictionCircle(parsedDriver, parsedRefData);
          setFrictionCircle(gg);
        } catch {
          // G-G fallback
        }
      }
    } catch (err) {
      console.error("Failed to load preset:", err);
    } finally {
      setIsLoading(false);
      onLoadingChange?.(false);
    }
  };

  // Upload Custom File
  const handleUploadFile = async (file: File) => {
    setIsLoading(true);
    onLoadingChange?.(true);
    try {
      const text = await file.text();
      const parsed = parseTelemetryCSV(text, file.name);
      setTelemetry(parsed);

      const comp = computeLapComparison(parsed, null, track);
      setComparison(comp);

      try {
        const gg = computeGGFrictionCircle(parsed, null);
        setFrictionCircle(gg);
      } catch {
        // G-G fallback
      }
    } catch (err) {
      console.error("Error reading uploaded file:", err);
    } finally {
      setIsLoading(false);
      onLoadingChange?.(false);
    }
  };

  // Initial load
  useEffect(() => {
    handleLoadPreset("spa");
  }, []);

  const handleApply = () => {
    onApplyToSetup({
      game,
      car,
      track,
      trackTemp,
      airTemp,
      tyreCompound: tyres,
      fuelLoad: fuel,
      handlingIssue: complaint,
      telemetryContext: telemetry
        ? {
            hasTelemetry: true,
            trailBrakingScore: telemetry.trailBrakingScore,
            throttleSmoothness: telemetry.throttleSmoothness,
            steeringScrub: telemetry.steeringScrub,
            maxLatG: telemetry.maxLatG,
            maxDecelG: telemetry.maxDecelG,
            topSpeed: telemetry.topSpeed,
            minSpeed: telemetry.minSpeed,
            lapTime: telemetry.lapTime,
            tyres: telemetry.tyreStats,
            phaseBalance: telemetry.phaseBalance,
            tyreOptimization: telemetry.tyreOptimization,
            driverVsCar: telemetry.driverVsCar,
          }
        : undefined,
    });
  };

  return (
    <div className="w-full space-y-4">
      {/* 1. Clean Session Specification Header */}
      <SessionHeader
        activePreset={activePreset}
        onSelectPreset={handleLoadPreset}
        onUploadFile={handleUploadFile}
        car={car}
        track={track}
        game={game}
        trackTemp={trackTemp}
        airTemp={airTemp}
        weather={weather}
        onApplyToSetup={handleApply}
        hasTelemetry={!!telemetry}
      />

      {/* 2. Key Performance Indicators Ribbon */}
      {telemetry && (
        <LapMetricsSummary
          telemetry={telemetry}
          comparison={comparison}
          frictionCircle={frictionCircle}
        />
      )}

      {/* 3. Modular Tab Controller */}
      <WorkbenchTabs
        activeTab={activeTab}
        onChangeTab={setActiveTab}
      />

      {/* 4. Active Workbench View */}
      {telemetry ? (
        <div className="w-full space-y-4">
          {activeTab === "traces" && (
            <div className="space-y-4">
              <TelemetryTraceChart
                telemetry={telemetry}
                comparison={comparison}
              />
              {telemetry.cornerLedger && (
                <CornerLedgerTable ledger={telemetry.cornerLedger} />
              )}
            </div>
          )}

          {activeTab === "dynamics" && (
            <DynamicsView
              frictionCircle={frictionCircle}
              trailBraking={telemetry.trailBrakingAnalysis}
            />
          )}

          {activeTab === "suspension" && (
            <SuspensionAeroView
              dampers={telemetry.damperHistograms}
              aero={telemetry.aeroMap}
            />
          )}

          {activeTab === "map" && trackMapData && (
            <TrackMapView
              data={trackMapData}
              lapComparison={comparison}
            />
          )}

          {activeTab === "strategy" && (
            <StrategyView
              endurance={telemetry.enduranceStrategy}
              stint={telemetry.stintConsistency}
            />
          )}
        </div>
      ) : (
        <div className="bg-[var(--bg-surface)] border border-white/[0.08] rounded-xl p-12 text-center">
          <div className="text-slate-400 text-sm font-mono">
            {isLoading ? "Ingesting telemetry channels..." : "No telemetry session loaded."}
          </div>
        </div>
      )}
    </div>
  );
};
