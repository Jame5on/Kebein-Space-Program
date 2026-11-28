import React, { useState } from 'react';
import { soundEngine } from '../game/audio';
import { cancelGuidedNav, EARTH_ATM_HEIGHT } from '../game/physics';
import { computeTransferWindow } from '../game/solarSystem';
import {
  CampaignState,
  ComputerProgram,
  ComputerScriptRule,
  FlightState,
  SasMode,
} from '../game/types';

interface FlightComputerPanelProps {
  flight: FlightState;
  campaign: CampaignState;
  onSetProgram: (prog: ComputerProgram) => void;
  onSelectTargetBody: (bodyId: string) => void;
  onMutate: () => void;
}

const TARGET_AP_PRESETS = [
  { label: '150 km', val: 150_000 },
  { label: '250 km', val: 250_000 },
  { label: '500 km', val: 500_000 },
];

const SAS_OPTIONS: Array<{ mode: SasMode; label: string; tip: string }> = [
  { mode: 'STAB', label: 'STAB', tip: 'Hold current angle' },
  { mode: 'PRO', label: 'PRO', tip: 'Point forward (speed up)' },
  { mode: 'RET', label: 'RET', tip: 'Point backward (slow down)' },
  { mode: 'UP', label: 'UP', tip: 'Point straight up' },
  { mode: 'HORIZ', label: 'EAST', tip: 'Point flat east' },
  { mode: 'OFF', label: 'OFF', tip: 'Manual steering only' },
];

export const FlightComputerPanel: React.FC<FlightComputerPanelProps> = ({
  flight,
  campaign,
  onSetProgram,
  onSelectTargetBody,
  onMutate,
}) => {
  const [proOpen, setProOpen] = useState(false);

  // Script builder inputs (only rendered inside Pro Drawer)
  const [scriptVar, setScriptVar] = useState<ComputerScriptRule['variable']>('altitude');
  const [scriptOp, setScriptOp] = useState<ComputerScriptRule['operator']>('>');
  const [scriptThresh, setScriptThresh] = useState<number>(15000);
  const [scriptAct, setScriptAct] = useState<ComputerScriptRule['action']>('pitch');
  const [scriptVal, setScriptVal] = useState<number>(45);

  const epochNow = flight.missionStartEpochSec + flight.time;
  const targetWindow = computeTransferWindow(flight.targetBodyId, epochNow);
  const rcsPct = Math.round((flight.rcsFuel / Math.max(1, flight.maxRcsFuel)) * 100);

  // Friendly 4-step orbit progress tracker
  const stepIndex = flight.orbitAchieved
    ? 3
    : flight.orbit.ap >= 100_000 && flight.altitude > 40_000
    ? 2
    : flight.launched
    ? 1
    : 0;

  const addManeuverNode = (dv: number) => {
    soundEngine.playClick();
    flight.maneuverNodes.push({
      id: `mn_${Date.now()}`,
      trueAnomaly: Math.PI,
      progradeDv: dv,
      radialDv: 0,
      burnTimeSec: Math.max(5, Math.round(Math.abs(dv) / 18)),
    });
    onMutate();
  };

  const addScriptRule = () => {
    const maxLines = campaign.settings.hardLimitedMemory
      ? Math.max(4, flight.guidanceTier * 4)
      : 16;
    if (flight.scriptRules.length >= maxLines) return;
    soundEngine.playClick();
    flight.scriptRules.push({
      id: `scr_${Date.now()}`,
      enabled: true,
      variable: scriptVar,
      operator: scriptOp,
      threshold: scriptThresh,
      action: scriptAct,
      value: scriptVal,
    });
    onMutate();
  };

  return (
    <div className="snes-crt p-2 flex flex-col gap-2 text-[#1a1713]">
      {/* Header + Plain-English Status */}
      <div className="border-b border-[#1f1c17] pb-1.5">
        <div className="flex items-center justify-between text-[9px] font-bold">
          <span className="text-[#1a1713]">FLIGHT COMPUTER</span>
          <span className="text-[#383229] font-telemetry">
            {flight.program === 'IDLE' ? 'MANUAL' : flight.program.replace('_', ' ')}
          </span>
        </div>

        <div
          className={`mt-1 px-1.5 py-1 text-[9px] font-bold border ${
            flight.guidanceFailed || flight.guidanceTier === 0
              ? 'bg-[#dfc5be] border-[#8c1e1a] text-[#8c1e1a]'
              : 'bg-[#dcd4c2] border-[#1f1c17] text-[#1a1713]'
          }`}
        >
          {flight.guidanceFailed
            ? '⚠ GUIDANCE FAULT — FLY MANUALLY'
            : flight.guidanceTier === 0
            ? '⚠ NO FLIGHT COMPUTER — MANUAL / BALLISTIC ONLY'
            : flight.programPhase}
        </div>

        {/* 4-Step Mission Progress Strip */}
        <div className="grid grid-cols-4 gap-1 mt-1.5 text-[7px] font-bold text-center">
          {['1.PAD', '2.CLIMB', '3.COAST', '4.ORBIT'].map((lbl, idx) => (
            <div
              key={lbl}
              className={`py-0.5 border border-[#1f1c17] ${
                idx < stepIndex
                  ? 'bg-[#cbd5c2] text-[#1b5628]'
                  : idx === stepIndex
                  ? 'bg-[#231f1a] text-[#ebe4d3]'
                  : 'bg-[#dcd4c2] text-[#574f42]'
              }`}
            >
              {lbl}
            </div>
          ))}
        </div>
      </div>

      {/* 1-CLICK AUTOPILOT PROGRAMS */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[8px] text-[#1a1713] font-bold">
          <span>AUTOPILOT</span>
          <div className="flex items-center gap-1">
            <span className="text-[#4a4338]">TARGET AP:</span>
            {TARGET_AP_PRESETS.map((p) => (
              <button
                key={p.val}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  flight.targetAp = p.val;
                  onMutate();
                }}
                className={`snes-btn px-1 py-0.5 text-[7px] cursor-pointer ${
                  Math.abs(flight.targetAp - p.val) < 25_000
                    ? 'snes-btn-active font-bold'
                    : ''
                }`}
              >
                {p.label.replace(' km', 'k')}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          disabled={flight.guidanceFailed || flight.guidanceTier === 0}
          onClick={() => onSetProgram(flight.program === 'AUTO_ASCENT' ? 'IDLE' : 'AUTO_ASCENT')}
          className={`snes-btn w-full py-2 text-[10px] font-bold ${
            flight.guidanceFailed || flight.guidanceTier === 0
              ? 'cursor-not-allowed'
              : flight.program === 'AUTO_ASCENT'
              ? 'snes-btn-active cursor-pointer'
              : 'snes-btn-gold cursor-pointer'
          }`}
        >
          {flight.guidanceTier === 0
            ? 'NO COMPUTER INSTALLED'
            : flight.program === 'AUTO_ASCENT'
            ? '■ STOP AUTO-ORBIT'
            : '▶ AUTO-ORBIT LAUNCH'}
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={flight.guidanceFailed || flight.guidanceTier === 0}
            onClick={() => onSetProgram(flight.program === 'CIRCULARIZE' ? 'IDLE' : 'CIRCULARIZE')}
            className={`snes-btn py-1.5 text-[9px] font-bold ${
              flight.guidanceFailed || flight.guidanceTier === 0
                ? 'cursor-not-allowed'
                : flight.program === 'CIRCULARIZE'
                ? 'snes-btn-active cursor-pointer'
                : 'cursor-pointer'
            }`}
          >
            CIRCULARIZE
          </button>
          <button
            type="button"
            disabled={flight.guidanceFailed || flight.guidanceTier === 0}
            onClick={() => onSetProgram(flight.program === 'DEORBIT' ? 'IDLE' : 'DEORBIT')}
            className={`snes-btn py-1.5 text-[9px] font-bold ${
              flight.guidanceFailed || flight.guidanceTier === 0
                ? 'cursor-not-allowed'
                : flight.program === 'DEORBIT'
                ? 'snes-btn-active cursor-pointer'
                : 'cursor-pointer'
            }`}
          >
            DEORBIT HOME
          </button>
        </div>

        {/* Guided Map-Click Co-Pilot Status Row */}
        {flight.program === 'NAV_GUIDE' && flight.navGuide ? (
          <div className="bg-[#dcd4c2] border border-[#1f1c17] p-1.5 space-y-1 font-telemetry text-[8px]">
            <div className="flex items-center justify-between gap-1 font-bold">
              <span className="truncate text-[#1a1713]">NAV → {flight.navGuide.label}</span>
              <span className={flight.navGuide.requiresPilotTask ? 'text-[#8c1e1a]' : 'text-[#1b5628]'}>
                {flight.navGuide.requiresPilotTask ? '1x TASK' : 'COAST'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                cancelGuidedNav(flight);
                onMutate();
              }}
              className="snes-btn snes-btn-danger w-full py-1 text-[8px] font-bold cursor-pointer whitespace-nowrap"
            >
              CANCEL GUIDED NAV
            </button>
          </div>
        ) : (
          (flight.altitude >= EARTH_ATM_HEIGHT || flight.orbitAchieved) &&
          flight.guidanceTier > 0 &&
          !flight.guidanceFailed && (
            <div className="bg-[#dcd4c2] border border-[#1f1c17]/60 px-1.5 py-1 font-telemetry text-[8px] text-[#26221c] font-bold">
              OPEN MAP (M) &amp; CLICK ANY BODY OR ORBIT POINT FOR GUIDED AUTOPILOT
            </div>
          )
        )}
      </div>

      {/* ATTITUDE HOLD (SAS) + RCS JETS */}
      <div className="border-t border-[#1f1c17] pt-1.5 space-y-1.5">
        <div className="flex items-center justify-between text-[8px] font-bold">
          <span className="text-[#1a1713]">STEERING HOLD (SAS)</span>
          <span className="text-[#383229]">{flight.guidanceTier === 0 ? 'NO COMP' : flight.sasMode}</span>
        </div>

        <div className="grid grid-cols-3 gap-1">
          {SAS_OPTIONS.map((opt) => {
            const disabled =
              (flight.guidanceFailed || flight.guidanceTier === 0) && opt.mode !== 'OFF';
            return (
              <button
                key={opt.mode}
                type="button"
                disabled={disabled}
                title={disabled ? 'Install a Flight Computer in your capsule bay' : opt.tip}
                onClick={() => {
                  soundEngine.playClick();
                  flight.sasMode = opt.mode;
                  onMutate();
                }}
                className={`snes-btn py-1 text-[9px] font-bold ${
                  disabled
                    ? 'cursor-not-allowed'
                    : flight.sasMode === opt.mode
                    ? 'snes-btn-active cursor-pointer'
                    : 'cursor-pointer'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        {/* RCS Thruster Toggle + Auto-Stage / Auto-Chute */}
        <div className="flex items-center gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              flight.rcsEnabled = !flight.rcsEnabled;
              onMutate();
            }}
            className={`snes-btn flex-1 py-1 px-1.5 text-[9px] font-bold cursor-pointer flex items-center justify-between ${
              flight.rcsEnabled ? 'snes-btn-active' : ''
            }`}
          >
            <span>RCS JETS (R)</span>
            <span className="font-telemetry">{rcsPct}%</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[8px] font-bold">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              flight.autoStage = !flight.autoStage;
              onMutate();
            }}
            className={`snes-btn py-1 cursor-pointer ${
              flight.autoStage ? 'snes-btn-active' : ''
            }`}
          >
            AUTO-STAGE: {flight.autoStage ? 'ON' : 'OFF'}
          </button>
          {(() => {
            const hasChute = flight.parts.some(
              (p) =>
                p.partId.startsWith('CH') ||
                (p.internals ?? []).some((ip) => ip.partId.startsWith('CH')) ||
                p.radials.some((r) => !r.jettisoned && r.partId.startsWith('CH'))
            );
            const chuteOpen = flight.chuteState === 'semi' || flight.chuteState === 'full';
            const chuteTorn = flight.chuteState === 'torn';
            return (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  flight.autoChute = !flight.autoChute;
                  onMutate();
                }}
                title={
                  hasChute
                    ? 'Automatically deploys drogue (<12 km) & main canopy (<3.5 km) during descent'
                    : 'No parachute installed on this rocket'
                }
                className={`snes-btn py-1 cursor-pointer ${
                  chuteOpen
                    ? 'snes-btn-green'
                    : chuteTorn
                    ? 'snes-btn-danger'
                    : !hasChute
                    ? 'opacity-70'
                    : flight.autoChute
                    ? 'snes-btn-active'
                    : ''
                }`}
              >
                {chuteOpen
                  ? flight.chuteState === 'full'
                    ? 'CHUTE: MAIN OPEN'
                    : 'CHUTE: DROGUE'
                  : chuteTorn
                  ? 'CHUTE: TORN'
                  : !hasChute
                  ? 'AUTO-CHUTE: NONE'
                  : `AUTO-CHUTE: ${flight.autoChute ? 'ON' : 'OFF'}`}
              </button>
            );
          })()}
        </div>
      </div>

      {/* COLLAPSIBLE PRO DRAWER: PLANETARY TRANSFERS & CUSTOM SCRIPTS */}
      <div className="border-t border-[#1f1c17] pt-1">
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            setProOpen((o) => !o);
          }}
          className="snes-btn w-full py-1 px-1.5 text-[8px] font-bold flex items-center justify-between cursor-pointer"
        >
          <span>TRANSFERS &amp; CUSTOM SCRIPTS</span>
          <span>{proOpen ? '▲' : '▼'}</span>
        </button>

        {proOpen && (
          <div className="mt-1.5 space-y-2 text-[8px]">
            {/* Transfer Window Planner */}
            <div className="bg-[#dcd4c2] border border-[#1f1c17] p-1.5 space-y-1">
              <div className="text-[#1a1713] font-bold">TARGET BODY TRANSFER</div>
              <div className="grid grid-cols-4 gap-1">
                {(['moon', 'venus', 'mars', 'jupiter'] as const).map((bid) => (
                  <button
                    key={bid}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      flight.targetBodyId = bid;
                      onSelectTargetBody(bid);
                      onMutate();
                    }}
                    className={`snes-btn py-0.5 font-bold cursor-pointer ${
                      flight.targetBodyId === bid ? 'snes-btn-active' : ''
                    }`}
                  >
                    {bid.slice(0, 3).toUpperCase()}
                  </button>
                ))}
              </div>
              {targetWindow && (
                <div className="font-telemetry flex justify-between font-bold">
                  <span className="text-[#1b5628]">TARGET READY</span>
                  <span className="text-[#1a1713]">ΔV {targetWindow.estimatedDvMs}m/s</span>
                </div>
              )}
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => addManeuverNode(targetWindow?.estimatedDvMs ?? 800)}
                  className="snes-btn snes-btn-gold flex-1 py-1 font-bold cursor-pointer"
                >
                  + TRANSFER NODE
                </button>
                {flight.maneuverNodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      flight.maneuverNodes = [];
                      onMutate();
                    }}
                    className="snes-btn snes-btn-danger px-2 py-1 cursor-pointer"
                  >
                    CLR
                  </button>
                )}
              </div>
            </div>

            {/* Programmable WHEN/THEN Script Rules */}
            <div className="bg-[#dcd4c2] border border-[#1f1c17] p-1.5 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-[#1a1713] font-bold">WHEN / THEN SCRIPT</span>
                <button
                  type="button"
                  disabled={flight.guidanceFailed || flight.guidanceTier === 0}
                  onClick={() => onSetProgram(flight.program === 'SCRIPT' ? 'IDLE' : 'SCRIPT')}
                  className={`snes-btn px-1.5 py-0.5 font-bold ${
                    flight.guidanceFailed || flight.guidanceTier === 0
                      ? 'cursor-not-allowed'
                      : flight.program === 'SCRIPT'
                      ? 'snes-btn-active cursor-pointer'
                      : 'cursor-pointer'
                  }`}
                >
                  {flight.program === 'SCRIPT' ? 'RUNNING' : 'RUN'}
                </button>
              </div>

              {flight.scriptRules.length > 0 && (
                <div className="space-y-0.5 max-h-20 overflow-y-auto">
                  {flight.scriptRules.map((r, idx) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between bg-[#d8d0be] px-1 py-0.5 border border-[#1f1c17] text-[#1a1713]"
                    >
                      <span>
                        {r.variable} {r.operator} {r.threshold} → {r.action}({r.value})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          flight.scriptRules.splice(idx, 1);
                          onMutate();
                        }}
                        className="text-[#8c1e1a] font-bold cursor-pointer ml-1"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-3 gap-1">
                <select
                  value={scriptVar}
                  onChange={(e) => setScriptVar(e.target.value as ComputerScriptRule['variable'])}
                  className="bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] p-0.5"
                >
                  <option value="altitude">alt(m)</option>
                  <option value="speed">spd</option>
                  <option value="ap">ap</option>
                  <option value="pe">pe</option>
                  <option value="stageFuel">fuel%</option>
                </select>
                <select
                  value={scriptOp}
                  onChange={(e) => setScriptOp(e.target.value as '>' | '<')}
                  className="bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] p-0.5"
                >
                  <option value=">">&gt;</option>
                  <option value="<">&lt;</option>
                </select>
                <input
                  type="number"
                  value={scriptThresh}
                  onChange={(e) => setScriptThresh(Number(e.target.value))}
                  className="bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] p-0.5"
                />
                <select
                  value={scriptAct}
                  onChange={(e) => setScriptAct(e.target.value as ComputerScriptRule['action'])}
                  className="bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] p-0.5 col-span-2"
                >
                  <option value="pitch">pitch(deg)</option>
                  <option value="throttle">throttle(%)</option>
                  <option value="stage">stage()</option>
                  <option value="sas_pro">sas_pro()</option>
                  <option value="sas_ret">sas_ret()</option>
                </select>
                <input
                  type="number"
                  value={scriptVal}
                  onChange={(e) => setScriptVal(Number(e.target.value))}
                  className="bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] p-0.5"
                />
              </div>
              <button
                type="button"
                onClick={addScriptRule}
                className="snes-btn w-full py-1 font-bold cursor-pointer"
              >
                + ADD RULE
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
