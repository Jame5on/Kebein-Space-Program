import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { drawDawnTitleScene } from '../game/sprites';
import { DifficultyPreset } from '../game/types';
import { PixelSprite } from './PixelSprite';

interface TitleScreenProps {
  hasSavedGame: boolean;
  hasSandboxSave: boolean;
  onStartNew: (difficulty: DifficultyPreset) => void;
  onContinue: () => void;
  onEnterSandbox: (reset?: boolean) => void;
  onImportSave: (jsonText: string) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasSavedGame,
  hasSandboxSave,
  onStartNew,
  onContinue,
  onEnterSandbox,
  onImportSave,
}) => {
  const [difficulty, setDifficulty] = useState<DifficultyPreset>('standard');
  const [importErr, setImportErr] = useState<string>('');
  const fileRef = useRef<HTMLInputElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const bgCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Full-screen animated 16-bit SNES launch-at-dawn pixel backdrop (exact 1:1 square pixels, zero stretching!)
  useEffect(() => {
    const syncSize = () => {
      const container = containerRef.current;
      const cv = bgCanvasRef.current;
      if (!container || !cv) return;
      const rect = container.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const nextH = 216;
      const scale = rect.height / nextH;
      const nextW = Math.max(180, Math.round(rect.width / scale));
      if (cv.width !== nextW || cv.height !== nextH) {
        cv.width = nextW;
        cv.height = nextH;
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    if (containerRef.current) ro.observe(containerRef.current);

    let raf = 0;
    let frame = 0;
    const render = () => {
      const cv = bgCanvasRef.current;
      if (cv) {
        const ctx = cv.getContext('2d');
        if (ctx) {
          drawDawnTitleScene(ctx, cv.width, cv.height, frame);
        }
      }
      frame += 1;
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        onImportSave(String(reader.result || ''));
        setImportErr('');
      } catch {
        setImportErr('Invalid save file format.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      ref={containerRef}
      className="w-screen h-screen mac-desktop text-[#1a1713] flex items-center justify-start sm:pl-12 md:pl-16 p-5 relative overflow-hidden"
    >
      {/* Live Animated 16-Bit Launch-at-Dawn Backdrop */}
      <canvas
        ref={bgCanvasRef}
        width={384}
        height={216}
        className="absolute inset-0 w-full h-full block pixelated pointer-events-none"
      />
      {/* Warm putty scrim on left so classic 1984 Macintosh beige dialog stands out cleanly */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(168,159,141,0.72) 0%, rgba(168,159,141,0.32) 56%, rgba(26,23,19,0.08) 100%)',
        }}
      />

      <div className="relative z-10 w-full max-w-xl snes-panel-gold overflow-hidden flex flex-col">
        {/* Classic 1984 Macintosh Pinstripe Window Title Bar */}
        <div className="mac-pinstripe border-b-2 border-[#1f1c17] px-3 py-1 flex items-center justify-center">
          <span className="bg-[#dad2bf] px-3 font-pixel text-[12px] text-[#1a1713] tracking-wide">
            KEIBEIN SPACE PROGRAM
          </span>
        </div>

        <div className="p-5 sm:p-6 flex flex-col items-center text-center gap-4 bg-[#cfc6b2]">
          {/* Crisp Keibein Roundel Emblem */}
          <div className="p-1.5 bg-[#dcd4c2] border-2 border-[#1f1c17] shadow-[2px_2px_0_0_#1f1c17]">
            <PixelSprite id="icon_roundel" size={52} />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-telemetry font-semibold text-[#4a4338] tracking-wider">
              REPUBLIC OF KEIBEIN · NATIONAL SPACE DIRECTORATE · 1950–1970
            </div>
            <h1 className="font-pixel text-2xl sm:text-3xl text-[#1a1713] leading-snug text-balance">
              KEIBEIN SPACE PROGRAM
            </h1>
            <p className="font-retro text-xs text-[#2d2821] max-w-md mx-auto leading-relaxed">
              Command Keibein’s national space agency across the real Solar System. Research engines,
              manage annual budgets, fly real orbital physics, and carry Keibein to the Moon and beyond.
            </p>
          </div>

          {/* Career Difficulty Preset Selector */}
          <div className="w-full snes-inset p-3 space-y-2">
            <div className="text-[11px] text-[#1a1713] font-bold flex items-center justify-center gap-1.5">
              <PixelSprite id="icon_flag" size={13} />
              CAREER CAMPAIGN DIFFICULTY
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'story', label: 'STORY', desc: '+35% Budget · Low Failures · Cadet Assist' },
                  { id: 'standard', label: 'STANDARD', desc: 'Balanced Keibein Space Program Challenge' },
                  { id: 'director', label: 'DIRECTOR', desc: 'Tight Budget · Hard Ignition · Pro Telemetry' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick(620);
                    setDifficulty(opt.id);
                  }}
                  className={`snes-btn p-2 text-left cursor-pointer flex flex-col gap-1 ${
                    difficulty === opt.id ? 'snes-btn-active' : 'text-[#1a1713]'
                  }`}
                >
                  <span className="font-pixel text-[11px]">{opt.label}</span>
                  <span className="text-[9.5px] font-retro leading-tight opacity-90">{opt.desc}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Primary Career Actions */}
          <div className="w-full flex flex-wrap items-center justify-center gap-2.5">
            {hasSavedGame && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playOrbitFanfare();
                  onContinue();
                }}
                className="snes-btn snes-btn-green px-4 py-2 font-pixel text-[12px] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
              >
                <PixelSprite id="icon_rocket" size={14} />
                CONTINUE PROGRAM
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                soundEngine.playOrbitFanfare();
                onStartNew(difficulty);
              }}
              className="snes-btn snes-btn-gold px-4 py-2 font-pixel text-[12px] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <PixelSprite id="nav_hq" size={14} />
              NEW 1950 CAMPAIGN
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="snes-btn px-3 py-2 font-retro text-xs font-semibold text-[#1a1713] cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <PixelSprite id="icon_save" size={14} />
              IMPORT SAVE
            </button>
            <input ref={fileRef} type="file" accept=".json" onChange={handleFileChange} className="hidden" />
          </div>

          {/* Dedicated Free-for-All Sandbox Mode Card (Separate Save Slot!) */}
          <div className="w-full snes-inset p-3 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-left">
            <div className="space-y-0.5">
              <div className="font-pixel text-[12px] text-[#1a1713] flex items-center gap-1.5">
                <PixelSprite id="nav_hangar" size={13} />
                FREE-FOR-ALL SANDBOX MODE
              </div>
              <p className="text-[10.5px] font-retro text-[#3a342b] leading-snug">
                All technology unlocked · All parts &amp; facilities maxed (Lv3 / Lv4) · Unlimited funds (₭∞). Keeps your Career save separate!
              </p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playOrbitFanfare();
                  onEnterSandbox(false);
                }}
                className="snes-btn snes-btn-gold px-3.5 py-2 font-pixel text-[11px] cursor-pointer whitespace-nowrap"
              >
                {hasSandboxSave ? 'ENTER SANDBOX ▶' : 'FREE-FOR-ALL ▶'}
              </button>
              {hasSandboxSave && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick(460);
                    onEnterSandbox(true);
                  }}
                  className="snes-btn px-2 py-2 font-telemetry text-[9.5px] font-bold text-[#1a1713] cursor-pointer whitespace-nowrap"
                  title="Start a fresh Sandbox save"
                >
                  RESET
                </button>
              )}
            </div>
          </div>

          {importErr && <div className="text-xs font-bold text-[#8c1e1a]">{importErr}</div>}

          <div className="text-[10px] font-telemetry text-[#4a4338] flex flex-wrap justify-center gap-2.5">
            <span>Real Solar System (Earth · Moon · Venus · Mars)</span>
            <span>·</span>
            <span>5-Branch Tech Tree</span>
            <span>·</span>
            <span>Cadet / Operator / Flight Director</span>
          </div>
        </div>
      </div>
    </div>
  );
};
