// ============================================================================
// KEIBEIN HARDWARE CATALOG (1950-1970) — Section 5A through 5G
// Exact part IDs, names, stats, eras, variants, upgrades & flight heritage.
// Lore blurbs are written in the voice of Keibein engineers (no real-world names).
// ============================================================================

import {
  DoctrineChoice,
  EffectivePartStats,
  HeritageVehicleDef,
  PartCatalogDef,
  PartProgress,
  PartVariant,
  StackPartInstance,
  UpgradeLevel,
} from './types';

let uidSeq = 1;
export function makeUid(prefix = 'pt'): string {
  uidSeq += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidSeq}`;
}

export const PART_CATALOG: PartCatalogDef[] = [
  // ============================ 5A. ENGINES ============================
  {
    id: 'E01', name: 'Wren-A', shortName: 'Wren-A', category: 'engine', year: 1950, era: '1950s_early',
    techNodeId: 'prop_ballistic',
    lore: 'Early 1950s pump-fed alcohol/LOX engine—temperamental, thirsty, and tight on lift margin. Balance your fuel and weight carefully!',
    dryMassKg: 1450, propellant: 'alcohol', thrustSlKn: 148, thrustVacKn: 172, ispSl: 194, ispVac: 228,
    reliability: 62, costK: 55, buildDays: 14, width: 20, height: 22, canStack: true, canRadial: false,
    spriteStyle: 'eng_wren', lv3Perk: 'Hardened turbopump (+15% burn stability)',
  },
  {
    id: 'E02', name: 'Harrier', shortName: 'Harrier', category: 'engine', year: 1953, era: '1950s_early',
    techNodeId: 'prop_stretched',
    lore: 'Stretched combustion chamber derived from Wren trials. Enough punch for multi-stage sounding shots when paired with trimmed tanks.',
    dryMassKg: 950, propellant: 'alcohol', thrustSlKn: 295, thrustVacKn: 335, ispSl: 212, ispVac: 248,
    reliability: 74, costK: 85, buildDays: 18, width: 20, height: 22, canStack: true, canRadial: false,
    spriteStyle: 'eng_harrier', lv3Perk: 'Man-rated injector (+5% crew safety margin)',
  },
  {
    id: 'E03', name: 'Kestrel', shortName: 'Kestrel', category: 'engine', year: 1955, era: '1950s_late',
    techNodeId: 'prop_orbital_light',
    lore: 'Featherweight gimballed thruster built by Keibein’s Naval Research wing for lifting tiny orbital spheres.',
    dryMassKg: 650, propellant: 'kerolox', thrustSlKn: 135, thrustVacKn: 150, ispSl: 215, ispVac: 245,
    reliability: 78, costK: 55, buildDays: 12, width: 16, height: 20, canStack: true, canRadial: false,
    spriteStyle: 'eng_kestrel', lv3Perk: 'Precision gimbal (+25% pitch authority)',
  },
  {
    id: 'E04', name: 'Finch SRM', shortName: 'Finch SRM', category: 'engine', year: 1956, era: '1950s_late',
    techNodeId: 'prop_orbital_light',
    lore: 'Cast solid-grain kick motor. Light the match, hold your breath, and pray it points along the horizon.',
    dryMassKg: 75, wetMassKg: 420, propellant: 'solid', thrustSlKn: 20, thrustVacKn: 25, ispSl: 220, ispVac: 255,
    reliability: 85, costK: 15, buildDays: 5, width: 14, height: 18, canStack: true, canRadial: true,
    singleShot: true, spriteStyle: 'eng_finch', lv3Perk: 'Zero-void grain casting (+10% impulse)',
  },
  {
    id: 'E05', name: 'Gannet-4 Cluster', shortName: 'Gannet-4', category: 'engine', year: 1957, era: '1950s_late',
    techNodeId: 'prop_kerolox_cluster',
    lore: 'Four kerolox chambers fed by one roaring turbopump plus steering verniers. Built tough at Port Keibein.',
    dryMassKg: 1200, propellant: 'kerolox', thrustSlKn: 780, thrustVacKn: 1000, ispSl: 252, ispVac: 310,
    reliability: 90, costK: 150, buildDays: 24, width: 28, height: 24, canStack: true, canRadial: false,
    spriteStyle: 'eng_gannet', lv3Perk: 'Vernier sync control (+20% gimbal authority)',
  },
  {
    id: 'E06', name: 'Osprey Booster Pair', shortName: 'Osprey Bst', category: 'engine', year: 1958, era: '1950s_late',
    techNodeId: 'prop_stage_half',
    lore: 'Twin skirt-mounted booster bells shed cleanly mid-ascent so the core sustainer can sprint to orbit.',
    dryMassKg: 3000, propellant: 'kerolox', thrustSlKn: 1500, thrustVacKn: 1670, ispSl: 258, ispVac: 292,
    reliability: 86, costK: 210, buildDays: 26, width: 16, height: 26, canStack: false, canRadial: true, radialOnly: true,
    spriteStyle: 'eng_osprey_bst', lv3Perk: 'Pyro-ring quick release (zero separation jam)',
  },
  {
    id: 'E07', name: 'Osprey Sustainer', shortName: 'Osprey Sus', category: 'engine', year: 1958, era: '1950s_late',
    techNodeId: 'prop_stage_half',
    lore: 'High-expansion kerolox core bell engineered to keep firing cleanly from sea level straight into vacuum.',
    dryMassKg: 480, propellant: 'kerolox', thrustSlKn: 270, thrustVacKn: 365, ispSl: 220, ispVac: 316,
    reliability: 88, costK: 70, buildDays: 16, width: 20, height: 22, canStack: true, canRadial: false,
    spriteStyle: 'eng_osprey_sus', lv3Perk: 'Extended vacuum nozzle (+12s vac Isp)',
  },
  {
    id: 'E08', name: 'Lamprey-H', shortName: 'Lamprey-H', category: 'engine', year: 1960, era: '1960s_early',
    techNodeId: 'prop_hydrolox',
    lore: 'Keibein’s first liquid-hydrogen expander engine. Temperamental on the test stand, peerless above 100 km.',
    dryMassKg: 140, propellant: 'hydrolox', thrustSlKn: 10, thrustVacKn: 66, ispSl: 210, ispVac: 444,
    reliability: 84, costK: 120, buildDays: 22, width: 18, height: 22, canStack: true, canRadial: false,
    restarts: 4, spriteStyle: 'eng_lamprey', lv3Perk: 'Multi-relight chilldown valves (unlimited restarts)',
  },
  {
    id: 'E09', name: 'Bastion-1', shortName: 'Bastion-1', category: 'engine', year: 1960, era: '1960s_early',
    techNodeId: 'prop_hypergolic',
    lore: 'Twin-chamber storable hypergolic lifter. Ignites on contact—no spark plugs, no cryogenic boiloff, toxic fumes.',
    dryMassKg: 1800, propellant: 'hypergolic', thrustSlKn: 1900, thrustVacKn: 2100, ispSl: 258, ispVac: 296,
    reliability: 87, costK: 190, buildDays: 25, width: 26, height: 24, canStack: true, canRadial: false,
    spriteStyle: 'eng_bastion1', lv3Perk: 'Instant hypergolic ignition (+6% start reliability)',
  },
  {
    id: 'E10', name: 'Bastion-2', shortName: 'Bastion-2', category: 'engine', year: 1960, era: '1960s_early',
    techNodeId: 'prop_hypergolic',
    lore: 'Ablatively cooled upper-stage twin to Bastion-1, tuned for reliable orbital insertion with heavy crew capsules.',
    dryMassKg: 550, propellant: 'hypergolic', thrustSlKn: 120, thrustVacKn: 445, ispSl: 180, ispVac: 316,
    reliability: 89, costK: 105, buildDays: 18, width: 22, height: 22, canStack: true, canRadial: false,
    restarts: 2, spriteStyle: 'eng_bastion2', lv3Perk: 'Reinforced ablative skirt (+15% heat margin)',
  },
  {
    id: 'E11', name: 'Sparrow-Lift Block', shortName: 'Sparrow-Blk', category: 'engine', year: 1962, era: '1960s_early',
    techNodeId: 'prop_soyuz_upper',
    lore: 'Four-nozzle upper engine block with built-in verniers—smooth as clockwork for ferrying crews to orbit.',
    dryMassKg: 470, propellant: 'kerolox', thrustSlKn: 80, thrustVacKn: 300, ispSl: 190, ispVac: 320,
    reliability: 91, costK: 95, buildDays: 16, width: 24, height: 20, canStack: true, canRadial: false,
    restarts: 2, spriteStyle: 'eng_sparrow', lv3Perk: 'Open-truss hot-staging (zero ullage loss)',
  },
  {
    id: 'E12', name: 'Titan Hammer F', shortName: 'Hammer F', category: 'engine', year: 1965, era: '1960s_late',
    techNodeId: 'prop_superheavy',
    lore: 'A cathedral-sized single kerolox chamber shaking windows ten miles from the stand. Baffles tame its roar.',
    dryMassKg: 8400, propellant: 'kerolox', thrustSlKn: 6770, thrustVacKn: 7780, ispSl: 263, ispVac: 304,
    reliability: 81, costK: 650, buildDays: 45, width: 34, height: 30, canStack: true, canRadial: false,
    combustionInstability: true, spriteStyle: 'eng_hammer', lv3Perk: 'Baffled injector plate (eliminates combustion instability)',
  },
  {
    id: 'E13', name: 'Zephyr-J', shortName: 'Zephyr-J', category: 'engine', year: 1965, era: '1960s_late',
    techNodeId: 'prop_superheavy',
    lore: 'Restartable high-thrust liquid-hydrogen upper engine built to hurl lunar expeditions beyond Earth gravity.',
    dryMassKg: 1600, propellant: 'hydrolox', thrustSlKn: 300, thrustVacKn: 1030, ispSl: 200, ispVac: 421,
    reliability: 85, costK: 430, buildDays: 34, width: 28, height: 26, canStack: true, canRadial: false,
    restarts: 3, spriteStyle: 'eng_zephyr', lv3Perk: 'Orbit-relight starter sphere (+3 restarts)',
  },
  {
    id: 'E14', name: 'Hive-NK Cluster', shortName: 'Hive-NK x30', category: 'engine', year: 1966, era: '1960s_late',
    techNodeId: 'prop_cluster_heavy',
    lore: 'Thirty closed-cycle staged-combustion engines wired in concentric rings. Cheap raw power—if they all behave.',
    dryMassKg: 26500, propellant: 'kerolox', thrustSlKn: 45300, thrustVacKn: 50800, ispSl: 331, ispVac: 331,
    reliability: 58, costK: 520, buildDays: 38, width: 36, height: 28, canStack: true, canRadial: false,
    clusterCount: 30, spriteStyle: 'eng_hive', lv3Perk: 'KORD engine-out isolation (halves cascade risk)',
  },
  {
    id: 'E15', name: 'Cricket Descent', shortName: 'Cricket Desc', category: 'engine', year: 1967, era: '1960s_late',
    techNodeId: 'prop_lunar_engines',
    lore: 'Deep-throttling hypergolic lander engine (10–100%) designed to hover smoothly above lunar craters.',
    dryMassKg: 180, propellant: 'hypergolic', thrustSlKn: 25, thrustVacKn: 45, ispSl: 220, ispVac: 311,
    reliability: 92, costK: 240, buildDays: 22, width: 20, height: 18, canStack: true, canRadial: false,
    throttleable: true, restarts: 5, spriteStyle: 'eng_cricket_d', lv3Perk: 'Precision hover pintle (+20% landing stability)',
  },
  {
    id: 'E16', name: 'Cricket Ascent', shortName: 'Cricket Asc', category: 'engine', year: 1967, era: '1960s_late',
    techNodeId: 'prop_lunar_engines',
    lore: 'Hyper-simplified single-shot lunar takeoff engine. No turbopumps, no second chances—it simply must light.',
    dryMassKg: 85, propellant: 'hypergolic', thrustSlKn: 12, thrustVacKn: 16, ispSl: 220, ispVac: 311,
    reliability: 93, costK: 120, buildDays: 16, width: 16, height: 16, canStack: true, canRadial: false,
    singleShot: true, spriteStyle: 'eng_cricket_a', lv3Perk: 'Dual redundant valves (+5% ignition reliability)',
  },
  {
    id: 'E17', name: 'Meridian SPS', shortName: 'Meridian SPS', category: 'engine', year: 1966, era: '1960s_late',
    techNodeId: 'prop_lunar_engines',
    lore: 'Big-bell service module engine capable of thirty restarts—your ticket into and back out of lunar orbit.',
    dryMassKg: 300, propellant: 'hypergolic', thrustSlKn: 40, thrustVacKn: 91, ispSl: 200, ispVac: 314,
    reliability: 94, costK: 210, buildDays: 22, width: 22, height: 22, canStack: true, canRadial: false,
    restarts: 20, spriteStyle: 'eng_sps', lv3Perk: 'Titanium skirt extension (+10s vac Isp)',
  },
  {
    id: 'E18', name: 'Vernier RCS Quad', shortName: 'RCS Quad', category: 'engine', year: 1953, era: '1950s_early',
    techNodeId: 'prop_stretched',
    lore: 'Four tiny monopropellant nozzles mounted on hull sides for crisp attitude control and orbital docking.',
    dryMassKg: 12, wetMassKg: 48, propellant: 'monoprop', thrustSlKn: 0.45, thrustVacKn: 0.45, ispSl: 220, ispVac: 270,
    reliability: 95, costK: 18, buildDays: 6, width: 10, height: 12, canStack: false, canRadial: true, radialOnly: true,
    spriteStyle: 'eng_rcs', lv3Perk: 'Pulse-width modulation (-30% RCS fuel use)',
  },
  // ORIGINAL KEIBEIN ENGINES
  {
    id: 'E90', name: 'Heron Aerospike', shortName: 'Heron Spike', category: 'engine', year: 1963, era: '1960s_early',
    techNodeId: 'prop_keibein_exotic', original: true,
    lore: 'Keibein’s signature linear plug nozzle: automatically adjusts expansion from sea level to vacuum.',
    dryMassKg: 2100, propellant: 'kerolox', thrustSlKn: 1100, thrustVacKn: 1250, ispSl: 285, ispVac: 330,
    reliability: 74, costK: 380, buildDays: 28, width: 28, height: 24, canStack: true, canRadial: false,
    spriteStyle: 'eng_heron', lv3Perk: 'Regenerative ramp cooling (+8% Rel & +15% heat tolerance)',
  },
  {
    id: 'E91', name: 'Tidewater Pulse', shortName: 'Tidewater', category: 'engine', year: 1964, era: '1960s_early',
    techNodeId: 'prop_keibein_exotic', original: true,
    lore: 'Rapid-cycling detonation chamber conceived by Keibein coastal acousticians. Buzzes like a hornet, sips fuel.',
    dryMassKg: 900, propellant: 'kerolox', thrustSlKn: 40, thrustVacKn: 140, ispSl: 240, ispVac: 360,
    reliability: 70, costK: 310, buildDays: 26, width: 22, height: 22, canStack: true, canRadial: false,
    restarts: 10, spriteStyle: 'eng_tidewater', lv3Perk: 'Acoustic damper ring (eliminates thrust jitter)',
  },
  {
    id: 'E92', name: 'Lantern NTR', shortName: 'Lantern NTR', category: 'engine', year: 1968, era: '1960s_late',
    techNodeId: 'prop_nuclear_electric', original: true,
    lore: 'Graphite-core nuclear thermal upper stage. Superheats liquid hydrogen to 825s Isp—keep crew 50 m forward!',
    dryMassKg: 3900, propellant: 'nuclear', thrustSlKn: 80, thrustVacKn: 335, ispSl: 350, ispVac: 825,
    reliability: 66, costK: 900, buildDays: 55, width: 28, height: 34, canStack: true, canRadial: false,
    radiationHazard: true, restarts: 8, spriteStyle: 'eng_lantern', lv3Perk: 'Borated shadow shield (cuts crew rad hazard)',
  },
  {
    id: 'E93', name: 'Ion Lark', shortName: 'Ion Lark', category: 'engine', year: 1969, era: '1960s_late',
    techNodeId: 'prop_nuclear_electric', original: true,
    lore: 'Whisper-gentle electrostatic thruster emitting an eerie cyan beam. Needs strong solar/RTG power for outer-planet cruises.',
    dryMassKg: 35, propellant: 'electric', thrustSlKn: 0.0005, thrustVacKn: 0.0005, ispSl: 1000, ispVac: 3000,
    reliability: 82, costK: 200, buildDays: 24, width: 14, height: 14, canStack: true, canRadial: true,
    restarts: 99, spriteStyle: 'eng_ion', lv3Perk: 'Dual-grid optics (+50% electric thrust efficiency)',
  },

  // ============================ 5B. PROPELLANT TANKS ============================
  {
    id: 'T01', name: 'Wren Tank S', shortName: 'Wren Tank', category: 'tank', year: 1950, era: '1950s_early',
    techNodeId: 'prop_ballistic',
    lore: 'Heavy welded-steel alcohol/LOX cylinder. Load too much fuel and Wren-A cannot clear the pad; too little and you stall short of space.',
    dryMassKg: 820, wetMassKg: 5150, propellant: 'alcohol', reliability: 82, costK: 22, buildDays: 8,
    width: 20, height: 28, canStack: true, canRadial: false, spriteStyle: 'tank_wren', lv3Perk: 'Internal anti-slosh baffles',
  },
  {
    id: 'T02', name: 'Harrier Tank M', shortName: 'Harrier Tank', category: 'tank', year: 1953, era: '1950s_early',
    techNodeId: 'prop_stretched',
    lore: 'Elongated welded tank section that extends sounding-rocket reach and pushes early multi-stage stacks toward 100 km.',
    dryMassKg: 2600, wetMassKg: 23500, propellant: 'alcohol', reliability: 85, costK: 60, buildDays: 14,
    width: 22, height: 40, canStack: true, canRadial: false, spriteStyle: 'tank_harrier', lv3Perk: 'Milled skin (-10% dry mass)',
  },
  {
    id: 'T03', name: 'Gannet Core Tank', shortName: 'Gannet Core', category: 'tank', year: 1957, era: '1950s_late',
    techNodeId: 'prop_kerolox_cluster',
    lore: 'Waisted olive-drab kerolox core designed to carry four tapered strap-on boosters around its flanks.',
    dryMassKg: 6500, wetMassKg: 95000, propellant: 'kerolox', reliability: 91, costK: 140, buildDays: 20,
    width: 26, height: 48, canStack: true, canRadial: false, spriteStyle: 'tank_gannet_core', lv3Perk: 'Common bulkhead (+5% propellant load)',
  },
  {
    id: 'T04', name: 'Gannet Strap-On', shortName: 'Gannet Pod', category: 'tank', year: 1957, era: '1950s_late',
    techNodeId: 'prop_kerolox_cluster',
    lore: 'Conical liquid side-booster pack with integral Gannet thruster—peels away in a dramatic four-way flower.',
    dryMassKg: 2800, wetMassKg: 40000, propellant: 'kerolox', thrustSlKn: 480, thrustVacKn: 560, ispSl: 252, ispVac: 306,
    reliability: 90, costK: 70, buildDays: 14, width: 16, height: 42, canStack: false, canRadial: true, radialOnly: true,
    spriteStyle: 'tank_gannet_strap', lv3Perk: 'Pneumatic tumble-clear jets',
  },
  {
    id: 'T05', name: 'Osprey Balloon', shortName: 'Osprey Tank', category: 'tank', year: 1958, era: '1950s_late',
    techNodeId: 'prop_stage_half',
    lore: 'Paper-thin stainless steel tank kept rigid solely by internal gas pressure. Unbeatable mass ratio.',
    dryMassKg: 5300, wetMassKg: 110000, propellant: 'kerolox', reliability: 84, costK: 130, buildDays: 22,
    width: 26, height: 46, canStack: true, canRadial: false, spriteStyle: 'tank_osprey', lv3Perk: 'Auto-pressurization manifold (+6% Rel)',
  },
  {
    id: 'T06', name: 'Bastion Tank', shortName: 'Bastion Tank', category: 'tank', year: 1960, era: '1960s_early',
    techNodeId: 'prop_hypergolic',
    lore: 'Chemically milled aluminum-alloy cylinder built for dense room-temperature hypergolic propellants.',
    dryMassKg: 4300, wetMassKg: 118000, propellant: 'hypergolic', reliability: 91, costK: 135, buildDays: 18,
    width: 26, height: 46, canStack: true, canRadial: false, spriteStyle: 'tank_bastion', lv3Perk: 'Pogo-oscillation accumulator',
  },
  {
    id: 'T07', name: 'Lamprey Hydro', shortName: 'Lamprey Tank', category: 'tank', year: 1960, era: '1960s_early',
    techNodeId: 'prop_hydrolox',
    lore: 'Foam-insulated cryogenic hydrogen/oxygen upper tank. Light as a feather when dry, frigid to handle.',
    dryMassKg: 2000, wetMassKg: 18000, propellant: 'hydrolox', reliability: 85, costK: 110, buildDays: 20,
    width: 22, height: 32, canStack: true, canRadial: false, spriteStyle: 'tank_lamprey', lv3Perk: 'Reflective foil boiloff shield',
  },
  {
    id: 'T08', name: 'Colossus Stage 1', shortName: 'Colossus S1', category: 'tank', year: 1965, era: '1960s_late',
    techNodeId: 'prop_superheavy',
    lore: 'Monumental black-and-white checkered kerolox leviathan—holds two thousand tonnes of moon-bound fuel.',
    dryMassKg: 135000, wetMassKg: 2150000, propellant: 'kerolox', reliability: 92, costK: 800, buildDays: 55,
    width: 36, height: 56, canStack: true, canRadial: false, spriteStyle: 'tank_colossus1', lv3Perk: 'Weight-saved stringers (-8% dry mass)',
  },
  {
    id: 'T09', name: 'Colossus Stage 2', shortName: 'Colossus S2', category: 'tank', year: 1965, era: '1960s_late',
    techNodeId: 'prop_superheavy',
    lore: 'Giant common-bulkhead hydrolox second stage engineered to feed a cluster of Zephyr-J engines.',
    dryMassKg: 36000, wetMassKg: 480000, propellant: 'hydrolox', reliability: 89, costK: 520, buildDays: 40,
    width: 34, height: 46, canStack: true, canRadial: false, spriteStyle: 'tank_colossus2', lv3Perk: 'Spray-on insulation (-10% boiloff)',
  },
  {
    id: 'T10', name: 'Zephyr Stage 3', shortName: 'Zephyr S3', category: 'tank', year: 1965, era: '1960s_late',
    techNodeId: 'prop_superheavy',
    lore: 'Restartable translunar injection stage that parks in Earth orbit before firing toward the Moon.',
    dryMassKg: 13000, wetMassKg: 120000, propellant: 'hydrolox', reliability: 91, costK: 260, buildDays: 30,
    width: 28, height: 36, canStack: true, canRadial: false, spriteStyle: 'tank_zephyr3', lv3Perk: 'Orbital ullage thrusters (+100% relight)',
  },
  {
    id: 'T11', name: 'Leviathan Stack', shortName: 'Leviathan', category: 'tank', year: 1966, era: '1960s_late',
    techNodeId: 'prop_cluster_heavy',
    lore: 'Tapered conical spherical-tank core designed to feed the thirty-engine Hive-NK ring below.',
    dryMassKg: 190000, wetMassKg: 2300000, propellant: 'kerolox', reliability: 78, costK: 650, buildDays: 45,
    width: 36, height: 54, canStack: true, canRadial: false, spriteStyle: 'tank_leviathan', lv3Perk: 'Cross-feed balance valves',
  },
  {
    id: 'T12', name: 'Pebble Tank', shortName: 'Pebble Tank', category: 'tank', year: 1962, era: '1960s_early',
    techNodeId: 'prop_hive_modular', original: true,
    lore: 'Keibein’s factory-stamped 1/8-scale modular tank—stack or strap up to eight in any Hive cluster!',
    dryMassKg: 450, wetMassKg: 6000, propellant: 'kerolox', thrustSlKn: 110, thrustVacKn: 128, ispSl: 255, ispVac: 295,
    reliability: 84, costK: 18, buildDays: 4, width: 16, height: 28, canStack: true, canRadial: true,
    spriteStyle: 'tank_pebble', lv3Perk: 'Assembly-line weld jig (-15% cost)',
  },

  // ============================ 5D. CREW CAPSULES, MODULES & LANDERS ============================
  {
    id: 'C00', name: 'Sounding Nosecone', shortName: 'Nosecone Bay', category: 'capsule', year: 1950, era: '1950s_early',
    techNodeId: 'prop_ballistic',
    lore: 'Aerodynamic steel instrument nosecone with a roomy internal payload bay—drop guidance computers, batteries, radio beacons, and parachutes right inside.',
    dryMassKg: 240, isProbe: true, crewCapacity: 0, powerCapacityWh: 40, reliability: 92, costK: 18, buildDays: 5,
    width: 20, height: 22, canStack: true, canRadial: false, internalBaySlots: 5, heatToleranceK: 1450, spriteStyle: 'cap_nosecone',
    lv3Perk: 'Streamlined ogive tip (-15% aero drag)',
  },
  {
    id: 'C01', name: 'Pioneer Pod', shortName: 'Pioneer Pod', category: 'capsule', year: 1951, era: '1950s_early',
    techNodeId: 'crew_animal',
    lore: 'Aerodynamic pressurized bio-recovery nosecone capsule carrying Keibein’s brave canine & rodent pioneers—includes an internal bay for guidance, batteries, and parachutes.',
    dryMassKg: 450, isAnimalPod: true, crewCapacity: 0, lifeSupportDays: 3, powerCapacityWh: 40, reliability: 85, costK: 60, buildDays: 14,
    width: 20, height: 24, canStack: true, canRadial: false, internalBaySlots: 4, heatToleranceK: 1500, spriteStyle: 'cap_pioneer',
    lv3Perk: 'Bio-telemetry recorder (+20% biological science)',
  },
  {
    id: 'C02', name: 'Lark-1', shortName: 'Lark-1', category: 'capsule', year: 1958, era: '1950s_late',
    techNodeId: 'crew_suborbital',
    lore: 'Cramped titanium-skinned conical capsule for Keibein’s first solo pilot flights beyond the Karman line.',
    dryMassKg: 1400, crewCapacity: 1, lifeSupportDays: 1, reliability: 86, costK: 260, buildDays: 24,
    oxygenUnits: 140, waterUnits: 140, foodUnits: 140, heatToleranceK: 1900,
    width: 20, height: 22, canStack: true, canRadial: false, spriteStyle: 'cap_lark1',
    lv3Perk: 'Manual fly-by-wire verniers (+15% attitude control)',
  },
  {
    id: 'C03', name: 'Lark-2', shortName: 'Lark-2', category: 'capsule', year: 1959, era: '1950s_late',
    techNodeId: 'crew_orbital',
    lore: 'Full orbital solo spacecraft with integral solid retro-pack and heavy spherical ablative shell.',
    dryMassKg: 1300, crewCapacity: 1, lifeSupportDays: 2, reliability: 90, costK: 340, buildDays: 28,
    oxygenUnits: 220, waterUnits: 220, foodUnits: 220, heatToleranceK: 2350,
    width: 22, height: 22, canStack: true, canRadial: false, spriteStyle: 'cap_lark2',
    lv3Perk: 'Enhanced retro-thruster pack (+15% reentry margin)',
  },
  {
    id: 'C04', name: 'Twin Lark', shortName: 'Twin Lark', category: 'capsule', year: 1962, era: '1960s_early',
    techNodeId: 'crew_multi',
    lore: 'Two-seat maneuverable craft with EVA hatch, fuel cells, and forward docking nose for orbital rendezvous.',
    dryMassKg: 3800, crewCapacity: 2, lifeSupportDays: 14, reliability: 91, costK: 600, buildDays: 34,
    hasDockingPort: true, oxygenUnits: 600, waterUnits: 600, foodUnits: 600, heatToleranceK: 2500,
    width: 24, height: 26, canStack: true, canRadial: false, spriteStyle: 'cap_twinlark',
    lv3Perk: 'Ejection-seat escape & EVA tether (+20% orbit science)',
  },
  {
    id: 'C05', name: 'Dawnstar', shortName: 'Dawnstar', category: 'capsule', year: 1961, era: '1960s_early',
    techNodeId: 'crew_multi',
    lore: 'Three cosmonauts squeezed shoulder-to-shoulder into an enlarged sphere—affordable prestige, tight quarters.',
    dryMassKg: 5300, crewCapacity: 3, lifeSupportDays: 2, reliability: 84, costK: 480, buildDays: 26,
    oxygenUnits: 340, waterUnits: 340, foodUnits: 340, heatToleranceK: 2250,
    width: 26, height: 24, canStack: true, canRadial: false, spriteStyle: 'cap_dawnstar',
    lv3Perk: 'Inflatable airlock (enables first spacewalk)',
  },
  {
    id: 'C06', name: 'Sparrow Orbital', shortName: 'Sparrow Orb', category: 'capsule', year: 1963, era: '1960s_early',
    techNodeId: 'crew_long_duration',
    lore: 'Three-part modular ferry: spherical living room, bell descent cabin, and solar-winged service trunk.',
    dryMassKg: 6600, wetMassKg: 7600, propellant: 'hypergolic', crewCapacity: 3, lifeSupportDays: 30,
    reliability: 92, costK: 700, buildDays: 36, hasDockingPort: true,
    oxygenUnits: 1200, waterUnits: 1200, foodUnits: 1200, powerGenW: 45, heatToleranceK: 2600,
    width: 24, height: 34, canStack: true, canRadial: false, spriteStyle: 'cap_sparrow',
    lv3Perk: 'Soft-landing retro-rockets (cuts hard landing risk)',
  },
  {
    id: 'C07', name: 'Meridian CM', shortName: 'Meridian CM', category: 'capsule', year: 1966, era: '1960s_late',
    techNodeId: 'crew_lunar',
    lore: 'Three-crew deep-space command module armored to survive blistering 11 km/s lunar-return reentries.',
    dryMassKg: 5800, crewCapacity: 3, lifeSupportDays: 14, reliability: 93, costK: 850, buildDays: 42,
    hasDockingPort: true, oxygenUnits: 1600, waterUnits: 1600, foodUnits: 1600, heatToleranceK: 3400,
    width: 28, height: 26, canStack: true, canRadial: false, spriteStyle: 'cap_meridian_cm',
    lv3Perk: 'Guided lifting reentry (+15% heat shield rating)',
  },
  {
    id: 'C08', name: 'Meridian SM', shortName: 'Meridian SM', category: 'capsule', year: 1966, era: '1960s_late',
    techNodeId: 'crew_lunar',
    lore: 'Cylindrical silver service trunk carrying fuel cells, oxygen/hydrogen cryotanks, and propellant for Meridian SPS.',
    dryMassKg: 6100, wetMassKg: 24500, propellant: 'hypergolic', reliability: 94, costK: 600, buildDays: 32,
    oxygenUnits: 2000, waterUnits: 2000, foodUnits: 1400, powerCapacityWh: 800, powerGenW: 90,
    width: 28, height: 34, canStack: true, canRadial: false, spriteStyle: 'cap_meridian_sm',
    lv3Perk: 'Redundant triple fuel-cell manifold',
  },
  {
    id: 'C09', name: 'Cricket Lander', shortName: 'Cricket LM', category: 'capsule', year: 1967, era: '1960s_late',
    techNodeId: 'crew_lander',
    lore: 'Foil-wrapped two-crew spider built strictly for vacuum. Lands on four crushable legs and blasts off from its own base.',
    dryMassKg: 4300, wetMassKg: 15000, propellant: 'hypergolic', crewCapacity: 2, lifeSupportDays: 5,
    isLander: true, hasDockingPort: true, reliability: 92, costK: 1200, buildDays: 48,
    oxygenUnits: 700, waterUnits: 700, foodUnits: 700, powerCapacityWh: 500,
    width: 30, height: 28, canStack: true, canRadial: false, spriteStyle: 'cap_cricket',
    lv3Perk: 'Extended lunar rover bay (+35% surface science)',
  },
  {
    id: 'C10', name: 'Hopper One-Man Lander', shortName: 'Hopper LM', category: 'capsule', year: 1967, era: '1960s_late',
    techNodeId: 'crew_lander',
    lore: 'Compact single-pilot lunar hopper—light enough for smaller boosters, demanding nerves of steel on approach.',
    dryMassKg: 1900, wetMassKg: 5500, propellant: 'hypergolic', crewCapacity: 1, lifeSupportDays: 1,
    isLander: true, reliability: 85, costK: 750, buildDays: 34,
    oxygenUnits: 200, waterUnits: 200, foodUnits: 200, powerCapacityWh: 260,
    width: 24, height: 24, canStack: true, canRadial: false, spriteStyle: 'cap_hopper',
    lv3Perk: 'Surface anchor rockets (+15% slope tolerance)',
  },
  {
    id: 'C11', name: 'Docking Collar', shortName: 'Dock Collar', category: 'capsule', year: 1962, era: '1960s_early',
    techNodeId: 'crew_multi',
    lore: 'Standardized probe-and-drogue capture ring required for orbital rendezvous and station link-ups.',
    dryMassKg: 180, hasDockingPort: true, reliability: 95, costK: 40, buildDays: 10,
    width: 18, height: 8, canStack: true, canRadial: false, spriteStyle: 'cap_dock',
    lv3Perk: 'Auto-centering latches (+25% rendezvous margin)',
  },
  {
    id: 'C12', name: 'Escape Tower', shortName: 'Escape LES', category: 'capsule', year: 1958, era: '1950s_late',
    techNodeId: 'crew_suborbital',
    lore: 'Solid rocket tractor lattice perched on the capsule nose—yanks the crew clear in milliseconds if the pad goes bad.',
    dryMassKg: 700, hasEscapeTower: true, reliability: 88, costK: 55, buildDays: 12,
    width: 16, height: 26, canStack: true, canRadial: false, spriteStyle: 'cap_les',
    lv3Perk: 'Zero-zero pad abort (99% crew survival on abort)',
  },
  // ORIGINAL KEIBEIN CAPSULES
  {
    id: 'C90', name: 'Kite Glider-Capsule', shortName: 'Kite Glider', category: 'capsule', year: 1964, era: '1960s_early',
    techNodeId: 'crew_reusable', original: true,
    lore: 'Keibein’s sleek wedge lifting-body glides down at a gentle 3G and touches down cleanly on the Keibein runway!',
    dryMassKg: 4200, crewCapacity: 2, lifeSupportDays: 7, canRunwayLand: true, reliability: 80, costK: 650, buildDays: 38,
    oxygenUnits: 520, waterUnits: 520, foodUnits: 520, heatToleranceK: 2800,
    width: 30, height: 28, canStack: true, canRadial: false, spriteStyle: 'cap_kite',
    lv3Perk: 'Refurbishable airframe (recovers 65% capsule cost on runway)',
  },
  {
    id: 'C91', name: 'Beacon Hab', shortName: 'Beacon Hab', category: 'capsule', year: 1968, era: '1960s_late',
    techNodeId: 'crew_station', original: true,
    lore: 'Pressurized Keibein orbital workshop with docking collars for Sparrow & Dawnstar ferries—enables long science campaigns.',
    dryMassKg: 9000, crewCapacity: 3, lifeSupportDays: 60, isStation: true, hasDockingPort: true,
    reliability: 88, costK: 900, buildDays: 50,
    oxygenUnits: 2800, waterUnits: 2800, foodUnits: 2800, powerGenW: 120, scienceBonus: 0.45,
    width: 30, height: 44, canStack: true, canRadial: false, spriteStyle: 'cap_beacon',
    lv3Perk: 'Zero-G optical lab (+40% orbital science)',
  },

  // ============================ 5E. PROBES, SATELLITES & SCIENCE ============================
  {
    id: 'P01', name: 'Tern-1', shortName: 'Tern-1', category: 'probe', year: 1956, era: '1950s_late',
    techNodeId: 'sci_first_sat',
    lore: 'Polished metal sphere with four trailing whip antennas. Emits a triumphant radio beep heard across the globe.',
    dryMassKg: 85, isProbe: true, scienceBonus: 0.15, reliability: 82, costK: 120, buildDays: 14,
    powerCapacityWh: 90, width: 16, height: 16, canStack: true, canRadial: false, spriteStyle: 'probe_tern1',
    lv3Perk: 'High-contrast beacon (+25% first-orbit prestige)',
  },
  {
    id: 'P02', name: 'Tern-3 Explorer', shortName: 'Tern-3 Exp', category: 'probe', year: 1957, era: '1950s_late',
    techNodeId: 'sci_first_sat',
    lore: 'Pencil-shaped scientific satellite packed with Geiger tubes to chart Earth’s hidden trapped radiation belts.',
    dryMassKg: 14, isProbe: true, scienceBonus: 0.30, reliability: 86, costK: 150, buildDays: 16,
    powerCapacityWh: 110, width: 12, height: 22, canStack: true, canRadial: false, spriteStyle: 'probe_tern3',
    lv3Perk: 'Dual cosmic-ray counters (+25% orbital science)',
  },
  {
    id: 'P03', name: 'Scout Impactor', shortName: 'Scout Imp', category: 'probe', year: 1961, era: '1960s_early',
    techNodeId: 'sci_lunar_probes',
    lore: 'Television-nosed lunar diver that beams back razor-sharp close-ups right up to the millisecond of crater impact.',
    dryMassKg: 360, isProbe: true, scienceBonus: 0.35, reliability: 72, costK: 400, buildDays: 24,
    powerCapacityWh: 220, powerGenW: 18, width: 18, height: 24, canStack: true, canRadial: false, spriteStyle: 'probe_scout',
    lv3Perk: 'High-frame TV vidicon (+30% lunar impact science)',
  },
  {
    id: 'P04', name: 'Lantern Softlander', shortName: 'Lantern Land', category: 'probe', year: 1965, era: '1960s_late',
    techNodeId: 'sci_lunar_landers',
    lore: 'Three-legged robotic scout with radar altimeter, retro motor, and scoop to test whether lunar dust can hold a crew.',
    dryMassKg: 1000, wetMassKg: 1450, propellant: 'hypergolic', isProbe: true, isLander: true,
    scienceBonus: 0.50, reliability: 78, costK: 900, buildDays: 34, powerCapacityWh: 320, powerGenW: 25,
    width: 24, height: 22, canStack: true, canRadial: false, spriteStyle: 'probe_softlander',
    lv3Perk: 'Soil-claw spectrometer (+35% surface science)',
  },
  {
    id: 'P05', name: 'Wayfarer Flyby', shortName: 'Wayfarer', category: 'probe', year: 1962, era: '1960s_early',
    techNodeId: 'sci_interplanetary',
    lore: 'Four-winged solar-powered cruiser designed for 8-month interplanetary voyages past Venus and Mars.',
    dryMassKg: 200, isProbe: true, scienceBonus: 0.55, reliability: 80, costK: 800, buildDays: 32,
    powerCapacityWh: 300, powerGenW: 35, width: 24, height: 20, canStack: true, canRadial: false, spriteStyle: 'probe_wayfarer',
    lv3Perk: 'Infrared radiometer (+30% planetary flyby science)',
  },
  {
    id: 'P06', name: 'Plunge Probe', shortName: 'Plunge Prb', category: 'probe', year: 1966, era: '1960s_late',
    techNodeId: 'sci_planetary_entry',
    lore: 'Titanium pressure-vessel bathysphere engineered to survive Venus’s 90-bar acid furnace long enough to radio home.',
    dryMassKg: 1100, isProbe: true, isLander: true, scienceBonus: 0.65, reliability: 74, costK: 1100, buildDays: 38,
    heatToleranceK: 3800, powerCapacityWh: 360, width: 22, height: 24, canStack: true, canRadial: false, spriteStyle: 'probe_plunge',
    lv3Perk: 'Phase-change wax coolant (+40% Venus survival)',
  },
  {
    id: 'P07', name: 'Weather Eye', shortName: 'Weather Eye', category: 'probe', year: 1960, era: '1960s_early',
    techNodeId: 'sci_earth_apps',
    lore: 'Drum-shaped meteorological hatbox packed with solar cells and cloud-watching lenses beloved by Keibein farmers.',
    dryMassKg: 120, isProbe: true, scienceBonus: 0.25, reliability: 90, costK: 250, buildDays: 18,
    powerCapacityWh: 180, powerGenW: 22, width: 18, height: 16, canStack: true, canRadial: false, spriteStyle: 'probe_weather',
    lv3Perk: 'Storm-track optics (+5 public opinion per launch)',
  },
  {
    id: 'P08', name: 'Relay Star', shortName: 'Relay Star', category: 'probe', year: 1962, era: '1960s_early',
    techNodeId: 'sci_earth_apps',
    lore: 'Faceted communications sphere that relays live television across oceans—earns commercial crown revenue & boosts tracking.',
    dryMassKg: 80, isProbe: true, scienceBonus: 0.20, commsIncomeBonus: 180, trackingRangeBonus: 0.15,
    reliability: 92, costK: 420, buildDays: 20, powerCapacityWh: 200, powerGenW: 25,
    width: 16, height: 16, canStack: true, canRadial: false, spriteStyle: 'probe_relay',
    lv3Perk: 'Dual transponders (+₭120K extra annual revenue)',
  },
  {
    id: 'P09', name: 'Surveyor Orbiter', shortName: 'Surveyor Orb', category: 'probe', year: 1966, era: '1960s_late',
    techNodeId: 'sci_lunar_landers',
    lore: 'High-resolution lunar cartographer. Completing a Moon pass doubles safe landing zone widths for crewed landers!',
    dryMassKg: 390, isProbe: true, tracksMoonSites: true, scienceBonus: 0.45, reliability: 85, costK: 650, buildDays: 28,
    powerCapacityWh: 280, powerGenW: 30, width: 20, height: 22, canStack: true, canRadial: false, spriteStyle: 'probe_surveyor',
    lv3Perk: 'Stereo terrain film scanner (reveals flattest craters)',
  },
  {
    id: 'P10', name: 'Drifter Deep-Space', shortName: 'Drifter', category: 'probe', year: 1969, era: '1960s_late',
    techNodeId: 'sci_outer_system',
    lore: 'Dish-crowned outer-solar scout built for the dark asteroid belt and a grand swing past colossal Jupiter.',
    dryMassKg: 260, isProbe: true, scienceBonus: 0.85, reliability: 70, costK: 1400, buildDays: 44,
    powerCapacityWh: 480, powerGenW: 40, isRtg: true, width: 24, height: 22, canStack: true, canRadial: false, spriteStyle: 'probe_drifter',
    lv3Perk: 'Hardened radiation bus (survives Jupiter belts)',
  },
  // ORIGINAL KEIBEIN PROBES
  {
    id: 'P90', name: 'Lamp Sentinel', shortName: 'Lamp Sent', category: 'probe', year: 1964, era: '1960s_early',
    techNodeId: 'sci_interplanetary', original: true,
    lore: 'Keibein’s golden coronagraph observatory—tracks solar flares and grants bonus science even on repeat visits.',
    dryMassKg: 190, isProbe: true, scienceBonus: 0.40, reliability: 88, costK: 520, buildDays: 24,
    powerCapacityWh: 260, powerGenW: 40, width: 20, height: 20, canStack: true, canRadial: false, spriteStyle: 'probe_lamp',
    lv3Perk: 'Flare early-warning array (halves diminishing returns)',
  },
  {
    id: 'P91', name: 'Stone Skipper', shortName: 'Stone Skip', category: 'probe', year: 1968, era: '1960s_late',
    techNodeId: 'sci_outer_system', original: true,
    lore: 'Ceramic-armored atmospheric skimmer designed to dip into upper planetary air, scoop gases, and bounce back to space.',
    dryMassKg: 500, isProbe: true, scienceBonus: 0.70, reliability: 72, costK: 980, buildDays: 34,
    heatToleranceK: 3600, powerCapacityWh: 320, powerGenW: 25, width: 22, height: 18, canStack: true, canRadial: false, spriteStyle: 'probe_skipper',
    lv3Perk: 'Aerocapture trim flaps (+45% atmospheric science)',
  },

  // ============================ 5F. SUPPORT PARTS ============================
  // Heat Shields
  {
    id: 'HS01', name: 'Ablative Cork', shortName: 'Cork Shield', category: 'support', subtype: 'heatshield',
    year: 1951, era: '1950s_early', techNodeId: 'crew_animal',
    lore: 'Compressed Keibein oak-cork composite—chars cleanly on suborbital plunges without adding much weight.',
    dryMassKg: 120, heatToleranceK: 1950, reliability: 85, costK: 22, buildDays: 6,
    width: 20, height: 7, canStack: true, canRadial: false, spriteStyle: 'sup_hs_cork',
    lv3Perk: 'Dense resin binder (+15% peak heat rating)',
  },
  {
    id: 'HS02', name: 'Phenolic Ablator', shortName: 'Phenolic HS', category: 'support', subtype: 'heatshield',
    year: 1959, era: '1950s_late', techNodeId: 'crew_orbital',
    lore: 'Fiberglass-phenolic honeycomb dish built to shrug off 7.8 km/s orbital reentry fire.',
    dryMassKg: 260, heatToleranceK: 2750, reliability: 91, costK: 55, buildDays: 10,
    width: 22, height: 8, canStack: true, canRadial: false, spriteStyle: 'sup_hs_phenolic',
    lv3Perk: 'Dual-layer char cap (+15% heat tolerance)',
  },
  {
    id: 'HS03', name: 'Avcoat Lunar Shield', shortName: 'Avcoat HS', category: 'support', subtype: 'heatshield',
    year: 1966, era: '1960s_late', techNodeId: 'crew_lunar',
    lore: '370,000 hand-filled epoxy cells built specifically for blistering 11 km/s lunar return fireballs.',
    dryMassKg: 480, heatToleranceK: 3900, reliability: 94, costK: 125, buildDays: 18,
    width: 24, height: 9, canStack: true, canRadial: false, spriteStyle: 'sup_hs_avcoat',
    lv3Perk: 'Reinforced rim tiles (+20% heat tolerance)',
  },
  {
    id: 'HS04', name: 'Ceramic Tile Array', shortName: 'Ceramic Tile', category: 'support', subtype: 'heatshield',
    year: 1966, era: '1960s_late', techNodeId: 'crew_reusable', original: true,
    lore: 'Keibein silica-foam black tiles that radiate heat instead of burning away—built for reusable Gale & Kite craft.',
    dryMassKg: 340, heatToleranceK: 3300, canRunwayLand: true, reliability: 82, costK: 150, buildDays: 22,
    width: 24, height: 8, canStack: true, canRadial: false, spriteStyle: 'sup_hs_ceramic',
    lv3Perk: 'Carbon-carbon nose cap (+15% reusable turnarounds)',
  },

  // Parachutes (CH01 always available from Day 1 — stows directly inside any Capsule or Nosecone bay!)
  {
    id: 'CH01', name: 'Drogue + Main Triple', shortName: 'Triple Chute', category: 'support', subtype: 'parachute',
    year: 1950, era: '1950s_early', techNodeId: 'prop_ballistic',
    lore: 'Orange-and-white silk canopy cluster with stabilizing drogue—always ready for landing recovery. Drop right into any Capsule or Nosecone bay!',
    dryMassKg: 95, parachuteDrag: 1.0, reliability: 89, costK: 18, buildDays: 4,
    width: 16, height: 10, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_chute_triple',
    lv3Perk: 'Barometric auto-ripcord (+6% deployment safety)',
  },
  {
    id: 'CH02', name: 'Ringsail Chute', shortName: 'Ringsail', category: 'support', subtype: 'parachute',
    year: 1960, era: '1960s_early', techNodeId: 'crew_orbital',
    lore: 'Vented concentric ringsail canopies engineered to soften high-speed shocks for heavy multi-crew capsules. Drop directly into a Capsule bay.',
    dryMassKg: 145, parachuteDrag: 1.45, reliability: 93, costK: 48, buildDays: 10,
    width: 18, height: 11, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_chute_ringsail',
    lv3Perk: 'Redundant triple risers (survives single line snap)',
  },
  {
    id: 'CH03', name: 'Parawing Steerable', shortName: 'Parawing', category: 'support', subtype: 'parachute',
    year: 1964, era: '1960s_early', techNodeId: 'crew_reusable', original: true,
    lore: 'Keibein deployable rogallo-wing glide canopy allowing pilots to steer capsules right onto dry fields. Drop directly into a Capsule bay.',
    dryMassKg: 165, parachuteDrag: 1.35, steerableChute: true, reliability: 80, costK: 75, buildDays: 14,
    width: 20, height: 11, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_chute_parawing',
    lv3Perk: 'Electric trim winches (+20% recovery bonus)',
  },

  // Guidance Units (Era-Gated Flight Computer Hardware — stows cleanly inside Capsule/Probe Internal Bays!)
  {
    id: 'G01', name: 'Pilot-1 Gyro', shortName: 'Pilot-1', category: 'support', subtype: 'guidance',
    year: 1950, era: '1950s_early', techNodeId: 'av_gyro',
    lore: 'Spinning brass gyroscopes and a mechanical cam-timer. Drop inside a Nosecone or Capsule bay for basic stabilization.',
    dryMassKg: 65, guidanceTier: 1, scriptMemoryLines: 2, maxManeuverNodes: 0, reliability: 80, costK: 35, buildDays: 10,
    width: 18, height: 12, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_guid_1',
    lv3Perk: 'Precision jeweled bearings (-50% drift)',
  },
  {
    id: 'G02', name: 'Compass Analog', shortName: 'Compass', category: 'support', subtype: 'guidance',
    year: 1957, era: '1950s_late', techNodeId: 'av_analog',
    lore: 'Stabilized inertial platform with radio-command uplink—install inside a capsule/probe bay to unlock Operator holds and Auto-Ascent.',
    dryMassKg: 95, guidanceTier: 2, scriptMemoryLines: 4, maxManeuverNodes: 1, reliability: 88, costK: 95, buildDays: 16,
    width: 20, height: 13, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_guid_2',
    lv3Perk: 'Triple-axis accelerometer (+1 maneuver node)',
  },
  {
    id: 'G03', name: 'Atlas Brain Digital', shortName: 'Atlas Brain', category: 'support', subtype: 'guidance',
    year: 1962, era: '1960s_early', techNodeId: 'av_digital',
    lore: 'Transistorized core-memory guidance computer—install inside a capsule/probe bay for maneuver planning, auto-landing, and scripts.',
    dryMassKg: 70, guidanceTier: 3, scriptMemoryLines: 8, maxManeuverNodes: 2, reliability: 90, costK: 190, buildDays: 22,
    width: 20, height: 12, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_guid_3',
    lv3Perk: 'Expanded ferrite core (+4 script lines)',
  },
  {
    id: 'G04', name: 'Cutter Rendezvous', shortName: 'Cutter Nav', category: 'support', subtype: 'guidance',
    year: 1963, era: '1960s_early', techNodeId: 'av_rendezvous',
    lore: 'Radar-linked orbital intercept computer mounted inside the avionics bay to calculate rendezvous and docking burns.',
    dryMassKg: 82, guidanceTier: 3, canRendezvous: true, scriptMemoryLines: 10, maxManeuverNodes: 3,
    reliability: 92, costK: 240, buildDays: 24, width: 22, height: 13, canStack: false, canRadial: false, canInternal: true,
    spriteStyle: 'sup_guid_4', lv3Perk: 'Doppler lock autopilot (+30% docking assist)',
  },
  {
    id: 'G05', name: 'Compass-D Nav', shortName: 'Compass-D', category: 'support', subtype: 'guidance',
    year: 1966, era: '1960s_late', techNodeId: 'av_lunar_comp',
    lore: 'Hand-woven rope-memory lunar navigation computer fitted inside the crew cabin—full Flight Director automation & multi-node burns.',
    dryMassKg: 32, guidanceTier: 3, canRendezvous: true, scriptMemoryLines: 16, maxManeuverNodes: 5,
    reliability: 95, costK: 360, buildDays: 30, width: 22, height: 12, canStack: false, canRadial: false, canInternal: true,
    spriteStyle: 'sup_guid_5', lv3Perk: 'Priority executive scheduler (immune to overload restarts)',
  },

  // Power Systems (Internal Batteries/Fuel Cells/RTGs stow inside capsules; Solar Wings mount externally!)
  {
    id: 'PW01', name: 'Zinc Battery', shortName: 'Zinc Batt', category: 'support', subtype: 'power',
    year: 1950, era: '1950s_early', techNodeId: 'av_gyro',
    lore: 'Heavy dry-cell battery bank—drop inside a Nosecone or Capsule bay to keep radios and gyros powered through flight.',
    dryMassKg: 45, powerCapacityWh: 160, reliability: 92, costK: 10, buildDays: 4,
    width: 10, height: 12, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_pw_batt',
    lv3Perk: 'Cold-soak jacket (+25% capacity)',
  },
  {
    id: 'PW02', name: 'Silver-Zinc Cell', shortName: 'Ag-Zn Cell', category: 'support', subtype: 'power',
    year: 1957, era: '1950s_late', techNodeId: 'av_analog',
    lore: 'High-density rechargeable silver-zinc pack packing triple the watt-hours inside a capsule avionics bay.',
    dryMassKg: 35, powerCapacityWh: 420, reliability: 93, costK: 28, buildDays: 8,
    width: 10, height: 12, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_pw_agzn',
    lv3Perk: 'Low-drain bus (+30% endurance)',
  },
  {
    id: 'PW03', name: 'Solar Panel Array', shortName: 'Solar Wing', category: 'support', subtype: 'power',
    year: 1958, era: '1950s_late', techNodeId: 'sci_first_sat',
    lore: 'Deployable silicon photovoltaic paddles mounted externally to turn sunlight into continuous electric power in orbit.',
    dryMassKg: 40, powerCapacityWh: 120, powerGenW: 48, reliability: 91, costK: 55, buildDays: 12,
    width: 10, height: 18, canStack: false, canRadial: true, radialOnly: true, spriteStyle: 'sup_pw_solar',
    lv3Perk: 'Sun-tracking hinge (+35% output)',
  },
  {
    id: 'PW04', name: 'Fuel Cell', shortName: 'Fuel Cell', category: 'support', subtype: 'power',
    year: 1962, era: '1960s_early', techNodeId: 'crew_multi',
    lore: 'Combines hydrogen and oxygen inside the service bay into abundant electricity AND fresh drinking water for long crew voyages!',
    dryMassKg: 95, powerCapacityWh: 650, powerGenW: 75, waterUnits: 320, reliability: 89, costK: 110, buildDays: 16,
    width: 14, height: 16, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_pw_fc',
    lv3Perk: 'Potable condenser (+50% bonus crew water)',
  },
  {
    id: 'PW05', name: 'Deep-Space RTG', shortName: 'RTG Core', category: 'support', subtype: 'power',
    year: 1969, era: '1960s_late', techNodeId: 'sci_outer_system', original: true,
    lore: 'Compact radioisotope thermoelectric core delivering steady power in the frozen twilight near Jupiter (stows internally or externally).',
    dryMassKg: 58, powerCapacityWh: 900, powerGenW: 65, isRtg: true, reliability: 96, costK: 280, buildDays: 24,
    width: 12, height: 18, canStack: false, canRadial: true, canInternal: true, spriteStyle: 'sup_pw_rtg',
    lv3Perk: 'Thermocouple upgrade (+30% deep-space wattage)',
  },

  // Comms Antennas (Internal transponders/beacons stow cleanly in capsule bays; big dishes mount externally!)
  {
    id: 'CM01', name: 'Beacon Transmitter', shortName: 'Beacon Ant', category: 'support', subtype: 'comms',
    year: 1950, era: '1950s_early', techNodeId: 'av_gyro',
    lore: 'Compact telemetry radio transmitter—drop inside a Nosecone or Capsule bay so tracking stations can log altitude and flight data.',
    dryMassKg: 14, trackingRangeBonus: 0.05, reliability: 94, costK: 12, buildDays: 4,
    width: 10, height: 14, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_cm_whip',
    lv3Perk: 'Crystal oscillator (+10% telemetry science)',
  },
  {
    id: 'CM02', name: 'Dish Antenna S', shortName: 'Dish S', category: 'support', subtype: 'comms',
    year: 1958, era: '1950s_late', techNodeId: 'av_analog',
    lore: 'Compact S-band transponder & flush antenna for crisp orbital voice links and lunar flyby telemetry (internal bay or side-mount).',
    dryMassKg: 28, trackingRangeBonus: 0.15, scienceBonus: 0.10, reliability: 92, costK: 35, buildDays: 8,
    width: 12, height: 14, canStack: false, canRadial: true, canInternal: true, spriteStyle: 'sup_cm_s',
    lv3Perk: 'Low-noise pre-amp (+15% transmitted science)',
  },
  {
    id: 'CM03', name: 'Dish Antenna L', shortName: 'Dish L', category: 'support', subtype: 'comms',
    year: 1962, era: '1960s_early', techNodeId: 'av_digital',
    lore: 'Wide folding mesh dish capable of beaming live lunar video back to Keibein television sets.',
    dryMassKg: 55, trackingRangeBonus: 0.25, scienceBonus: 0.18, reliability: 91, costK: 75, buildDays: 14,
    width: 14, height: 16, canStack: false, canRadial: true, radialOnly: true, spriteStyle: 'sup_cm_l',
    lv3Perk: 'Live TV downlink (+4 public opinion on moon missions)',
  },
  {
    id: 'CM04', name: 'High-Gain Deep-Space Dish', shortName: 'Deep Dish', category: 'support', subtype: 'comms',
    year: 1965, era: '1960s_late', techNodeId: 'av_lunar_comp',
    lore: 'Precision high-gain interplanetary dish able to whisper across hundreds of millions of kilometers from Mars or Jupiter.',
    dryMassKg: 85, trackingRangeBonus: 0.45, scienceBonus: 0.30, reliability: 92, costK: 140, buildDays: 20,
    width: 18, height: 18, canStack: true, canRadial: true, spriteStyle: 'sup_cm_deep',
    lv3Perk: 'X-band transponder (+25% interplanetary science)',
  },

  // Life Support Modules (Stow directly inside Crew Capsules!)
  {
    id: 'LS01', name: 'Canned Rations + Chem O2', shortName: 'LS Tier 1', category: 'support', subtype: 'lifesupport',
    year: 1958, era: '1950s_late', techNodeId: 'crew_suborbital',
    lore: 'Squeeze-tube rations, bottled water, and pure oxygen flasks stowed inside your crew capsule.',
    dryMassKg: 140, oxygenUnits: 400, waterUnits: 380, foodUnits: 380, reliability: 88, costK: 35, buildDays: 8,
    width: 14, height: 16, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_ls_1',
    lv3Perk: 'Vacuum-sealed tins (+20% ration endurance)',
  },
  {
    id: 'LS02', name: 'Freeze-Dried + LiOH Scrubbers', shortName: 'LS Tier 2', category: 'support', subtype: 'lifesupport',
    year: 1962, era: '1960s_early', techNodeId: 'crew_multi',
    lore: 'Mixed-gas cabin air with lithium-hydroxide CO2 canisters and freeze-dried meals stowed inside the capsule.',
    dryMassKg: 210, oxygenUnits: 900, waterUnits: 850, foodUnits: 900, co2Scrubber: true,
    reliability: 91, costK: 85, buildDays: 14, width: 16, height: 18, canStack: false, canRadial: false, canInternal: true,
    spriteStyle: 'sup_ls_2', lv3Perk: 'Dual LiOH cartridge racks (prevents CO2 buildup)',
  },
  {
    id: 'LS03', name: 'Closed-Loop Water & O2 Recycler', shortName: 'LS Tier 3', category: 'support', subtype: 'lifesupport',
    year: 1966, era: '1960s_late', techNodeId: 'crew_lunar',
    lore: 'Internal cabin humidity distiller, O2 Sabatier recovery unit, and CO2 scrubber built for multi-week lunar expeditions.',
    dryMassKg: 280, oxygenUnits: 1800, waterUnits: 2000, foodUnits: 1600, co2Scrubber: true, waterRecycling: 0.65, o2Regen: 0.30,
    reliability: 92, costK: 170, buildDays: 20, width: 18, height: 20, canStack: false, canRadial: false, canInternal: true,
    spriteStyle: 'sup_ls_3', lv3Perk: 'Ultra-membrane filter (75% water & O2 recovery)',
  },
  {
    id: 'LS04', name: 'Greenhouse-1 O2 Loop', shortName: 'Greenhouse-1', category: 'support', subtype: 'lifesupport',
    year: 1969, era: '1960s_late', techNodeId: 'crew_station', original: true,
    lore: 'Keibein’s pioneering algae-and-sprout bioregenerative module—turns cabin CO2 back into breathable oxygen inside your station!',
    dryMassKg: 380, oxygenUnits: 3200, waterUnits: 2800, foodUnits: 2600, co2Scrubber: true,
    waterRecycling: 0.78, o2Regen: 0.75, reliability: 86, costK: 320, buildDays: 28,
    width: 22, height: 24, canStack: false, canRadial: false, canInternal: true, spriteStyle: 'sup_ls_4',
    lv3Perk: 'Full-spectrum UV grow lamps (85% O2 regeneration)',
  },

  // Structural Decoupler & Stabilizer Fins (available from Day 1 for multi-stage experimentation!)
  {
    id: 'DEC01', name: 'Interstage Decoupler', shortName: 'Decoupler', category: 'support', subtype: 'decoupler',
    year: 1950, era: '1950s_early', techNodeId: 'prop_ballistic',
    lore: 'Explosive-bolt separation ring cleanly drops spent lower stages mid-flight—essential for shedding dead weight in stages.',
    dryMassKg: 140, reliability: 92, costK: 14, buildDays: 4,
    width: 20, height: 7, canStack: true, canRadial: false, spriteStyle: 'sup_dec',
    lv3Perk: 'Dual pyro ring (zero separation jams)',
  },
  {
    id: 'FIN01', name: 'Aero Stabilizer Fins', shortName: 'Aero Fins', category: 'support', subtype: 'fin',
    year: 1950, era: '1950s_early', techNodeId: 'prop_ballistic',
    lore: 'Swept sheet-metal tail fins that keep early rockets flying arrow-straight through dense lower air.',
    dryMassKg: 45, dragFactor: 0.4, reliability: 98, costK: 6, buildDays: 2,
    width: 12, height: 18, canStack: false, canRadial: true, radialOnly: true, spriteStyle: 'sup_fin',
    lv3Perk: 'Carbon-vane deflectors (+20% atmospheric control)',
  },
  {
    id: 'SH01', name: 'Engine Aero Shell', shortName: 'Engine Shell', category: 'support', subtype: 'shroud',
    year: 1950, era: '1950s_early', techNodeId: 'prop_ballistic',
    lore: 'Streamlined cylindrical fairing shell that wraps around any inline rocket engine to cut atmospheric drag and blend interstages cleanly. Drag onto any engine in the bay!',
    dryMassKg: 40, dragFactor: 0.88, reliability: 99, costK: 12, buildDays: 2,
    width: 22, height: 22, canStack: false, canRadial: false, canInternal: false, spriteStyle: 'sup_shroud',
    lv3Perk: 'Honeycomb aluminum skin (minimal structural weight)',
  },
];

export const PART_MAP: Record<string, PartCatalogDef> = Object.fromEntries(
  PART_CATALOG.map((p) => [p.id, p])
);

/** Returns true if this support part is a cylindrical aerodynamic shell that wraps around an inline engine. */
export function isEngineShroudPart(partId: string): boolean {
  return PART_MAP[partId]?.subtype === 'shroud';
}

/** Returns how many internal avionics/support slots a capsule or probe provides (0 if not a bay host). */
export function getInternalBaySlots(partId: string): number {
  const def = PART_MAP[partId];
  if (!def) return 0;
  if (typeof def.internalBaySlots === 'number') return def.internalBaySlots;
  if (def.id === 'C11' || def.id === 'C12') return 0; // Docking collar & Escape tower
  if (def.category === 'capsule') {
    return (def.crewCapacity ?? 0) >= 2 || def.id === 'C08' || def.isStation ? 6 : 4;
  }
  if (def.category === 'probe') return 4;
  return 0;
}

/** Returns true if a part can be dragged & stowed inside a capsule/probe internal bay. */
export function canInstallInCapsule(partId: string): boolean {
  return Boolean(PART_MAP[partId]?.canInternal);
}

// ============================ 5C. COMPLETE LAUNCH VEHICLES (HERITAGE DESIGNS) ============================
export const HERITAGE_VEHICLES: HeritageVehicleDef[] = [
  {
    id: 'L01', name: 'Swift-1 Sounding', year: 1950, techNodeId: 'prop_ballistic',
    liftoffMassKg: 12500, leoPayloadDesc: '25 kg @ 150 km suborbital', baseCostK: 180, baseRel: 75,
    lore: 'Keibein’s opening gambit: a single Wren-A motor lifting telemetry gear past the upper stratosphere.',
    parts: [
      { partId: 'G01' },
      { partId: 'T01', radials: [{ partId: 'PW01', side: 'left', offsetY: 0.3 }, { partId: 'CM01', side: 'right', offsetY: 0.3 }, { partId: 'FIN01', side: 'left', offsetY: 0.85 }, { partId: 'FIN01', side: 'right', offsetY: 0.85 }] },
      { partId: 'T01' },
      { partId: 'E01' },
    ],
  },
  {
    id: 'L02', name: 'Harrier-S Suborbital', year: 1958, techNodeId: 'crew_suborbital',
    liftoffMassKg: 29000, leoPayloadDesc: '1,400 kg suborbital (crewed)', baseCostK: 400, baseRel: 84,
    lore: 'Stretched alcohol lifter topped with Lark-1 and an Escape Tower—ready to vault Keibein’s first astronaut above 100 km.',
    parts: [
      { partId: 'C12' },
      { partId: 'CH01' },
      { partId: 'C02' },
      { partId: 'HS01' },
      { partId: 'DEC01' },
      { partId: 'G02' },
      { partId: 'T02', radials: [{ partId: 'LS01', side: 'left', offsetY: 0.3 }, { partId: 'FIN01', side: 'left', offsetY: 0.88 }, { partId: 'FIN01', side: 'right', offsetY: 0.88 }] },
      { partId: 'E02' },
    ],
  },
  {
    id: 'L03', name: 'Tern Launcher', year: 1956, techNodeId: 'sci_first_sat',
    liftoffMassKg: 10000, leoPayloadDesc: '30 kg LEO', baseCostK: 520, baseRel: 62,
    lore: 'Slender three-stage orbital needle combining Kestrel kerolox and a Finch solid kick stage for Tern-1.',
    parts: [
      { partId: 'P01' },
      { partId: 'E04' },
      { partId: 'DEC01' },
      { partId: 'G01' },
      { partId: 'T01' },
      { partId: 'E03' },
      { partId: 'DEC01' },
      { partId: 'T02', radials: [{ partId: 'FIN01', side: 'left', offsetY: 0.85 }, { partId: 'FIN01', side: 'right', offsetY: 0.85 }] },
      { partId: 'E02' },
    ],
  },
  {
    id: 'L04', name: 'Gannet Booster', year: 1957, techNodeId: 'prop_kerolox_cluster',
    liftoffMassKg: 267000, leoPayloadDesc: '1,500 kg LEO', baseCostK: 900, baseRel: 88,
    lore: 'Iconic flared core flanked by twin Gannet Strap-On packs—Keibein’s rock-steady orbital workhorse.',
    parts: [
      { partId: 'P02' },
      { partId: 'G02' },
      { partId: 'DEC01' },
      { partId: 'T01' },
      { partId: 'E03' },
      { partId: 'DEC01' },
      { partId: 'T03', radials: [{ partId: 'T04', side: 'left', offsetY: 0.65 }, { partId: 'T04', side: 'right', offsetY: 0.65 }] },
      { partId: 'E05' },
    ],
  },
  {
    id: 'L05', name: 'Osprey Heavy', year: 1959, techNodeId: 'prop_stage_half',
    liftoffMassKg: 120000, leoPayloadDesc: '1,360 kg LEO', baseCostK: 1100, baseRel: 85,
    lore: 'Gleaming stainless-steel balloon-tank stage-and-a-half orbiter carrying Lark-2 into Low Earth Orbit.',
    parts: [
      { partId: 'C12' },
      { partId: 'CH02' },
      { partId: 'C03' },
      { partId: 'HS02' },
      { partId: 'DEC01' },
      { partId: 'G02' },
      { partId: 'T05', radials: [{ partId: 'E06', side: 'left', offsetY: 0.82 }, { partId: 'E06', side: 'right', offsetY: 0.82 }] },
      { partId: 'E07' },
    ],
  },
  {
    id: 'L06', name: 'Bastion II', year: 1962, techNodeId: 'prop_hypergolic',
    liftoffMassKg: 150000, leoPayloadDesc: '3,600 kg LEO', baseCostK: 1400, baseRel: 90,
    lore: 'Two-stage hypergolic launcher tailored to vault Twin Lark crews into rendezvous & spacewalk orbits.',
    parts: [
      { partId: 'CH02' },
      { partId: 'C04' },
      { partId: 'HS02' },
      { partId: 'DEC01' },
      { partId: 'G03' },
      { partId: 'T07', radials: [{ partId: 'PW04', side: 'left', offsetY: 0.5 }, { partId: 'LS02', side: 'right', offsetY: 0.5 }] },
      { partId: 'E10' },
      { partId: 'DEC01' },
      { partId: 'T06' },
      { partId: 'E09' },
    ],
  },
  {
    id: 'L07', name: 'Sparrow-Lift', year: 1963, techNodeId: 'prop_soyuz_upper',
    liftoffMassKg: 310000, leoPayloadDesc: '6,800 kg LEO', baseCostK: 1300, baseRel: 93,
    lore: 'Refined Gannet core topped with a Sparrow-Lift upper block—ferries three-crew Sparrow Orbital vessels with 93% reliability.',
    parts: [
      { partId: 'C12' },
      { partId: 'CH02' },
      { partId: 'C06' },
      { partId: 'HS02' },
      { partId: 'DEC01' },
      { partId: 'G04' },
      { partId: 'T07' },
      { partId: 'E11' },
      { partId: 'DEC01' },
      { partId: 'T03', radials: [{ partId: 'T04', side: 'left', offsetY: 0.65 }, { partId: 'T04', side: 'right', offsetY: 0.65 }] },
      { partId: 'E05' },
    ],
  },
  {
    id: 'L08', name: 'Tempest-B', year: 1966, techNodeId: 'prop_superheavy',
    liftoffMassKg: 590000, leoPayloadDesc: '21,000 kg LEO', baseCostK: 2600, baseRel: 89,
    lore: 'Medium-heavy orbital testbed pairing a clustered first stage with a Zephyr-J upper stage for Meridian crew trials.',
    parts: [
      { partId: 'C12' },
      { partId: 'CH02' },
      { partId: 'C07' },
      { partId: 'HS03' },
      { partId: 'C08' },
      { partId: 'E17' },
      { partId: 'DEC01' },
      { partId: 'G05' },
      { partId: 'T10' },
      { partId: 'E13' },
      { partId: 'DEC01' },
      { partId: 'T09' },
      { partId: 'E09' },
    ],
  },
  {
    id: 'L09', name: 'Colossus V', year: 1967, techNodeId: 'prop_superheavy',
    liftoffMassKg: 2970000, leoPayloadDesc: '140,000 kg LEO / 48,600 kg TLI', baseCostK: 7200, baseRel: 92,
    lore: 'Keibein’s towering lunar moonship: Titan Hammer F first stage, twin hydrolox upper stages, Meridian CM/SM and Cricket Lander.',
    parts: [
      { partId: 'C12' },
      { partId: 'CH02' },
      { partId: 'C07' },
      { partId: 'HS03' },
      { partId: 'C08', radials: [{ partId: 'LS03', side: 'left', offsetY: 0.5 }, { partId: 'CM04', side: 'right', offsetY: 0.5 }] },
      { partId: 'E17' },
      { partId: 'DEC01' },
      { partId: 'C09' },
      { partId: 'E15' },
      { partId: 'DEC01' },
      { partId: 'G05' },
      { partId: 'T10' },
      { partId: 'E13' },
      { partId: 'DEC01' },
      { partId: 'T09' },
      { partId: 'E13' },
      { partId: 'DEC01' },
      { partId: 'T08' },
      { partId: 'E12' },
    ],
  },
  {
    id: 'L10', name: 'Leviathan-30', year: 1968, techNodeId: 'prop_cluster_heavy',
    liftoffMassKg: 2750000, leoPayloadDesc: '95,000 kg LEO / 23,500 kg TLI', baseCostK: 5400, baseRel: 58,
    lore: 'Conical super-heavy moon rocket powered by thirty roaring Hive-NK chambers. Economical—and unforgettable on liftoff.',
    parts: [
      { partId: 'C12' },
      { partId: 'CH02' },
      { partId: 'C06' },
      { partId: 'HS03' },
      { partId: 'DEC01' },
      { partId: 'C10' },
      { partId: 'E15' },
      { partId: 'DEC01' },
      { partId: 'G05' },
      { partId: 'T10' },
      { partId: 'E11' },
      { partId: 'DEC01' },
      { partId: 'T11' },
      { partId: 'E14' },
    ],
  },
  // ORIGINAL KEIBEIN HERITAGE VEHICLES
  {
    id: 'L90', name: 'Hive Family (Pebble-4)', year: 1962, techNodeId: 'prop_hive_modular', original: true,
    liftoffMassKg: 48000, leoPayloadDesc: '2 t to 40 t LEO (modular)', baseCostK: 880, baseRel: 80,
    lore: 'Clustered modular Pebble stages stamped on a single Keibein assembly line. Mass-production discounts stack per core built!',
    parts: [
      { partId: 'P08' },
      { partId: 'G03' },
      { partId: 'T12' },
      { partId: 'DEC01' },
      { partId: 'T12', radials: [{ partId: 'T12', side: 'left', offsetY: 0.55 }, { partId: 'T12', side: 'right', offsetY: 0.55 }] },
      { partId: 'E05' },
    ],
  },
  {
    id: 'L91', name: 'Gale Spaceplane Stage', year: 1966, techNodeId: 'crew_reusable', original: true, reusableRunway: true,
    liftoffMassKg: 165000, leoPayloadDesc: 'Reusable winged orbital stage (70% refund)', baseCostK: 1550, baseRel: 84,
    lore: 'Winged lifting-body orbital ferry atop Bastion II. Glides home to the Keibein runway to recover 70% of vehicle cost!',
    parts: [
      { partId: 'C90' },
      { partId: 'HS04' },
      { partId: 'G04' },
      { partId: 'T07', radials: [{ partId: 'LS02', side: 'left', offsetY: 0.5 }, { partId: 'PW03', side: 'right', offsetY: 0.5 }] },
      { partId: 'E90' },
      { partId: 'DEC01' },
      { partId: 'T06' },
      { partId: 'E09' },
    ],
  },
  {
    id: 'L92', name: 'Lantern Tug', year: 1969, techNodeId: 'prop_nuclear_electric', original: true,
    liftoffMassKg: 2950000, leoPayloadDesc: '30 t Mars/Venus nuclear transfer', baseCostK: 7600, baseRel: 76,
    lore: 'Nuclear-thermal Lantern upper stage perched atop Colossus V—opens direct interplanetary voyages to Mars and Venus.',
    parts: [
      { partId: 'P10' },
      { partId: 'CM04' },
      { partId: 'G05' },
      { partId: 'T10', radials: [{ partId: 'PW05', side: 'left', offsetY: 0.5 }, { partId: 'PW05', side: 'right', offsetY: 0.5 }] },
      { partId: 'E92' },
      { partId: 'DEC01' },
      { partId: 'T09' },
      { partId: 'E13' },
      { partId: 'DEC01' },
      { partId: 'T08' },
      { partId: 'E12' },
    ],
  },
  {
    id: 'L93', name: 'Skyhook Air-Launch', year: 1961, techNodeId: 'prop_keibein_exotic', original: true,
    airLaunchHeadStartMs: 1200,
    liftoffMassKg: 14000, leoPayloadDesc: '100 kg LEO (+1.2 km/s air-drop head start)', baseCostK: 340, baseRel: 86,
    lore: 'Dropped from beneath Keibein’s heavy jet carrier at 14 km altitude—starts flight already screaming at +1,200 m/s!',
    parts: [
      { partId: 'P07' },
      { partId: 'G02' },
      { partId: 'T01' },
      { partId: 'E03' },
      { partId: 'DEC01' },
      { partId: 'T12', radials: [{ partId: 'FIN01', side: 'left', offsetY: 0.85 }, { partId: 'FIN01', side: 'right', offsetY: 0.85 }] },
      { partId: 'E07' },
    ],
  },
  {
    id: 'L94', name: 'Doctrine Line "Sturdy"', year: 1963, techNodeId: 'prop_hive_modular', original: true,
    doctrineReq: 'precision',
    liftoffMassKg: 210000, leoPayloadDesc: '5,200 kg LEO (+8 Rel, over-engineered)', baseCostK: 1750, baseRel: 97,
    lore: 'Precision Engineering masterpiece: triple-redundant avionics, Premium alloy hulls, and hand-inspected welds.',
    parts: [
      { partId: 'C12', variant: 'premium' },
      { partId: 'CH02', variant: 'premium' },
      { partId: 'C04', variant: 'premium' },
      { partId: 'HS02', variant: 'premium' },
      { partId: 'DEC01', variant: 'premium' },
      { partId: 'G04', variant: 'premium' },
      { partId: 'T07', variant: 'premium' },
      { partId: 'E11', variant: 'premium' },
      { partId: 'DEC01', variant: 'premium' },
      { partId: 'T06', variant: 'premium' },
      { partId: 'E09', variant: 'premium' },
    ],
  },
];

export const HERITAGE_MAP: Record<string, HeritageVehicleDef> = Object.fromEntries(
  HERITAGE_VEHICLES.map((v) => [v.id, v])
);

// ============================ 5G. VARIANT, UPGRADE & FLIGHT HERITAGE MATH ============================

export const VARIANT_MODS: Record<
  PartVariant,
  { label: string; costMult: number; massMult: number; perfMult: number; relDelta: number; timeMult: number }
> = {
  budget: { label: 'Budget', costMult: 0.7, massMult: 1.1, perfMult: 0.95, relDelta: -10, timeMult: 0.8 },
  standard: { label: 'Standard', costMult: 1.0, massMult: 1.0, perfMult: 1.0, relDelta: 0, timeMult: 1.0 },
  premium: { label: 'Premium', costMult: 1.5, massMult: 0.95, perfMult: 1.03, relDelta: 6, timeMult: 1.3 },
};

export const UPGRADE_TIERS: Array<{
  level: UpgradeLevel;
  perfBonus: number;
  massReduction: number;
  relBonus: number;
  scienceCost: number;
  moneyPct: number;
}> = [
  { level: 0, perfBonus: 0, massReduction: 0, relBonus: 0, scienceCost: 0, moneyPct: 0 },
  { level: 1, perfBonus: 0.04, massReduction: 0.03, relBonus: 0, scienceCost: 20, moneyPct: 0.1 },
  { level: 2, perfBonus: 0.08, massReduction: 0.06, relBonus: 3, scienceCost: 45, moneyPct: 0.25 },
  { level: 3, perfBonus: 0.12, massReduction: 0.10, relBonus: 6, scienceCost: 90, moneyPct: 0.5 },
];

export function getUpgradeCost(part: PartCatalogDef, nextLevel: UpgradeLevel): { science: number; moneyK: number } {
  const tier = UPGRADE_TIERS[nextLevel];
  const discount = part.id === 'E90' ? 0.65 : 1; // Heron Aerospike is cheap to upgrade
  return {
    science: Math.round(tier.scienceCost * discount),
    moneyK: Math.max(5, Math.round(part.costK * tier.moneyPct * discount)),
  };
}

export function getEffectivePartStats(
  partId: string,
  variant: PartVariant,
  progress?: PartProgress,
  doctrine: DoctrineChoice = 'none',
  infraCostDiscount = 0,
  hiveCoresBuilt = 0
): EffectivePartStats {
  const def = PART_MAP[partId] || PART_CATALOG[0];
  const vMod = VARIANT_MODS[variant];
  const lv = progress?.upgradeLevel ?? 0;
  const up = UPGRADE_TIERS[lv];

  // Doctrine & Infrastructure modifiers
  let costFactor = vMod.costMult * (1 - infraCostDiscount);
  let relBonus = 0;
  if (doctrine === 'cheap_cheerful') {
    costFactor *= 0.85;
    if (partId === 'T12') {
      costFactor *= Math.max(0.55, 1 - Math.min(0.35, hiveCoresBuilt * 0.03));
    }
    relBonus -= 2;
  } else if (doctrine === 'precision') {
    costFactor *= 1.15;
    relBonus += 6;
  }

  // Flight heritage: +0.5 Rel per successful flight (cap +8), -4 if failure investigation pending
  const heritageBonus = Math.min(8, (progress?.successes ?? 0) * 0.5);
  const failurePenalty = progress?.investigationPending ? progress.failurePenalty : 0;

  const perfMult = vMod.perfMult * (1 + up.perfBonus);
  const dryMassKg = Math.max(5, Math.round(def.dryMassKg * vMod.massMult * (1 - up.massReduction)));
  const basePropKg = Math.max(0, (def.wetMassKg ?? def.dryMassKg) - def.dryMassKg);
  const propellantKg = Math.round(basePropKg * (def.category === 'tank' ? perfMult : 1));
  const wetMassKg = dryMassKg + propellantKg;

  const rawRel = def.reliability + vMod.relDelta + up.relBonus + relBonus + heritageBonus - failurePenalty;
  const reliability = Math.max(25, Math.min(99, Math.round(rawRel * 10) / 10));

  const heatBonus = lv >= 3 ? 1.15 : 1.0;

  return {
    costK: Math.max(3, Math.round(def.costK * costFactor)),
    dryMassKg,
    wetMassKg,
    propellantKg,
    thrustSlKn: (def.thrustSlKn ?? 0) * perfMult,
    thrustVacKn: (def.thrustVacKn ?? 0) * perfMult,
    ispSl: Math.round((def.ispSl ?? 0) * (1 + up.perfBonus * 0.5)),
    ispVac: Math.round((def.ispVac ?? 0) * (1 + up.perfBonus * 0.5)),
    reliability,
    buildDays: Math.max(1, Math.round(def.buildDays * vMod.timeMult)),
    perfMult,
    heatToleranceK: Math.round((def.heatToleranceK ?? 1450) * heatBonus),
    lv3PerkUnlocked: lv >= 3,
  };
}

export function buildStackFromHeritage(vehicle: HeritageVehicleDef, defaultVariant: PartVariant = 'standard'): StackPartInstance[] {
  return vehicle.parts.map((entry) => ({
    uid: makeUid('stk'),
    partId: entry.partId,
    variant: entry.variant ?? defaultVariant,
    radials: (entry.radials ?? []).map((r) => ({
      uid: makeUid('rad'),
      partId: r.partId,
      variant: entry.variant ?? defaultVariant,
      side: r.side,
      offsetY: r.offsetY,
    })),
  }));
}
