import React, { useEffect, useMemo, useRef } from 'react';
import { drawCrewPortrait, ensureCrewRoster, getSpeciesLabel } from '../game/crew';
import { CrewMember, FlightState } from '../game/types';

interface FlightCrewCamProps {
  flight: FlightState;
  crewRoster?: CrewMember[];
  onToggleSolar: () => void;
}

export const FlightCrewCam: React.FC<FlightCrewCamProps> = ({
  flight,
  crewRoster,
  onToggleSolar,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const roster = useMemo(() => ensureCrewRoster(crewRoster), [crewRoster]);

  const onboardMembers = useMemo(() => {
    const byId = new Map(roster.map((m) => [m.id, m]));
    const list: CrewMember[] = [];
    for (const id of flight.crewIds ?? []) {
      const m = byId.get(id);
      if (m) list.push(m);
    }
    for (const id of flight.animalIds ?? []) {
      const m = byId.get(id);
      if (m) list.push(m);
    }
    return list;
  }, [flight.animalIds, flight.crewIds, roster]);

  useEffect(() => {
    let raf = 0;
    let frame = 0;

    const render = () => {
      const c = canvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          const w = c.width;
          const h = c.height;
          ctx.imageSmoothingEnabled = false;

          const isHighG = flight.gForce > 4.5;
          const isReentry = flight.heatFlux > 0.2;
          const isInSpace = flight.altitude >= 100_000;
          const isAlert = Boolean(flight.over) || flight.co2Level > 60 || flight.batteryWh < 15;

          // Deep cockpit monitor background
          ctx.fillStyle = isReentry ? '#261110' : '#060e1a';
          ctx.fillRect(0, 0, w, h);

          if (onboardMembers.length > 0) {
            const shown = onboardMembers.slice(0, 3);
            const slotW = Math.floor((w - 8) / shown.length);
            const portraitSize = Math.min(54, slotW - 4, h - 18);

            shown.forEach((member, idx) => {
              const px = 4 + idx * slotW + Math.floor((slotW - portraitSize) / 2);
              const py = 5;

              ctx.save();
              ctx.translate(px, py);
              drawCrewPortrait(ctx, member, portraitSize, portraitSize, frame + idx * 23, {
                highG: isHighG,
                reentry: isReentry,
                inSpace: isInSpace,
                lost: Boolean(flight.over === 'crash' || flight.over === 'overheat' || flight.over === 'suffocated'),
              });
              ctx.strokeStyle = isAlert
                ? '#ff5868'
                : isReentry
                ? '#ff9838'
                : member.kind === 'animal'
                ? '#58e4be'
                : '#4874b8';
              ctx.lineWidth = 1.5;
              ctx.strokeRect(0.5, 0.5, portraitSize - 1, portraitSize - 1);
              ctx.restore();

              // Callsign / Name label below portrait
              ctx.font = 'bold 8px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.fillStyle = member.kind === 'animal' ? '#ffd038' : '#d8f4ff';
              ctx.fillText(
                member.kind === 'animal' ? member.name.toUpperCase() : member.callsign,
                px + Math.floor(portraitSize / 2),
                py + portraitSize + 10
              );
            });

            // If flying a solo bio-pioneer animal, draw live green EKG heart-rate telemetry on the right!
            if (shown.length === 1 && shown[0].kind === 'animal') {
              const gx = 74;
              const gw = w - gx - 6;
              if (gw > 45) {
                ctx.fillStyle = '#04120c';
                ctx.fillRect(gx, 6, gw, h - 14);
                ctx.strokeStyle = '#1f5440';
                ctx.strokeRect(gx + 0.5, 6.5, gw - 1, h - 15);

                ctx.font = 'bold 7px "JetBrains Mono", monospace';
                ctx.textAlign = 'left';
                ctx.fillStyle = '#58e4be';
                ctx.fillText(`${getSpeciesLabel(shown[0].species)} BIO-ECG`, gx + 4, 15);

                const bpm = flight.over
                  ? 0
                  : Math.round(
                      (shown[0].species === 'tortoise' ? 42 : shown[0].species === 'mouse' ? 320 : 112) +
                        flight.gForce * 14 +
                        Math.sin(frame * 0.1) * 4
                    );
                ctx.fillStyle = bpm === 0 ? '#ff6870' : '#48f090';
                ctx.fillText(`${bpm} BPM`, gx + 4, 25);

                // Animated EKG heartbeat trace
                ctx.strokeStyle = bpm === 0 ? '#ff5868' : '#48f090';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                const midY = 46;
                for (let x = 0; x < gw - 8; x += 2) {
                  const phase = ((x + frame * 2) % 34) / 34;
                  let dy = 0;
                  if (bpm > 0) {
                    if (phase > 0.42 && phase < 0.48) dy = -4;
                    else if (phase >= 0.48 && phase < 0.54) dy = -14;
                    else if (phase >= 0.54 && phase < 0.60) dy = 7;
                    else if (phase >= 0.66 && phase < 0.74) dy = -3;
                  }
                  if (x === 0) ctx.moveTo(gx + 4 + x, midY + dy);
                  else ctx.lineTo(gx + 4 + x, midY + dy);
                }
                ctx.stroke();
              }
            }
          } else {
            // Unmanned Telemetry Oscilloscope
            ctx.strokeStyle = 'rgba(42, 148, 108, 0.25)';
            ctx.lineWidth = 1;
            for (let gx = 16; gx < w; gx += 20) {
              ctx.beginPath();
              ctx.moveTo(gx, 0);
              ctx.lineTo(gx, h);
              ctx.stroke();
            }
            for (let gy = 14; gy < h; gy += 16) {
              ctx.beginPath();
              ctx.moveTo(0, gy);
              ctx.lineTo(w, gy);
              ctx.stroke();
            }

            ctx.strokeStyle = flight.batteryWh > 10 ? '#48f090' : '#ff5868';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            const freq = 0.08 + Math.min(0.18, flight.speed / 12_000);
            const amp = flight.batteryWh > 10 ? 11 + Math.min(10, flight.gForce * 1.4) : 2;
            for (let x = 4; x < w - 4; x += 2) {
              const y = h * 0.52 + Math.sin(x * freq + frame * 0.14) * amp;
              if (x === 4) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();

            ctx.font = 'bold 8px "JetBrains Mono", monospace';
            ctx.textAlign = 'left';
            ctx.fillStyle = '#58e4be';
            ctx.fillText('UNMANNED RADIO TELEMETRY', 8, 13);
            ctx.fillStyle = flight.batteryWh > 10 ? '#48f090' : '#ff7878';
            ctx.fillText(
              flight.batteryWh > 10 ? 'SIGNAL LOCK: NOMINAL' : 'BATTERY CRITICAL!',
              8,
              h - 6
            );
          }

          // Subtle CRT scanlines
          ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
          for (let sy = 0; sy < h; sy += 3) {
            ctx.fillRect(0, sy, w, 1);
          }
        }
      }
      frame += 1;
      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [flight, onboardMembers]);

  const battPct = Math.round((flight.batteryWh / Math.max(1, flight.maxBatteryWh)) * 100);
  const o2Pct = Math.round((flight.oxygen / Math.max(1, flight.maxOxygen)) * 100);

  return (
    <div className="snes-panel p-2 flex flex-col gap-1.5 text-[#1a1713]">
      <div className="flex items-center justify-between font-telemetry text-[8px] font-bold">
        <span className="text-[#1a1713]">
          {flight.isCrewed
            ? `CREW CAM (${flight.crewCount})`
            : flight.hasAnimal
            ? `BIO-PIONEER CAM (${flight.animalNames[0]?.toUpperCase() ?? 'ANIMAL'})`
            : 'PROBE TELEMETRY'}
        </span>
        <span
          className={
            flight.heatFlux > 0.2
              ? 'text-[#8c1e1a]'
              : flight.gForce > 4.5
              ? 'text-[#6e4400]'
              : 'text-[#1b5628]'
          }
        >
          {flight.over
            ? 'SIGNAL LOST'
            : flight.heatFlux > 0.2
            ? 'REENTRY PLASMA'
            : flight.gForce > 4.5
            ? `HIGH-G (${flight.gForce.toFixed(1)}G)`
            : 'NOMINAL'}
        </span>
      </div>

      <canvas
        ref={canvasRef}
        width={244}
        height={72}
        className="w-full h-[72px] pixelated border-2 border-[#1f1c17] bg-[#050a18]"
      />

      {/* Compact Life Support & Power Readout */}
      <div className="grid grid-cols-2 gap-1 font-telemetry text-[8px] tabular-nums">
        <div className="bg-[#dcd4c2] border border-[#1f1c17] px-1.5 py-0.5 flex justify-between">
          <span className="text-[#4a4338] font-bold">BATT</span>
          <b className={battPct < 20 ? 'text-[#8c1e1a]' : 'text-[#1b5628]'}>{battPct}%</b>
        </div>
        {flight.isCrewed ? (
          <div className="bg-[#dcd4c2] border border-[#1f1c17] px-1.5 py-0.5 flex justify-between gap-1">
            <span className="text-[#4a4338] font-bold">O₂/CO₂</span>
            <b className={o2Pct < 25 || flight.co2Level > 50 ? 'text-[#8c1e1a]' : 'text-[#1b5628]'}>
              {o2Pct}% · {Math.round(flight.co2Level)}%
            </b>
          </div>
        ) : (
          <button
            type="button"
            onClick={onToggleSolar}
            className={`snes-btn px-1.5 py-0.5 font-bold cursor-pointer ${
              flight.solarDeployed ? 'snes-btn-active' : ''
            }`}
          >
            SOLAR: {flight.solarDeployed ? 'OPEN' : 'STOW'}
          </button>
        )}
      </div>
      {flight.isCrewed && flight.lifeSupportDaysLeft !== undefined && (
        <div className="bg-[#dcd4c2] border border-[#1f1c17] px-1.5 py-0.5 flex justify-between font-telemetry text-[8px] tabular-nums">
          <span className="text-[#4a4338] font-bold">LIFE SUPPORT RESERVE</span>
          <b
            className={
              flight.lifeSupportDaysLeft < 1
                ? 'text-[#8c1e1a]'
                : flight.lifeSupportDaysLeft < 4
                ? 'text-[#6e4400]'
                : 'text-[#1b5628]'
            }
          >
            {flight.lifeSupportDaysLeft >= 10
              ? `${flight.lifeSupportDaysLeft.toFixed(1)} DAYS`
              : `${flight.lifeSupportDaysLeft.toFixed(1)}d`}
          </b>
        </div>
      )}
    </div>
  );
};
