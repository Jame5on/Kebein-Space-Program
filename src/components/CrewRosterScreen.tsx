import React, { useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { drawCrewPortrait, ensureCrewRoster, getSpeciesLabel } from '../game/crew';
import { CampaignState, CrewMember, GameScreen } from '../game/types';
import { PixelSprite } from './PixelSprite';

interface CrewPortraitCanvasProps {
  member: CrewMember;
  size?: number;
  animate?: boolean;
}

export const CrewPortraitCanvas: React.FC<CrewPortraitCanvasProps> = ({
  member,
  size = 64,
  animate = true,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let raf = 0;
    let frame = Math.floor(Math.random() * 90);

    const draw = () => {
      const c = ref.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          drawCrewPortrait(ctx, member, c.width, c.height, frame);
        }
      }
      if (animate) {
        frame += 1;
        raf = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (raf) cancelAnimationFrame(raf);
    };
  }, [member, animate]);

  return (
    <canvas
      ref={ref}
      width={64}
      height={64}
      style={{ width: size, height: size }}
      className="pixelated border-2 border-[#1f1c17] bg-[#1c1c1c] shrink-0"
    />
  );
};

interface Props {
  campaign: CampaignState;
  onRecruitMember: (memberId: string) => void;
  onNavigate: (screen: GameScreen) => void;
}

export const CrewRosterScreen: React.FC<Props> = ({
  campaign,
  onRecruitMember,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<'all' | 'astronaut' | 'animal'>('all');
  const roster = useMemo(() => ensureCrewRoster(campaign.crewRoster), [campaign.crewRoster]);

  const astronauts = useMemo(() => roster.filter((m) => m.kind === 'astronaut'), [roster]);
  const animals = useMemo(() => roster.filter((m) => m.kind === 'animal'), [roster]);

  const readyAstronauts = astronauts.filter((m) => m.recruited && m.status === 'ready').length;
  const readyAnimals = animals.filter((m) => m.recruited && m.status === 'ready').length;

  const visibleList = useMemo(() => {
    if (filter === 'astronaut') return astronauts;
    if (filter === 'animal') return animals;
    return roster;
  }, [animals, astronauts, filter, roster]);

  return (
    <div className="flex-1 overflow-y-auto mac-desktop text-[#1a1713] p-3">
      <div className="max-w-7xl mx-auto space-y-3">
        {/* Header Bar */}
        <div className="snes-panel p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <PixelSprite id="nav_crew" size={32} />
            <div>
              <h1 className="font-pixel text-sm sm:text-base text-[#1a1713] tracking-wide">
                KEIBEIN ASTRONAUT CORPS &amp; BIO-PIONEERS
              </h1>
              <p className="font-retro text-[11px] text-[#383229] mt-0.5">
                Inspect &amp; recruit pilots, scientists, and bio-pioneer animals — then assign them to capsules inside the Hangar.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="snes-inset px-2.5 py-1 font-telemetry text-[10px] flex items-center gap-3">
              <span>
                ASTRONAUTS:{' '}
                <b className="text-[#1a1713]">
                  {readyAstronauts}/{astronauts.length}
                </b>
              </span>
              <span>
                ANIMALS:{' '}
                <b className="text-[#1b5628]">
                  {readyAnimals}/{animals.length}
                </b>
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                soundEngine.playClick();
                onNavigate('HANGAR');
              }}
              className="snes-btn snes-btn-green px-3 py-1.5 font-retro text-[11px] font-bold cursor-pointer flex items-center gap-1.5"
            >
              <PixelSprite id="nav_hangar" size={14} />
              ASSIGN IN HANGAR ▶
            </button>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: `ALL CANDIDATES (${roster.length})` },
                { id: 'astronaut', label: `ASTRONAUTS (${astronauts.length})` },
                { id: 'animal', label: `BIO-PIONEER ANIMALS (${animals.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  soundEngine.playClick();
                  setFilter(tab.id);
                }}
                className={`snes-btn px-3 py-1.5 font-retro text-[11px] font-bold cursor-pointer ${
                  filter === tab.id ? 'snes-btn-active' : 'text-[#1a1713]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="snes-inset px-2.5 py-1 font-retro text-[10px] text-[#26221c]">
            TIP: Board <b className="text-[#1a1713]">Animals</b> in the <b className="text-[#1a1713]">Pioneer Pod</b> and{' '}
            <b className="text-[#1a1713]">Astronauts</b> in crewed capsules inside the Hangar!
          </div>
        </div>

        {/* Roster Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {visibleList.map((m) => {
            const isLost = m.status === 'lost';
            const canAfford = campaign.moneyK >= m.recruitCostK;

            return (
              <div
                key={m.id}
                className={`snes-panel p-3 flex flex-col gap-2.5 ${
                  isLost ? 'opacity-80' : ''
                }`}
              >
                {/* Top Identity Row */}
                <div className="flex items-start gap-3">
                  <CrewPortraitCanvas member={m} size={64} animate={!isLost} />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-retro text-sm font-bold text-[#1a1713] truncate">
                        {m.name}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 font-telemetry text-[8px] font-bold shrink-0 border border-[#1f1c17] ${
                          isLost
                            ? 'bg-[#dfc5be] text-[#8c1e1a]'
                            : m.recruited
                            ? 'bg-[#231f1a] text-[#ebe4d3]'
                            : 'bg-[#dcd4c2] text-[#1a1713]'
                        }`}
                      >
                        {isLost ? 'LOST' : m.recruited ? 'ACTIVE' : 'CANDIDATE'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 mt-1 font-telemetry text-[9px]">
                      <span className="px-1.5 py-0.5 font-bold bg-[#c3b9a4] border border-[#1f1c17] text-[#1a1713]">
                        {m.kind === 'animal' ? getSpeciesLabel(m.species) : 'ASTRONAUT'}
                      </span>
                      <span className="text-[#26221c] font-bold">{m.callsign}</span>
                      {m.orbitAchieved && (
                        <span className="px-1 py-0.5 bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] font-bold">
                          ★ ORBIT VET
                        </span>
                      )}
                    </div>

                    <div className="font-retro text-[11px] text-[#383229] mt-1">{m.role}</div>
                  </div>
                </div>

                {/* Bio */}
                <p className="font-retro text-[11px] text-[#26221c] leading-snug bg-[#dcd4c2] border border-[#1f1c17] p-2">
                  {m.bio}
                </p>

                {/* Trait & Flight Record */}
                <div className="grid grid-cols-2 gap-1.5 font-telemetry text-[9px]">
                  <div className="snes-inset p-1.5">
                    <div className="text-[#4a4338]">SPECIALTY</div>
                    <div className="text-[#1a1713] font-bold">{m.trait}</div>
                    <div className="text-[#1b5628] font-bold">{m.bonusLabel}</div>
                  </div>
                  <div className="snes-inset p-1.5">
                    <div className="text-[#4a4338]">FLIGHT LOG</div>
                    <div className="text-[#1a1713] font-bold">
                      {m.missionsFlown} MISSION{m.missionsFlown === 1 ? '' : 'S'}
                    </div>
                    <div className="text-[#383229]">
                      PEAK:{' '}
                      {m.maxAltM >= 1000
                        ? `${(m.maxAltM / 1000).toFixed(1)} km`
                        : `${m.maxAltM} m`}
                    </div>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="mt-auto pt-1">
                  {isLost ? (
                    <div className="text-center font-retro text-[10px] font-bold text-[#8c1e1a] bg-[#dfc5be] border border-[#8c1e1a] py-1.5">
                      HONORED IN KEIBEIN SPACE MEMORIAL
                    </div>
                  ) : m.recruited ? (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        onNavigate('HANGAR');
                      }}
                      className="snes-btn w-full py-1.5 font-retro text-[11px] font-bold text-[#1a1713] cursor-pointer"
                    >
                      READY FOR FLIGHT · BOARD IN HANGAR ▶
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => {
                        soundEngine.playOrbitFanfare();
                        onRecruitMember(m.id);
                      }}
                      className={`snes-btn w-full py-1.5 font-retro text-[11px] font-bold cursor-pointer ${
                        canAfford ? 'snes-btn-gold' : ''
                      }`}
                    >
                      {canAfford
                        ? `RECRUIT TO PROGRAM (₭${m.recruitCostK}K)`
                        : `NEED ₭${m.recruitCostK}K TO RECRUIT`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
