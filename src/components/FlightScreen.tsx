import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { PART_MAP } from '../game/catalog';
import { drawMapViewScene, getBodyWorldPos, InMissionMapMode, MapFocus, RenderedBodyHit } from '../game/mapView';
import {
  cancelGuidedNav,
  deployParachute,
  deployProbeFairing,
  EARTH_ATM_HEIGHT,
  engageSmartNavWarp,
  FlightInput,
  generateClouds,
  getNextStageAction,
  getPayloadFairingSpans,
  startGuidedNavToBody,
  startGuidedNavToPoint,
  stepFlight,
  triggerAbort,
  triggerStage,
} from '../game/physics';
import { AU_M, BODY_MAP, DAY_S, getMoonsOfBody } from '../game/solarSystem';
import { drawFlightScene } from '../game/sprites';
import {
  AssistLevel,
  CampaignState,
  ComputerProgram,
  FlightState,
  LandingTargetConfig,
  UpgradeLevel,
} from '../game/types';
import {
  AltitudeGauge,
  AnalogDialsRow,
  MiniOrbitScope,
  NavballDial,
  ThrottleLever,
} from './CockpitGauges';
import { FlightComputerPanel } from './FlightComputerPanel';
import { FlightCrewCam } from './FlightCrewCam';

interface Props {
  campaign: CampaignState;
  flightRef: React.MutableRefObject<FlightState | null>;
  onChangeAssist: (level: AssistLevel) => void;
  onEnterLanding: (bodyId: LandingTargetConfig['bodyId']) => void;
  onFinishMission: () => void;
}

const WARP_LEVELS = [1, 2, 4, 10, 50, 100, 500, 1000, 10000, 100000];

function formatWarp(w: number): string {
  if (w >= 1000) return `${Math.round(w / 1000)}Kx`;
  return `${w}x`;
}

function stepWarp(st: FlightState, dir: 1 | -1): void {
  const nav = st.program === 'NAV_GUIDE' ? st.navGuide : null;
  if (nav?.requiresPilotTask) {
    st.warp = 1;
    if (dir > 0) {
      st.banner = 'COMPLETE ACTIVE PILOT TASK AT 1x FIRST!';
      st.bannerTimer = 100;
    }
    return;
  }
  const inSpace = st.altitude >= EARTH_ATM_HEIGHT;
  const navBurning = Boolean(nav && (nav.phase === 'BURNING' || nav.phase === 'CIRC_BURNING'));
  const chuteFloating =
    (st.chuteState === 'semi' || st.chuteState === 'full') &&
    st.launched &&
    !st.landed &&
    st.thrustKn <= 0.5;
  const maxAllowed = inSpace ? 100_000 : chuteFloating ? 50 : 4;

  let next = st.warp;
  if (dir > 0) {
    const higher = WARP_LEVELS.find((lv) => lv > st.warp && lv <= maxAllowed);
    next = higher ?? Math.min(st.warp, maxAllowed);
    if (!higher && !inSpace && !chuteFloating && st.warp >= 4) {
      st.banner = 'REACH SPACE (>100 KM) FOR HIGH-SPEED WARP!';
      st.bannerTimer = 110;
    }
  } else {
    const lower = [...WARP_LEVELS].reverse().find((lv) => lv < st.warp);
    next = lower ?? 1;
  }

  // During a Guided Co-Pilot burn, never kill throttle when warping across the full space warp ladder (1x–100Kx).
  // Outside guided burns, cutting throttle allows jumping straight to 100x–100Kx coast warp.
  if (!navBurning && inSpace && st.thrustKn > 0.5) {
    const maxThrustWarp = st.altitude > 400_000 ? 50 : 10;
    if (next > maxThrustWarp) {
      st.throttle = 0;
    }
  }
  st.warp = next;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function fmtAlt(m: number): string {
  if (!isFinite(m)) return 'ESCAPE';
  if (Math.abs(m) >= 1_000_000) return `${(m / 1_000_000).toFixed(2)} Mm`;
  if (Math.abs(m) >= 10_000) return `${(m / 1000).toFixed(1)} km`;
  if (Math.abs(m) >= 1_000) return `${(m / 1000).toFixed(2)} km`;
  return `${Math.round(m)} m`;
}

export const FlightScreen: React.FC<Props> = ({
  campaign,
  flightRef,
  onEnterLanding,
  onFinishMission,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const viewportSizeRef = useRef<{ w: number; h: number }>({ w: 720, h: 520 });
  const cloudsRef = useRef(generateClouds());
  const keysRef = useRef<Record<string, boolean>>({});
  const hitBodiesRef = useRef<RenderedBodyHit[]>([]);

  const [viewMode, setViewMode] = useState<'flight' | 'map'>('flight');
  const [mapMode, setMapMode] = useState<InMissionMapMode>('real');
  const [mapFocus, setMapFocus] = useState<MapFocus>('earth');
  const [zoomExp, setZoomExp] = useState<number>(4.8);
  const [chartZoom, setChartZoom] = useState<number>(1.0);
  const [selectedBodyId, setSelectedBodyId] = useState<string | null>('earth');
  const [paused, setPaused] = useState(false);

  // Smooth click-and-drag map panning (world meters offset in 'real' mode, px offset in 'solar_chart')
  const mapPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const chartPanRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const mapDragRef = useRef<{
    active: boolean;
    pointerId: number;
    lastX: number;
    lastY: number;
    movedPx: number;
  }>({ active: false, pointerId: -1, lastX: 0, lastY: 0, movedPx: 0 });
  const [isDraggingMap, setIsDraggingMap] = useState(false);

  // Periodic React HUD snapshot (12 Hz so UI stays silky smooth while canvas runs at 60fps)
  const [, setTick] = useState(0);
  const forceHudRefresh = useCallback(() => {
    setTick((t) => (t + 1) % 100000);
  }, []);

  const partUpgrades = useMemo(() => {
    const map: Record<string, UpgradeLevel> = {};
    for (const [k, v] of Object.entries(campaign.partProgress)) {
      map[k] = v.upgradeLevel;
    }
    return map;
  }, [campaign.partProgress]);

  // Clean manual throttle setter: never fights autopilot and never glitches back
  const handleManualThrottle = useCallback(
    (value: number) => {
      const st = flightRef.current;
      if (!st) return;
      const clamped = Math.max(0, Math.min(1, value));
      st.throttle = clamped;
      if (st.program !== 'IDLE' && st.program !== 'NAV_GUIDE') {
        st.program = 'IDLE';
        st.programPhase = 'MANUAL THROTTLE CONTROL';
      }
      forceHudRefresh();
    },
    [flightRef, forceHudRefresh]
  );

  // Measure center viewport cleanly so the canvas fills the entire center frame sharply
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      const w = Math.max(420, Math.floor(rect.width));
      const h = Math.max(280, Math.floor(rect.height));
      viewportSizeRef.current = { w, h };
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [viewMode]);

  // Keyboard Listeners (never blocked by buttons or throttle lever!)
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
        return;
      }

      const st = flightRef.current;
      if (!st) return;

      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      keysRef.current[e.code] = true;

      if (e.code === 'Space') {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        triggerStage(st, campaign);
        forceHudRefresh();
      } else if (e.code === 'KeyM') {
        soundEngine.playClick();
        setViewMode((v) => (v === 'flight' ? 'map' : 'flight'));
      } else if (e.code === 'KeyZ') {
        handleManualThrottle(1);
      } else if (e.code === 'KeyX') {
        handleManualThrottle(0);
      } else if (e.code === 'KeyR') {
        soundEngine.playClick();
        st.rcsEnabled = !st.rcsEnabled;
        forceHudRefresh();
      } else if (e.code === 'KeyT') {
        soundEngine.playClick();
        st.sasMode = st.sasMode === 'OFF' ? 'STAB' : 'OFF';
        forceHudRefresh();
      } else if (e.code === 'Period') {
        stepWarp(st, 1);
        forceHudRefresh();
      } else if (e.code === 'Comma') {
        stepWarp(st, -1);
        forceHudRefresh();
      } else if (e.code === 'KeyP') {
        deployParachute(st, campaign, false);
        forceHudRefresh();
      } else if (e.code === 'KeyF') {
        deployProbeFairing(st);
        forceHudRefresh();
      } else if (e.code === 'Backspace') {
        triggerAbort(st);
        forceHudRefresh();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    const onBlur = () => {
      keysRef.current = {};
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
      soundEngine.stopThrust();
    };
  }, [campaign, flightRef, forceHudRefresh, handleManualThrottle]);

  // Main 60fps Canvas Loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let frame = 0;

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const st = flightRef.current;

      if (st) {
        const isHardNoPause =
          campaign.settings.hardNoPauseDuringBurns && st.thrustKn > 0.5;
        if (!paused || isHardNoPause) {
          const k = keysRef.current;
          let gpL = false;
          let gpR = false;
          let gpUp = false;
          let gpDown = false;
          const pads = navigator.getGamepads ? navigator.getGamepads() : [];
          const pad = pads[0];
          if (pad) {
            gpL = pad.axes[0] < -0.25;
            gpR = pad.axes[0] > 0.25;
            gpUp = Boolean(pad.buttons[7]?.pressed);
            gpDown = Boolean(pad.buttons[6]?.pressed);
          }

          const input: FlightInput = {
            left: Boolean(k.KeyA || k.ArrowLeft || gpL),
            right: Boolean(k.KeyD || k.ArrowRight || gpR),
            throttleUp: Boolean(k.ShiftLeft || k.ShiftRight || k.KeyW || k.ArrowUp || gpUp),
            throttleDown: Boolean(k.ControlLeft || k.ControlRight || k.KeyS || k.ArrowDown || gpDown),
          };
          stepFlight(st, input, rawDt, campaign);
        } else {
          soundEngine.stopThrust();
        }

        const c = canvasRef.current;
        if (c) {
          const ctx = c.getContext('2d');
          if (ctx) {
            const { w, h } = viewportSizeRef.current;
            if (viewMode === 'flight') {
              const pxScale = Math.max(2, Math.round(h / 228));
              const bw = Math.max(240, Math.round(w / pxScale));
              const bh = Math.max(180, Math.round(h / pxScale));
              if (c.width !== bw || c.height !== bh) {
                c.width = bw;
                c.height = bh;
              }
              drawFlightScene(ctx, bw, bh, st, cloudsRef.current, partUpgrades, frame);
            } else {
              if (c.width !== w || c.height !== h) {
                c.width = w;
                c.height = h;
              }
              const epochNow = st.missionStartEpochSec + st.time;
              let camX = 0;
              let camY = 0;
              if (mapFocus === 'ship') {
                camX = st.x;
                camY = st.y;
              } else if (mapFocus === 'system') {
                const sPos = getBodyWorldPos(BODY_MAP.sun, epochNow);
                camX = sPos.x;
                camY = sPos.y;
              } else if (mapFocus !== 'earth' && BODY_MAP[mapFocus]) {
                const bPos = getBodyWorldPos(BODY_MAP[mapFocus], epochNow);
                camX = bPos.x;
                camY = bPos.y;
              }
              const metersPerPixel = Math.pow(10, zoomExp);
              hitBodiesRef.current = drawMapViewScene(ctx, w, h, st, frame, {
                metersPerPixel,
                camX: camX + mapPanRef.current.x,
                camY: camY + mapPanRef.current.y,
                selectedBodyId,
                showTransferArc: true,
                mapMode,
                chartZoom,
                chartPanX: chartPanRef.current.x,
                chartPanY: chartPanRef.current.y,
              });
            }
          }
        }

        if (frame % 5 === 0) {
          setTick((t) => (t + 1) % 100000);
        }
      }

      frame += 1;
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [campaign, chartZoom, flightRef, mapFocus, mapMode, partUpgrades, paused, selectedBodyId, viewMode, zoomExp]);

  const st = flightRef.current;
  if (!st) return null;

  const canRunwayLand = st.parts.some((p) => PART_MAP[p.partId]?.canRunwayLand);
  const canLandMoon =
    st.reachedMoonEncounter || (st.orbit.ap >= 320_000_000 && st.altitude > EARTH_ATM_HEIGHT);
  const canLandMars = st.reachedMarsEncounter;
  const canLandVenus = st.reachedVenusEncounter;
  const canLandRunway =
    canRunwayLand && st.maxAltReached >= 50_000 && st.altitude < 60_000 && st.verticalSpeed < 0;

  const fuelPct = st.maxFuelKg > 0 ? Math.round((st.fuelKg / st.maxFuelKg) * 100) : 0;

  const handleMapPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (viewMode !== 'map') return;
    e.preventDefault();
    mapDragRef.current = {
      active: true,
      pointerId: e.pointerId,
      lastX: e.clientX,
      lastY: e.clientY,
      movedPx: 0,
    };
    setIsDraggingMap(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleMapPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (viewMode !== 'map' || !mapDragRef.current.active) return;
    const dx = e.clientX - mapDragRef.current.lastX;
    const dy = e.clientY - mapDragRef.current.lastY;
    mapDragRef.current.lastX = e.clientX;
    mapDragRef.current.lastY = e.clientY;
    mapDragRef.current.movedPx += Math.hypot(dx, dy);

    if (mapMode === 'solar_chart') {
      chartPanRef.current.x += dx;
      chartPanRef.current.y += dy;
    } else {
      const metersPerPixel = Math.pow(10, zoomExp);
      mapPanRef.current.x -= dx * metersPerPixel;
      mapPanRef.current.y += dy * metersPerPixel;
    }
  };

  const handleMapPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (viewMode !== 'map' || !mapDragRef.current.active) return;
    const wasClick = mapDragRef.current.movedPx < 6;
    mapDragRef.current.active = false;
    setIsDraggingMap(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (wasClick) {
      const rect = e.currentTarget.getBoundingClientRect();
      const cx = ((e.clientX - rect.left) / rect.width) * e.currentTarget.width;
      const cy = ((e.clientY - rect.top) / rect.height) * e.currentTarget.height;
      // Prioritize closest / moon hits so clicking a moon near a planet works reliably
      let bestHit: RenderedBodyHit | null = null;
      let bestScore = Infinity;
      for (const hit of hitBodiesRef.current) {
        const d = Math.hypot(cx - hit.screenX, cy - hit.screenY);
        if (d <= hit.hitRadius) {
          const isMoon = Boolean(hit.body.parentId && hit.body.parentId !== 'sun');
          const score = d - (isMoon ? 4 : 0);
          if (score < bestScore) {
            bestScore = score;
            bestHit = hit;
          }
        }
      }
      const inSpaceForNav = st.altitude >= EARTH_ATM_HEIGHT || st.orbitAchieved;
      if (bestHit) {
        soundEngine.playClick();
        setSelectedBodyId(bestHit.body.id);
        if (['moon', 'venus', 'mars', 'jupiter'].includes(bestHit.body.id)) {
          st.targetBodyId = bestHit.body.id;
        }
        if (inSpaceForNav) {
          startGuidedNavToBody(st, bestHit.body.id);
        }
        forceHudRefresh();
        return;
      }

      // Clicking open space on the Orbit Map while in space plots a custom guided orbit!
      if (mapMode === 'real' && inSpaceForNav) {
        const epochNow = st.missionStartEpochSec + st.time;
        let camX = 0;
        let camY = 0;
        if (mapFocus === 'ship') {
          camX = st.x;
          camY = st.y;
        } else if (mapFocus === 'system') {
          const sPos = getBodyWorldPos(BODY_MAP.sun, epochNow);
          camX = sPos.x;
          camY = sPos.y;
        } else if (mapFocus !== 'earth' && BODY_MAP[mapFocus]) {
          const bPos = getBodyWorldPos(BODY_MAP[mapFocus], epochNow);
          camX = bPos.x;
          camY = bPos.y;
        }
        const camXTotal = camX + mapPanRef.current.x;
        const camYTotal = camY + mapPanRef.current.y;
        const metersPerPixel = Math.pow(10, zoomExp);
        const wx = camXTotal + (cx - e.currentTarget.width * 0.5) * metersPerPixel;
        const wy = camYTotal - (cy - e.currentTarget.height * 0.5) * metersPerPixel;
        soundEngine.playClick(740);
        startGuidedNavToPoint(st, wx, wy);
        forceHudRefresh();
        return;
      }
    }
  };

  const setProgram = (prog: ComputerProgram) => {
    soundEngine.playClick();
    st.program = prog;
    if (prog !== 'IDLE') {
      st.usedAutopilot = true;
      if (st.phase === 'PRELAUNCH') {
        triggerStage(st, campaign);
      }
    } else {
      st.programPhase = 'MANUAL FLIGHT';
    }
    forceHudRefresh();
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 mac-desktop text-[#1a1713] p-1.5 gap-1.5 overflow-hidden">
      {/* SLIM TOP TELEMETRY & MISSION BAR */}
      <div className="snes-panel px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Left: Craft + Live Core Readouts */}
        <div className="flex flex-wrap items-center gap-3 font-telemetry text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="font-retro text-[#1a1713] text-[11px] font-bold">
              {st.vehicleName.toUpperCase()}
            </span>
            <span className="px-1.5 py-0.5 bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] text-[9px] font-bold">
              {st.zone}
            </span>
          </div>

          <div className="flex items-center gap-3 text-[10px]">
            <div>
              <span className="text-[#4a4338] font-bold mr-1">ALT</span>
              <b className="text-[#1a1713]">{fmtAlt(st.altitude)}</b>
            </div>
            <div>
              <span className="text-[#4a4338] font-bold mr-1">SPD</span>
              <b className="text-[#1b5628]">{Math.round(st.speed)} m/s</b>
            </div>
            <div>
              <span className="text-[#4a4338] font-bold mr-1">V/S</span>
              <b className={st.verticalSpeed >= 0 ? 'text-[#1b5628]' : 'text-[#8c1e1a]'}>
                {st.verticalSpeed >= 0 ? '+' : ''}
                {Math.round(st.verticalSpeed)}
              </b>
            </div>
            <div>
              <span className="text-[#4a4338] font-bold mr-1">MET</span>
              <b className="text-[#1a1713]">{fmtTime(st.time)}</b>
            </div>
          </div>
        </div>

        {/* Right: Solar Map Toggle, Time Warp, Pause, End Mission */}
        <div className="flex flex-wrap items-center gap-1.5 font-telemetry text-[10px]">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setViewMode(viewMode === 'flight' ? 'map' : 'flight');
            }}
            className={`snes-btn px-2.5 py-1 font-bold cursor-pointer ${
              viewMode === 'map' ? 'snes-btn-active' : ''
            }`}
          >
            {viewMode === 'flight' ? 'SOLAR MAP (M)' : 'FLIGHT VIEW (M)'}
          </button>

          <div className="flex items-center border-[1.5px] border-[#1f1c17] bg-[#dcd4c2] rounded-[4px] overflow-hidden">
            <button
              type="button"
              onClick={() => {
                stepWarp(st, -1);
                forceHudRefresh();
              }}
              className="px-1.5 py-0.5 hover:bg-[#c3b9a4] cursor-pointer text-[#1a1713] font-bold"
              title="Slow down time (,)"
            >
              ◀
            </button>
            <span className="px-2 text-[#1a1713] font-bold min-w-[48px] text-center border-x border-[#1f1c17]/30">
              {formatWarp(st.warp)}
            </span>
            <button
              type="button"
              onClick={() => {
                stepWarp(st, 1);
                forceHudRefresh();
              }}
              className="px-1.5 py-0.5 hover:bg-[#c3b9a4] cursor-pointer text-[#1a1713] font-bold"
              title="Speed up time (.)"
            >
              ▶
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              setPaused((p) => !p);
            }}
            className={`snes-btn px-2 py-1 font-bold cursor-pointer ${
              paused ? 'snes-btn-active' : ''
            }`}
          >
            {paused ? 'RESUME' : 'PAUSE'}
          </button>

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick();
              onFinishMission();
            }}
            className={`snes-btn px-2.5 py-1 font-bold cursor-pointer ${
              st.over || st.landed
                ? 'snes-btn-green animate-pulse'
                : 'snes-btn-gold'
            }`}
          >
            END &amp; DEBRIEF
          </button>
        </div>
      </div>

      {/* MAIN 3-COLUMN CLASSIC 16-BIT COCKPIT */}
      <div className="flex-1 flex flex-col lg:flex-row gap-1.5 min-h-0 overflow-hidden">
        {/* LEFT COCKPIT: THROTTLE + NAVBALL + ANALOG DIALS + ORBIT SCOPE + STAGE */}
        <div className="w-full lg:w-[264px] snes-panel p-2 flex flex-col gap-1.5 shrink-0 overflow-y-auto">
          {/* Row 1: Tactile Vertical Throttle Lever + Analog Navball */}
          <div className="grid grid-cols-2 gap-1.5">
            <ThrottleLever
              throttle={st.throttle}
              fuelPct={fuelPct}
              twr={st.twr}
              thrustKn={st.thrustKn}
              onSetThrottle={handleManualThrottle}
            />
            <NavballDial flight={st} />
          </div>

          {/* Row 2: Dedicated 16-bit Atmospheric Altitude Gauge */}
          <AltitudeGauge flight={st} />

          {/* Row 3: 3 Analog Dials (Speed/Mach, G-Load, Hull Heat) */}
          <AnalogDialsRow flight={st} />

          {/* Row 3: Live CRT Mini Orbit Scope */}
          <MiniOrbitScope
            flight={st}
            onOpenSolarMap={() => setViewMode(viewMode === 'flight' ? 'map' : 'flight')}
          />

          {/* Row 4: Primary Flight Action Buttons (Multi-Stage Release + Direct Chute) */}
          <div className="space-y-1.5 mt-auto pt-1">
            {(() => {
              const nextStage = getNextStageAction(st);
              return (
                <>
                  <div className="flex items-center justify-between font-telemetry text-[8px] px-0.5 text-[#383229] font-bold">
                    <span>
                      STAGES:{' '}
                      <b className="text-[#1a1713]">
                        {nextStage.stagesRemaining > 0 ? nextStage.stagesRemaining : 'CAPSULE'}
                      </b>
                    </span>
                    <span>
                      PARTS: <b className="text-[#1a1713]">{st.parts.length}</b>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      triggerStage(st, campaign, true);
                      forceHudRefresh();
                    }}
                    disabled={nextStage.action === 'none'}
                    className={`snes-btn w-full py-2.5 text-[10px] font-bold cursor-pointer disabled:opacity-45 ${
                      st.phase === 'PRELAUNCH'
                        ? 'snes-btn-green'
                        : nextStage.action === 'decouple' ||
                          nextStage.action === 'drop_boosters' ||
                          nextStage.action === 'jettison_stage'
                        ? 'snes-btn-gold'
                        : 'snes-btn-active'
                    }`}
                  >
                    {nextStage.label}
                  </button>

                  {st.fairingState === 'sealed' && (() => {
                    const spans = getPayloadFairingSpans(st.parts);
                    const hasLander = spans.some((sp) => sp.hasLander);
                    const hasProbe = spans.some((sp) => sp.hasProbe);
                    const noun =
                      hasLander && hasProbe
                        ? 'PAYLOAD'
                        : hasLander
                        ? 'LANDER'
                        : 'PROBE';
                    const isTask = st.program === 'NAV_GUIDE' && st.navGuide?.phase === 'PREP_SHELL';
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          deployProbeFairing(st);
                          forceHudRefresh();
                        }}
                        className={`snes-btn w-full py-1.5 text-[9px] font-bold cursor-pointer whitespace-nowrap ${
                          isTask
                            ? 'snes-btn-gold'
                            : st.altitude >= EARTH_ATM_HEIGHT
                            ? 'snes-btn-green'
                            : 'opacity-80'
                        }`}
                      >
                        {st.altitude >= EARTH_ATM_HEIGHT
                          ? `BURST ${noun} SHELL (F)`
                          : `${noun} SHELL LOCKED (<100 KM)`}
                      </button>
                    );
                  })()}

                  {st.phase !== 'PRELAUNCH' &&
                    nextStage.hasStowedChute &&
                    nextStage.action !== 'chute' && (
                      <button
                        type="button"
                        onClick={() => {
                          deployParachute(st, campaign, false);
                          forceHudRefresh();
                        }}
                        className="snes-btn snes-btn-gold w-full py-1.5 text-[9px] font-bold cursor-pointer"
                      >
                        DEPLOY CHUTE (P)
                      </button>
                    )}
                </>
              );
            })()}

            {canLandMoon && (
              <button
                type="button"
                onClick={() => onEnterLanding('moon')}
                className="snes-btn snes-btn-green w-full py-2 text-[10px] font-bold cursor-pointer"
              >
                COMMIT TO LUNAR LANDING ▶
              </button>
            )}
            {canLandMars && (
              <button
                type="button"
                onClick={() => onEnterLanding('mars')}
                className="snes-btn snes-btn-green w-full py-2 text-[10px] font-bold cursor-pointer"
              >
                COMMIT TO MARS LANDING ▶
              </button>
            )}
            {canLandVenus && (
              <button
                type="button"
                onClick={() => onEnterLanding('venus')}
                className="snes-btn snes-btn-green w-full py-2 text-[10px] font-bold cursor-pointer"
              >
                COMMIT TO VENUS DESCENT ▶
              </button>
            )}
            {canLandRunway && (
              <button
                type="button"
                onClick={() => onEnterLanding('earth_runway')}
                className="snes-btn snes-btn-green w-full py-2 text-[10px] font-bold cursor-pointer"
              >
                FINAL APPROACH: RUNWAY 09 ▶
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                triggerAbort(st);
                forceHudRefresh();
              }}
              className="snes-btn snes-btn-danger w-full py-1 text-[9px] font-bold cursor-pointer"
            >
              ABORT CAPSULE (BACKSPACE)
            </button>
          </div>
        </div>

        {/* CENTER VIEWPORT: DOMINANT FULL-BLEED 16-BIT FLIGHT OR TOP-DOWN SOLAR MAP */}
        <div className="flex-1 snes-panel relative bg-[#040712] flex flex-col min-h-[280px] overflow-hidden">
          {viewMode === 'map' && (
            <div className="px-2 py-1.5 bg-[#c3b9a4] border-b-2 border-[#1f1c17] flex flex-col gap-1.5 font-telemetry text-[10px] text-[#1a1713] shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  {/* Map Mode Toggle: Real Orbital Scale vs Full Solar System Chart */}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMapMode('real');
                    }}
                    className={`snes-btn px-2 py-0.5 font-bold cursor-pointer ${
                      mapMode === 'real' ? 'snes-btn-active' : ''
                    }`}
                  >
                    ORBIT MAP
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      setMapMode('solar_chart');
                      setMapFocus('system');
                      chartPanRef.current = { x: 0, y: 0 };
                      setChartZoom(1.0);
                    }}
                    className={`snes-btn px-2 py-0.5 font-bold cursor-pointer ${
                      mapMode === 'solar_chart' ? 'snes-btn-active' : ''
                    }`}
                  >
                    SOLAR CHART
                  </button>

                  <span className="text-[#1a1713] mx-0.5">|</span>

                  {(['ship', 'earth', 'moon', 'system'] as MapFocus[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setMapFocus(f);
                        mapPanRef.current = { x: 0, y: 0 };
                        chartPanRef.current = { x: 0, y: 0 };
                        if (f === 'system') {
                          setMapMode('solar_chart');
                          setChartZoom(1.0);
                        } else {
                          setMapMode('real');
                          if (f === 'earth' || f === 'ship') setZoomExp(4.75);
                          if (f === 'moon') setZoomExp(6.1);
                          if (f === 'earth' || f === 'moon') setSelectedBodyId(f);
                        }
                      }}
                      className={`snes-btn px-2 py-0.5 font-bold cursor-pointer ${
                        mapFocus === f ? 'snes-btn-active' : ''
                      }`}
                    >
                      {f.toUpperCase()}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick();
                      mapPanRef.current = { x: 0, y: 0 };
                      chartPanRef.current = { x: 0, y: 0 };
                    }}
                    className="snes-btn px-1.5 py-0.5 font-bold cursor-pointer"
                    title="Reset drag pan offset"
                  >
                    CENTER
                  </button>
                  {!st.orbit.escaping && st.orbit.pe >= EARTH_ATM_HEIGHT && st.altitude >= EARTH_ATM_HEIGHT && (
                    <span className="ml-1 px-2 py-0.5 bg-[#cbd5c2] border border-[#1f1c17] text-[#1b5628] font-bold tracking-wide">
                      ★ IN ORBIT
                    </span>
                  )}
                  {st.launched && st.orbit.escaping && (
                    <span className="ml-1 px-2 py-0.5 bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] font-bold tracking-wide">
                      ★ ESCAPE
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-[#1a1713] font-bold">ZOOM:</span>
                  <button
                    type="button"
                    onClick={() =>
                      mapMode === 'solar_chart'
                        ? setChartZoom((z) => Math.min(4.8, z * 1.25))
                        : setZoomExp((z) => Math.max(2.6, z - 0.45))
                    }
                    className="snes-btn px-2 py-0.5 font-bold cursor-pointer"
                  >
                    +
                  </button>
                  <span className="text-[#1a1713] min-w-[70px] text-center font-bold">
                    {mapMode === 'solar_chart'
                      ? `${Math.round(chartZoom * 100)}%`
                      : Math.pow(10, zoomExp) >= AU_M * 0.01
                      ? `${(Math.pow(10, zoomExp) / AU_M).toFixed(2)} AU/px`
                      : `${Math.round(Math.pow(10, zoomExp) / 1000).toLocaleString()} km/px`}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      mapMode === 'solar_chart'
                        ? setChartZoom((z) => Math.max(0.45, z / 1.25))
                        : setZoomExp((z) => Math.min(11.6, z + 0.45))
                    }
                    className="snes-btn px-2 py-0.5 font-bold cursor-pointer"
                  >
                    −
                  </button>
                </div>
              </div>

              {/* Quick Planet Jump Strip so players can inspect any world & all 31 moons right in flight */}
              <div className="flex flex-wrap items-center gap-1 border-t border-[#1f1c17] pt-1 text-[8px]">
                <span className="text-[#1a1713] font-bold mr-0.5">PLANETS:</span>
                {(['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'] as const).map((pid) => {
                  const b = BODY_MAP[pid];
                  if (!b) return null;
                  const active = selectedBodyId === pid || mapFocus === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick(680);
                        setSelectedBodyId(pid);
                        if (['venus', 'mars', 'jupiter'].includes(pid)) {
                          st.targetBodyId = pid;
                        }
                        if (mapMode === 'real') {
                          setMapFocus(pid);
                          mapPanRef.current = { x: 0, y: 0 };
                          const childMoons = getMoonsOfBody(pid);
                          if (pid === 'earth') {
                            setZoomExp(4.75);
                          } else if (childMoons.length > 0) {
                            const refOrbit =
                              childMoons.length >= 4
                                ? childMoons[Math.min(childMoons.length - 1, 5)].semiMajorAxisM
                                : childMoons[childMoons.length - 1].semiMajorAxisM;
                            setZoomExp(Math.max(2.6, Math.min(9.8, Math.log10(Math.max(400, refOrbit / 160)))));
                          } else {
                            setZoomExp(5.1);
                          }
                        }
                      }}
                      className={`snes-btn px-1.5 py-0.5 font-bold cursor-pointer flex items-center gap-1 ${
                        active ? 'snes-btn-active' : ''
                      }`}
                    >
                      <span
                        className="inline-block w-2 h-2 rounded-full border border-[#1f1c17]/40"
                        style={{ backgroundColor: b.colorMain }}
                      />
                      {b.name.slice(0, 3)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Responsive Canvas Container */}
          <div ref={viewportRef} className="flex-1 relative overflow-hidden bg-[#040712]">
            <canvas
              ref={canvasRef}
              onPointerDown={handleMapPointerDown}
              onPointerMove={handleMapPointerMove}
              onPointerUp={handleMapPointerUp}
              onPointerCancel={() => {
                mapDragRef.current.active = false;
                setIsDraggingMap(false);
              }}
              onWheel={(e) => {
                if (viewMode === 'map') {
                  e.preventDefault();
                  if (mapMode === 'solar_chart') {
                    setChartZoom((z) =>
                      Math.max(0.45, Math.min(4.8, z * (e.deltaY > 0 ? 0.86 : 1.16)))
                    );
                  } else {
                    setZoomExp((z) =>
                      Math.max(2.6, Math.min(11.6, z + (e.deltaY > 0 ? 0.2 : -0.2)))
                    );
                  }
                }
              }}
              className={`pixelated block w-full h-full touch-none ${
                viewMode === 'map'
                  ? isDraggingMap
                    ? 'cursor-grabbing'
                    : 'cursor-grab'
                  : 'cursor-crosshair'
              }`}
            />

            {/* Guided Co-Pilot Flight Director HUD Task Card (visible in Flight & Map views) */}
            {st.program === 'NAV_GUIDE' && st.navGuide && !st.over && (() => {
              const nav = st.navGuide;
              const isTask = nav.requiresPilotTask;
              const isBurning = nav.phase === 'BURNING' || nav.phase === 'CIRC_BURNING';
              const isCoasting = nav.phase === 'COAST_WINDOW' || nav.phase === 'COAST_ARRIVAL';
              const isSkippable = !isTask && (isBurning || isCoasting);
              const isDone = nav.phase === 'COMPLETE';
              const burnPct =
                nav.totalBurnDvMs > 1
                  ? Math.max(0, Math.min(100, Math.round(((nav.totalBurnDvMs - nav.remainingDvMs) / nav.totalBurnDvMs) * 100)))
                  : 0;
              const theta = Math.atan2(st.x, st.y);
              let localAng = st.ang - theta;
              while (localAng > Math.PI) localAng -= Math.PI * 2;
              while (localAng < -Math.PI) localAng += Math.PI * 2;
              let headErrDeg = 0;
              if (nav.desiredLocalAngle !== null) {
                let d = nav.desiredLocalAngle - localAng;
                while (d > Math.PI) d -= Math.PI * 2;
                while (d < -Math.PI) d += Math.PI * 2;
                headErrDeg = Math.abs((d * 180) / Math.PI);
              }
              const aligned = headErrDeg < 12;

              return (
                <div
                  className={`absolute top-2 left-1/2 -translate-x-1/2 z-20 w-[min(94%,460px)] border-2 border-[#1f1c17] shadow-[3px_3px_0_0_#000] font-telemetry text-[#1a1713] ${
                    isTask
                      ? 'bg-[#e6dec9]'
                      : isDone
                      ? 'bg-[#d5dec9]'
                      : 'bg-[#dad2bf]/95'
                  }`}
                >
                  {/* Macintosh Title Bar */}
                  <div
                    className={`px-2 py-1 border-b-2 border-[#1f1c17] flex items-center justify-between gap-2 text-[9px] font-bold ${
                      isTask
                        ? 'bg-[#231f1a] text-[#ebe4d3]'
                        : isDone
                        ? 'bg-[#1b5628] text-[#ebe4d3]'
                        : 'bg-[#c3b9a4] text-[#1a1713]'
                    }`}
                  >
                    <span className="truncate">
                      {isTask
                        ? '▸ PILOT TASK (1x LOCK)'
                        : isBurning
                        ? '▸ BURNING · SKIP IN-BETWEEN OK'
                        : isDone
                        ? '✓ NAV COMPLETE'
                        : '▸ AUTO-COAST · SKIP IN-BETWEEN OK'}
                      {' · '}
                      {nav.label}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        cancelGuidedNav(st);
                        forceHudRefresh();
                      }}
                      className="px-1.5 py-0.5 bg-[#dcd4c2] text-[#1a1713] border border-[#1f1c17] text-[8px] font-bold cursor-pointer whitespace-nowrap hover:bg-[#c3b9a4]"
                    >
                      CANCEL NAV
                    </button>
                  </div>

                  {/* Body */}
                  <div className="px-2.5 py-1.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-[11px] font-bold tracking-tight ${
                          nav.phase === 'CUT_THROTTLE' || nav.phase === 'STAGE_NOW'
                            ? 'text-[#8c1e1a]'
                            : isTask
                            ? 'text-[#1a1713]'
                            : 'text-[#1b5628]'
                        }`}
                      >
                        {nav.directiveTitle}
                      </span>
                      {isSkippable ? (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick(780);
                            engageSmartNavWarp(st);
                            forceHudRefresh();
                          }}
                          className={`snes-btn px-2 py-0.5 text-[9px] font-bold cursor-pointer whitespace-nowrap ${
                            st.warp > 1 ? 'snes-btn-active' : 'snes-btn-gold'
                          }`}
                        >
                          {st.warp > 1
                            ? `WARPING ${formatWarp(st.warp)} (1x)`
                            : isBurning
                            ? 'SKIP BURN ▶▶'
                            : 'SKIP TO TASK ▶▶'}
                        </button>
                      ) : (
                        nav.actionHint && (
                          <span className="px-1.5 py-0.5 bg-[#1a1713] text-[#ebe4d3] text-[9px] font-bold whitespace-nowrap">
                            {nav.actionHint}
                          </span>
                        )
                      )}
                    </div>

                    <div className="text-[9px] text-[#26221c] leading-snug">
                      {nav.directiveDetail}
                    </div>

                    {/* Telemetry & Attitude Strip */}
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 pt-1 border-t border-[#1f1c17]/30 text-[9px] tabular-nums">
                      <span>
                        <span className="text-[#4a4338] font-bold">AIM:</span>{' '}
                        <b className={aligned ? 'text-[#1b5628]' : 'text-[#6e4400]'}>
                          {nav.headingLabel} ({aligned ? 'ALIGNED' : `SLEW ${Math.round(headErrDeg)}°`})
                        </b>
                      </span>
                      {nav.remainingDvMs > 0.5 && (
                        <span>
                          <span className="text-[#4a4338] font-bold">ΔV:</span>{' '}
                          <b className="text-[#1a1713]">{Math.round(nav.remainingDvMs)} m/s</b>
                        </span>
                      )}
                      {isSkippable && (
                        <span>
                          <span className="text-[#4a4338] font-bold">NEXT:</span>{' '}
                          <b className="text-[#1a1713]">
                            {nav.nextTaskLabel ?? 'TASK'}
                            {nav.timeToNodeS > 1 ? ` (~T-${fmtTime(nav.timeToNodeS)})` : ''}
                          </b>
                        </span>
                      )}
                    </div>

                    {/* Burn Progress Bar during active burns */}
                    {(nav.phase === 'BURN_START' ||
                      nav.phase === 'BURNING' ||
                      nav.phase === 'CIRC_START' ||
                      nav.phase === 'CIRC_BURNING') &&
                      nav.totalBurnDvMs > 1 && (
                        <div className="h-2 bg-[#c3b9a4] border border-[#1f1c17] overflow-hidden">
                          <div
                            className="h-full bg-[#1b5628]"
                            style={{ width: `${burnPct}%` }}
                          />
                        </div>
                      )}
                  </div>
                </div>
              );
            })()}

            {/* Compact Selected Body & Planetary Moons Inspector on the In-Mission Map */}
            {viewMode === 'map' && selectedBodyId && BODY_MAP[selectedBodyId] && (() => {
              const sel = BODY_MAP[selectedBodyId];
              const isMoon = Boolean(sel.parentId && sel.parentId !== 'sun');
              const systemHostId = isMoon && sel.parentId ? sel.parentId : sel.id;
              const systemMoons = getMoonsOfBody(systemHostId);
              const focusOnBodyWithSmartZoom = (targetId: string) => {
                const tb = BODY_MAP[targetId];
                if (!tb) return;
                soundEngine.playClick(700);
                setMapMode('real');
                setSelectedBodyId(targetId);
                setMapFocus(targetId);
                mapPanRef.current = { x: 0, y: 0 };
                const childMoons = getMoonsOfBody(targetId);
                if (childMoons.length > 0) {
                  // Fit the planet's major inner/mid moons cleanly in view
                  const refOrbit =
                    childMoons.length >= 4
                      ? childMoons[Math.min(childMoons.length - 1, 5)].semiMajorAxisM
                      : childMoons[childMoons.length - 1].semiMajorAxisM;
                  const targetMpp = Math.max(400, refOrbit / 160);
                  setZoomExp(Math.max(2.6, Math.min(9.8, Math.log10(targetMpp))));
                } else if (tb.parentId && tb.parentId !== 'sun') {
                  const targetMpp = Math.max(400, tb.semiMajorAxisM / 120);
                  setZoomExp(Math.max(2.6, Math.min(9.5, Math.log10(targetMpp))));
                } else {
                  setZoomExp(5.2);
                }
              };
              return (
                <div className="absolute bottom-2 right-2 max-w-[260px] bg-[#dad2bf]/95 border-2 border-[#1f1c17] shadow-[2px_2px_0_0_#000] p-2 font-telemetry text-[9px] text-[#1a1713] space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="truncate">
                      <span className="font-bold text-[#1a1713] text-[10px]">{sel.name}</span>
                      <span className="text-[#4a4338] ml-1.5">{sel.type}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {(st.altitude >= EARTH_ATM_HEIGHT || st.orbitAchieved) && (
                        <button
                          type="button"
                          onClick={() => {
                            soundEngine.playClick(760);
                            startGuidedNavToBody(st, sel.id);
                            forceHudRefresh();
                          }}
                          className="snes-btn snes-btn-green px-1.5 py-0.5 font-bold cursor-pointer whitespace-nowrap"
                        >
                          FLY HERE
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => focusOnBodyWithSmartZoom(sel.id)}
                        className="snes-btn px-1.5 py-0.5 font-bold cursor-pointer whitespace-nowrap"
                      >
                        ZOOM
                      </button>
                    </div>
                  </div>
                  <div className="text-[#26221c] flex flex-wrap gap-x-2.5 gap-y-0.5">
                    <span>g={sel.surfaceGravity.toFixed(2)}m/s²</span>
                    {sel.parentId && sel.parentId !== 'sun' && (
                      <span>
                        a={Math.round(sel.semiMajorAxisM / 1000).toLocaleString()} km
                      </span>
                    )}
                    {sel.orbitalPeriodS > 0 && (
                      <span>T={(sel.orbitalPeriodS / DAY_S).toFixed(1)}d</span>
                    )}
                    {sel.retrograde && <span className="text-[#1a1713] font-bold">RETROGRADE</span>}
                  </div>
                  {systemMoons.length > 0 && (
                    <div className="border-t border-[#1f1c17] pt-1">
                      <div className="text-[8px] text-[#383229] font-bold mb-1 flex items-center justify-between">
                        <span>{BODY_MAP[systemHostId]?.name} MOONS ({systemMoons.length}):</span>
                        {isMoon && sel.parentId && (
                          <button
                            type="button"
                            onClick={() => focusOnBodyWithSmartZoom(sel.parentId!)}
                            className="text-[#1a1713] underline cursor-pointer"
                          >
                            {BODY_MAP[sel.parentId]?.name}
                          </button>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1 max-h-[54px] overflow-y-auto">
                        {systemMoons.map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => focusOnBodyWithSmartZoom(m.id)}
                            className={`snes-btn px-1.5 py-0.5 text-[8px] font-bold cursor-pointer ${
                              m.id === sel.id ? 'snes-btn-active' : ''
                            }`}
                          >
                            {m.name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Mission End Overlay CTA directly on canvas if flight ended */}
            {st.over && (
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 snes-panel-gold px-4 py-2.5 flex items-center gap-3">
                <span className="font-telemetry text-[11px] font-bold text-[#8c1e1a]">
                  FLIGHT ENDED: {st.over.replace('_', ' ').toUpperCase()}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick();
                    onFinishMission();
                  }}
                  className="snes-btn snes-btn-green px-3 py-1 text-[10px] font-bold cursor-pointer"
                >
                  VIEW MISSION DEBRIEF ▶
                </button>
              </div>
            )}
          </div>

          {/* Crisp Bottom Controls Bar */}
          <div className="px-2.5 py-1 bg-[#c3b9a4] border-t-2 border-[#1f1c17] font-telemetry text-[9px] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[#1a1713] font-bold truncate">
              {st.logs[0]
                ? `[${fmtTime(st.logs[0].time)}] ${st.logs[0].text}`
                : 'READY ON KEIBEIN COASTAL PAD 1'}
            </span>
            <span className="text-[#383229] font-bold shrink-0 hidden sm:inline">
              A/D STEER · W/S THROTTLE · SPACE STAGE · F SHELL · P CHUTE · R RCS · M MAP
            </span>
          </div>
        </div>

        {/* RIGHT COCKPIT: FRIENDLY CRT FLIGHT COMPUTER + LIVE CREW CAM + COMPACT LOG */}
        <div className="w-full lg:w-[268px] flex flex-col gap-1.5 shrink-0 overflow-y-auto">
          <FlightComputerPanel
            flight={st}
            campaign={campaign}
            onSetProgram={setProgram}
            onSelectTargetBody={(bid) => setSelectedBodyId(bid)}
            onMutate={forceHudRefresh}
          />

          <FlightCrewCam
            flight={st}
            crewRoster={campaign.crewRoster}
            onToggleSolar={() => {
              st.solarDeployed = !st.solarDeployed;
              forceHudRefresh();
            }}
          />

          {/* Compact Recent Flight Log */}
          <div className="snes-panel p-2 flex-1 min-h-[72px] flex flex-col overflow-hidden">
            <div className="text-[8px] font-bold text-[#1a1713] mb-1 border-b border-[#1f1c17]/30 pb-0.5">FLIGHT LOG</div>
            <div className="overflow-y-auto space-y-0.5 font-telemetry text-[8px]">
              {st.logs.slice(0, 8).map((l, i) => (
                <div
                  key={i}
                  className={
                    l.level === 'danger'
                      ? 'text-[#8c1e1a] font-bold'
                      : l.level === 'warn'
                      ? 'text-[#6e4400] font-bold'
                      : l.level === 'success'
                      ? 'text-[#1b5628] font-bold'
                      : 'text-[#26221c]'
                  }
                >
                  [{fmtTime(l.time)}] {l.text}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
