import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { PART_MAP } from '../game/catalog';
import { CampaignState, GameScreen } from '../game/types';
import { CampusHotspot, drawHqCampusScene, FacilityId } from '../render/facilitySprites';
import { PartThumbnail } from './PartThumbnail';
import { PixelSprite } from './PixelSprite';

interface ProgramHQProps {
  campaign: CampaignState;
  onNavigate: (screen: GameScreen) => void;
  onOpenSolarMap: (bodyId?: string) => void;
  onAdvanceYear: () => void;
  onInvestigatePart: (partId: string) => void;
}

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export const ProgramHQ: React.FC<ProgramHQProps> = ({
  campaign,
  onNavigate,
  onOpenSolarMap,
  onAdvanceYear,
  onInvestigatePart,
}) => {
  const [wizardGoal, setWizardGoal] = useState<'sounding' | 'orbit' | 'moon_flyby' | 'moon_land' | 'venus'>('sounding');
  const [hoveredFacility, setHoveredFacility] = useState<FacilityId | null>(null);
  const campusWrapRef = useRef<HTMLDivElement | null>(null);
  const campusCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hotspotsRef = useRef<CampusHotspot[]>([]);

  // Live animated 16-bit Keibein Space Campus scene (exact 1:1 square pixels, zero horizontal stretching!)
  useEffect(() => {
    const syncSize = () => {
      const wrap = campusWrapRef.current;
      const cv = campusCanvasRef.current;
      if (!wrap || !cv) return;
      const rect = wrap.getBoundingClientRect();
      if (rect.width < 10 || rect.height < 10) return;
      const nextH = 128;
      const scale = rect.height / nextH;
      const nextW = Math.max(360, Math.round(rect.width / scale));
      if (cv.width !== nextW || cv.height !== nextH) {
        cv.width = nextW;
        cv.height = nextH;
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    if (campusWrapRef.current) ro.observe(campusWrapRef.current);

    let raf = 0;
    let frame = 0;
    const render = () => {
      const cv = campusCanvasRef.current;
      if (cv) {
        const ctx = cv.getContext('2d');
        if (ctx) {
          hotspotsRef.current = drawHqCampusScene(
            ctx,
            cv.width,
            cv.height,
            campaign.infrastructure,
            frame,
            hoveredFacility
          );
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
  }, [campaign.infrastructure, hoveredFacility]);

  const getCampusCoords = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const cv = campusCanvasRef.current;
    if (!cv) return { x: -1, y: -1 };
    const rect = cv.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * cv.width,
      y: ((e.clientY - rect.top) / rect.height) * cv.height,
    };
  };

  const handleCampusMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCampusCoords(e);
    const hit = hotspotsRef.current.find(
      (h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h
    );
    setHoveredFacility(hit ? hit.id : null);
  };

  const handleCampusClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const { x, y } = getCampusCoords(e);
    const hit = hotspotsRef.current.find(
      (h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h
    );
    if (hit) {
      soundEngine.playClick(700);
      onNavigate(hit.action);
    }
  };

  const pendingInvestigations = Object.entries(campaign.partProgress)
    .filter(([, p]) => p.investigationPending)
    .map(([id, prog]) => ({ id, part: PART_MAP[id], prog }))
    .filter((x) => Boolean(x.part));

  const wizardMap = {
    sounding: {
      title: 'Experimental Sounding Flights',
      bodySprite: 'body_earth' as const,
      checklist: [
        'Build from scratch: Nosecone + Tank(s) + Wren-A + Aero Fins',
        'Drop a Battery & Gyro Computer inside your Nosecone bay',
        'Tune fuel load so Liftoff TWR >= 1.15, log test data & chase 100 km!',
      ],
    },
    orbit: {
      title: 'Low Earth Orbit (100+ km)',
      bodySprite: 'body_earth' as const,
      checklist: [
        'Build a multi-stage rocket using Decouplers & higher-impulse engines',
        'Design a 2- or 3-stage launcher with ~9,200+ m/s total ΔV',
        'Execute a smooth gravity turn East and circularize Pe >= 100 km',
      ],
    },
    moon_flyby: {
      title: 'Lunar Flyby Mission',
      bodySprite: 'body_moon' as const,
      checklist: [
        'Reach 200 km LEO with an upper transfer stage still fueled',
        'Burn prograde +3,150 m/s toward the Moon whenever ready',
        'Gather Cislunar & Lunar Flyby Science',
      ],
    },
    moon_land: {
      title: 'Crewed Lunar Landing',
      bodySprite: 'body_moon' as const,
      checklist: [
        'Research Heavy Lift, Multi-Crew Capsule & Lunar Lander tech',
        'Bonus: Map the Moon with a Surveyor Orbiter first',
        'Enter Lunar Encounter & descend safely in the Landing Minigame!',
      ],
    },
    venus: {
      title: 'Venus / Mars Probe Flyby',
      bodySprite: 'body_venus' as const,
      checklist: [
        'Launch anytime your rocket is ready — no launch windows required',
        'Pack a deep-space Probe + Deep Dish & RTG/Solar power',
        'Accelerate past 11.3 km/s Earth Escape velocity toward your target',
      ],
    },
  };

  const activeWiz = wizardMap[wizardGoal];
  const invCostK = Math.max(40, Math.round(140 * (1 - (campaign.infrastructure.test_stand ?? 0) * 0.15)));

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 flex flex-col gap-3">
      {/* LIVE ILLUSTRATED 16-BIT KEIBEIN SPACEPORT CAMPUS PANORAMA (Click any facility!) */}
      <section className="snes-panel p-2 shrink-0">
        <div className="flex items-center justify-between px-1 pb-1.5 border-b border-[#1f1c17] mb-1.5">
          <div className="flex items-center gap-2">
            <PixelSprite id="nav_hq" size={16} />
            <span className="font-pixel text-[12px] text-[#1a1713]">
              PORT KEIBEIN COSMODROME — LIVE CAMPUS VIEW
            </span>
          </div>
          <span className="font-telemetry text-[10px] text-[#383229]">
            {hoveredFacility
              ? `CLICK TO OPEN ${hoveredFacility.replace('_', ' ').toUpperCase()}`
              : 'Click any building to inspect · Upgrades visually as you invest in Infrastructure!'}
          </span>
        </div>
        <div ref={campusWrapRef} className="snes-inset overflow-hidden relative h-40 sm:h-48">
          <canvas
            ref={campusCanvasRef}
            width={420}
            height={128}
            onMouseMove={handleCampusMove}
            onMouseLeave={() => setHoveredFacility(null)}
            onClick={handleCampusClick}
            className={`w-full h-full block pixelated ${
              hoveredFacility ? 'cursor-pointer' : 'cursor-default'
            }`}
          />
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* Left Column: National Space Standing + Tutorial Banner + Quick Actions */}
        <section className="lg:col-span-5 flex flex-col gap-3">
          {/* First-Mission Tutorial Hint with Director Portrait */}
          {campaign.totalLaunches === 0 && (
            <div className="snes-panel-gold p-3.5 flex items-start gap-3">
              <div className="border-2 border-[#1f1c17] bg-[#dcd4c2] shrink-0">
                <PixelSprite id="portrait_director" size={48} />
              </div>
              <div>
                <div className="font-pixel text-[12px] text-[#1a1713] mb-1">
                  DIRECTOR’S FIRST MISSION BRIEFING
                </div>
                <p className="text-xs text-[#26221c] leading-relaxed">
                  Welcome to Port Keibein! Your launch bay starts empty — open{' '}
                  <strong className="text-[#1a1713] underline">HANGAR / VAB</strong> to experiment with your own
                  Redstone-era designs. Balance fuel weight against engine thrust, attach tail fins for
                  stability, and drop your battery &amp; flight computer right inside the nosecone!
                </p>
              </div>
            </div>
          )}

          {/* Agency Status Dashboard */}
          <div className="snes-panel p-4 space-y-3">
            <div className="flex items-center justify-between border-b-2 border-[#1f1c17] pb-2">
              <div className="flex items-center gap-2">
                <PixelSprite id="icon_roundel" size={18} />
                <h2 className="font-pixel text-sm text-[#1a1713]">KEIBEIN SPACE HQ</h2>
              </div>
              <span className="font-telemetry text-xs text-[#1a1713] font-bold flex items-center gap-1">
                <PixelSprite id="icon_clock" size={14} />
                {MONTH_NAMES[Math.min(11, Math.max(0, campaign.month - 1))]} {campaign.year} / 1970
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 font-telemetry text-xs">
              <div className="snes-inset p-2.5">
                <div className="text-[10px] text-[#4a4338] font-bold flex items-center gap-1">
                  <PixelSprite id="res_crown" size={13} />
                  TREASURY
                </div>
                <div className="text-base font-bold text-[#1b5628] mt-0.5">
                  {campaign.isSandbox ? '₭∞ (UNLIMITED)' : `₭${campaign.moneyK.toLocaleString()}K`}
                </div>
                {campaign.debtK > 0 && (
                  <div className="text-[10px] font-bold text-[#8c1e1a]">Loan Debt: ₭{campaign.debtK.toLocaleString()}K</div>
                )}
              </div>
              <div className="snes-inset p-2.5">
                <div className="text-[10px] text-[#4a4338] font-bold flex items-center gap-1">
                  <PixelSprite id="res_science" size={13} />
                  SCIENCE POOL
                </div>
                <div className="text-base font-bold text-[#1a1713] mt-0.5">
                  {campaign.isSandbox ? '∞ SCI' : `${campaign.science} SCI`}
                </div>
                <div className="text-[10px] text-[#4a4338]">Shared: Tech &amp; Infrastructure</div>
              </div>
              <div className="snes-inset p-2.5">
                <div className="text-[10px] text-[#4a4338] font-bold flex items-center gap-1">
                  <PixelSprite id="res_prestige" size={13} />
                  PRESTIGE / PUBLIC
                </div>
                <div className="text-sm font-bold text-[#1a1713] mt-0.5">
                  {Math.round(campaign.prestige)} / {Math.round(campaign.publicOpinion)}%
                </div>
                <div className="h-2.5 bg-[#c3b9a4] border border-[#1f1c17] mt-1">
                  <div className="h-full bg-black" style={{ width: `${campaign.publicOpinion}%` }} />
                </div>
              </div>
              <div className="snes-inset p-2.5">
                <div className="text-[10px] text-[#4a4338] font-bold flex items-center gap-1">
                  <PixelSprite id="icon_flag" size={13} />
                  KEIBEIN MILESTONES
                </div>
                <div className="text-sm font-bold mt-0.5 text-[#1b5628]">
                  {campaign.unlockedAchievements.length} / 14 FIRSTS
                </div>
                <div className="text-[10px] text-[#4a4338]">
                  Doctrine: {campaign.doctrine === 'none' ? 'Unchosen' : campaign.doctrine === 'precision' ? 'Precision' : 'Cheap & Cheerful'}
                </div>
              </div>
            </div>

            {/* Primary Program Action Buttons */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(700);
                  onNavigate('HANGAR');
                }}
                className="snes-btn snes-btn-active py-2.5 px-3 font-pixel text-[11px] cursor-pointer flex items-center justify-center gap-1.5"
              >
                <PixelSprite id="nav_hangar" size={15} />
                HANGAR / VAB
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(680);
                  onNavigate('RESEARCH');
                }}
                className="snes-btn py-2.5 px-3 font-pixel text-[11px] text-[#1a1713] cursor-pointer flex items-center justify-center gap-1.5"
              >
                <PixelSprite id="nav_research" size={15} />
                TECH &amp; INFRA
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(640);
                  onNavigate('FINANCE');
                }}
                className="snes-btn py-2 px-3 font-retro text-xs text-[#1a1713] cursor-pointer flex items-center justify-center gap-1.5"
              >
                <PixelSprite id="nav_finance" size={15} />
                FINANCES &amp; LOANS
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(640);
                  onAdvanceYear();
                }}
                className="snes-btn snes-btn-gold py-2 px-3 font-retro text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
              >
                <PixelSprite id="icon_clock" size={15} />
                END YEAR {campaign.year} »
              </button>
            </div>
          </div>

          {/* Solar System Destinations (Click any planet to open the Solar System Map!) */}
          <div className="snes-panel p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 border-b border-[#1f1c17] pb-1.5">
              <div className="font-pixel text-[11px] text-[#1a1713] flex items-center gap-1.5">
                <PixelSprite id="body_earth" size={16} />
                SOLAR SYSTEM DESTINATIONS
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(700);
                  onOpenSolarMap('earth');
                }}
                className="snes-btn px-2 py-0.5 text-[10px] font-bold text-[#1a1713] cursor-pointer"
              >
                OPEN SOLAR MAP ▶
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 font-telemetry text-[11px]">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(720);
                  onOpenSolarMap('moon');
                }}
                className="snes-btn p-2 flex flex-col items-center text-center gap-1 cursor-pointer"
              >
                <PixelSprite id="body_moon" size={28} />
                <div className="text-[#1a1713] font-bold">MOON</div>
                <div className="text-[#1b5628] text-[9px] font-bold">LAUNCH ANYTIME</div>
                <div className="text-[9px] text-[#4a4338]">{campaign.moonMapped ? 'Mapped (Wide)' : '+3.15 km/s LEO'}</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(720);
                  onOpenSolarMap('venus');
                }}
                className="snes-btn p-2 flex flex-col items-center text-center gap-1 cursor-pointer"
              >
                <PixelSprite id="body_venus" size={28} />
                <div className="text-[#1a1713] font-bold">VENUS</div>
                <div className="text-[#1b5628] text-[9px] font-bold">LAUNCH ANYTIME</div>
                <div className="text-[9px] text-[#4a4338]">Escape &gt;11.3 km/s</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(720);
                  onOpenSolarMap('mars');
                }}
                className="snes-btn p-2 flex flex-col items-center text-center gap-1 cursor-pointer"
              >
                <PixelSprite id="body_mars" size={28} />
                <div className="text-[#1a1713] font-bold">MARS</div>
                <div className="text-[#1b5628] text-[9px] font-bold">LAUNCH ANYTIME</div>
                <div className="text-[9px] text-[#4a4338]">Escape &gt;11.3 km/s</div>
              </button>
            </div>
          </div>
        </section>

        {/* Right Column: Parliament Objectives, Failure Investigations & Cadet Mission Planner Wizard */}
        <section className="lg:col-span-7 flex flex-col gap-3">
          {/* Parliament Objectives (Dateless — Achieve Whenever Ready!) */}
          <div className="snes-panel p-4 space-y-2.5">
            <div className="flex items-center justify-between border-b-2 border-[#1f1c17] pb-1.5">
              <div className="flex items-center gap-2">
                <PixelSprite id="icon_clipboard" size={16} />
                <h2 className="font-pixel text-xs text-[#1a1713]">
                  PARLIAMENT OBJECTIVES
                </h2>
              </div>
              <span className="text-[10px] font-telemetry text-[#4a4338]">
                Achieve anytime your rockets are ready for bonus Crowns &amp; Science
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
              {campaign.contracts.map((ct) => (
                <div
                  key={ct.id}
                  className={`snes-inset p-3 flex flex-col justify-between gap-2 ${
                    ct.completed ? 'bg-[#cbd5c2]' : ''
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-1">
                      <span className="font-retro text-xs text-[#1a1713] font-bold leading-snug">
                        {ct.title}
                      </span>
                      {ct.completed && <PixelSprite id="icon_check" size={15} />}
                    </div>
                    <p className="text-[11px] text-[#383229] mt-1 leading-snug">{ct.description}</p>
                  </div>
                  <div className="font-telemetry text-[10px] border-t border-[#1f1c17] pt-1.5 flex items-center justify-between">
                    <span className="text-[#1b5628] font-bold flex items-center gap-0.5">
                      <PixelSprite id="res_crown" size={11} />+{ct.rewardMoneyK}K
                    </span>
                    <span className="text-[#1a1713] font-bold flex items-center gap-0.5">
                      <PixelSprite id="res_science" size={11} />+{ct.rewardScience}
                    </span>
                    <span className="text-[#1b5628] font-bold">OPEN</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Pending Failure Investigations */}
          {pendingInvestigations.length > 0 && (
            <div className="snes-panel p-3.5 border-[#8c1e1a] space-y-2">
              <div className="font-pixel text-[11px] text-[#8c1e1a] flex items-center gap-2">
                <PixelSprite id="icon_warn" size={16} />
                FAILURE INVESTIGATIONS REQUIRED (-4% REL PENALTY ACTIVE)
              </div>
              <div className="space-y-1.5">
                {pendingInvestigations.map(({ id, part }) => (
                  <div key={id} className="snes-inset p-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-10 h-10 bg-[#222222] border border-[#1f1c17] flex items-center justify-center shrink-0">
                        <PartThumbnail partId={id} size={34} />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-[#1a1713]">{part.name}</div>
                        <div className="text-[10px] text-[#383229]">
                          Clears -4% reliability penalty and yields +25 Engineering Science.
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={campaign.moneyK < invCostK}
                      onClick={() => {
                        soundEngine.playSnap();
                        onInvestigatePart(id);
                      }}
                      className="snes-btn snes-btn-gold px-3 py-1.5 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                    >
                      INVESTIGATE (₭{invCostK}K)
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Cadet Mission Planner Wizard */}
          <div className="snes-panel p-4 space-y-3">
            <div className="flex items-center justify-between border-b-2 border-[#1f1c17] pb-1.5">
              <div className="flex items-center gap-2">
                <PixelSprite id="icon_rocket" size={16} />
                <h2 className="font-pixel text-xs text-[#1a1713]">ENGINEERING MISSION GUIDE</h2>
              </div>
              <span className="text-[10px] font-telemetry text-[#4a4338]">
                Pick a target for flight &amp; design benchmarks
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['sounding', '100 km Space', 'body_earth'],
                  ['orbit', 'Earth Orbit', 'body_earth'],
                  ['moon_flyby', 'Moon Flyby', 'body_moon'],
                  ['moon_land', 'Moon Landing', 'body_moon'],
                  ['venus', 'Venus / Mars Probe', 'body_venus'],
                ] as const
              ).map(([k, label, icon]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    soundEngine.playClick(600);
                    setWizardGoal(k);
                  }}
                  className={`snes-btn px-2.5 py-1.5 text-[10px] font-bold cursor-pointer flex items-center gap-1.5 ${
                    wizardGoal === k ? 'snes-btn-active' : 'text-[#1a1713]'
                  }`}
                >
                  <PixelSprite id={icon} size={14} />
                  {label}
                </button>
              ))}
            </div>

            <div className="snes-inset p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-14 h-14 bg-[#1c1c1c] border-2 border-[#1f1c17] flex flex-col items-center justify-center shrink-0">
                  <PixelSprite id={activeWiz.bodySprite} size={36} />
                </div>
                <div className="space-y-1">
                  <div className="font-retro text-xs font-bold text-[#1a1713]">{activeWiz.title}</div>
                  <ul className="text-[11px] text-[#26221c] space-y-0.5 font-telemetry">
                    {activeWiz.checklist.map((step, i) => (
                      <li key={i}>
                        {i + 1}. {step}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playSnap();
                  onNavigate('HANGAR');
                }}
                className="snes-btn snes-btn-green px-4 py-2 font-pixel text-[11px] cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1.5"
              >
                <PixelSprite id="nav_hangar" size={14} />
                DESIGN IN HANGAR
              </button>
            </div>
          </div>

          {/* Program Milestones Quick Strip */}
          <div className="snes-panel p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs font-telemetry">
            <span className="flex items-center gap-1 text-[#26221c]">
              <PixelSprite id="icon_rocket" size={14} />
              Launches: <strong className="text-[#1a1713]">{campaign.totalLaunches}</strong>
            </span>
            <span className="flex items-center gap-1 text-[#26221c]">
              <PixelSprite id="icon_check" size={14} />
              Successes: <strong className="text-[#1b5628]">{campaign.totalSuccesses}</strong>
            </span>
            <span className="flex items-center gap-1 text-[#26221c]">
              <PixelSprite id="icon_trophy" size={14} />
              Achievements: <strong className="text-[#1a1713]">{campaign.unlockedAchievements.length} / 14</strong>
            </span>
            <span className="flex items-center gap-1 text-[#26221c]">
              <PixelSprite id="res_crown" size={14} />
              Relay Comms: <strong className="text-[#1a1713]">{campaign.commsSatellitesActive} (+₭{campaign.commsSatellitesActive * 180}K/yr)</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('ACHIEVEMENTS')}
                className="snes-btn px-2.5 py-1 text-[10px] font-bold text-[#1a1713] cursor-pointer flex items-center gap-1"
              >
                <PixelSprite id="nav_milestones" size={12} />
                MILESTONES
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ARCHIVE')}
                className="snes-btn px-2.5 py-1 text-[10px] font-bold text-[#1a1713] cursor-pointer flex items-center gap-1"
              >
                <PixelSprite id="nav_chronicle" size={12} />
                CHRONICLE ({campaign.newspapers.length})
              </button>
              <button
                type="button"
                onClick={() => onNavigate('GLOSSARY')}
                className="snes-btn px-2.5 py-1 text-[10px] font-bold text-[#1a1713] cursor-pointer flex items-center gap-1"
              >
                <PixelSprite id="nav_handbook" size={12} />
                GLOSSARY
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
