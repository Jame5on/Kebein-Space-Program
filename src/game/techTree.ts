// ============================================================================
// TECH TREE (5 BRANCHES), INFRASTRUCTURE TRACK, DOCTRINES, CONTRACTS & ACHIEVEMENTS
// Every part in Section 5 is unlocked by a specific TechNodeDef + introduction year.
// ============================================================================

import {
  AchievementDef,
  ContractDef,
  InfrastructureUpgradeDef,
  TechBranch,
  TechNodeDef,
} from './types';

export const TECH_BRANCH_META: Record<
  TechBranch,
  { label: string; color: string; short: string }
> = {
  propulsion: { label: 'Propulsion & Launch Vehicles', color: '#f48c38', short: 'PROPULSION' },
  crew: { label: 'Crew Capsules & Life Support', color: '#48c890', short: 'CREW & LS' },
  avionics: { label: 'Avionics, Guidance & Comms', color: '#58b4ff', short: 'AVIONICS' },
  science: { label: 'Science & Probes', color: '#c878ff', short: 'SCIENCE' },
  infrastructure: { label: 'Ground Industry & Doctrine', color: '#f4c842', short: 'INDUSTRY' },
};

export const TECH_TREE_NODES: TechNodeDef[] = [
  // ---- BRANCH A: PROPULSION & LAUNCH VEHICLES (row y = 70) ----
  {
    id: 'prop_ballistic',
    name: 'Liquid Ballistic Basics',
    branch: 'propulsion', era: '1950s_early', year: 1950, costScience: 0, prereqs: [],
    x: 90, y: 70,
    description: 'Foundational alcohol/LOX rocketry, telemetry nosecones, aerodynamic fins, engine shells, interstage decouplers, and recovery parachutes.',
    unlocksPartIds: ['C00', 'E01', 'T01', 'DEC01', 'FIN01', 'SH01', 'CH01'],
  },
  {
    id: 'prop_stretched',
    name: 'Stretched Alcohol Boosters',
    branch: 'propulsion', era: '1950s_early', year: 1953, costScience: 45, prereqs: ['prop_ballistic'],
    x: 270, y: 70,
    description: 'Higher-chamber-pressure Harrier motor, stretched tanks, and cold-gas RCS verniers.',
    unlocksPartIds: ['E02', 'T02', 'E18'],
  },
  {
    id: 'prop_orbital_light',
    name: 'Light Orbital Boosters',
    branch: 'propulsion', era: '1950s_late', year: 1955, costScience: 60, prereqs: ['prop_stretched'],
    x: 450, y: 40,
    description: 'Lightweight kerolox Kestrel first stage and Finch solid kick motors for small satellites.',
    unlocksPartIds: ['E03', 'E04'],
    unlocksVehicleIds: ['L03'],
  },
  {
    id: 'prop_kerolox_cluster',
    name: 'Multi-Chamber Kerolox',
    branch: 'propulsion', era: '1950s_late', year: 1957, costScience: 95, prereqs: ['prop_stretched'],
    x: 450, y: 115,
    description: 'Four-chamber Gannet cluster and conical strap-on pods capable of heavy orbital lift.',
    unlocksPartIds: ['E05', 'T03', 'T04'],
    unlocksVehicleIds: ['L04'],
  },
  {
    id: 'prop_stage_half',
    name: 'Balloon Tanks & Stage-1.5',
    branch: 'propulsion', era: '1950s_late', year: 1958, costScience: 115, prereqs: ['prop_kerolox_cluster'],
    x: 640, y: 40,
    description: 'Pressure-stabilized stainless Osprey tanks with jettisonable twin booster skirts.',
    unlocksPartIds: ['E06', 'E07', 'T05'],
    unlocksVehicleIds: ['L05'],
  },
  {
    id: 'prop_hypergolic',
    name: 'Storable Hypergolics',
    branch: 'propulsion', era: '1960s_early', year: 1960, costScience: 140, prereqs: ['prop_stage_half'],
    x: 830, y: 40,
    description: 'Instant-ignition Bastion hypergolic engines and milled tanks for reliable multi-crew launches.',
    unlocksPartIds: ['E09', 'E10', 'T06'],
    unlocksVehicleIds: ['L06'],
  },
  {
    id: 'prop_hydrolox',
    name: 'Cryogenic Hydrolox',
    branch: 'propulsion', era: '1960s_early', year: 1960, costScience: 150, prereqs: ['prop_kerolox_cluster'],
    x: 640, y: 115,
    description: 'Liquid hydrogen upper-stage Lamprey-H delivering 444s vacuum Isp.',
    unlocksPartIds: ['E08', 'T07'],
  },
  {
    id: 'prop_soyuz_upper',
    name: 'Man-Rated Orbital Upper Blocks',
    branch: 'propulsion', era: '1960s_early', year: 1962, costScience: 135, prereqs: ['prop_kerolox_cluster', 'av_digital'],
    x: 830, y: 115,
    description: 'Ultra-reliable four-nozzle Sparrow-Lift upper block for routine crew ferrying.',
    unlocksPartIds: ['E11'],
    unlocksVehicleIds: ['L07'],
  },
  {
    id: 'prop_hive_modular',
    name: 'Modular Core Mass-Production',
    branch: 'propulsion', era: '1960s_early', year: 1962, costScience: 145, prereqs: ['prop_hypergolic', 'ind_doctrine'],
    x: 1020, y: 40,
    description: 'Original Keibein Pebble-Tank clusters (Hive Family) or Precision Doctrine Sturdy boosters.',
    unlocksPartIds: ['T12'],
    unlocksVehicleIds: ['L90', 'L94'],
  },
  {
    id: 'prop_keibein_exotic',
    name: 'Keibein Exotic Propulsion',
    branch: 'propulsion', era: '1960s_early', year: 1961, costScience: 175, prereqs: ['prop_hydrolox'],
    x: 1020, y: 115,
    description: 'Original Heron Linear Aerospike, Tidewater Pulse engine, and Skyhook carrier air-launch.',
    unlocksPartIds: ['E90', 'E91'],
    unlocksVehicleIds: ['L93'],
  },
  {
    id: 'prop_superheavy',
    name: 'Super-Heavy Lunar Lifters',
    branch: 'propulsion', era: '1960s_late', year: 1965, costScience: 280, prereqs: ['prop_hypergolic', 'prop_hydrolox'],
    x: 1210, y: 40,
    description: 'Titan Hammer F, restartable Zephyr-J, and monumental Colossus stages for lunar expeditions.',
    unlocksPartIds: ['E12', 'E13', 'T08', 'T09', 'T10'],
    unlocksVehicleIds: ['L08', 'L09'],
  },
  {
    id: 'prop_cluster_heavy',
    name: '30-Engine Staged Cluster',
    branch: 'propulsion', era: '1960s_late', year: 1966, costScience: 240, prereqs: ['prop_soyuz_upper', 'prop_hive_modular'],
    x: 1210, y: 115,
    description: 'Massive closed-cycle Hive-NK 30-engine block and Leviathan conical stack.',
    unlocksPartIds: ['E14', 'T11'],
    unlocksVehicleIds: ['L10'],
  },
  {
    id: 'prop_lunar_engines',
    name: 'Lunar Descent & Service Engines',
    branch: 'propulsion', era: '1960s_late', year: 1966, costScience: 210, prereqs: ['prop_superheavy'],
    x: 1400, y: 40,
    description: 'Deep-throttling Cricket lander engines and multi-restart Meridian SPS.',
    unlocksPartIds: ['E15', 'E16', 'E17'],
  },
  {
    id: 'prop_nuclear_electric',
    name: 'Nuclear & Ion Deep Space',
    branch: 'propulsion', era: '1960s_late', year: 1968, costScience: 320, prereqs: ['prop_keibein_exotic', 'prop_superheavy'],
    x: 1400, y: 115,
    description: 'Original Keibein Lantern Nuclear Thermal Engine (825s Isp) and Ion Lark electric drive.',
    unlocksPartIds: ['E92', 'E93'],
    unlocksVehicleIds: ['L92'],
  },

  // ---- BRANCH B: CREW CAPSULES & LIFE SUPPORT (row y = 215) ----
  {
    id: 'crew_animal',
    name: 'Biological Recovery Pods',
    branch: 'crew', era: '1950s_early', year: 1951, costScience: 30, prereqs: ['prop_ballistic'],
    x: 270, y: 215,
    description: 'Aerodynamic Pioneer bio-recovery nosecone capsule (with internal equipment bay) and ablative cork heat shield.',
    unlocksPartIds: ['C01', 'HS01'],
  },
  {
    id: 'crew_suborbital',
    name: 'Human Suborbital Flight',
    branch: 'crew', era: '1950s_late', year: 1958, costScience: 85, prereqs: ['crew_animal', 'prop_stretched'],
    x: 450, y: 215,
    description: 'Lark-1 crewed capsule, Launch Escape Tower, and Tier-1 Canned Rations + Chem O2.',
    unlocksPartIds: ['C02', 'C12', 'LS01'],
    unlocksVehicleIds: ['L02'],
  },
  {
    id: 'crew_orbital',
    name: 'Orbital Reentry & Recovery',
    branch: 'crew', era: '1950s_late', year: 1959, costScience: 115, prereqs: ['crew_suborbital'],
    x: 640, y: 215,
    description: 'Lark-2 orbital craft, Phenolic high-speed ablator, and vented Ringsail parachutes.',
    unlocksPartIds: ['C03', 'HS02', 'CH02'],
  },
  {
    id: 'crew_multi',
    name: 'Multi-Crew & Orbital EVA',
    branch: 'crew', era: '1960s_early', year: 1961, costScience: 155, prereqs: ['crew_orbital', 'av_analog'],
    x: 830, y: 215,
    description: 'Twin Lark & Dawnstar multi-crew capsules, Docking Collar, Fuel Cells, and Tier-2 LiOH Life Support.',
    unlocksPartIds: ['C04', 'C05', 'C11', 'PW04', 'LS02'],
  },
  {
    id: 'crew_long_duration',
    name: '30-Day Modular Ferry',
    branch: 'crew', era: '1960s_early', year: 1963, costScience: 170, prereqs: ['crew_multi'],
    x: 1020, y: 185,
    description: 'Three-compartment Sparrow Orbital spacecraft built for month-long orbital stays.',
    unlocksPartIds: ['C06'],
  },
  {
    id: 'crew_reusable',
    name: 'Lifting Bodies & Spaceplanes',
    branch: 'crew', era: '1960s_early', year: 1964, costScience: 195, prereqs: ['crew_multi'],
    x: 1020, y: 255,
    description: 'Original Kite Glider-Capsule, Steerable Parawing, Ceramic Heat Tiles, and Gale Spaceplane Stage.',
    unlocksPartIds: ['C90', 'CH03', 'HS04'],
    unlocksVehicleIds: ['L91'],
  },
  {
    id: 'crew_lunar',
    name: 'Lunar Command Architecture',
    branch: 'crew', era: '1960s_late', year: 1966, costScience: 250, prereqs: ['crew_long_duration', 'av_lunar_comp'],
    x: 1210, y: 195,
    description: 'Meridian Command & Service Modules, Avcoat 11 km/s heat shield, and Tier-3 Water Recycling.',
    unlocksPartIds: ['C07', 'C08', 'HS03', 'LS03'],
  },
  {
    id: 'crew_lander',
    name: 'Crewed Lunar Landers',
    branch: 'crew', era: '1960s_late', year: 1967, costScience: 280, prereqs: ['crew_lunar', 'prop_lunar_engines'],
    x: 1400, y: 195,
    description: 'Cricket two-crew Lunar Module and lightweight Hopper one-man lunar lander.',
    unlocksPartIds: ['C09', 'C10'],
  },
  {
    id: 'crew_station',
    name: 'Orbital Habitats & Closed Loop',
    branch: 'crew', era: '1960s_late', year: 1968, costScience: 260, prereqs: ['crew_long_duration', 'crew_reusable'],
    x: 1400, y: 265,
    description: 'Original Keibein Beacon Hab orbital station and Greenhouse-1 regenerative O2 loop.',
    unlocksPartIds: ['C91', 'LS04'],
  },

  // ---- BRANCH C: AVIONICS, GUIDANCE & COMMS (row y = 340) ----
  {
    id: 'av_gyro',
    name: 'Gyro Timers & Radio Beacons',
    branch: 'avionics', era: '1950s_early', year: 1950, costScience: 0, prereqs: [],
    x: 90, y: 340,
    description: 'Mechanical Pilot-1 pitch timer, Zinc dry-cell banks, and whip beacon transmitters.',
    unlocksPartIds: ['G01', 'PW01', 'CM01'],
  },
  {
    id: 'av_analog',
    name: 'Inertial Analog Guidance',
    branch: 'avionics', era: '1950s_late', year: 1957, costScience: 70, prereqs: ['av_gyro'],
    x: 450, y: 340,
    description: 'Compass inertial unit (unlocks Operator attitude holds), Silver-Zinc cells, and S-band dish.',
    unlocksPartIds: ['G02', 'PW02', 'CM02'],
  },
  {
    id: 'av_digital',
    name: 'Digital Core Computers',
    branch: 'avionics', era: '1960s_early', year: 1962, costScience: 130, prereqs: ['av_analog'],
    x: 830, y: 340,
    description: 'Atlas Brain digital computer (unlocks Flight Director scripting & auto-land) plus Dish Antenna L.',
    unlocksPartIds: ['G03', 'CM03'],
  },
  {
    id: 'av_rendezvous',
    name: 'Rendezvous Radar & Cutter',
    branch: 'avionics', era: '1960s_early', year: 1963, costScience: 155, prereqs: ['av_digital'],
    x: 1020, y: 340,
    description: 'Cutter orbital intercept computer enabling precision orbital docking and multi-node transfers.',
    unlocksPartIds: ['G04'],
  },
  {
    id: 'av_lunar_comp',
    name: 'Lunar Digital Navigation',
    branch: 'avionics', era: '1960s_late', year: 1965, costScience: 210, prereqs: ['av_rendezvous'],
    x: 1210, y: 340,
    description: 'Compass-D rope-memory navigation computer and Deep-Space High-Gain interplanetary dish.',
    unlocksPartIds: ['G05', 'CM04'],
  },

  // ---- BRANCH D: SCIENCE & PROBES (row y = 445) ----
  {
    id: 'sci_first_sat',
    name: 'Artificial Satellites',
    branch: 'science', era: '1950s_late', year: 1956, costScience: 55, prereqs: ['av_gyro'],
    x: 450, y: 445,
    description: 'Tern-1 radio sphere, Tern-3 radiation explorer, and deployable Solar Panel Arrays.',
    unlocksPartIds: ['P01', 'P02', 'PW03'],
  },
  {
    id: 'sci_earth_apps',
    name: 'Weather & Relay Satellites',
    branch: 'science', era: '1960s_early', year: 1960, costScience: 95, prereqs: ['sci_first_sat', 'av_analog'],
    x: 640, y: 445,
    description: 'Weather Eye meteorological orbiter and revenue-generating Relay Star comms satellite.',
    unlocksPartIds: ['P07', 'P08'],
  },
  {
    id: 'sci_lunar_probes',
    name: 'Lunar Impact Probes',
    branch: 'science', era: '1960s_early', year: 1961, costScience: 120, prereqs: ['sci_earth_apps'],
    x: 830, y: 445,
    description: 'Camera-equipped Scout Impactor built to photograph lunar craters on a diving approach.',
    unlocksPartIds: ['P03'],
  },
  {
    id: 'sci_interplanetary',
    name: 'Interplanetary Flybys',
    branch: 'science', era: '1960s_early', year: 1962, costScience: 155, prereqs: ['sci_lunar_probes'],
    x: 1020, y: 445,
    description: 'Wayfarer Mars/Venus cruiser and original Lamp Sentinel solar observatory.',
    unlocksPartIds: ['P05', 'P90'],
  },
  {
    id: 'sci_lunar_landers',
    name: 'Robotic Lunar Recon',
    branch: 'science', era: '1960s_late', year: 1965, costScience: 190, prereqs: ['sci_lunar_probes', 'av_digital'],
    x: 1210, y: 420,
    description: 'Lantern Softlander and Surveyor Orbiter (maps safe lunar landing sites for crew!).',
    unlocksPartIds: ['P04', 'P09'],
  },
  {
    id: 'sci_planetary_entry',
    name: 'Venus Atmospheric Entry',
    branch: 'science', era: '1960s_late', year: 1966, costScience: 210, prereqs: ['sci_interplanetary'],
    x: 1210, y: 490,
    description: 'Pressure-hardened Plunge Probe built to survive Venus’s 90-bar superheated skies.',
    unlocksPartIds: ['P06'],
  },
  {
    id: 'sci_outer_system',
    name: 'Deep-Space & Skimmers',
    branch: 'science', era: '1960s_late', year: 1968, costScience: 260, prereqs: ['sci_planetary_entry', 'av_lunar_comp'],
    x: 1400, y: 455,
    description: 'Drifter Jupiter flyby probe, Deep-Space RTG power source, and original Stone Skipper skimmer.',
    unlocksPartIds: ['P10', 'PW05', 'P91'],
  },

  // ---- BRANCH E: GROUND INFRASTRUCTURE & INDUSTRY (row y = 560) ----
  {
    id: 'ind_foundries',
    name: 'Keibein Rocket Foundries',
    branch: 'infrastructure', era: '1950s_early', year: 1951, costScience: 25, prereqs: [],
    x: 270, y: 560,
    description: 'Standardizes Keibein machine shops, reducing build times by 15% and unlocking Infrastructure upgrades.',
    unlocksPartIds: [],
  },
  {
    id: 'ind_doctrine',
    name: 'National Space Doctrine',
    branch: 'infrastructure', era: '1960s_early', year: 1960, costScience: 85, prereqs: ['ind_foundries', 'prop_kerolox_cluster'],
    x: 640, y: 560,
    description: 'Commit Keibein permanently to either "Cheap & Cheerful" mass production or "Precision Engineering" reliability!',
    unlocksPartIds: [],
    unlocksDoctrine: true,
  },
  {
    id: 'ind_heavy_complex',
    name: 'Heavy Launch Complex 39-K',
    branch: 'infrastructure', era: '1960s_late', year: 1965, costScience: 150, prereqs: ['ind_doctrine'],
    x: 1020, y: 560,
    description: 'Crawlerway and flame trench rated for 3,000-tonne Colossus and Leviathan lunar boosters.',
    unlocksPartIds: [],
  },
];

export const TECH_NODE_MAP: Record<string, TechNodeDef> = Object.fromEntries(
  TECH_TREE_NODES.map((n) => [n.id, n])
);

// ============================ INFRASTRUCTURE SPEND TRACK (SHARES SCIENCE POOL) ============================
export const INFRASTRUCTURE_TRACK: InfrastructureUpgradeDef[] = [
  {
    id: 'tooling',
    name: 'Assembly Line Tooling',
    description: 'Streamlines Keibein fabrication jigs to cut rocket part and stage costs across the board.',
    maxLevel: 4,
    scienceCosts: [30, 65, 110, 175],
    moneyCostsK: [150, 320, 600, 1000],
    effectLabel: (lv) => `-${lv * 8}% rocket build cost`,
  },
  {
    id: 'launch_pad',
    name: 'Reinforced Launch Pad',
    description: 'Strengthens flame deflectors and gantry load limits to support heavier liftoff masses.',
    maxLevel: 4,
    scienceCosts: [25, 60, 115, 190],
    moneyCostsK: [120, 280, 580, 1100],
    effectLabel: (lv) => {
      const caps = ['35 t max', '180 t max', '400 t max', '900 t max', '3,500 t max'];
      return caps[lv] || '3,500 t max';
    },
  },
  {
    id: 'tracking_net',
    name: 'Keibein Tracking Network',
    description: 'Global dish stations boost transmitted science yield and interplanetary telemetry quality.',
    maxLevel: 4,
    scienceCosts: [30, 70, 120, 180],
    moneyCostsK: [140, 300, 560, 950],
    effectLabel: (lv) => `+${lv * 12}% science from space & deep missions`,
  },
  {
    id: 'test_stand',
    name: 'Static-Fire Test Stand',
    description: 'Ground-fires engines before rollout, boosting base reliability and accelerating failure investigations.',
    maxLevel: 4,
    scienceCosts: [35, 75, 130, 195],
    moneyCostsK: [160, 340, 620, 1050],
    effectLabel: (lv) => `+${lv * 2}% fleet reliability & -${lv * 15}% investigation cost`,
  },
  {
    id: 'vab_bay',
    name: 'Vertical Assembly Hangar',
    description: 'Expands cranes and integration bays so larger rockets roll out faster with more stack parts.',
    maxLevel: 3,
    scienceCosts: [30, 75, 140],
    moneyCostsK: [180, 420, 850],
    effectLabel: (lv) => `Max ${10 + lv * 4} stack parts · -${lv * 15}% assembly time`,
  },
];

export function getPadMaxMassKg(padLevel: number): number {
  const caps = [35_000, 180_000, 400_000, 900_000, 3_500_000];
  return caps[Math.min(caps.length - 1, Math.max(0, padLevel))];
}

// ============================ ACHIEVEMENTS ============================
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_50km', title: 'Upper Atmosphere Record', description: 'Reach 50 km altitude with a Keibein rocket.', scienceReward: 25, prestigeReward: 5 },
  { id: 'first_karman', title: 'Beyond the Karman Line', description: 'Cross 100 km altitude into true space.', scienceReward: 45, prestigeReward: 10 },
  { id: 'first_animal', title: 'Brave Pioneers', description: 'Launch and safely recover a Pioneer animal pod above 80 km.', scienceReward: 40, prestigeReward: 8 },
  { id: 'first_satellite', title: 'First Keibein Satellite', description: 'Place an artificial satellite into stable Low Earth Orbit (Pe >= 100 km).', scienceReward: 90, prestigeReward: 18, specialNewspaperId: 'first_satellite' },
  { id: 'first_crewed_sub', title: 'First Keibein Astronaut', description: 'Carry a human crew above 100 km and return safely.', scienceReward: 110, prestigeReward: 20 },
  { id: 'first_crewed_orbit', title: 'Humans in Orbit', description: 'Achieve stable Earth orbit with a crewed capsule and return alive.', scienceReward: 160, prestigeReward: 28, specialNewspaperId: 'first_crewed_orbit' },
  { id: 'first_lunar_flyby', title: 'Lunar Flyby', description: 'Send a Keibein spacecraft on a translunar trajectory past the Moon.', scienceReward: 180, prestigeReward: 25 },
  { id: 'first_lunar_map', title: 'Cartographer of the Moon', description: 'Survey lunar landing zones with a Surveyor Orbiter.', scienceReward: 140, prestigeReward: 16 },
  { id: 'first_probe_land', title: 'First Soft Probe Landing', description: 'Soft-land an unmanned lander on the Moon, Mars, or Venus.', scienceReward: 200, prestigeReward: 26 },
  { id: 'first_venus_mars', title: 'Interplanetary Pioneer', description: 'Reach Venus or Mars transfer encounter.', scienceReward: 240, prestigeReward: 30 },
  { id: 'first_runway', title: 'Wings Back From Space', description: 'Land a reusable Kite Glider or Gale Spaceplane on the Keibein runway.', scienceReward: 170, prestigeReward: 22 },
  { id: 'first_crewed_lunar', title: 'Footprints on the Moon', description: 'Land Keibein astronauts safely on the Moon!', scienceReward: 420, prestigeReward: 50, specialNewspaperId: 'first_lunar_landing' },
  { id: 'first_station', title: 'Home Among the Stars', description: 'Place a Beacon Hab orbital station into stable Earth orbit.', scienceReward: 220, prestigeReward: 28 },
  { id: 'first_jupiter', title: 'Lord of the Outer Dark', description: 'Send a deep-space probe on an encounter trajectory to Jupiter.', scienceReward: 350, prestigeReward: 35 },
];

// ============================ DATELESS PARLIAMENT OBJECTIVES ============================
export interface ObjectiveTemplate {
  title: string;
  description: string;
  rewardMoneyK: number;
  rewardScience: number;
  prestigeReward: number;
  objectiveType: ContractDef['objectiveType'];
  achievementId?: string;
}

export const PARLIAMENT_OBJECTIVES: ObjectiveTemplate[] = [
  {
    title: 'High-Altitude Sounding Shot',
    description: 'Reach 50 km altitude with a custom Keibein rocket.',
    rewardMoneyK: 220, rewardScience: 25, prestigeReward: 5,
    objectiveType: 'altitude_50',
    achievementId: 'first_50km',
  },
  {
    title: 'Cross the 100 km Karman Line',
    description: 'Prove Keibein rockets can climb past 100 km into true outer space.',
    rewardMoneyK: 360, rewardScience: 45, prestigeReward: 9,
    objectiveType: 'altitude_100',
    achievementId: 'first_karman',
  },
  {
    title: 'Biological Spaceflight Trial',
    description: 'Fly a Pioneer Pod above 80 km and recover it safely under parachute.',
    rewardMoneyK: 320, rewardScience: 40, prestigeReward: 8,
    objectiveType: 'suborbital_animal',
    achievementId: 'first_animal',
  },
  {
    title: 'First Keibein Satellite',
    description: 'Place any probe or satellite into stable Low Earth Orbit (Pe >= 100 km).',
    rewardMoneyK: 750, rewardScience: 80, prestigeReward: 16,
    objectiveType: 'first_satellite',
    achievementId: 'first_satellite',
  },
  {
    title: 'First Citizen in Space',
    description: 'Launch a crewed capsule above 100 km and recover the astronaut alive.',
    rewardMoneyK: 900, rewardScience: 95, prestigeReward: 18,
    objectiveType: 'crewed_suborbital',
    achievementId: 'first_crewed_sub',
  },
  {
    title: 'Crewed Orbital Endurance',
    description: 'Place a crewed capsule into stable Earth orbit and bring the crew home.',
    rewardMoneyK: 1400, rewardScience: 130, prestigeReward: 22,
    objectiveType: 'crewed_orbit',
    achievementId: 'first_crewed_orbit',
  },
  {
    title: 'National Weather Watch',
    description: 'Launch a Weather Eye satellite into Low Earth Orbit for the Ministry of Agriculture.',
    rewardMoneyK: 520, rewardScience: 45, prestigeReward: 7,
    objectiveType: 'polar_weather',
  },
  {
    title: 'Trans-Oceanic Relay Link',
    description: 'Orbit a Relay Star communications satellite to earn permanent annual crown revenue.',
    rewardMoneyK: 680, rewardScience: 55, prestigeReward: 9,
    objectiveType: 'comms_relay',
  },
  {
    title: 'Reach for the Moon',
    description: 'Send a Keibein probe or crew craft to a Lunar Flyby encounter.',
    rewardMoneyK: 1500, rewardScience: 140, prestigeReward: 20,
    objectiveType: 'lunar_flyby',
    achievementId: 'first_lunar_flyby',
  },
  {
    title: 'Winged Orbital Recovery',
    description: 'Fly a Kite Glider or Gale Spaceplane to space and touch down on the Keibein Runway.',
    rewardMoneyK: 1600, rewardScience: 140, prestigeReward: 18,
    objectiveType: 'runway_spaceplane',
    achievementId: 'first_runway',
  },
  {
    title: 'Interplanetary Mariner Charter',
    description: 'Send a Wayfarer or Plunge Probe to encounter Venus or Mars.',
    rewardMoneyK: 2100, rewardScience: 200, prestigeReward: 25,
    objectiveType: 'mars_flyby',
    achievementId: 'first_venus_mars',
  },
  {
    title: 'Robotic Lunar Touchdown',
    description: 'Soft-land a Lantern Softlander on the Moon in the landing sequence.',
    rewardMoneyK: 1900, rewardScience: 165, prestigeReward: 22,
    objectiveType: 'lunar_probe_land',
    achievementId: 'first_probe_land',
  },
  {
    title: 'The Grand Lunar Mandate',
    description: 'Land Keibein astronauts safely on the surface of the Moon!',
    rewardMoneyK: 4500, rewardScience: 350, prestigeReward: 40,
    objectiveType: 'crewed_lunar_land',
    achievementId: 'first_crewed_lunar',
  },
];

export function generateContractsForYear(year: number, unlockedAchievements: string[]): ContractDef[] {
  const pool = PARLIAMENT_OBJECTIVES.filter(
    (obj) => !obj.achievementId || !unlockedAchievements.includes(obj.achievementId)
  );

  return pool.slice(0, 3).map((item, idx) => ({
    id: `ct_${idx}_${item.objectiveType}`,
    title: item.title,
    description: item.description,
    yearOffered: year,
    rewardMoneyK: item.rewardMoneyK,
    rewardScience: item.rewardScience,
    prestigeReward: item.prestigeReward,
    objectiveType: item.objectiveType,
    completed: false,
    accepted: true,
  }));
}
