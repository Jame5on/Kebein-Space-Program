// ============================================================================
// KEIBEIN ASTRONAUT CORPS & BIO-PIONEER ANIMAL ROSTER
// Persistent roster of human pilots/scientists & bio-pioneer animals with
// 16-bit SNES pixel-art portrait rendering for Roster, Hangar & Flight Cam.
// ============================================================================

import { AnimalSpecies, CrewMember } from './types';

export function createInitialCrewRoster(): CrewMember[] {
  return [
    // ==================== KEIBEIN ASTRONAUT CORPS ====================
    {
      id: 'astro_vance',
      kind: 'astronaut',
      name: 'Capt. Vera Vance',
      callsign: 'VANCE',
      role: 'Chief Test Pilot',
      bio: 'Former Keibein Coastal Air Wing interceptor ace. Calm under 10G pulls and steep atmospheric reentries.',
      trait: 'Iron Nerves',
      bonusLabel: '+8% Flight Science',
      scienceBonusPct: 8,
      suitColor: '#e4eaf6',
      visorColor: '#f4c842',
      skinOrFurColor: '#f0c4a0',
      accentColor: '#28b49c',
      recruited: true,
      recruitCostK: 0,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'astro_sterling',
      kind: 'astronaut',
      name: 'Maj. Bram Sterling',
      callsign: 'STERLING',
      role: 'Rocket Plane Veteran',
      bio: 'Broke Mach 2 over Keibein Bay in an experimental alcohol-fueled dart. Prefers manual stick control.',
      trait: 'Stick & Rudder',
      bonusLabel: '+6% Flight Science',
      scienceBonusPct: 6,
      suitColor: '#e88a38',
      visorColor: '#68d4ff',
      skinOrFurColor: '#e2ae86',
      accentColor: '#ffd038',
      recruited: true,
      recruitCostK: 0,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'astro_patel',
      kind: 'astronaut',
      name: 'Lt. Niko Patel',
      callsign: 'PATEL',
      role: 'Avionics Engineer',
      bio: 'Helped wire Keibein’s first gyro-stabilizer rigs. Spots electrical glitches before the warning lights blink.',
      trait: 'Systems Ace',
      bonusLabel: '+10% Telemetry Science',
      scienceBonusPct: 10,
      suitColor: '#d8e4f8',
      visorColor: '#58e4be',
      skinOrFurColor: '#a87450',
      accentColor: '#4888e8',
      recruited: true,
      recruitCostK: 0,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'astro_lindqvist',
      kind: 'astronaut',
      name: 'Dr. Helena Lindqvist',
      callsign: 'LINDQVIST',
      role: 'Atmospheric Physicist',
      bio: 'High-altitude balloon researcher determined to chart Earth’s radiation belts and upper mesosphere firsthand.',
      trait: 'Orbital Scholar',
      bonusLabel: '+14% Orbital Science',
      scienceBonusPct: 14,
      suitColor: '#d2eef0',
      visorColor: '#f4c842',
      skinOrFurColor: '#f4ceb0',
      accentColor: '#d45878',
      recruited: true,
      recruitCostK: 0,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'astro_kestrel',
      kind: 'astronaut',
      name: 'Ens. Tomas Kestrel',
      callsign: 'KESTREL',
      role: 'Recovery & Glide Pilot',
      bio: 'Master of unpowered dead-stick landings on coastal strips. Ideal for Kite Glider and lunar approach profiles.',
      trait: 'Feather Touch',
      bonusLabel: '+10% Landing Science',
      scienceBonusPct: 10,
      suitColor: '#d8e0f0',
      visorColor: '#88f0b8',
      skinOrFurColor: '#d8a078',
      accentColor: '#f49038',
      recruited: false,
      recruitCostK: 140,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'astro_orlova',
      kind: 'astronaut',
      name: 'Cmdr. Nadia Orlova',
      callsign: 'ORLOVA',
      role: 'Deep-Space Navigator',
      bio: 'Celestial navigation prodigy who can plot a cislunar transfer burn with a sextant and slide rule.',
      trait: 'Star Chart Mind',
      bonusLabel: '+15% Deep-Space Science',
      scienceBonusPct: 15,
      suitColor: '#e8eef8',
      visorColor: '#ffd038',
      skinOrFurColor: '#f2c8aa',
      accentColor: '#9c68f0',
      recruited: false,
      recruitCostK: 220,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'astro_osei',
      kind: 'astronaut',
      name: 'Lt. Cmdr. Kwame Osei',
      callsign: 'OSEI',
      role: 'EVA & Station Specialist',
      bio: 'Zero-G diving instructor trained in Port Keibein’s neutral-buoyancy tank for orbital rendezvous and spacewalks.',
      trait: 'Zero-G Grace',
      bonusLabel: '+16% Station & EVA Science',
      scienceBonusPct: 16,
      suitColor: '#e4f0e8',
      visorColor: '#ffd038',
      skinOrFurColor: '#7a4e32',
      accentColor: '#48c878',
      recruited: false,
      recruitCostK: 280,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'astro_zhou',
      kind: 'astronaut',
      name: 'Dr. Mei-Ling Zhou',
      callsign: 'ZHOU',
      role: 'Planetary Geologist',
      bio: 'Volcanologist specializing in impact craters and regolith cores—eager to walk the Moon and Mars.',
      trait: 'Field Geologist',
      bonusLabel: '+20% Surface Science',
      scienceBonusPct: 20,
      suitColor: '#e8e8f4',
      visorColor: '#68d8ff',
      skinOrFurColor: '#ecc098',
      accentColor: '#e85858',
      recruited: false,
      recruitCostK: 340,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },

    // ==================== KEIBEIN BIO-PIONEER ANIMALS ====================
    {
      id: 'animal_comet',
      kind: 'animal',
      species: 'dog',
      name: 'Comet',
      callsign: 'BIO-01',
      role: 'Coastal Hound · Bio-Pioneer',
      bio: 'Gentle, steady-hearted Port Keibein hound who loves centrifuge rides and sleeps straight through acoustic tests.',
      trait: 'Steady Heartbeat',
      bonusLabel: '+12% Bio-Flight Science',
      scienceBonusPct: 12,
      suitColor: '#d6e4f2',
      visorColor: '#78e0ff',
      skinOrFurColor: '#c88c4e',
      accentColor: '#28b49c',
      recruited: true,
      recruitCostK: 0,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'animal_biscuit',
      kind: 'animal',
      species: 'dog',
      name: 'Biscuit',
      callsign: 'BIO-02',
      role: 'Terrier · High-Alt Scout',
      bio: 'Featherweight sandy terrier who became a beloved mascot of the Keibein press corps after her first balloon drop.',
      trait: 'Press Darling',
      bonusLabel: '+10% Bio Science · Crowd Favorite',
      scienceBonusPct: 10,
      suitColor: '#eef2fa',
      visorColor: '#88ecff',
      skinOrFurColor: '#e2be84',
      accentColor: '#f4c842',
      recruited: true,
      recruitCostK: 0,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'animal_pip',
      kind: 'animal',
      species: 'monkey',
      name: 'Pip',
      callsign: 'BIO-03',
      role: 'Rhesus Monkey · Reflex Pilot',
      bio: 'Trained to pull illuminated telemetry levers in microgravity for banana-pellet rewards, proving human dexterity works in space.',
      trait: 'Lever Reflexes',
      bonusLabel: '+15% Bio-Flight Science',
      scienceBonusPct: 15,
      suitColor: '#e4923c',
      visorColor: '#88e8ff',
      skinOrFurColor: '#a87048',
      accentColor: '#58e4be',
      recruited: true,
      recruitCostK: 0,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'animal_squeak',
      kind: 'animal',
      species: 'mouse',
      name: 'Squeak',
      callsign: 'BIO-04',
      role: 'Lab Mouse · Radiation Scout',
      bio: 'Tiny white bio-capsule pioneer wearing a miniature ECG harness to study cosmic rays above 80 km.',
      trait: 'Micro-Payload',
      bonusLabel: '+9% Cosmic Ray Science',
      scienceBonusPct: 9,
      suitColor: '#dce6f4',
      visorColor: '#98f0ff',
      skinOrFurColor: '#f2f0f4',
      accentColor: '#ff90a8',
      recruited: true,
      recruitCostK: 0,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'animal_barnaby',
      kind: 'animal',
      species: 'monkey',
      name: 'Barnaby',
      callsign: 'BIO-05',
      role: 'Squirrel Monkey · Zero-G Ace',
      bio: 'Agile vestibular-test specialist who tracks spinning light targets calmly even at 8G boost.',
      trait: 'Zero-G Balance',
      bonusLabel: '+16% Vestibular Science',
      scienceBonusPct: 16,
      suitColor: '#d0e8f4',
      visorColor: '#ffd038',
      skinOrFurColor: '#b8864c',
      accentColor: '#e86848',
      recruited: false,
      recruitCostK: 75,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
    {
      id: 'animal_pebble',
      kind: 'animal',
      species: 'tortoise',
      name: 'Pebble',
      callsign: 'BIO-06',
      role: 'Steppe Tortoise · Deep-Space Bio',
      bio: 'Unflappable low-metabolism endurance pioneer built for long orbital and cislunar radiation loops.',
      trait: 'Endurance Shell',
      bonusLabel: '+18% Deep-Space Bio Science',
      scienceBonusPct: 18,
      suitColor: '#d4ecd8',
      visorColor: '#88f4c8',
      skinOrFurColor: '#6ca058',
      accentColor: '#c8a048',
      recruited: false,
      recruitCostK: 95,
      status: 'ready',
      missionsFlown: 0,
      maxAltM: 0,
      orbitAchieved: false,
    },
  ];
}

export function ensureCrewRoster(existing?: CrewMember[]): CrewMember[] {
  const defaults = createInitialCrewRoster();
  if (!existing || existing.length === 0) return defaults;
  const byId = new Map(existing.map((m) => [m.id, m]));
  // Preserve saved stats while backfilling any newly added roster members
  return defaults.map((def) => {
    const saved = byId.get(def.id);
    if (!saved) return def;
    return { ...def, ...saved };
  });
}

export function getSpeciesLabel(species?: AnimalSpecies): string {
  switch (species) {
    case 'dog':
      return 'DOG';
    case 'monkey':
      return 'MONKEY';
    case 'mouse':
      return 'MOUSE';
    case 'tortoise':
      return 'TORTOISE';
    default:
      return 'ASTRONAUT';
  }
}

/**
 * Render a crisp 16-bit SNES pixel portrait of any Keibein Astronaut or Bio-Pioneer Animal.
 * Draws onto a logical 32x32 grid scaled crisply to the canvas size.
 */
export function drawCrewPortrait(
  ctx: CanvasRenderingContext2D,
  member: Pick<CrewMember, 'kind' | 'species' | 'suitColor' | 'visorColor' | 'skinOrFurColor' | 'accentColor' | 'status'>,
  w: number,
  h: number,
  frame = 0,
  opts?: { highG?: boolean; reentry?: boolean; inSpace?: boolean; lost?: boolean }
) {
  ctx.imageSmoothingEnabled = false;
  const sx = w / 32;
  const sy = h / 32;
  const rect = (x: number, y: number, rw: number, rh: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.floor(x * sx), Math.floor(y * sy), Math.ceil(rw * sx), Math.ceil(rh * sy));
  };

  const isLost = Boolean(opts?.lost || member.status === 'lost');
  const shakeX = opts?.highG || opts?.reentry ? Math.round(Math.sin(frame * 0.9) * 1) : 0;
  const shakeY = opts?.highG || opts?.reentry ? Math.round(Math.cos(frame * 1.1) * 1) : 0;
  const blink = !isLost && frame % 150 > 143;

  // Cockpit / studio backdrop
  rect(0, 0, 32, 32, isLost ? '#16121c' : opts?.reentry ? '#2e1410' : '#0b1428');
  rect(1, 1, 30, 30, isLost ? '#201a28' : opts?.reentry ? '#3c1a12' : '#12203e');

  // Subtle background rivets / starfield glint
  if (opts?.inSpace && !isLost) {
    rect(3, 4, 1, 1, '#98d8ff');
    rect(27, 5, 1, 1, '#fff0a8');
    rect(5, 10, 1, 1, '#ffffff');
    rect(25, 11, 1, 1, '#78e0ff');
  } else {
    rect(3, 3, 1, 1, '#324878');
    rect(28, 3, 1, 1, '#324878');
    rect(3, 28, 1, 1, '#324878');
    rect(28, 28, 1, 1, '#324878');
  }

  // Reentry amber glow
  if (opts?.reentry && !isLost) {
    rect(1, 1, 30, 3, frame % 6 < 3 ? '#ff9838' : '#ffd048');
  }

  const ox = shakeX;
  const oy = shakeY;

  // Shoulders / Pressure suit collar (shared silhouette anchor)
  rect(5 + ox, 24 + oy, 22, 8, isLost ? '#585d6e' : member.suitColor);
  rect(7 + ox, 25 + oy, 18, 7, isLost ? '#484d5c' : member.suitColor);
  rect(9 + ox, 23 + oy, 14, 2, isLost ? '#3b404e' : '#3a4c78'); // metal neck ring
  rect(10 + ox, 27 + oy, 4, 3, isLost ? '#525868' : member.accentColor); // mission patch
  rect(19 + ox, 27 + oy, 4, 2, '#223254'); // chest hose port

  if (member.kind === 'astronaut') {
    // 16-bit Astronaut Helmet & Face
    rect(7 + ox, 4 + oy, 18, 20, '#070b18'); // dark outline
    rect(8 + ox, 5 + oy, 16, 18, isLost ? '#6e7486' : member.suitColor);
    rect(9 + ox, 4 + oy, 14, 2, isLost ? '#7e8496' : '#ffffff'); // top highlight
    // Accent racing stripe on helmet crown
    rect(14 + ox, 5 + oy, 4, 3, isLost ? '#4e5464' : member.accentColor);

    // Helmet visor opening
    rect(10 + ox, 9 + oy, 12, 11, '#121c34');
    // Face inside visor
    rect(11 + ox, 10 + oy, 10, 9, isLost ? '#7a767e' : member.skinOrFurColor);
    // Visor tint reflection along top & side
    rect(10 + ox, 9 + oy, 12, 2, isLost ? '#3a4052' : member.visorColor);
    rect(11 + ox, 11 + oy, 2, 1, '#ffffff');

    // Eyes
    if (isLost) {
      rect(12 + ox, 13 + oy, 2, 1, '#222634');
      rect(18 + ox, 13 + oy, 2, 1, '#222634');
    } else if (blink) {
      rect(12 + ox, 14 + oy, 2, 1, '#182034');
      rect(18 + ox, 14 + oy, 2, 1, '#182034');
    } else {
      rect(12 + ox, 13 + oy, 2, 2, '#101828');
      rect(18 + ox, 13 + oy, 2, 2, '#101828');
      rect(12 + ox, 13 + oy, 1, 1, '#ffffff');
      rect(18 + ox, 13 + oy, 1, 1, '#ffffff');
    }

    // Mouth / expression
    if (opts?.highG || opts?.reentry) {
      rect(14 + ox, 17 + oy, 4, 2, '#4a1820'); // tense grit
    } else if (!isLost) {
      rect(14 + ox, 17 + oy, 4, 1, '#683828'); // confident smile
    }

    // Side ear comms pods
    rect(6 + ox, 12 + oy, 2, 5, '#4c6094');
    rect(24 + ox, 12 + oy, 2, 5, '#4c6094');
  } else {
    // 16-bit Bio-Pioneer Animal inside Bubble Bio-Helmet!
    // Clear bubble helmet rim
    rect(6 + ox, 4 + oy, 20, 20, '#070b18');
    rect(7 + ox, 5 + oy, 18, 18, isLost ? '#2a3040' : '#183254');
    // Glass bubble highlight arc
    rect(9 + ox, 6 + oy, 14, 1, isLost ? '#5a6274' : '#9ef4ff');
    rect(8 + ox, 7 + oy, 2, 3, isLost ? '#5a6274' : '#78e0ff');

    const fur = isLost ? '#7a7880' : member.skinOrFurColor;
    const furDark = isLost ? '#52505a' : '#5e3c22';

    if (member.species === 'dog') {
      // Floppy ears
      rect(8 + ox, 10 + oy, 3, 8, furDark);
      rect(21 + ox, 10 + oy, 3, 8, furDark);
      // Head
      rect(10 + ox, 9 + oy, 12, 11, fur);
      // Light snout
      rect(12 + ox, 15 + oy, 8, 5, isLost ? '#929098' : '#f4e0c0');
      // Nose
      rect(15 + ox, 15 + oy, 2, 2, '#14141c');
      // Cute tongue when happy
      if (!isLost && !opts?.highG && frame % 60 < 35) {
        rect(15 + ox, 18 + oy, 2, 2, '#ff7890');
      }
      // Eyes
      if (!blink) {
        rect(12 + ox, 12 + oy, 2, 2, '#101420');
        rect(18 + ox, 12 + oy, 2, 2, '#101420');
        rect(12 + ox, 12 + oy, 1, 1, '#ffffff');
        rect(18 + ox, 12 + oy, 1, 1, '#ffffff');
      } else {
        rect(12 + ox, 13 + oy, 2, 1, '#101420');
        rect(18 + ox, 13 + oy, 2, 1, '#101420');
      }
    } else if (member.species === 'monkey') {
      // Round ears
      rect(8 + ox, 12 + oy, 3, 4, fur);
      rect(9 + ox, 13 + oy, 1, 2, '#e8b090');
      rect(21 + ox, 12 + oy, 3, 4, fur);
      rect(22 + ox, 13 + oy, 1, 2, '#e8b090');
      // Head fur
      rect(10 + ox, 9 + oy, 12, 11, fur);
      // Tan face mask
      rect(11 + ox, 11 + oy, 10, 9, isLost ? '#8c8890' : '#f0c49a');
      rect(13 + ox, 10 + oy, 6, 2, isLost ? '#8c8890' : '#f0c49a');
      // Eyes
      if (!blink) {
        rect(12 + ox, 13 + oy, 2, 2, '#121622');
        rect(18 + ox, 13 + oy, 2, 2, '#121622');
        rect(12 + ox, 13 + oy, 1, 1, '#ffffff');
        rect(18 + ox, 13 + oy, 1, 1, '#ffffff');
      } else {
        rect(12 + ox, 14 + oy, 2, 1, '#121622');
        rect(18 + ox, 14 + oy, 2, 1, '#121622');
      }
      // Smile
      rect(14 + ox, 17 + oy, 4, 1, '#643824');
    } else if (member.species === 'mouse') {
      // Big round pink ears
      rect(8 + ox, 7 + oy, 5, 5, fur);
      rect(9 + ox, 8 + oy, 3, 3, isLost ? '#7a6e78' : '#ff98b4');
      rect(19 + ox, 7 + oy, 5, 5, fur);
      rect(20 + ox, 8 + oy, 3, 3, isLost ? '#7a6e78' : '#ff98b4');
      // Pointed white mouse face
      rect(11 + ox, 11 + oy, 10, 8, fur);
      rect(13 + ox, 17 + oy, 6, 3, fur);
      // Pink button nose + whiskers
      rect(15 + ox, 18 + oy, 2, 2, '#ff789c');
      rect(9 + ox, 17 + oy, 3, 1, '#a0b4d4');
      rect(20 + ox, 17 + oy, 3, 1, '#a0b4d4');
      // Bright eyes
      if (!blink) {
        rect(13 + ox, 14 + oy, 2, 2, '#141422');
        rect(17 + ox, 14 + oy, 2, 2, '#141422');
        rect(13 + ox, 14 + oy, 1, 1, '#ffffff');
      }
    } else {
      // Steppe Tortoise: patterned shell dome + cheerful green head
      rect(9 + ox, 15 + oy, 14, 7, isLost ? '#585c58' : '#7a6434');
      rect(11 + ox, 16 + oy, 4, 4, isLost ? '#6a6e6a' : '#a88c48');
      rect(17 + ox, 16 + oy, 4, 4, isLost ? '#6a6e6a' : '#a88c48');
      // Green tortoise head
      rect(12 + ox, 9 + oy, 8, 8, fur);
      rect(13 + ox, 10 + oy, 6, 2, isLost ? '#888c88' : '#8ec46c');
      if (!blink) {
        rect(13 + ox, 12 + oy, 2, 2, '#101820');
        rect(17 + ox, 12 + oy, 2, 2, '#101820');
        rect(13 + ox, 12 + oy, 1, 1, '#ffffff');
        rect(17 + ox, 12 + oy, 1, 1, '#ffffff');
      }
      rect(14 + ox, 15 + oy, 4, 1, '#325228');
    }

    // Brass bio-collar clamps
    rect(8 + ox, 22 + oy, 16, 2, isLost ? '#4e5260' : '#d4a848');
  }

  // Lost overlay tint / cross
  if (isLost) {
    rect(0, 14, 32, 4, 'rgba(180, 32, 48, 0.72)');
  }
}
