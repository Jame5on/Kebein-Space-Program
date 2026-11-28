// ============================================================================
// KEIBEIN 16-BIT SNES MASTER PALETTE (REF 1 — Shared 6-Tone Hue-Shifted Ramps)
// Every ramp goes [0: deep shadow -> 1: shadow -> 2: dark base -> 3: base -> 4: light -> 5: highlight]
// Hue-shifted: shadows lean cool indigo/plum, highlights lean warm cream/gold.
// ============================================================================

export type ColorRamp = readonly [string, string, string, string, string, string];

export const OUTLINE_DARK = '#0d1020';
export const OUTLINE_WARM = '#1c1518';
export const OUTLINE_TEAL = '#0a1f24';

export const RAMPS = {
  // REF 1 exact shared ramps
  steel: ['#161a28', '#2a344c', '#455474', '#6d82a8', '#9eb4d4', '#dce8f8'] as ColorRamp,
  cream: ['#2b221c', '#584434', '#866c54', '#b89c78', '#e4cca4', '#fff5dc'] as ColorRamp,
  teal: ['#0b282b', '#124c50', '#1c7c78', '#28b49c', '#58e4be', '#b8fff0'] as ColorRamp,
  gold: ['#3a1e0a', '#7c4412', '#b86c16', '#e49a1c', '#ffd038', '#fff49c'] as ColorRamp,
  green: ['#10301e', '#1c5a34', '#2c8844', '#4cb44c', '#88dc58', '#d4ff9c'] as ColorRamp,
  rock: ['#1d1828', '#382c48', '#5a4c6e', '#82789a', '#b2acc6', '#e6e4f2'] as ColorRamp,

  // Additional aerospace, sky, terrain & fire ramps
  red: ['#2c0e18', '#681a24', '#a82c2c', '#dc4c38', '#f88454', '#ffd098'] as ColorRamp,
  navy: ['#0a0d1c', '#121834', '#1d2852', '#2e4078', '#4c66a8', '#82a2dc'] as ColorRamp,
  sky: ['#0b102c', '#18245e', '#26469c', '#3c76cc', '#6cb2ec', '#c4ecff'] as ColorRamp,
  dawnSky: ['#141232', '#342058', '#6e3464', '#b85658', '#eb9458', '#ffe498'] as ColorRamp,
  cloud: ['#6476a8', '#889cc8', '#b0c2e4', '#d4e2f8', '#eef5ff', '#fffef6'] as ColorRamp,
  fire: ['#681214', '#b82814', '#e85818', '#ff9c24', '#ffe248', '#fffce0'] as ColorRamp,
  smoke: ['#24283c', '#3e4660', '#606c88', '#8896b2', '#b8c4dc', '#e4ecf8'] as ColorRamp,
  copper: ['#2e1610', '#5e2c1a', '#964824', '#c86c34', '#ec9c58', '#ffd898'] as ColorRamp,
  violet: ['#1c1234', '#382268', '#5c389c', '#8858cc', '#b884f4', '#e8ccff'] as ColorRamp,
  mountain: ['#242c54', '#384674', '#506494', '#7288b4', '#9cb0d4', '#ccd8ec'] as ColorRamp,
  water: ['#0c2854', '#144482', '#1e68b2', '#3494d8', '#68c4f4', '#c4f0ff'] as ColorRamp,
  brick: ['#2a141c', '#54242c', '#803838', '#a85248', '#cc7864', '#ebb098'] as ColorRamp,
  concrete: ['#262834', '#404456', '#60667a', '#82889c', '#a8aec0', '#d4d8e4'] as ColorRamp,
  skin: ['#4a261c', '#7c4430', '#b46c4c', '#dc966e', '#f4be96', '#ffe4c8'] as ColorRamp,
} as const;

export type RampName = keyof typeof RAMPS;

export const BRANCH_RAMPS: Record<string, RampName> = {
  propulsion: 'gold',
  crew: 'teal',
  avionics: 'sky',
  science: 'violet',
  infrastructure: 'red',
};

export const KEIBEIN_PALETTE = {
  bgDeep: '#0c1022',
  bgPanel: '#161d38',
  bgInset: '#0c1226',
  teal: '#28b49c',
  tealBright: '#58e4be',
  gold: '#ffd038',
  goldDark: '#b86c16',
  cream: '#fff5dc',
  danger: '#dc4c38',
};
