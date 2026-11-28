// ============================================================================
// SANDBOX-ONLY MISSION PRESET ROCKETS
// Ready-to-fly multi-stage launch vehicles for Free-for-All Sandbox mode.
// Never shown in Career Campaign mode.
// ============================================================================

import { makeUid, PART_MAP } from './catalog';
import {
  CrewMember,
  RocketBlueprint,
  SandboxPresetDef,
  StackPartInstance,
} from './types';

export const SANDBOX_PRESETS: SandboxPresetDef[] = [
  {
    id: 'sb_moon_crewed',
    name: 'Colossus Moon Lander',
    missionTag: 'MOON LANDING',
    targetBody: 'moon',
    category: 'CREWED',
    description:
      'Full 3-crew Lunar Command Module + Cricket Lander atop a Colossus superheavy stack. Ready for TLI, lunar landing, and shielded Earth return.',
    stack: [
      {
        partId: 'C07',
        internals: ['G05', 'CH02', 'PW04', 'LS03', 'CM02'],
        assignCrewCount: 3,
      },
      { partId: 'HS03' },
      { partId: 'DEC01' },
      { partId: 'C08' },
      { partId: 'E17', engineShroud: true },
      { partId: 'DEC01' },
      {
        partId: 'C09',
        internals: ['G05', 'PW04'],
        assignCrewCount: 0,
      },
      { partId: 'E15', engineShroud: true },
      { partId: 'DEC01' },
      { partId: 'T10' },
      { partId: 'E13', engineShroud: true },
      { partId: 'DEC01' },
      { partId: 'T09' },
      { partId: 'E12', engineShroud: true },
      { partId: 'DEC01' },
      {
        partId: 'T08',
        radials: [
          { partId: 'FIN01', side: 'left', offsetY: 0.92 },
          { partId: 'FIN01', side: 'right', offsetY: 0.92 },
        ],
      },
      {
        partId: 'E14',
        radials: [
          { partId: 'FIN01', side: 'left', offsetY: 0.55 },
          { partId: 'FIN01', side: 'right', offsetY: 0.55 },
        ],
      },
    ],
  },
  {
    id: 'sb_moon_probe',
    name: 'Lantern Lunar Softlander',
    missionTag: 'MOON PROBE',
    targetBody: 'moon',
    category: 'PROBE',
    description:
      'Robotic lunar softlander sealed inside a cylindrical probe shell. Burst open the fairing in space (>100 km) and touch down on the Moon.',
    stack: [
      {
        partId: 'P04',
        internals: ['G05', 'PW05', 'CM02'],
      },
      { partId: 'DEC01' },
      { partId: 'T10' },
      { partId: 'E13', engineShroud: true },
      { partId: 'DEC01' },
      { partId: 'T09' },
      { partId: 'E12', engineShroud: true },
      { partId: 'DEC01' },
      {
        partId: 'T08',
        radials: [
          { partId: 'FIN01', side: 'left', offsetY: 0.9 },
          { partId: 'FIN01', side: 'right', offsetY: 0.9 },
        ],
      },
      { partId: 'E14' },
    ],
  },
  {
    id: 'sb_mars_nuclear',
    name: 'Wayfarer Mars Cruiser',
    missionTag: 'MARS MISSION',
    targetBody: 'mars',
    category: 'PROBE',
    description:
      'Interplanetary Mars cruiser protected inside a cylindrical payload shell, pushed by a high-Isp Lantern nuclear thermal transfer stage.',
    stack: [
      {
        partId: 'P05',
        internals: ['G05', 'PW05', 'CM02'],
      },
      { partId: 'DEC01' },
      {
        partId: 'T10',
        radials: [
          { partId: 'E18', side: 'left', offsetY: 0.5 },
          { partId: 'E18', side: 'right', offsetY: 0.5 },
        ],
      },
      { partId: 'E92', engineShroud: true },
      { partId: 'DEC01' },
      { partId: 'T09' },
      { partId: 'E12', engineShroud: true },
      { partId: 'DEC01' },
      {
        partId: 'T08',
        radials: [
          { partId: 'FIN01', side: 'left', offsetY: 0.9 },
          { partId: 'FIN01', side: 'right', offsetY: 0.9 },
          { partId: 'FIN01', side: 'left', offsetY: 0.96 },
          { partId: 'FIN01', side: 'right', offsetY: 0.96 },
        ],
      },
      { partId: 'E14' },
    ],
  },
  {
    id: 'sb_venus_plunge',
    name: 'Plunge Venus Explorer',
    missionTag: 'VENUS ENTRY',
    targetBody: 'venus',
    category: 'PROBE',
    description:
      'Armored 3,800K Venus atmospheric bathysphere inside a cylindrical shell with nuclear transfer stage and ringsail recovery chute.',
    stack: [
      {
        partId: 'P06',
        internals: ['G05', 'PW05', 'CH02', 'CM02'],
      },
      { partId: 'DEC01' },
      { partId: 'T10' },
      { partId: 'E92', engineShroud: true },
      { partId: 'DEC01' },
      { partId: 'T09' },
      { partId: 'E12', engineShroud: true },
      { partId: 'DEC01' },
      {
        partId: 'T08',
        radials: [
          { partId: 'FIN01', side: 'left', offsetY: 0.9 },
          { partId: 'FIN01', side: 'right', offsetY: 0.9 },
        ],
      },
      { partId: 'E14' },
    ],
  },
  {
    id: 'sb_jupiter_drifter',
    name: 'Drifter Jupiter Express',
    missionTag: 'JUPITER DEEP SPACE',
    targetBody: 'jupiter',
    category: 'PROBE',
    description:
      'RTG-powered outer-system probe in a cylindrical payload fairing atop a massive nuclear-thermal hyperbolic escape stack.',
    stack: [
      {
        partId: 'P10',
        internals: ['G05', 'PW05', 'CM02'],
      },
      { partId: 'DEC01' },
      { partId: 'T10' },
      { partId: 'E92', engineShroud: true },
      { partId: 'DEC01' },
      { partId: 'T09' },
      { partId: 'E12', engineShroud: true },
      { partId: 'DEC01' },
      {
        partId: 'T11',
        radials: [
          { partId: 'FIN01', side: 'left', offsetY: 0.9 },
          { partId: 'FIN01', side: 'right', offsetY: 0.9 },
        ],
      },
      { partId: 'E14' },
    ],
  },
  {
    id: 'sb_leo_commsat',
    name: 'Relay Star LEO Launcher',
    missionTag: 'EARTH ORBIT',
    targetBody: 'earth',
    category: 'PROBE',
    description:
      'Nimble two-stage Bastion orbital rocket carrying a Relay Star satellite inside a cylindrical fairing shell. Great for quick orbital flights.',
    stack: [
      {
        partId: 'P08',
        internals: ['G05', 'PW05', 'CM02'],
      },
      { partId: 'DEC01' },
      { partId: 'T07' },
      { partId: 'E10', engineShroud: true },
      { partId: 'DEC01' },
      {
        partId: 'T06',
        radials: [
          { partId: 'FIN01', side: 'left', offsetY: 0.88 },
          { partId: 'FIN01', side: 'right', offsetY: 0.88 },
        ],
      },
      { partId: 'E09' },
    ],
  },
  {
    id: 'sb_orbital_station',
    name: 'Beacon Orbital Station',
    missionTag: 'SPACE STATION',
    targetBody: 'earth',
    category: 'STATION',
    description:
      'Pressurized 3-crew orbital laboratory with solar wings, greenhouse life support, and superheavy orbital delivery booster.',
    stack: [
      {
        partId: 'C91',
        internals: ['G05', 'CH03', 'PW04', 'LS04', 'CM02'],
        assignCrewCount: 3,
        radials: [
          { partId: 'PW03', side: 'left', offsetY: 0.36 },
          { partId: 'PW03', side: 'right', offsetY: 0.36 },
          { partId: 'E18', side: 'left', offsetY: 0.72 },
          { partId: 'E18', side: 'right', offsetY: 0.72 },
        ],
      },
      { partId: 'HS02' },
      { partId: 'DEC01' },
      { partId: 'T10' },
      { partId: 'E13', engineShroud: true },
      { partId: 'DEC01' },
      { partId: 'T09' },
      { partId: 'E12', engineShroud: true },
      { partId: 'DEC01' },
      {
        partId: 'T08',
        radials: [
          { partId: 'FIN01', side: 'left', offsetY: 0.9 },
          { partId: 'FIN01', side: 'right', offsetY: 0.9 },
          { partId: 'FIN01', side: 'left', offsetY: 0.96 },
          { partId: 'FIN01', side: 'right', offsetY: 0.96 },
        ],
      },
      { partId: 'E14' },
    ],
  },
  {
    id: 'sb_kite_spaceplane',
    name: 'Kite Orbital Spaceplane',
    missionTag: 'CREWED LEO',
    targetBody: 'earth',
    category: 'CREWED',
    description:
      'Reusable 2-crew lifting-body glider with built-in thermal tiles, parawing backup chute, and twin strap-on boosters for effortless orbit & return.',
    stack: [
      {
        partId: 'C90',
        internals: ['G05', 'CH03', 'PW04', 'LS03', 'CM02'],
        assignCrewCount: 2,
      },
      { partId: 'DEC01' },
      { partId: 'T07' },
      { partId: 'E10', engineShroud: true },
      { partId: 'DEC01' },
      {
        partId: 'T06',
        radials: [
          { partId: 'T04', side: 'left', offsetY: 0.56 },
          { partId: 'T04', side: 'right', offsetY: 0.56 },
          { partId: 'FIN01', side: 'left', offsetY: 0.88 },
          { partId: 'FIN01', side: 'right', offsetY: 0.88 },
        ],
      },
      { partId: 'E09' },
    ],
  },
];

export function buildSandboxPresetBlueprint(
  preset: SandboxPresetDef,
  crewRoster: CrewMember[]
): RocketBlueprint {
  const readyAstronauts = crewRoster.filter(
    (c) => c.kind === 'astronaut' && c.recruited && c.status === 'ready'
  );
  let astroCursor = 0;

  const stack: StackPartInstance[] = preset.stack.map((item) => {
    const def = PART_MAP[item.partId];
    const assignedCrewIds: string[] | undefined =
      item.assignCrewCount === undefined
        ? undefined
        : item.assignCrewCount === 0
        ? []
        : Array.from({ length: item.assignCrewCount }, () => {
            const pick = readyAstronauts[astroCursor];
            astroCursor += 1;
            return pick?.id;
          }).filter((id): id is string => Boolean(id));

    return {
      uid: makeUid('sb'),
      partId: item.partId,
      variant: 'premium',
      fuelFill: def?.category === 'tank' ? item.fuelFill ?? 1 : undefined,
      engineShroud: item.engineShroud ? true : undefined,
      radials: (item.radials ?? []).map((r) => ({
        uid: makeUid('sbr'),
        partId: r.partId,
        variant: 'premium',
        side: r.side,
        offsetY: r.offsetY,
      })),
      internals: (item.internals ?? []).map((iid) => ({
        uid: makeUid('sbi'),
        partId: iid,
        variant: 'premium',
      })),
      assignedCrewIds,
    };
  });

  return {
    name: preset.name,
    stack,
  };
}
