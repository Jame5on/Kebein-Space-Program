import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { drawNewspaperIllustration } from '../game/sprites';
import { ACHIEVEMENTS } from '../game/techTree';
import { AssistLevel, CampaignState, DifficultyPreset, GameSettings, NewspaperEdition } from '../game/types';
import { VisualId } from '../render/visualRegistry';
import { NewspaperView } from './NewspaperView';
import { PixelSprite } from './PixelSprite';

// ============================================================================
// ACHIEVEMENTS TROPHY HALL (16-Bit Pixel Medals & Dark Silhouettes!)
// ============================================================================

function getAchievementMedal(id: string): VisualId {
  if (id.includes('lunar') || id.includes('jupiter') || id.includes('venus')) return 'medal_lunar';
  if (id.includes('orbit') || id.includes('station') || id.includes('satellite')) return 'medal_teal';
  return 'medal_gold';
}

export const AchievementsScreen: React.FC<{ campaign: CampaignState }> = ({ campaign }) => {
  return (
    <div className="flex-1 overflow-y-auto mac-desktop text-[#1a1713] p-3">
      <div className="max-w-5xl mx-auto space-y-3">
        <div className="snes-panel-gold p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <PixelSprite id="icon_trophy" size={34} />
            <div>
              <h1 className="font-pixel text-xs text-[#1a1713]">
                KEIBEIN NATIONAL MILESTONES &amp; TROPHY HALL
              </h1>
              <p className="text-[11px] text-[#383229] mt-1">
                Historic spaceflight firsts permanently elevate Keibein prestige, annual parliamentary grants, and front-page acclaim.
              </p>
            </div>
          </div>
          <div className="text-right font-telemetry shrink-0 bg-[#dcd4c2] border-2 border-[#1f1c17] px-3 py-1.5">
            <div className="text-lg font-bold text-[#1b5628]">
              {campaign.unlockedAchievements.length} / {ACHIEVEMENTS.length}
            </div>
            <div className="text-[9px] text-[#1a1713] font-bold">MEDALS EARNED</div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {ACHIEVEMENTS.map((ach) => {
            const done = campaign.unlockedAchievements.includes(ach.id);
            return (
              <div
                key={ach.id}
                className={`snes-panel p-3 flex items-center gap-3 ${
                  done
                    ? 'bg-[#dcd4c2] border-[#1f1c17]'
                    : 'bg-[#c3b9a4] border-[#555555] opacity-80'
                }`}
              >
                <div
                  className={`w-12 h-12 shrink-0 border-2 flex items-center justify-center ${
                    done
                      ? 'bg-[#1c1c1c] border-[#1f1c17]'
                      : 'bg-[#2a2a2a] border-[#555555]'
                  }`}
                >
                  <PixelSprite
                    id={done ? getAchievementMedal(ach.id) : 'medal_locked'}
                    size={36}
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2 font-mono">
                    <span className={`text-xs font-bold leading-snug ${done ? 'text-[#1a1713]' : 'text-[#4a4338]'}`}>
                      {ach.title}
                    </span>
                    <span className="text-[9px] text-[#383229] font-bold shrink-0 flex items-center gap-1">
                      {done && <PixelSprite id="icon_check" size={12} />}
                      +{ach.scienceReward} SCI · +{ach.prestigeReward} PRST
                    </span>
                  </div>
                  <p className="text-[11px] text-[#383229] mt-1 leading-snug">{ach.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// ILLUSTRATED NEWSPAPER ARCHIVE VIEWER
// ============================================================================

const MiniPaperArt: React.FC<{ kind: NewspaperEdition['illustration'] }> = ({ kind }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    drawNewspaperIllustration(ctx, kind);
  }, [kind]);

  return (
    <canvas
      ref={ref}
      width={160}
      height={84}
      className="w-full h-22 object-cover border-2 border-[#1f1c17] pixelated mb-2"
    />
  );
};

export const ArchiveScreen: React.FC<{ campaign: CampaignState }> = ({ campaign }) => {
  const [selected, setSelected] = useState<NewspaperEdition | null>(null);

  if (selected) {
    return (
      <NewspaperView
        edition={selected}
        primaryButtonLabel="BACK TO ARCHIVE"
        onPrimaryAction={() => setSelected(null)}
      />
    );
  }

  return (
    <div className="flex-1 overflow-y-auto mac-desktop text-[#1a1713] p-3">
      <div className="max-w-5xl mx-auto space-y-3">
        <div className="snes-panel p-3.5 flex items-center gap-3">
          <PixelSprite id="nav_chronicle" size={28} />
          <div>
            <h1 className="font-pixel text-xs text-[#1a1713]">
              THE KEIBEIN CHRONICLE — HISTORICAL ARCHIVE ({campaign.newspapers.length} EDITIONS)
            </h1>
            <p className="text-[11px] text-[#383229] mt-1">
              Every founding charter edition, special national first front page, and year-end retrospective preserved on microfiche.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {campaign.newspapers.map((ed) => (
            <button
              key={ed.id}
              onClick={() => {
                soundEngine.playClick();
                setSelected(ed);
              }}
              className="snes-panel p-3 text-left hover:bg-[#dcd4c2] cursor-pointer transition-colors flex flex-col"
            >
              <MiniPaperArt kind={ed.illustration} />
              <div className="flex items-center justify-between font-telemetry text-[9px] text-[#4a4338] font-bold">
                <span>{ed.editionTag}</span>
                <span>
                  {ed.year}-{String(ed.month).padStart(2, '0')}
                </span>
              </div>
              <div className="font-retro text-xs font-bold text-[#1a1713] mt-1 leading-snug">
                {ed.mainHeadline}
              </div>
              <p className="text-[10px] text-[#383229] mt-1 line-clamp-2">{ed.subHeadline}</p>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// SETTINGS & SAVE MANAGEMENT SCREEN
// ============================================================================

export const SettingsScreen: React.FC<{
  campaign: CampaignState;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onImportCampaign: (data: CampaignState) => void;
  onResetCampaign: (diff: DifficultyPreset) => void;
}> = ({ campaign, onUpdateSettings, onImportCampaign, onResetCampaign }) => {
  const [importText, setImportText] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const s = campaign.settings;

  const exportSave = () => {
    const json = JSON.stringify(campaign, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `keibein_space_program_${campaign.year}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Exported JSON save file!');
  };

  const handleImport = () => {
    try {
      const parsed = JSON.parse(importText) as CampaignState;
      if (parsed && typeof parsed.year === 'number' && Array.isArray(parsed.unlockedTechIds)) {
        onImportCampaign(parsed);
        setStatusMsg('Campaign imported successfully!');
        setImportText('');
      } else {
        setStatusMsg('Invalid save JSON format.');
      }
    } catch {
      setStatusMsg('Could not parse JSON — check clipboard text.');
    }
  };

  return (
    <div className="flex-1 overflow-y-auto mac-desktop text-[#1a1713] p-3">
      <div className="max-w-4xl mx-auto space-y-3">
        <div className="snes-panel p-3.5 space-y-3">
          <div className="flex items-center gap-2">
            <PixelSprite id="nav_settings" size={20} />
            <h1 className="font-pixel text-xs text-[#1a1713]">
              SYSTEM SETTINGS, ASSIST LEVEL &amp; ACCESSIBILITY
            </h1>
          </div>

          {/* Flight Computer Assist Level */}
          <div>
            <div className="font-mono text-[10px] text-[#383229] font-bold mb-1">
              FLIGHT COMPUTER ASSIST LEVEL (SWITCHABLE ANYTIME IN FLIGHT TOO)
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(['cadet', 'operator', 'director'] as AssistLevel[]).map((lv) => (
                <button
                  key={lv}
                  onClick={() => {
                    soundEngine.playClick();
                    onUpdateSettings({ assistLevel: lv });
                  }}
                  className={`snes-btn p-2 font-pixel text-[10px] cursor-pointer ${
                    s.assistLevel === lv ? 'snes-btn-active' : ''
                  }`}
                >
                  {lv.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {/* Toggles Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[11px]">
            {[
              { key: 'soundEnabled', label: '16-Bit Retro Sound Effects (SFX)', icon: 'res_sfx_on' as VisualId },
              { key: 'musicEnabled', label: 'Toggleable Chiptune Music Loops', icon: 'res_sfx_on' as VisualId },
              { key: 'colorblindPalette', label: 'Colorblind-Safe Telemetry Palette', icon: 'nav_settings' as VisualId },
              { key: 'advisorBarEnabled', label: 'Cadet Plain-English Advisor Bar', icon: 'portrait_director' as VisualId },
              { key: 'autoWarpStop', label: 'Auto-Stop Time Warp Near Reentry/Burns', icon: 'icon_clock' as VisualId },
              { key: 'hardIgnitionFailures', label: 'Hard Mode: Strict Engine Ignition Rolls', icon: 'icon_warn' as VisualId },
              { key: 'hardNoPauseDuringBurns', label: 'Hard Mode: No Pause During Engine Burns', icon: 'icon_warn' as VisualId },
              { key: 'hardLimitedMemory', label: 'Hard Mode: Authentic Script Memory Cap', icon: 'icon_bolt' as VisualId },
            ].map((item) => {
              const checked = Boolean(s[item.key as keyof GameSettings]);
              return (
                <button
                  key={item.key}
                  onClick={() => {
                    soundEngine.playClick();
                    onUpdateSettings({ [item.key]: !checked } as Partial<GameSettings>);
                  }}
                  className={`flex items-center justify-between px-3 py-2 border-2 text-left cursor-pointer rounded-[4px] ${
                    checked
                      ? 'bg-[#dcd4c2] border-[#1f1c17] text-[#1a1713] font-bold'
                      : 'bg-[#c3b9a4] border-[#555555] text-[#383229]'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <PixelSprite id={item.icon} size={14} />
                    {item.label}
                  </span>
                  <span className={checked ? 'text-[#1b5628] font-bold' : 'text-[#574f42]'}>
                    {checked ? 'ON' : 'OFF'}
                  </span>
                </button>
              );
            })}
          </div>

          {/* UI Scale */}
          <div className="flex items-center justify-between bg-[#dcd4c2] border-[1.5px] border-[#1f1c17] px-3 py-2 font-mono text-[11px] text-[#1a1713]">
            <span className="font-bold">INTERFACE TEXT SCALE</span>
            <div className="flex gap-1.5">
              {([1, 1.1] as const).map((sc) => (
                <button
                  key={sc}
                  onClick={() => onUpdateSettings({ uiScale: sc })}
                  className={`snes-btn px-2.5 py-0.5 cursor-pointer ${
                    s.uiScale === sc
                      ? 'snes-btn-active font-bold'
                      : ''
                  }`}
                >
                  {Math.round(sc * 100)}%
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Save Export / Import / Reset */}
        <div className="snes-panel p-3.5 space-y-2.5">
          <h2 className="font-pixel text-[10px] text-[#1a1713] flex items-center gap-1.5">
            <PixelSprite id="icon_save" size={16} />
            SAVE DATA EXPORT / IMPORT (AUTO-SAVED TO LOCALSTORAGE)
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              onClick={exportSave}
              className="snes-btn snes-btn-gold px-4 py-2 font-mono text-[10px] font-bold cursor-pointer flex items-center gap-1.5"
            >
              <PixelSprite id="icon_save" size={13} />
              EXPORT JSON SAVE FILE
            </button>
            <button
              onClick={() => onResetCampaign('standard')}
              className="snes-btn snes-btn-danger px-4 py-2 font-mono text-[10px] font-bold cursor-pointer flex items-center gap-1.5"
            >
              <PixelSprite id="icon_warn" size={13} />
              START FRESH 1950 CAMPAIGN
            </button>
          </div>
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Paste exported Keibein campaign JSON here to restore..."
            className="w-full h-24 bg-[#dcd4c2] border-2 border-[#1f1c17] p-2 font-mono text-[10px] text-[#1a1713] placeholder:text-[#666666]"
          />
          <button
            onClick={handleImport}
            className="snes-btn px-4 py-1.5 font-mono text-[10px] font-bold cursor-pointer"
          >
            IMPORT JSON SAVE
          </button>
          {statusMsg && <div className="font-mono text-[10px] text-[#1b5628] font-bold">{statusMsg}</div>}
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// ILLUSTRATED BEGINNER-FRIENDLY ORBITAL MECHANICS GLOSSARY
// ============================================================================

const GLOSSARY_ENTRIES: Array<{ term: string; short: string; detail: string; icon: VisualId }> = [
  {
    term: 'Delta-V (ΔV)',
    short: 'Your rocket’s total speed budget (m/s)',
    detail:
      'Think of Delta-V like a car’s driving range. Reaching Low Earth Orbit (100+ km) requires roughly 9,000–9,500 m/s of ΔV; reaching the Moon requires another ~3,150 m/s.',
    icon: 'icon_rocket',
  },
  {
    term: 'TWR (Thrust-to-Weight Ratio)',
    short: 'Whether your rocket can actually lift off the pad',
    detail:
      'If liftoff TWR is below 1.00, gravity wins and the rocket sits on the pad. Aim for 1.20–1.50 on Stage 1 for a clean climb; upper stages in space work fine even at 0.50 TWR.',
    icon: 'icon_bolt',
  },
  {
    term: 'Apoapsis (AP) & Periapsis (PE)',
    short: 'Highest and lowest points of your orbit',
    detail:
      'To stay in stable Earth orbit without falling back into the atmosphere, BOTH Apoapsis (AP) and Periapsis (PE) must be above Earth’s 100 km Karman Line.',
    icon: 'body_earth',
  },
  {
    term: 'Gravity Turn',
    short: 'Tipping smoothly eastward during ascent',
    detail:
      'Orbit isn’t just going high—it’s going sideways at ~7,800 m/s so Earth curves away beneath you! Pitch gently east after 2 km altitude, or click Cadet AUTO-ASCENT.',
    icon: 'nav_hangar',
  },
  {
    term: 'Specific Impulse (Isp)',
    short: 'Fuel efficiency of a rocket engine (seconds)',
    detail:
      'Higher Isp means more speed from the same tank of fuel. Alcohol/LOX engines (~240s) are early 1950s tech; liquid hydrogen (~440s) and Nuclear Thermal (~825s) rule deep space.',
    icon: 'res_science',
  },
  {
    term: 'Hohmann Transfer & Deep Space',
    short: 'Efficient highway between planets & Moon',
    detail:
      'Once in Earth orbit, select Moon, Venus, Mars, or Jupiter anytime you are ready and burn prograde to stretch your Apoapsis out to encounter your destination.',
    icon: 'body_moon',
  },
  {
    term: 'Life Support & Ascent Pause',
    short: 'Oxygen, Water, Food, CO2 Scrubbers & Power',
    detail:
      'During Prelaunch and powered Ascent, Keibein umbilical and launch-suit reserves prevent any Food/Water/O2 drain. Life support only begins consuming supplies once you coast into space!',
    icon: 'res_opinion',
  },
  {
    term: 'Flight Heritage & Variants',
    short: 'Budget vs Standard vs Premium + Lv0–Lv3 Upgrades',
    detail:
      'Every successful flight adds +0.5% permanent reliability (up to +8%) to the parts you flew. Failures leave a temporary -4% penalty until you run a Failure Investigation in HQ.',
    icon: 'icon_wrench',
  },
];

export const GlossaryScreen: React.FC = () => {
  return (
    <div className="flex-1 overflow-y-auto mac-desktop text-[#1a1713] p-3">
      <div className="max-w-5xl mx-auto space-y-3">
        <div className="snes-panel p-3.5 flex items-center gap-3">
          <PixelSprite id="nav_handbook" size={28} />
          <div>
            <h1 className="font-pixel text-xs text-[#1a1713]">
              KEIBEIN CADET HANDBOOK &amp; ROCKET SCIENCE GLOSSARY
            </h1>
            <p className="text-[11px] text-[#383229] mt-1">
              Plain-English explanations of real orbital physics so anyone can go from 1950 sounding shots to the Moon.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {GLOSSARY_ENTRIES.map((g) => (
            <div key={g.term} className="snes-panel p-3 flex items-start gap-3">
              <div className="w-10 h-10 bg-[#1c1c1c] border-2 border-[#1f1c17] flex items-center justify-center shrink-0">
                <PixelSprite id={g.icon} size={26} />
              </div>
              <div className="min-w-0">
                <div className="font-retro text-xs font-bold text-[#1a1713]">{g.term}</div>
                <div className="font-telemetry text-[10px] text-[#4a4338] font-bold mt-0.5">{g.short}</div>
                <p className="text-xs text-[#26221c] mt-1.5 leading-relaxed">{g.detail}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
