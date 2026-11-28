import React, { useEffect, useRef } from 'react';
import { soundEngine } from '../game/audio';
import { computePlannedNavTrajectory, EARTH_ATM_HEIGHT, EARTH_R, sampleOrbitTrajectory } from '../game/physics';
import { FlightState } from '../game/types';

function fmtAltShort(m: number): string {
  if (!isFinite(m)) return 'ESC';
  if (Math.abs(m) >= 1_000_000) return `${(m / 1_000_000).toFixed(1)}Mm`;
  if (Math.abs(m) >= 10_000) return `${(m / 1000).toFixed(0)}km`;
  if (Math.abs(m) >= 1_000) return `${(m / 1000).toFixed(1)}km`;
  return `${Math.round(m)}m`;
}

// ============================================================================
// 1. TACTILE 16-BIT VERTICAL THROTTLE LEVER (ZERO FOCUS STEALING, ZERO GLITCH)
// ============================================================================
interface ThrottleLeverProps {
  throttle: number;
  fuelPct: number;
  twr: number;
  thrustKn: number;
  onSetThrottle: (val: number) => void;
}

export const ThrottleLever: React.FC<ThrottleLeverProps> = ({
  throttle,
  fuelPct,
  twr,
  thrustKn,
  onSetThrottle,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const updateFromClientY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = 1 - (clientY - rect.top) / Math.max(1, rect.height);
    const clamped = Math.max(0, Math.min(1, ratio));
    onSetThrottle(clamped);
  };

  const pct = Math.round(throttle * 100);

  return (
    <div className="snes-inset p-2 flex flex-col gap-1.5 select-none">
      <div className="flex items-center justify-between text-[9px] font-bold">
        <span className="text-[#1a1713]">THROTTLE</span>
        <span className="font-telemetry text-[#1a1713]">{pct}%</span>
      </div>

      <div className="flex gap-2 items-stretch">
        {/* Vertical Tactile Track */}
        <div
          ref={trackRef}
          role="slider"
          aria-label="Engine Throttle"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          onPointerDown={(e) => {
            e.preventDefault();
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromClientY(e.clientY);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            updateFromClientY(e.clientY);
          }}
          onPointerUp={(e) => {
            if (draggingRef.current) {
              draggingRef.current = false;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // ignore if already released
              }
            }
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
          className="relative w-11 h-28 bg-[#c3b9a4] border-2 border-[#1f1c17] cursor-ns-resize touch-none shrink-0"
        >
          {/* Tick marks */}
          {[0, 25, 50, 75, 100].map((t) => (
            <div
              key={t}
              className="absolute inset-x-0 border-t border-[#1f1c17]/30 pointer-events-none"
              style={{ bottom: `${t}%` }}
            />
          ))}
          {/* Fill bar */}
          <div
            className="absolute inset-x-1 bottom-0.5 pointer-events-none"
            style={{
              height: `calc(${pct}% - 4px)`,
              minHeight: pct > 0 ? 3 : 0,
              background:
                pct > 85
                  ? 'linear-gradient(to top, #333333, #8c1414)'
                  : 'linear-gradient(to top, #222222, #555555)',
            }}
          />
          {/* Tactile Macintosh Lever Handle */}
          <div
            className="absolute -left-1 -right-1 h-3.5 bg-[#dcd4c2] border-2 border-[#1f1c17] shadow-[0_2px_0_#000] pointer-events-none flex items-center justify-center"
            style={{ bottom: `calc(${pct}% - 7px)` }}
          >
            <div className="w-5 h-0.5 bg-black" />
          </div>
        </div>

        {/* Quick Preset Buttons + Fuel/TWR Readout */}
        <div className="flex-1 flex flex-col justify-between gap-1 font-telemetry text-[9px]">
          <div className="grid grid-cols-1 gap-1">
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onSetThrottle(1);
              }}
              className={`snes-btn py-1 px-1.5 font-bold cursor-pointer text-[9px] ${
                pct >= 98 ? 'snes-btn-active' : ''
              }`}
            >
              MAX (Z)
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onSetThrottle(0.5);
              }}
              className={`snes-btn py-1 px-1.5 font-bold cursor-pointer text-[9px] ${
                pct >= 46 && pct <= 54 ? 'snes-btn-active' : ''
              }`}
            >
              HALF 50%
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onSetThrottle(0);
              }}
              className={`snes-btn py-1 px-1.5 font-bold cursor-pointer text-[9px] ${
                pct === 0 ? 'snes-btn-danger' : ''
              }`}
            >
              CUT (X)
            </button>
          </div>

          <div className="pt-0.5 space-y-0.5 border-t border-[#1f1c17]/30">
            <div className="flex justify-between text-[8px]">
              <span className="text-[#4a4338] font-bold">FUEL</span>
              <span className={fuelPct < 15 ? 'text-[#8c1e1a] font-bold' : 'text-[#1b5628] font-bold'}>
                {fuelPct}%
              </span>
            </div>
            <div className="h-2 bg-[#dcd4c2] border border-[#1f1c17]">
              <div
                className="h-full"
                style={{
                  width: `${fuelPct}%`,
                  backgroundColor: fuelPct < 15 ? '#8c1414' : '#145c28',
                }}
              />
            </div>
            <div className="flex justify-between text-[8px] text-[#383229] font-bold">
              <span>TWR {twr.toFixed(2)}</span>
              <span>{Math.round(thrustKn)}kN</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. 16-BIT ANALOG NAVBALL / ARTIFICIAL HORIZON
// ============================================================================
interface NavballDialProps {
  flight: FlightState;
}

export const NavballDial: React.FC<NavballDialProps> = ({ flight }) => {
  const r = Math.hypot(flight.x, flight.y) || EARTH_R;
  const localUpAng = Math.atan2(flight.x, flight.y);
  // Rocket pitch relative to local vertical (0 = straight up, +90 = East horizon, -90 = West horizon)
  let relAng = flight.ang - localUpAng;
  while (relAng > Math.PI) relAng -= Math.PI * 2;
  while (relAng < -Math.PI) relAng += Math.PI * 2;
  const relDeg = (relAng * 180) / Math.PI;
  // Pitch above horizon: +90 = straight up, 0 = horizon
  const pitchFromHorizon = Math.round(90 - Math.abs(relDeg));

  // Prograde angle relative to rocket nose
  const spd = Math.hypot(flight.vx, flight.vy);
  let proOffsetDeg: number | null = null;
  let retOffsetDeg: number | null = null;
  if (spd > 5) {
    const proAng = Math.atan2(flight.vx, flight.vy);
    let dPro = proAng - flight.ang;
    while (dPro > Math.PI) dPro -= Math.PI * 2;
    while (dPro < -Math.PI) dPro += Math.PI * 2;
    proOffsetDeg = (dPro * 180) / Math.PI;

    let dRet = proAng + Math.PI - flight.ang;
    while (dRet > Math.PI) dRet -= Math.PI * 2;
    while (dRet < -Math.PI) dRet += Math.PI * 2;
    retOffsetDeg = (dRet * 180) / Math.PI;
  }

  const inSpace = flight.altitude > 70_000;
  const skyColor = inSpace ? '#0a1430' : '#1b5da8';
  const groundColor = '#6b4426';

  // Clamp marker positions into navball circle (radius 30)
  const markerPos = (offsetDeg: number) => {
    const rad = (offsetDeg * Math.PI) / 180;
    const dist = Math.min(28, (Math.abs(offsetDeg) / 90) * 28);
    const x = 44 + Math.sin(rad) * dist;
    const y = 44 - Math.cos(rad) * (Math.abs(offsetDeg) > 90 ? -12 : 12);
    return { x, y, visible: Math.abs(offsetDeg) < 115 };
  };

  const proPos = proOffsetDeg !== null ? markerPos(proOffsetDeg) : null;
  const retPos = retOffsetDeg !== null ? markerPos(retOffsetDeg) : null;

  // Guided Co-Pilot maneuver heading marker (cyan diamond on navball)
  let navOffsetDeg: number | null = null;
  if (
    flight.program === 'NAV_GUIDE' &&
    flight.navGuide &&
    flight.navGuide.desiredLocalAngle !== null
  ) {
    let dNav = flight.navGuide.desiredLocalAngle - relAng;
    while (dNav > Math.PI) dNav -= Math.PI * 2;
    while (dNav < -Math.PI) dNav += Math.PI * 2;
    navOffsetDeg = (dNav * 180) / Math.PI;
  }
  const navPos = navOffsetDeg !== null ? markerPos(navOffsetDeg) : null;

  return (
    <div className="snes-inset p-2 flex flex-col items-center gap-1">
      <div className="w-full flex items-center justify-between text-[9px] font-bold">
        <span className="text-[#1a1713]">NAVBALL</span>
        <span className="font-telemetry text-[#1a1713]">
          {pitchFromHorizon >= 0 ? `+${pitchFromHorizon}°` : `${pitchFromHorizon}°`}
        </span>
      </div>

      <svg width="88" height="88" viewBox="0 0 88 88" className="block">
        <defs>
          <clipPath id="navball-clip">
            <circle cx="44" cy="44" r="36" />
          </clipPath>
        </defs>

        {/* Outer 1984 Macintosh beige bezel */}
        <circle cx="44" cy="44" r="41" fill="#c3b9a4" stroke="#1f1c17" strokeWidth="2" />
        <circle cx="44" cy="44" r="37" fill="#060916" stroke="#000000" strokeWidth="1" />

        {/* Rotating horizon hemisphere */}
        <g clipPath="url(#navball-clip)">
          <g transform={`rotate(${-relDeg} 44 44)`}>
            {/* Sky upper half */}
            <rect x="-20" y="-20" width="128" height="64" fill={skyColor} />
            {/* Ground lower half */}
            <rect x="-20" y="44" width="128" height="64" fill={groundColor} />
            {/* Horizon line */}
            <line x1="-20" y1="44" x2="108" y2="44" stroke="#ffffff" strokeWidth="2" />
            {/* Pitch ladder */}
            <line x1="30" y1="26" x2="58" y2="26" stroke="#88d0ff" strokeWidth="1" />
            <line x1="35" y1="14" x2="53" y2="14" stroke="#88d0ff" strokeWidth="1" />
            <line x1="30" y1="62" x2="58" y2="62" stroke="#f0b880" strokeWidth="1" />
            {/* Zenith dot */}
            <circle cx="44" cy="8" r="2.5" fill="#48f090" />
            {/* East / West labels */}
            <text x="64" y="41" fill="#f4c842" fontSize="7" fontFamily="monospace" fontWeight="bold">
              E
            </text>
            <text x="17" y="41" fill="#9cb0e4" fontSize="7" fontFamily="monospace" fontWeight="bold">
              W
            </text>
          </g>

          {/* Prograde marker (green circle) */}
          {proPos && proPos.visible && (
            <g transform={`translate(${proPos.x}, ${proPos.y})`}>
              <circle cx="0" cy="0" r="4.5" fill="none" stroke="#48f090" strokeWidth="1.6" />
              <circle cx="0" cy="0" r="1.2" fill="#48f090" />
              <line x1="-7" y1="0" x2="-4.5" y2="0" stroke="#48f090" strokeWidth="1.3" />
              <line x1="4.5" y1="0" x2="7" y2="0" stroke="#48f090" strokeWidth="1.3" />
              <line x1="0" y1="-7" x2="0" y2="-4.5" stroke="#48f090" strokeWidth="1.3" />
            </g>
          )}

          {/* Retrograde marker (amber X) */}
          {retPos && retPos.visible && (
            <g transform={`translate(${retPos.x}, ${retPos.y})`}>
              <circle cx="0" cy="0" r="4.5" fill="none" stroke="#ff9848" strokeWidth="1.5" />
              <line x1="-3" y1="-3" x2="3" y2="3" stroke="#ff9848" strokeWidth="1.4" />
              <line x1="3" y1="-3" x2="-3" y2="3" stroke="#ff9848" strokeWidth="1.4" />
            </g>
          )}

          {/* Guided Navigation Burn Target marker (cyan diamond) */}
          {navPos && navPos.visible && (
            <g transform={`translate(${navPos.x}, ${navPos.y})`}>
              <polygon
                points="0,-5.5 5.5,0 0,5.5 -5.5,0"
                fill="rgba(56, 224, 255, 0.2)"
                stroke="#38e0ff"
                strokeWidth="1.6"
              />
              <circle cx="0" cy="0" r="1.4" fill="#38e0ff" />
            </g>
          )}
        </g>

        {/* Fixed Nose Reticle */}
        <path
          d="M 28 44 L 38 44 L 44 49 L 50 44 L 60 44"
          fill="none"
          stroke="#f4c842"
          strokeWidth="2.2"
          strokeLinejoin="miter"
        />
        <circle cx="44" cy="44" r="1.8" fill="#fff090" />
      </svg>

      <div className="w-full flex justify-between text-[8px] font-telemetry text-[#383229] font-bold">
        <span>
          <span className="text-[#1b5628]">○</span> PRO
        </span>
        <span>
          <span className="text-[#8c1e1a]">✕</span> RET
        </span>
        <span className="text-[#1a1713]">
          {r > EARTH_R + 1000 ? `${flight.orbit.flightPathAngleDeg.toFixed(0)}°FPA` : 'PAD'}
        </span>
      </div>
    </div>
  );
};

// ============================================================================
// 3. COMPACT ANALOG DIALS ROW (SPEED/MACH, G-LOAD, HULL TEMP)
// ============================================================================
interface SingleDialProps {
  label: string;
  valueText: string;
  subText: string;
  ratio: number; // 0..1
  warnRatio?: number;
  accentColor: string;
}

const SingleAnalogDial: React.FC<SingleDialProps> = ({
  label,
  valueText,
  subText,
  ratio,
  warnRatio = 0.78,
  accentColor,
}) => {
  const clamped = Math.max(0, Math.min(1, ratio));
  // Sweep from -130deg to +130deg
  const angleDeg = -130 + clamped * 260;
  const isDanger = clamped >= warnRatio;
  const needleCol = isDanger ? '#8c1414' : accentColor;

  return (
    <div className="snes-inset p-1.5 flex flex-col items-center">
      <div className="text-[8px] font-bold text-[#383229] tracking-wider">{label}</div>
      <svg width="62" height="46" viewBox="0 0 62 46" className="block -mt-0.5">
        {/* Dial arc background */}
        <path
          d="M 10 39 A 24 24 0 1 1 52 39"
          fill="none"
          stroke="#b0a692"
          strokeWidth="4"
          strokeLinecap="butt"
        />
        {/* Danger red zone on upper right */}
        <path
          d="M 48 18 A 24 24 0 0 1 52 39"
          fill="none"
          stroke="#a82824"
          strokeWidth="4"
        />
        {/* Needle */}
        <g transform={`rotate(${angleDeg} 31 32)`}>
          <line x1="31" y1="32" x2="31" y2="11" stroke={needleCol} strokeWidth="2.2" />
        </g>
        <circle cx="31" cy="32" r="3.2" fill="#dcd4c2" stroke="#1f1c17" strokeWidth="1.4" />
      </svg>
      <div
        className={`font-telemetry text-[10px] font-bold -mt-1.5 ${
          isDanger ? 'text-[#8c1e1a]' : 'text-[#1a1713]'
        }`}
      >
        {valueText}
      </div>
      <div className="font-telemetry text-[8px] text-[#4a4338]">{subText}</div>
    </div>
  );
};

export const AnalogDialsRow: React.FC<{ flight: FlightState }> = ({ flight }) => {
  const tempRatio = (flight.hullTemp - 280) / Math.max(1, flight.maxHullTemp - 280);
  const gRatio = flight.gForce / 12;
  const spdRatio = Math.min(1, flight.speed / 8500);

  return (
    <div className="grid grid-cols-3 gap-1.5">
      <SingleAnalogDial
        label="SPEED"
        valueText={`${Math.round(flight.speed)}`}
        subText={flight.altitude < 70_000 ? `M${flight.mach.toFixed(1)}` : 'm/s'}
        ratio={spdRatio}
        warnRatio={0.95}
        accentColor="#145c28"
      />
      <SingleAnalogDial
        label="G-LOAD"
        valueText={`${flight.gForce.toFixed(1)}G`}
        subText={`${flight.dynamicPressureKpa.toFixed(0)}kPa`}
        ratio={gRatio}
        warnRatio={0.68}
        accentColor="#000000"
      />
      <SingleAnalogDial
        label="HEAT"
        valueText={`${Math.round(flight.hullTemp)}K`}
        subText={`/${flight.maxHullTemp}K`}
        ratio={tempRatio}
        warnRatio={0.7}
        accentColor="#6e4400"
      />
    </div>
  );
};

// ============================================================================
// 3b. 16-BIT ATMOSPHERIC ALTITUDE GAUGE (LOGARITHMIC ALTIMETER + V/S)
// ============================================================================
function fmtAltitudeFull(m: number): string {
  if (!isFinite(m)) return 'ESCAPE';
  if (Math.abs(m) >= 1_000_000) return `${(m / 1_000_000).toFixed(2)} Mm`;
  if (Math.abs(m) >= 10_000) return `${(m / 1000).toFixed(1)} km`;
  if (Math.abs(m) >= 1_000) return `${(m / 1000).toFixed(2)} km`;
  return `${Math.round(m)} m`;
}

export const AltitudeGauge: React.FC<{ flight: FlightState }> = ({ flight }) => {
  const alt = Math.max(0, flight.altitude);
  // Smooth piecewise progress across key atmospheric & orbital milestones:
  // 0..12km (0..22%), 12..50km (22..44%), 50..100km Karman (44..66%), 100..500km LEO (66..86%), 500km..5Mm+ (86..100%)
  let pct = 0;
  if (alt <= 12_000) {
    pct = (alt / 12_000) * 22;
  } else if (alt <= 50_000) {
    pct = 22 + ((alt - 12_000) / 38_000) * 22;
  } else if (alt <= 100_000) {
    pct = 44 + ((alt - 50_000) / 50_000) * 22;
  } else if (alt <= 500_000) {
    pct = 66 + ((alt - 100_000) / 400_000) * 20;
  } else {
    pct = 86 + Math.min(14, (Math.log10(alt / 500_000) / 2.2) * 14);
  }
  const clampedPct = Math.max(0, Math.min(100, pct));
  const vs = Math.round(flight.verticalSpeed);
  const vsColor = vs > 5 ? '#145c28' : vs < -5 ? '#8c1414' : '#333333';
  const vsArrow = vs > 5 ? '▲' : vs < -5 ? '▼' : '▬';

  return (
    <div className="snes-inset p-2 flex flex-col gap-1">
      <div className="flex items-center justify-between text-[9px] font-bold">
        <span className="text-[#1a1713]">ALTIMETER</span>
        <span className="font-telemetry text-[11px] text-[#1a1713]">{fmtAltitudeFull(alt)}</span>
      </div>

      {/* Atmospheric Layer Scale Bar */}
      <div className="relative h-4 border-2 border-[#1f1c17] overflow-hidden flex">
        <div className="h-full bg-[#4ca8f0]" style={{ width: '22%' }} title="Troposphere (0–12 km)" />
        <div className="h-full bg-[#2466c4]" style={{ width: '22%' }} title="Stratosphere (12–50 km)" />
        <div className="h-full bg-[#152a72]" style={{ width: '22%' }} title="Mesosphere (50–100 km)" />
        <div className="h-full bg-[#070b1e]" style={{ width: '34%' }} title="Space (100 km+)" />

        {/* Karman Line (100 km) crisp divider */}
        <div
          className="absolute top-0 bottom-0 w-[2px] bg-[#48f090] pointer-events-none"
          style={{ left: '66%' }}
          title="100 km Karman Space Line"
        />

        {/* Altitude Needle */}
        <div
          className="absolute top-0 bottom-0 w-1.5 bg-[#f4c842] border-x border-[#1f1c17] pointer-events-none"
          style={{ left: `calc(${clampedPct}% - 3px)` }}
        />
      </div>

      {/* Milestone Labels + Vertical Speed */}
      <div className="flex items-center justify-between font-telemetry text-[8px]">
        <div className="flex items-center gap-2 text-[#4a4338] font-bold">
          <span>0</span>
          <span>12k</span>
          <span className="text-[#1b5628] font-bold">100k</span>
          <span>SPACE</span>
        </div>
        <span style={{ color: vsColor }} className="font-bold">
          {vsArrow} {vs >= 0 ? `+${vs}` : vs} m/s
        </span>
      </div>
    </div>
  );
};

// ============================================================================
// 4. LIVE MINI ORBIT SCOPE (16-BIT CRT RADAR WITH REAL TRAJECTORY + AP/PE)
// ============================================================================
interface MiniOrbitScopeProps {
  flight: FlightState;
  onOpenSolarMap: () => void;
}

export const MiniOrbitScope: React.FC<MiniOrbitScopeProps> = ({ flight, onOpenSolarMap }) => {
  const scopeRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = scopeRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const w = c.width;
    const h = c.height;
    const cx = w / 2;
    const cy = h / 2;

    // Clear CRT background
    ctx.fillStyle = '#04110c';
    ctx.fillRect(0, 0, w, h);

    // Subtle radar crosshairs & range rings
    ctx.strokeStyle = 'rgba(72, 240, 144, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, 0);
    ctx.lineTo(cx, h);
    ctx.moveTo(0, cy);
    ctx.lineTo(w, cy);
    ctx.stroke();

    // Auto-scale scope to keep Earth + Spacecraft + Apoapsis + Planned Target clearly visible
    const rShip = Math.hypot(flight.x, flight.y);
    const apR = isFinite(flight.orbit.ap)
      ? Math.min(EARTH_R * 6, EARTH_R + Math.max(0, flight.orbit.ap))
      : rShip * 1.4;
    const plannedTargetR =
      flight.program === 'NAV_GUIDE' &&
      flight.navGuide?.kind === 'custom_orbit' &&
      flight.navGuide.targetAltM !== undefined
        ? Math.min(EARTH_R * 6, EARTH_R + flight.navGuide.targetAltM)
        : 0;
    const maxWorldR = Math.max(EARTH_R * 1.32, rShip * 1.18, apR * 1.12, plannedTargetR * 1.12);
    const scale = (Math.min(w, h) * 0.44) / maxWorldR;

    const toPx = (wx: number, wy: number) => ({
      px: cx + wx * scale,
      py: cy - wy * scale,
    });

    const earthPx = Math.max(12, EARTH_R * scale);
    const karmanPx = (EARTH_R + EARTH_ATM_HEIGHT) * scale;

    // Dashed 100 km Karman Atmosphere ring
    ctx.save();
    ctx.strokeStyle = 'rgba(110, 210, 255, 0.45)';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(earthPx + 2.5, karmanPx), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Earth disk
    ctx.fillStyle = '#154e8c';
    ctx.beginPath();
    ctx.arc(cx, cy, earthPx, 0, Math.PI * 2);
    ctx.fill();

    // Simple 16-bit land blobs inside Earth
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, earthPx, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#2d8a4e';
    ctx.fillRect(cx - earthPx * 0.65, cy - earthPx * 0.55, earthPx * 0.55, earthPx * 0.45);
    ctx.fillRect(cx + earthPx * 0.1, cy - earthPx * 0.35, earthPx * 0.6, earthPx * 0.5);
    ctx.fillRect(cx - earthPx * 0.2, cy + earthPx * 0.15, earthPx * 0.45, earthPx * 0.4);
    ctx.restore();

    ctx.strokeStyle = '#62b8ff';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, earthPx, 0, Math.PI * 2);
    ctx.stroke();

    // Real Keplerian trajectory
    const traj = sampleOrbitTrajectory(
      flight.x,
      flight.y,
      flight.vx,
      flight.vy,
      flight.orbit,
      maxWorldR * 1.25,
      96
    );
    if (traj.points.length >= 2) {
      ctx.strokeStyle = flight.orbitAchieved
        ? '#48f090'
        : flight.orbit.escaping
        ? '#f4c842'
        : '#58c8ff';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let i = 0; i < traj.points.length; i++) {
        const pt = toPx(traj.points[i].x, traj.points[i].y);
        if (i === 0) ctx.moveTo(pt.px, pt.py);
        else ctx.lineTo(pt.px, pt.py);
      }
      if (traj.closed) ctx.closePath();
      ctx.stroke();

      // Impact X if suborbital
      if (traj.impactPoint) {
        const imp = toPx(traj.impactPoint.x, traj.impactPoint.y);
        ctx.strokeStyle = '#ff5868';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(imp.px - 3, imp.py - 3);
        ctx.lineTo(imp.px + 3, imp.py + 3);
        ctx.moveTo(imp.px + 3, imp.py - 3);
        ctx.lineTo(imp.px - 3, imp.py + 3);
        ctx.stroke();
      }
    }

    // Plot AP and PE markers when meaningful
    if (!flight.orbit.escaping && flight.orbit.ap > 5_000) {
      const wArg = flight.orbit.argPeriapsis;
      const apRad = EARTH_R + flight.orbit.ap;
      const apPt = toPx(-apRad * Math.cos(wArg), -apRad * Math.sin(wArg));
      ctx.fillStyle = '#58e8ff';
      ctx.fillRect(apPt.px - 2.5, apPt.py - 2.5, 5, 5);
      ctx.font = 'bold 8px monospace';
      ctx.fillText('AP', apPt.px + 4, apPt.py + 3);

      if (flight.orbit.pe > 0) {
        const peRad = EARTH_R + flight.orbit.pe;
        const pePt = toPx(peRad * Math.cos(wArg), peRad * Math.sin(wArg));
        ctx.fillStyle = '#f4c842';
        ctx.fillRect(pePt.px - 2.5, pePt.py - 2.5, 5, 5);
        ctx.fillText('PE', pePt.px + 4, pePt.py + 3);
      }
    }

    // Guided Navigation Planned Keplerian Trajectory, Target Ring & Nodes on CRT Mini Scope
    if (flight.program === 'NAV_GUIDE' && flight.navGuide) {
      const planned = computePlannedNavTrajectory(flight);
      if (planned) {
        if (planned.targetOrbitRadiusM) {
          const targetPx = planned.targetOrbitRadiusM * scale;
          if (targetPx > earthPx + 1 && targetPx < Math.max(w, h) * 1.4) {
            ctx.save();
            ctx.strokeStyle = 'rgba(56, 224, 255, 0.55)';
            ctx.lineWidth = 1.1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.arc(cx, cy, targetPx, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }
        if (planned.points.length >= 2) {
          ctx.save();
          ctx.strokeStyle = planned.color;
          ctx.lineWidth = 1.5;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          const p0 = toPx(planned.points[0].x, planned.points[0].y);
          ctx.moveTo(p0.px, p0.py);
          for (let i = 1; i < planned.points.length; i++) {
            const pt = toPx(planned.points[i].x, planned.points[i].y);
            ctx.lineTo(pt.px, pt.py);
          }
          ctx.stroke();
          ctx.restore();
        }
        if (planned.burnNode) {
          const bPt = toPx(planned.burnNode.x, planned.burnNode.y);
          if (bPt.px >= 0 && bPt.px <= w && bPt.py >= 0 && bPt.py <= h) {
            ctx.fillStyle = '#f4c842';
            ctx.fillRect(bPt.px - 2.5, bPt.py - 2.5, 5, 5);
          }
        }
        if (planned.arrivalNode) {
          const aPt = toPx(planned.arrivalNode.x, planned.arrivalNode.y);
          if (aPt.px >= 0 && aPt.px <= w && aPt.py >= 0 && aPt.py <= h) {
            ctx.strokeStyle = planned.color;
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.moveTo(aPt.px - 3.5, aPt.py);
            ctx.lineTo(aPt.px + 3.5, aPt.py);
            ctx.moveTo(aPt.px, aPt.py - 3.5);
            ctx.lineTo(aPt.px, aPt.py + 3.5);
            ctx.stroke();
          }
        }
      }
    }

    // Spacecraft dot
    const shipPt = toPx(flight.x, flight.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(shipPt.px, shipPt.py, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f4c842';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Status corner badge
    ctx.font = 'bold 8px monospace';
    ctx.fillStyle =
      flight.program === 'NAV_GUIDE'
        ? '#38e0ff'
        : flight.orbitAchieved
        ? '#48f090'
        : '#78d0ff';
    ctx.fillText(
      flight.program === 'NAV_GUIDE' && flight.navGuide
        ? `NAV → ${flight.navGuide.label.slice(0, 14)}`
        : flight.orbitAchieved
        ? 'ORBIT · CLICK MAP'
        : flight.orbit.escaping
        ? 'ESCAPE'
        : 'SUBORBITAL',
      6,
      11
    );
  });

  return (
    <div className="snes-crt p-1.5 flex flex-col gap-1 text-[#1a1713]">
      <div className="flex items-center justify-between text-[9px] font-bold">
        <span className="text-[#1a1713]">ORBIT SCOPE</span>
        <button
          type="button"
          onClick={() => {
            soundEngine.playClick();
            onOpenSolarMap();
          }}
          className="snes-btn px-1.5 py-0.5 text-[8px] cursor-pointer"
        >
          FULL MAP (M)
        </button>
      </div>

      <canvas
        ref={scopeRef}
        width={220}
        height={118}
        onClick={() => {
          soundEngine.playClick();
          onOpenSolarMap();
        }}
        className="w-full h-[118px] border-2 border-[#1f1c17] cursor-pointer block pixelated"
      />

      <div className="grid grid-cols-3 gap-1 font-telemetry text-[9px] text-center">
        <div className="bg-[#dcd4c2] border border-[#1f1c17] py-0.5">
          <div className="text-[7px] text-[#4a4338] font-bold">AP</div>
          <div className={flight.orbit.ap >= EARTH_ATM_HEIGHT ? 'text-[#1b5628] font-bold' : 'text-[#6e4400] font-bold'}>
            {fmtAltShort(flight.orbit.ap)}
          </div>
        </div>
        <div className="bg-[#dcd4c2] border border-[#1f1c17] py-0.5">
          <div className="text-[7px] text-[#4a4338] font-bold">PE</div>
          <div className={flight.orbit.pe >= EARTH_ATM_HEIGHT ? 'text-[#1b5628] font-bold' : 'text-[#8c1e1a] font-bold'}>
            {fmtAltShort(flight.orbit.pe)}
          </div>
        </div>
        <div className="bg-[#dcd4c2] border border-[#1f1c17] py-0.5">
          <div className="text-[7px] text-[#4a4338] font-bold">T-AP</div>
          <div className="text-[#1a1713] font-bold">
            {flight.orbit.escaping
              ? '--'
              : `${Math.max(0, Math.round(flight.orbit.timeToAp))}s`}
          </div>
        </div>
      </div>
    </div>
  );
};
