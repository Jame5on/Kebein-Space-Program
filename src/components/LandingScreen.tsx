import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  createLandingState,
  drawLandingScene,
  LandingInput,
  LandingSimState,
  stepLandingSim,
} from '../game/landing';
import { LandingOutcome, LandingTargetConfig } from '../game/types';

interface Props {
  bodyId: LandingTargetConfig['bodyId'];
  isCrewed: boolean;
  moonMapped: boolean;
  canAutoLand: boolean;
  onComplete: (outcome: LandingOutcome) => void;
}

export const LandingScreen: React.FC<Props> = ({
  bodyId,
  isCrewed,
  moonMapped,
  canAutoLand,
  onComplete,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<LandingSimState>(
    createLandingState(bodyId, isCrewed, moonMapped, canAutoLand)
  );
  const keysRef = useRef<Record<string, boolean>>({});
  const mouseControlsRef = useRef<LandingInput>({
    left: false,
    right: false,
    thrustUp: false,
    thrustDown: false,
    rcsLeft: false,
    rcsRight: false,
  });

  const [hud, setHud] = useState({
    vx: 0,
    vy: 0,
    alt: 180,
    fuel: 100,
    throttle: 25,
    heat: 0,
    angDeg: 0,
    autoLand: false,
    finished: false,
    outcome: null as LandingOutcome | null,
  });

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
    };
    const onUp = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);

    let raf = 0;
    let last = performance.now();
    let frame = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const sim = simRef.current;
      const k = keysRef.current;
      const m = mouseControlsRef.current;

      // Optional Gamepad polling
      let gpLeft = false;
      let gpRight = false;
      let gpUp = false;
      let gpDown = false;
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads[0];
      if (pad) {
        gpLeft = pad.axes[0] < -0.25;
        gpRight = pad.axes[0] > 0.25;
        gpUp = Boolean(pad.buttons[0]?.pressed || pad.buttons[7]?.pressed);
        gpDown = Boolean(pad.buttons[1]?.pressed || pad.buttons[6]?.pressed);
      }

      const input: LandingInput = {
        left: Boolean(k.KeyA || k.ArrowLeft || m.left || gpLeft),
        right: Boolean(k.KeyD || k.ArrowRight || m.right || gpRight),
        thrustUp: Boolean(k.KeyW || k.ArrowUp || k.ShiftLeft || k.Space || m.thrustUp || gpUp),
        thrustDown: Boolean(k.KeyS || k.ArrowDown || k.ControlLeft || m.thrustDown || gpDown),
        rcsLeft: Boolean(k.KeyQ || m.rcsLeft),
        rcsRight: Boolean(k.KeyE || m.rcsRight),
      };

      stepLandingSim(sim, input, dt);

      const c = canvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) drawLandingScene(ctx, sim, frame);
      }

      if (frame % 3 === 0 || sim.finished) {
        const col = Math.max(0, Math.min(479, Math.round(sim.x)));
        const altPx = Math.max(0, Math.round(sim.terrain[col] - (sim.y + 10)));
        setHud({
          vx: Math.round(sim.vx * 10) / 10,
          vy: Math.round(sim.vy * 10) / 10,
          alt: altPx * 4,
          fuel: Math.round(sim.fuel),
          throttle: Math.round(sim.throttle * 100),
          heat: Math.round(sim.heat),
          angDeg: Math.round((sim.ang * 180) / Math.PI),
          autoLand: sim.autoLandActive,
          finished: sim.finished,
          outcome: sim.outcome,
        });
      }

      frame += 1;
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      soundEngine.stopThrust();
    };
  }, []);

  const cfg = simRef.current.config;

  const toggleAutoLand = () => {
    if (!canAutoLand) return;
    soundEngine.playClick();
    simRef.current.autoLandActive = !simRef.current.autoLandActive;
  };

  const abortToOrbit = () => {
    soundEngine.playDecouple();
    onComplete({
      bodyId,
      result: 'abort',
      touchdownVSpeed: hud.vy,
      touchdownHSpeed: hud.vx,
      fuelRemainingPct: hud.fuel,
      usedAutoLand: simRef.current.usedAutoLand,
      scienceEarned: 25,
      notes: 'Descent aborted safely — crew returned to parking orbit with approach radar data.',
    });
  };

  return (
    <div className="flex-1 flex flex-col mac-desktop text-[#1a1713] p-3 gap-2.5 overflow-hidden">
      {/* Top Status Strip */}
      <div className="snes-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 font-mono">
        <div>
          <div className="text-[9px] text-[#4a4338] font-bold tracking-wider">
            {cfg.isRunway ? 'REUSABLE GLIDE APPROACH' : 'FINAL POWERED DESCENT SEQUENCE'}
          </div>
          <div className="text-sm font-bold text-[#1a1713]">{cfg.name}</div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#26221c]">
          <span>ALT: <b className="text-[#1a1713]">{hud.alt} m</b></span>
          <span>
            V-SPD:{' '}
            <b className={Math.abs(hud.vy) <= 5.5 ? 'text-[#1b5628]' : 'text-[#8c1e1a]'}>
              {hud.vy.toFixed(1)} m/s
            </b>
          </span>
          <span>
            H-SPD:{' '}
            <b className={Math.abs(hud.vx) <= 5 || cfg.isRunway ? 'text-[#1b5628]' : 'text-[#6e4400]'}>
              {hud.vx.toFixed(1)} m/s
            </b>
          </span>
          <span>TILT: <b className="text-[#1a1713]">{hud.angDeg}°</b></span>
          {!cfg.isRunway && (
            <span>
              FUEL:{' '}
              <b className={hud.fuel > 20 ? 'text-[#1b5628]' : 'text-[#8c1e1a]'}>{hud.fuel}%</b>
            </span>
          )}
          <span>THROTTLE: <b className="text-[#1a1713]">{hud.throttle}%</b></span>
        </div>
      </div>

      {/* Main 480x270 Fixed Internal Pixel-Art Canvas */}
      <div className="flex-1 snes-panel relative bg-black flex items-center justify-center overflow-hidden min-h-0">
        <canvas
          ref={canvasRef}
          width={480}
          height={270}
          className="pixelated w-full h-full object-contain"
        />

        {/* Touchdown Result Modal Overlay */}
        {hud.finished && hud.outcome && (
          <div className="absolute inset-x-4 bottom-4 md:inset-x-auto md:right-4 md:w-96 snes-panel-gold p-3.5 text-[#1a1713]">
            <div
              className={`font-mono text-sm font-bold ${
                hud.outcome.result === 'perfect'
                  ? 'text-[#1b5628]'
                  : hud.outcome.result === 'hard'
                  ? 'text-[#6e4400]'
                  : 'text-[#8c1e1a]'
              }`}
            >
              {hud.outcome.result === 'perfect'
                ? 'TEXTBOOK TOUCHDOWN!'
                : hud.outcome.result === 'hard'
                ? 'HARD TOUCHDOWN — CRAFT INTACT'
                : 'IMPACT CRASH — VEHICLE LOST'}
            </div>
            <p className="text-xs text-[#26221c] mt-1">{hud.outcome.notes}</p>
            <div className="mt-2 font-mono text-[10px] text-[#4a4338] font-bold flex justify-between">
              <span>V-SPD: {hud.outcome.touchdownVSpeed} m/s</span>
              <span>H-SPD: {hud.outcome.touchdownHSpeed} m/s</span>
              <span className="text-[#1a1713] font-bold">+{hud.outcome.scienceEarned} SCI</span>
            </div>
            <button
              onClick={() => {
                soundEngine.playClick();
                onComplete(hud.outcome!);
              }}
              className="snes-btn snes-btn-green w-full mt-3 py-2 font-mono text-xs font-bold cursor-pointer"
            >
              COMPLETE MISSION &amp; DEBRIEF ▶
            </button>
          </div>
        )}
      </div>

      {/* Bottom Controls Strip (Keyboard + On-Screen Mouse Buttons + Auto-Land) */}
      <div className="snes-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0 font-mono text-[10px]">
        <div className="text-[#383229] font-bold">
          {cfg.isRunway
            ? 'CONTROLS: A/D = Pitch Nose Up/Down (Flare!) · W/S = Throttle/Airbrake · Touch down smoothly on Runway 09!'
            : 'CONTROLS: A/D = Tilt · W/S or SPACE = Thrust Up/Down · Q/E = RCS Sidestep · Touch down < 5 m/s inside green zone!'}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onMouseDown={() => (mouseControlsRef.current.left = true)}
            onMouseUp={() => (mouseControlsRef.current.left = false)}
            onMouseLeave={() => (mouseControlsRef.current.left = false)}
            className="snes-btn px-2.5 py-1 cursor-pointer"
          >
            ◀ TILT L
          </button>
          <button
            onMouseDown={() => (mouseControlsRef.current.right = true)}
            onMouseUp={() => (mouseControlsRef.current.right = false)}
            onMouseLeave={() => (mouseControlsRef.current.right = false)}
            className="snes-btn px-2.5 py-1 cursor-pointer"
          >
            TILT R ▶
          </button>
          <button
            onMouseDown={() => (mouseControlsRef.current.thrustUp = true)}
            onMouseUp={() => (mouseControlsRef.current.thrustUp = false)}
            onMouseLeave={() => (mouseControlsRef.current.thrustUp = false)}
            className="snes-btn snes-btn-gold px-2.5 py-1 cursor-pointer"
          >
            ▲ THRUST+
          </button>
          <button
            onMouseDown={() => (mouseControlsRef.current.thrustDown = true)}
            onMouseUp={() => (mouseControlsRef.current.thrustDown = false)}
            onMouseLeave={() => (mouseControlsRef.current.thrustDown = false)}
            className="snes-btn px-2.5 py-1 cursor-pointer"
          >
            ▼ THRUST-
          </button>

          <button
            disabled={!canAutoLand || hud.finished}
            onClick={toggleAutoLand}
            className={`snes-btn px-3 py-1 font-bold cursor-pointer ${
              !canAutoLand
                ? 'cursor-not-allowed'
                : hud.autoLand
                ? 'snes-btn-active'
                : ''
            }`}
            title="Requires Analog/Digital Guidance Tech (-25% science)"
          >
            {canAutoLand
              ? hud.autoLand
                ? 'AUTO-LAND: ON (-25% SCI)'
                : 'AUTO-LAND COMPUTER'
              : 'AUTO-LAND (LOCKED)'}
          </button>

          {!hud.finished && (
            <button
              onClick={abortToOrbit}
              className="snes-btn snes-btn-danger px-2.5 py-1 font-bold cursor-pointer"
            >
              ABORT TO ORBIT
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
