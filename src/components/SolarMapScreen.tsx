import React, { useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  AU_M,
  BODY_MAP,
  DAY_S,
  getMoonsOfBody,
  SOLAR_BODIES,
  SolarBodyDef,
} from '../game/solarSystem';
import { ACHIEVEMENTS, ObjectiveTemplate, PARLIAMENT_OBJECTIVES } from '../game/techTree';
import { AchievementDef, CampaignState, GameScreen } from '../game/types';
import { VisualId } from '../render/visualRegistry';
import { PixelSprite } from './PixelSprite';

interface SolarMapScreenProps {
  campaign: CampaignState;
  selectedBodyId: string;
  onSelectBodyId: (bodyId: string) => void;
  onNavigate: (screen: GameScreen) => void;
}

interface PossibleMissionDef {
  id: string;
  title: string;
  category:
    | 'PARLIAMENT OBJECTIVE'
    | 'DEEP-SPACE MISSION'
    | 'SURFACE MISSION'
    | 'ORBITAL MISSION'
    | 'FRONTIER SURVEY';
  description: string;
  requirements: string;
  deltaVNote: string;
  rewardMoneyK?: number;
  rewardScience?: number;
  prestigeReward?: number;
  achievementId?: string;
  objectiveType?: ObjectiveTemplate['objectiveType'];
  playableNow: boolean;
}

// Primary heliocentric bodies (Sun + 9 planets)
const PRIMARY_BODY_IDS = [
  'sun',
  'mercury',
  'venus',
  'earth',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
] as const;

// Schematic heliocentric orbit radii (pixels at zoom = 1) with room for every planet's moons!
const SCHEMATIC_ORBIT_PX: Record<string, number> = {
  sun: 0,
  mercury: 54,
  venus: 88,
  earth: 136,
  mars: 194,
  jupiter: 274,
  saturn: 368,
  uranus: 446,
  neptune: 516,
  pluto: 584,
};

const SCHEMATIC_RADIUS_PX: Record<string, number> = {
  sun: 22,
  mercury: 5,
  venus: 8,
  earth: 9,
  mars: 7,
  jupiter: 14,
  saturn: 12,
  uranus: 9,
  neptune: 9,
  pluto: 5,
};

// Heliocentric schematic orbital angular velocities (rad/sec)
const SCHEMATIC_SPEED: Record<string, number> = {
  sun: 0,
  mercury: 0.44,
  venus: 0.28,
  earth: 0.18,
  mars: 0.115,
  jupiter: 0.062,
  saturn: 0.042,
  uranus: 0.028,
  neptune: 0.019,
  pluto: 0.014,
};

// Map existing game Achievements to their celestial body
const BODY_ACHIEVEMENT_IDS: Record<string, string[]> = {
  earth: [
    'first_50km',
    'first_karman',
    'first_animal',
    'first_satellite',
    'first_crewed_sub',
    'first_crewed_orbit',
    'first_runway',
    'first_station',
  ],
  moon: [
    'first_lunar_flyby',
    'first_lunar_map',
    'first_probe_land',
    'first_crewed_lunar',
  ],
  venus: ['first_venus_mars', 'first_probe_land'],
  mars: ['first_venus_mars', 'first_probe_land'],
  jupiter: ['first_jupiter'],
  io: ['first_jupiter'],
  europa: ['first_jupiter'],
  ganymede: ['first_jupiter'],
  callisto: ['first_jupiter'],
};

const ACHIEVEMENT_MAP: Record<string, AchievementDef> = Object.fromEntries(
  ACHIEVEMENTS.map((a) => [a.id, a])
);

const OBJECTIVE_BY_TYPE: Record<string, ObjectiveTemplate> = Object.fromEntries(
  PARLIAMENT_OBJECTIVES.map((o) => [o.objectiveType, o])
);

function getMedalIcon(achievementId: string): VisualId {
  if (achievementId.includes('lunar')) return 'medal_lunar';
  if (
    achievementId.includes('orbit') ||
    achievementId.includes('satellite') ||
    achievementId.includes('station')
  ) {
    return 'medal_teal';
  }
  return 'medal_gold';
}

/**
 * Compute compressed yet accurately ordered orbital radii (in pixels) for all moons of a planet.
 * Preserves exact inner-to-outer order and relative log-distance spacing so every moon clears its parent planet.
 */
function computeMoonOrbitRadiiPx(
  parentId: string,
  moons: SolarBodyDef[],
  minR: number,
  maxR: number
): Record<string, number> {
  const out: Record<string, number> = {};
  if (moons.length === 0) return out;
  if (moons.length === 1) {
    out[moons[0].id] = minR + (maxR - minR) * 0.45;
    return out;
  }

  const logs = moons.map((m) => Math.log10(Math.max(1, m.semiMajorAxisM)));
  const logMin = logs[0];
  const logMax = logs[logs.length - 1];
  const logSpan = Math.max(0.001, logMax - logMin);

  // Blend 65% real log-distance + 35% even rank separation so closely packed inner moons stay individually clickable
  let prevR = 0;
  const minGap = Math.max(4, (maxR - minR) / (moons.length * 1.45));
  moons.forEach((m, idx) => {
    const tLog = (logs[idx] - logMin) / logSpan;
    const tIdx = idx / (moons.length - 1);
    const t = tLog * 0.62 + tIdx * 0.38;
    let r = minR + t * (maxR - minR);
    if (idx > 0 && r < prevR + minGap) {
      r = prevR + minGap;
    }
    out[m.id] = r;
    prevR = r;
  });

  // Normalize back into [minR, maxR] if pushed past maxR
  if (prevR > maxR && moons.length > 1) {
    const firstR = out[moons[0].id];
    const span = Math.max(1, prevR - firstR);
    for (const m of moons) {
      out[m.id] = minR + ((out[m.id] - firstR) / span) * (maxR - minR);
    }
  }
  void parentId;
  return out;
}

/**
 * Compute visually readable yet physically ordered angular speed for a moon based on its real orbitalPeriodS.
 * Retrograde moons return a negative angular velocity so they orbit backwards accurately!
 */
function getMoonAngularSpeed(moon: SolarBodyDef): number {
  const periodDays = Math.max(0.2, moon.orbitalPeriodS / DAY_S);
  const dir = moon.retrograde ? -1 : 1;
  // Power-compressed Kepler rate: fast inner moons orbit briskly, distant outer moons glide steadily
  const mag = 1.45 / Math.pow(periodDays, 0.38);
  return dir * Math.max(0.10, Math.min(2.2, mag));
}

function getPossibleMissionsForBody(bodyId: string): PossibleMissionDef[] {
  const fromObjective = (
    objectiveType: ObjectiveTemplate['objectiveType'],
    requirements: string,
    deltaVNote: string
  ): PossibleMissionDef => {
    const obj = OBJECTIVE_BY_TYPE[objectiveType];
    return {
      id: `obj_${bodyId}_${objectiveType}`,
      title: obj.title,
      category: 'PARLIAMENT OBJECTIVE',
      description: obj.description,
      requirements,
      deltaVNote,
      rewardMoneyK: obj.rewardMoneyK,
      rewardScience: obj.rewardScience,
      prestigeReward: obj.prestigeReward,
      achievementId: obj.achievementId,
      objectiveType: obj.objectiveType,
      playableNow: true,
    };
  };

  switch (bodyId) {
    case 'earth':
      return [
        fromObjective('altitude_50', 'Nosecone + Fuel Tank + Wren-A + Aero Fins + Battery/Gyro', '~1,400 m/s ΔV'),
        fromObjective('altitude_100', 'Tuned Sounding Rocket or 2-stage Booster + Fins', '~2,200 m/s ΔV'),
        fromObjective('suborbital_animal', 'Pioneer Animal Pod + Parachute + Decoupler', '~2,000 m/s ΔV'),
        fromObjective('first_satellite', '2–3 Stage Launcher + Probe/Satellite + Guidance', '~9,200 m/s to LEO'),
        fromObjective('crewed_suborbital', 'Crewed Capsule + Heatshield + Parachute + Life Support', '~2,400 m/s ΔV'),
        fromObjective('crewed_orbit', 'Multi-Stage Orbital Booster + Crewed Capsule + Heatshield', '~9,400 m/s + Deorbit'),
        fromObjective('polar_weather', 'Weather Eye Satellite placed in stable LEO (Pe >= 100 km)', '~9,200 m/s to LEO'),
        fromObjective('comms_relay', 'Relay Star Comms Satellite in LEO (+₭180K/yr income)', '~9,200 m/s to LEO'),
        fromObjective('runway_spaceplane', 'Kite Glider or Gale Spaceplane + Runway Landing', '~2,600–9,400 m/s'),
        {
          id: 'earth_station',
          title: 'Orbital Space Station Deployment',
          category: 'ORBITAL MISSION',
          description: 'Deliver a Beacon Hab orbital laboratory into stable Low Earth Orbit.',
          requirements: 'Beacon Hab Station + Heavy Lift Multi-Stage Booster',
          deltaVNote: '~9,400 m/s to LEO',
          rewardScience: 220,
          prestigeReward: 28,
          achievementId: 'first_station',
          playableNow: true,
        },
      ];

    case 'moon':
      return [
        fromObjective('lunar_flyby', 'Any Probe or Crewed Craft on Translunar Escape (+3.15 km/s from LEO)', '~12,350 m/s total'),
        {
          id: 'moon_surveyor',
          title: 'Lunar Surface Cartography',
          category: 'ORBITAL MISSION',
          description: 'Fly a Surveyor Orbiter past the Moon to chart smooth landing zones (widens landing pads!).',
          requirements: 'Surveyor Orbiter + Translunar Upper Stage + Power/Comms',
          deltaVNote: '+3,150 m/s from LEO',
          rewardScience: 140,
          prestigeReward: 16,
          achievementId: 'first_lunar_map',
          playableNow: true,
        },
        fromObjective('lunar_probe_land', 'Lantern Softlander + Translunar Injection Stage', '+3,150 m/s + Descent'),
        fromObjective('crewed_lunar_land', 'Multi-Crew Capsule / Lunar Lander + Heavy Lift Rocket', '+3,150 m/s + Landing'),
      ];

    case 'venus':
      return [
        fromObjective('mars_flyby', 'Wayfarer or Plunge Probe + Deep Dish + Solar/RTG (>11.3 km/s)', '+3,500 m/s from LEO'),
        {
          id: 'venus_probe_descent',
          title: 'Venusian Atmospheric Probe Entry',
          category: 'SURFACE MISSION',
          description: 'Plunge a hardened probe into Venus’s thick 90-bar CO2 clouds and survive atmospheric descent.',
          requirements: 'Lantern Softlander or Plunge Probe + Heavy Heatshield + Interplanetary Booster',
          deltaVNote: 'Earth Escape >11.3 km/s',
          rewardScience: 200,
          prestigeReward: 26,
          achievementId: 'first_probe_land',
          playableNow: true,
        },
      ];

    case 'mars':
      return [
        fromObjective('mars_flyby', 'Wayfarer or Plunge Probe + Deep Dish + Solar/RTG (>11.3 km/s)', '+3,600 m/s from LEO'),
        {
          id: 'mars_soft_landing',
          title: 'Martian Robotic Touchdown',
          category: 'SURFACE MISSION',
          description: 'Guide an unmanned lander through Mars’s thin CO2 sky and touch down gently on rusty plains.',
          requirements: 'Lantern Softlander + Deep-Space Upper Stage (>11.3 km/s escape)',
          deltaVNote: '+3,600 m/s from LEO',
          rewardScience: 200,
          prestigeReward: 26,
          achievementId: 'first_probe_land',
          playableNow: true,
        },
      ];

    case 'jupiter':
      return [
        {
          id: 'jupiter_flyby',
          title: 'Jovian Outer-Dark Flyby',
          category: 'DEEP-SPACE MISSION',
          description: 'Dispatch an RTG-powered deep-space probe past 13.8 km/s escape velocity to photograph Jupiter and its Galilean moons.',
          requirements: 'Deep-Space Probe + RTG Power + Deep Dish Antenna + High-Isp Upper Stage',
          deltaVNote: '+6,300 m/s from LEO (>13.8 km/s)',
          rewardScience: 350,
          prestigeReward: 35,
          achievementId: 'first_jupiter',
          playableNow: true,
        },
      ];

    case 'phobos':
    case 'deimos':
      return [
        {
          id: `mars_moon_${bodyId}`,
          title: `${BODY_MAP[bodyId]?.name} Martian Moon Reconnaissance`,
          category: 'DEEP-SPACE MISSION',
          description: `Capture into Mars orbit and rendezvous with micro-gravity ${BODY_MAP[bodyId]?.name} to sample captured asteroid regolith.`,
          requirements: 'Wayfarer Probe + Deep Dish + Mars Transfer Booster (>11.3 km/s)',
          deltaVNote: '+3,600 m/s LEO + Mars Capture',
          playableNow: true,
        },
      ];

    case 'io':
    case 'europa':
    case 'ganymede':
    case 'callisto':
      return [
        {
          id: `galilean_${bodyId}`,
          title: `${BODY_MAP[bodyId]?.name} Galilean Flyby Survey`,
          category: 'DEEP-SPACE MISSION',
          description: `Route a Jovian deep-space probe past ${BODY_MAP[bodyId]?.name} during a Jupiter encounter (>13.8 km/s Earth escape).`,
          requirements: 'Deep-Space Probe + RTG Power + Deep Dish Antenna',
          deltaVNote: '+6,300 m/s from LEO',
          rewardScience: 350,
          prestigeReward: 35,
          achievementId: 'first_jupiter',
          playableNow: true,
        },
      ];

    case 'titan':
      return [
        {
          id: 'titan_entry',
          title: 'Titan Atmospheric Probe Descent',
          category: 'FRONTIER SURVEY',
          description: 'Parachute an instrumented atmospheric probe through Titan’s dense 1.45-bar orange nitrogen-methane haze.',
          requirements: 'RTG Power + Heatshield + Parachute + Deep-Space High-Gain Dish',
          deltaVNote: '+7,300 m/s from LEO',
          playableNow: false,
        },
      ];

    case 'enceladus':
      return [
        {
          id: 'enceladus_plume',
          title: 'Enceladus Cryovolcanic Plume Flythrough',
          category: 'FRONTIER SURVEY',
          description: 'Sweep through the southern water-ice geysers erupting from Enceladus’s warm subsurface sea.',
          requirements: 'RTG Deep-Space Probe + Mass Spectrometer + High-Gain Dish',
          deltaVNote: '+7,300 m/s from LEO',
          playableNow: false,
        },
      ];

    case 'triton':
      return [
        {
          id: 'triton_retrograde',
          title: 'Triton Retrograde Cryogeyser Flyby',
          category: 'FRONTIER SURVEY',
          description: 'Intercept Neptune’s backwards-orbiting Kuiper moon to map frozen nitrogen plains and active geysers.',
          requirements: 'Deep-Space RTG Probe + Outer-Planet Gravity Assist',
          deltaVNote: '+8,250 m/s from LEO',
          playableNow: false,
        },
      ];

    case 'charon':
      return [
        {
          id: 'charon_binary',
          title: 'Pluto–Charon Binary System Flyby',
          category: 'FRONTIER SURVEY',
          description: 'Image the mutually tidally locked Pluto–Charon binary pair and their four outer moonlets at 39.5 AU.',
          requirements: 'Ultra-High Velocity Escape Probe + RTG Power + Deep Dish',
          deltaVNote: '+8,500 m/s from LEO',
          playableNow: false,
        },
      ];

    default: {
      const b = BODY_MAP[bodyId];
      if (!b) return [];
      const parent = b.parentId ? BODY_MAP[b.parentId] : null;
      const parentDv = parent?.targetDeltaVFromLeoMs ?? b.targetDeltaVFromLeoMs;
      return [
        {
          id: `survey_${b.id}`,
          title: parent && parent.id !== 'sun'
            ? `${b.name} (${parent.name} System) Flyby Survey`
            : `${b.name} Deep-Space Reconnaissance`,
          category: 'FRONTIER SURVEY',
          description: parent && parent.id !== 'sun'
            ? `Chart ${b.name}’s orbit (${Math.round(b.semiMajorAxisM / 1000).toLocaleString()} km from ${parent.name}) and map its surface composition.`
            : `Dispatch a long-range deep-space probe to chart ${b.name} and transmit telemetry back to Port Keibein.`,
          requirements: 'Deep-Space Probe + RTG Power + High-Gain Deep Dish',
          deltaVNote: parentDv ? `+${parentDv.toLocaleString()} m/s from LEO` : 'Earth Escape >11.2 km/s',
          playableNow: false,
        },
      ];
    }
  }
}

// Draw a crisp 16-bit SNES stepped pixel planet or moon on any 2D canvas context
function drawPixelPlanet(
  ctx: CanvasRenderingContext2D,
  body: SolarBodyDef,
  cx: number,
  cy: number,
  r: number,
  frame: number
) {
  const px = Math.round(cx);
  const py = Math.round(cy);
  const rad = Math.max(2, Math.round(r));

  // Saturn back rings
  if (body.hasRings) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.32);
    ctx.strokeStyle = '#9e8444';
    ctx.lineWidth = Math.max(2, Math.round(rad * 0.24));
    ctx.beginPath();
    ctx.ellipse(0, 0, rad * 2.15, rad * 0.62, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#f4e0a0';
    ctx.lineWidth = Math.max(1, Math.round(rad * 0.14));
    ctx.beginPath();
    ctx.ellipse(0, 0, rad * 1.78, rad * 0.48, 0, Math.PI, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Sun glowing corona bands
  if (body.id === 'sun') {
    const pulse = Math.sin(frame * 0.05) * 1.6;
    ctx.fillStyle = 'rgba(248, 152, 40, 0.14)';
    ctx.beginPath();
    ctx.arc(px, py, rad + 12 + pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 216, 88, 0.24)';
    ctx.beginPath();
    ctx.arc(px, py, rad + 6 + pulse * 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (body.atmoColors) {
    ctx.fillStyle = `${body.atmoColors[1]}38`;
    ctx.beginPath();
    ctx.arc(px, py, rad + Math.max(2, Math.round(rad * 0.24)), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, rad, 0, Math.PI * 2);
  ctx.clip();

  ctx.fillStyle = body.colorDark;
  ctx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

  ctx.fillStyle = body.colorMain;
  ctx.beginPath();
  ctx.arc(px - rad * 0.18, py - rad * 0.14, rad * 0.96, 0, Math.PI * 2);
  ctx.fill();

  if (body.id === 'earth') {
    ctx.fillStyle = body.colorLight;
    ctx.fillRect(px - Math.round(rad * 0.55), py - Math.round(rad * 0.35), Math.max(2, Math.round(rad * 0.52)), Math.max(2, Math.round(rad * 0.34)));
    ctx.fillRect(px + Math.round(rad * 0.06), py - Math.round(rad * 0.12), Math.max(2, Math.round(rad * 0.48)), Math.max(2, Math.round(rad * 0.44)));
    ctx.fillStyle = '#eef6ff';
    ctx.fillRect(px - Math.round(rad * 0.42), py - rad, Math.round(rad * 0.84), Math.max(2, Math.round(rad * 0.18)));
    ctx.fillRect(px - Math.round(rad * 0.35), py + Math.round(rad * 0.82), Math.round(rad * 0.70), Math.max(2, Math.round(rad * 0.18)));
  } else if (body.id === 'jupiter') {
    const bandH = Math.max(1, Math.round(rad * 0.22));
    ctx.fillStyle = body.colorLight;
    ctx.fillRect(px - rad, py - Math.round(rad * 0.55), rad * 2, bandH);
    ctx.fillRect(px - rad, py + Math.round(rad * 0.08), rad * 2, bandH);
    ctx.fillStyle = body.colorDark;
    ctx.fillRect(px - rad, py - Math.round(rad * 0.22), rad * 2, Math.max(1, Math.round(rad * 0.16)));
    ctx.fillStyle = body.colorAccent ?? '#c84c34';
    ctx.fillRect(px + Math.round(rad * 0.12), py + Math.round(rad * 0.12), Math.max(2, Math.round(rad * 0.34)), Math.max(2, Math.round(rad * 0.20)));
  } else if (body.id === 'mars') {
    ctx.fillStyle = body.colorDark;
    ctx.fillRect(px - Math.round(rad * 0.35), py - Math.round(rad * 0.10), Math.max(2, Math.round(rad * 0.55)), Math.max(2, Math.round(rad * 0.26)));
    ctx.fillStyle = body.colorAccent ?? '#f4f8ff';
    ctx.fillRect(px - Math.round(rad * 0.32), py - rad, Math.round(rad * 0.64), Math.max(1, Math.round(rad * 0.20)));
  } else if (body.id === 'iapetus') {
    // Two-toned hemisphere
    ctx.fillStyle = body.colorDark;
    ctx.fillRect(px - rad, py - rad, rad, rad * 2);
  } else if (body.id === 'moon' || body.id === 'mercury' || body.id === 'callisto' || body.id === 'rhea') {
    ctx.fillStyle = body.colorDark;
    ctx.fillRect(px - Math.round(rad * 0.42), py - Math.round(rad * 0.28), Math.max(1, Math.round(rad * 0.28)), Math.max(1, Math.round(rad * 0.24)));
    ctx.fillRect(px + Math.round(rad * 0.10), py + Math.round(rad * 0.12), Math.max(1, Math.round(rad * 0.30)), Math.max(1, Math.round(rad * 0.24)));
  } else if (body.id === 'venus' || body.id === 'saturn' || body.id === 'uranus' || body.id === 'neptune' || body.id === 'titan') {
    ctx.fillStyle = body.colorLight;
    ctx.fillRect(px - rad, py - Math.round(rad * 0.35), rad * 2, Math.max(1, Math.round(rad * 0.20)));
    ctx.fillStyle = `${body.colorDark}88`;
    ctx.fillRect(px - rad, py + Math.round(rad * 0.22), rad * 2, Math.max(1, Math.round(rad * 0.18)));
  } else if (body.id === 'sun') {
    ctx.fillStyle = body.colorLight;
    ctx.beginPath();
    ctx.arc(px - rad * 0.18, py - rad * 0.18, rad * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }

  if (body.id !== 'sun' && rad >= 3) {
    ctx.fillStyle = body.colorLight;
    ctx.beginPath();
    ctx.arc(px - rad * 0.36, py - rad * 0.34, Math.max(1, rad * 0.22), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  ctx.strokeStyle = body.id === 'sun' ? '#fff4a0' : 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(px, py, rad, 0, Math.PI * 2);
  ctx.stroke();

  // Saturn front rings
  if (body.hasRings) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-0.32);
    ctx.strokeStyle = '#d4b464';
    ctx.lineWidth = Math.max(2, Math.round(rad * 0.24));
    ctx.beginPath();
    ctx.ellipse(0, 0, rad * 2.15, rad * 0.62, 0, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = '#fff2be';
    ctx.lineWidth = Math.max(1, Math.round(rad * 0.14));
    ctx.beginPath();
    ctx.ellipse(0, 0, rad * 1.78, rad * 0.48, 0, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  }
}

const PlanetPortrait: React.FC<{ body: SolarBodyDef }> = ({ body }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = '#070b1a';
    ctx.fillRect(0, 0, cv.width, cv.height);
    const stars = [
      [8, 10], [54, 12], [14, 52], [48, 56], [56, 34], [6, 30], [32, 6], [24, 58],
    ];
    ctx.fillStyle = '#5a72a8';
    for (const [sx, sy] of stars) ctx.fillRect(sx, sy, 1, 1);

    const drawR = body.hasRings ? 14 : body.id === 'sun' ? 18 : 20;
    drawPixelPlanet(ctx, body, cv.width / 2, cv.height / 2, drawR, 12);
  }, [body]);

  return (
    <canvas
      ref={ref}
      width={64}
      height={64}
      className="w-16 h-16 border-2 border-[#1f1c17] bg-[#070b1a] pixelated shrink-0"
    />
  );
};

function formatDistance(body: SolarBodyDef): string {
  if (body.id === 'sun') return '0.00 AU (Center)';
  if (body.parentId && body.parentId !== 'sun') {
    const parentName = BODY_MAP[body.parentId]?.name ?? body.parentId.toUpperCase();
    return `${Math.round(body.semiMajorAxisM / 1000).toLocaleString()} km from ${parentName}`;
  }
  const au = body.semiMajorAxisM / AU_M;
  return `${au.toFixed(2)} AU (${Math.round(body.semiMajorAxisM / 1e9).toLocaleString()}M km)`;
}

function formatPeriod(body: SolarBodyDef): string {
  if (body.orbitalPeriodS <= 0) return '—';
  const days = body.orbitalPeriodS / DAY_S;
  if (days < 1) return `${(days * 24).toFixed(1)} hours`;
  if (days > 700) return `${(days / 365.25).toFixed(1)} Earth yrs`;
  return `${days.toFixed(2)} days`;
}

export const SolarMapScreen: React.FC<SolarMapScreenProps> = ({
  campaign,
  selectedBodyId,
  onSelectBodyId,
  onNavigate,
}) => {
  const safeSelectedId = BODY_MAP[selectedBodyId] ? selectedBodyId : 'earth';
  const selectedBody = BODY_MAP[safeSelectedId] ?? SOLAR_BODIES[3];
  const isSelectedMoon = Boolean(selectedBody.parentId && selectedBody.parentId !== 'sun');
  const activeHostPlanetId = isSelectedMoon && selectedBody.parentId ? selectedBody.parentId : selectedBody.id;
  const activeHostPlanet = BODY_MAP[activeHostPlanetId] ?? selectedBody;
  const activeHostMoons = useMemo(() => getMoonsOfBody(activeHostPlanetId), [activeHostPlanetId]);

  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [paused, setPaused] = useState(false);
  const [viewMode, setViewMode] = useState<'full' | 'inner' | 'planet'>('full');
  const [focusedPlanetId, setFocusedPlanetId] = useState<string>('earth');
  const [hoveredBodyId, setHoveredBodyId] = useState<string | null>(null);
  const [followSelected, setFollowSelected] = useState<boolean>(false);
  const [zoomPct, setZoomPct] = useState<number>(62);

  const followRef = useRef<boolean>(false);
  useEffect(() => {
    followRef.current = followSelected;
  }, [followSelected]);

  const camRef = useRef<{ panX: number; panY: number; zoom: number }>({
    panX: 0,
    panY: 0,
    zoom: 0.62,
  });
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origPanX: 0,
    origPanY: 0,
  });

  const bodyHitPosRef = useRef<Record<string, { x: number; y: number; hitR: number; isMoon: boolean }>>({});
  const simTimeRef = useRef<number>(0);

  const setZoomClamped = (nextZoom: number) => {
    const clamped = Math.max(0.42, Math.min(6.0, nextZoom));
    camRef.current.zoom = clamped;
    setZoomPct(Math.round(clamped * 100));
  };

  const applyViewPreset = (mode: 'full' | 'inner') => {
    setViewMode(mode);
    setFollowSelected(false);
    followRef.current = false;
    camRef.current.panX = 0;
    camRef.current.panY = 0;
    setZoomClamped(mode === 'inner' ? 1.24 : 0.62);
  };

  const openPlanetMoonSystem = (planetId: string) => {
    setFocusedPlanetId(planetId);
    setViewMode('planet');
    setFollowSelected(false);
    followRef.current = false;
    camRef.current.panX = 0;
    camRef.current.panY = 0;
    setZoomClamped(1.0);
  };

  const selectAndFollowBody = (bodyId: string, autoZoom = true) => {
    onSelectBodyId(bodyId);
    setFollowSelected(true);
    followRef.current = true;
    if (autoZoom && viewMode !== 'planet') {
      const targetBody = BODY_MAP[bodyId];
      if (bodyId === 'sun') {
        camRef.current.panX = 0;
        camRef.current.panY = 0;
      } else if (targetBody?.parentId && targetBody.parentId !== 'sun') {
        if (camRef.current.zoom < 1.85) setZoomClamped(2.0);
      } else if (camRef.current.zoom < 1.25) {
        setZoomClamped(1.45);
      }
    }
  };

  // Precompute all moons grouped by parent planet
  const moonsByPlanet = useMemo(() => {
    const out: Record<string, SolarBodyDef[]> = {};
    for (const id of PRIMARY_BODY_IDS) {
      out[id] = getMoonsOfBody(id);
    }
    return out;
  }, []);

  // Total moons count across the Solar System
  const totalMoonsCount = useMemo(
    () => SOLAR_BODIES.filter((b) => b.parentId && b.parentId !== 'sun').length,
    []
  );

  // Deterministic starfield + asteroid belt speckles
  const bgSeeds = useMemo(() => {
    const stars: Array<{ x: number; y: number; b: number; tw: number }> = [];
    for (let i = 0; i < 180; i++) {
      const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
      stars.push({
        x: s1 - Math.floor(s1),
        y: s2 - Math.floor(s2),
        b: (i % 3) + 1,
        tw: (i * 0.7) % (Math.PI * 2),
      });
    }
    const asteroids: Array<{ ang: number; dr: number }> = [];
    for (let i = 0; i < 100; i++) {
      const s = Math.sin(i * 91.7 + 17.3) * 43758.5453;
      asteroids.push({
        ang: (i / 100) * Math.PI * 2 + (s - Math.floor(s)) * 0.14,
        dr: ((s * 13) - Math.floor(s * 13) - 0.5) * 18,
      });
    }
    return { stars, asteroids };
  }, []);

  // Achievement progress summary per primary planet
  const bodyProgressMap = useMemo(() => {
    const map: Record<string, { earned: number; total: number }> = {};
    for (const b of SOLAR_BODIES) {
      const achIds = BODY_ACHIEVEMENT_IDS[b.id] ?? [];
      const earned = achIds.filter((a) => campaign.unlockedAchievements.includes(a)).length;
      map[b.id] = { earned, total: achIds.length };
    }
    return map;
  }, [campaign.unlockedAchievements]);

  // Canvas resize + 60fps animated render loop
  useEffect(() => {
    const syncSize = () => {
      const wrap = wrapRef.current;
      const cv = canvasRef.current;
      if (!wrap || !cv) return;
      const rect = wrap.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (cv.width !== w || cv.height !== h) {
        cv.width = w;
        cv.height = h;
      }
    };

    syncSize();
    const ro = new ResizeObserver(syncSize);
    if (wrapRef.current) ro.observe(wrapRef.current);

    let raf = 0;
    let lastTs = performance.now();
    let frame = 0;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      if (!paused) simTimeRef.current += dt;
      frame += 1;

      const cv = canvasRef.current;
      if (cv) {
        const ctx = cv.getContext('2d');
        if (ctx) {
          const W = cv.width;
          const H = cv.height;

          // Smooth live camera tracking when following any clicked planet or moon!
          if (followRef.current && !dragRef.current.active) {
            let targetPanX = 0;
            let targetPanY = 0;
            if (viewMode === 'planet') {
              const host = BODY_MAP[focusedPlanetId] ?? BODY_MAP.earth;
              if (safeSelectedId !== host.id) {
                const moons = moonsByPlanet[host.id] ?? [];
                const targetMoon = moons.find((m) => m.id === safeSelectedId);
                if (targetMoon) {
                  const maxExtent = Math.min(W, H) * 0.43 * camRef.current.zoom;
                  const hostR = Math.max(
                    18,
                    Math.round((host.hasRings ? 24 : 28) * Math.min(1.4, Math.max(0.75, camRef.current.zoom)))
                  );
                  const minOrbit = host.hasRings ? hostR * 2.55 : hostR + 28;
                  const maxOrbit = Math.max(minOrbit + 36, maxExtent);
                  const orbitRadii = computeMoonOrbitRadiiPx(host.id, moons, minOrbit, maxOrbit);
                  const aPx = orbitRadii[targetMoon.id] ?? minOrbit;
                  const e = Math.min(0.65, targetMoon.eccentricity);
                  const bPx = aPx * Math.sqrt(Math.max(0.16, 1 - e * e));
                  const ang = targetMoon.epochAngleRad + simTimeRef.current * getMoonAngularSpeed(targetMoon);
                  let E = ang + e * Math.sin(ang);
                  E = ang + e * Math.sin(E);
                  targetPanX = -(aPx * (Math.cos(E) - e));
                  targetPanY = -(bPx * Math.sin(E));
                }
              }
            } else {
              const baseScale = Math.min(W, H) / 920;
              const z = camRef.current.zoom * Math.max(0.62, baseScale * 1.15);
              const hostId = activeHostPlanetId;
              if (hostId !== 'sun' && BODY_MAP[hostId]) {
                const hostBody = BODY_MAP[hostId];
                const orbitR = (SCHEMATIC_ORBIT_PX[hostId] ?? 0) * z;
                const angle = hostBody.epochAngleRad + simTimeRef.current * (SCHEMATIC_SPEED[hostId] ?? 0);
                let relX = Math.cos(angle) * orbitR;
                let relY = Math.sin(angle) * orbitR;

                // If specifically tracking one of this planet's moons, offset smoothly to that moon!
                if (safeSelectedId !== hostId) {
                  const moons = moonsByPlanet[hostId] ?? [];
                  const targetMoon = moons.find((m) => m.id === safeSelectedId);
                  if (targetMoon) {
                    const drawR = Math.max(
                      hostId === 'pluto' ? 4 : 5,
                      Math.round((SCHEMATIC_RADIUS_PX[hostId] ?? 8) * Math.min(1.4, Math.max(0.75, z * 1.15)))
                    );
                    const baseRing = hostBody.hasRings ? drawR * 2.25 + 3 : drawR + 7;
                    const maxSpan = Math.min(
                      80 * Math.max(0.85, z),
                      baseRing + 10 + moons.length * (z > 1.0 ? 6.5 : 3.2)
                    );
                    const moonRadii = computeMoonOrbitRadiiPx(hostId, moons, baseRing, maxSpan);
                    const mr = moonRadii[targetMoon.id] ?? baseRing;
                    const mAng = targetMoon.epochAngleRad + simTimeRef.current * getMoonAngularSpeed(targetMoon);
                    relX += Math.cos(mAng) * mr;
                    relY += Math.sin(mAng) * mr;
                  }
                }
                targetPanX = -relX;
                targetPanY = -relY;
              }
            }
            const lerp = Math.min(1, dt * 8.5);
            camRef.current.panX += (targetPanX - camRef.current.panX) * lerp;
            camRef.current.panY += (targetPanY - camRef.current.panY) * lerp;
          }

          const originX = W * 0.5 + camRef.current.panX;
          const originY = H * 0.5 + camRef.current.panY;

          // 1. Deep space backdrop + subtle blueprint grid
          ctx.fillStyle = '#060a18';
          ctx.fillRect(0, 0, W, H);

          ctx.strokeStyle = 'rgba(42, 62, 114, 0.15)';
          ctx.lineWidth = 1;
          for (let gx = ((originX % 48) + 48) % 48; gx < W; gx += 48) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, H);
            ctx.stroke();
          }
          for (let gy = ((originY % 48) + 48) % 48; gy < H; gy += 48) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(W, gy);
            ctx.stroke();
          }

          // 2. Crisp twinkling 16-bit starfield
          for (const st of bgSeeds.stars) {
            const sx = Math.floor(st.x * W);
            const sy = Math.floor(st.y * H);
            const tw = 0.5 + 0.5 * Math.sin(frame * 0.04 + st.tw);
            ctx.fillStyle =
              st.b === 3
                ? `rgba(218, 232, 255, ${0.45 + tw * 0.45})`
                : st.b === 2
                  ? `rgba(148, 178, 235, ${0.35 + tw * 0.35})`
                  : 'rgba(90, 116, 170, 0.45)';
            const sz = st.b === 3 ? 2 : 1;
            ctx.fillRect(sx, sy, sz, sz);
          }

          const nextHitMap: Record<string, { x: number; y: number; hitR: number; isMoon: boolean }> = {};

          const drawSelectionBrackets = (px: number, py: number, drawR: number) => {
            const pad = drawR + 6 + Math.round(Math.sin(frame * 0.12) * 1.4);
            const blen = 5;
            ctx.strokeStyle = '#ffd038';
            ctx.lineWidth = 2;
            const x0 = Math.round(px - pad);
            const y0 = Math.round(py - pad);
            const x1 = Math.round(px + pad);
            const y1 = Math.round(py + pad);
            ctx.beginPath();
            ctx.moveTo(x0, y0 + blen); ctx.lineTo(x0, y0); ctx.lineTo(x0 + blen, y0);
            ctx.moveTo(x1 - blen, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + blen);
            ctx.moveTo(x0, y1 - blen); ctx.lineTo(x0, y1); ctx.lineTo(x0 + blen, y1);
            ctx.moveTo(x1 - blen, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - blen);
            ctx.stroke();
          };

          if (viewMode === 'planet') {
            // =====================================================================
            // DEDICATED PLANETARY MOON SYSTEM VIEW (Full clarity for all moons!)
            // =====================================================================
            const host = BODY_MAP[focusedPlanetId] ?? BODY_MAP.earth;
            const moons = moonsByPlanet[host.id] ?? [];
            const maxExtent = Math.min(W, H) * 0.43 * camRef.current.zoom;
            const hostR = Math.max(
              18,
              Math.round((host.hasRings ? 24 : 28) * Math.min(1.4, Math.max(0.75, camRef.current.zoom)))
            );
            const minOrbit = host.hasRings ? hostR * 2.55 : hostR + 28;
            const maxOrbit = Math.max(minOrbit + 36, maxExtent);
            const orbitRadii = computeMoonOrbitRadiiPx(host.id, moons, minOrbit, maxOrbit);

            // Draw host planet at center
            drawPixelPlanet(ctx, host, originX, originY, hostR, frame);
            nextHitMap[host.id] = { x: originX, y: originY, hitR: hostR + 8, isMoon: false };
            if (safeSelectedId === host.id) drawSelectionBrackets(originX, originY, hostR);

            ctx.font = 'bold 11px monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'top';
            ctx.fillStyle = safeSelectedId === host.id ? '#ffd038' : '#eef4ff';
            ctx.fillText(host.name, Math.round(originX), Math.round(originY + hostR + (host.hasRings ? 10 : 8)));

            // Draw all moons of this planet with accurate orbital order, eccentricity & retrograde motion!
            for (const moon of moons) {
              const aPx = orbitRadii[moon.id] ?? minOrbit;
              const e = Math.min(0.65, moon.eccentricity);
              const bPx = aPx * Math.sqrt(Math.max(0.16, 1 - e * e));
              const cxEllipse = originX - aPx * e;

              const isSel = safeSelectedId === moon.id;
              const isHov = hoveredBodyId === moon.id;

              // Elliptical moon orbit track
              ctx.save();
              ctx.setLineDash(moon.retrograde ? [2, 3] : [4, 4]);
              ctx.strokeStyle = isSel
                ? 'rgba(255, 208, 56, 0.85)'
                : isHov
                  ? 'rgba(88, 228, 190, 0.78)'
                  : moon.retrograde
                    ? 'rgba(218, 138, 255, 0.48)'
                    : 'rgba(116, 162, 238, 0.36)';
              ctx.lineWidth = isSel ? 1.6 : 1;
              ctx.beginPath();
              ctx.ellipse(cxEllipse, originY, aPx, bPx, 0, 0, Math.PI * 2);
              ctx.stroke();
              ctx.restore();

              // Moon position along Kepler ellipse (prograde or retrograde)
              const ang = moon.epochAngleRad + simTimeRef.current * getMoonAngularSpeed(moon);
              let E = ang + e * Math.sin(ang);
              E = ang + e * Math.sin(E);
              const mx = originX + aPx * (Math.cos(E) - e);
              const my = originY + bPx * Math.sin(E);

              // Size moon proportionally to its physical radius (clamped 4..10 px)
              const mRad = Math.max(
                4,
                Math.min(10, Math.round(3 + Math.log10(Math.max(5_000, moon.radiusM) / 5_000) * 2.3))
              );
              nextHitMap[moon.id] = { x: mx, y: my, hitR: Math.max(14, mRad + 8), isMoon: true };

              drawPixelPlanet(ctx, moon, mx, my, mRad, frame);

              if (isHov && !isSel) {
                ctx.strokeStyle = '#58e4be';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(mx, my, mRad + 5, 0, Math.PI * 2);
                ctx.stroke();
              }
              if (isSel) drawSelectionBrackets(mx, my, mRad);

              // Crisp moon label + retrograde indicator
              const label = moon.retrograde ? `${moon.name} ↺` : moon.name;
              ctx.font = isSel ? 'bold 10px monospace' : 'bold 9px monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'top';
              const tw = ctx.measureText(label).width;
              const ly = Math.round(my + mRad + 5);
              ctx.fillStyle = 'rgba(6, 10, 24, 0.82)';
              ctx.fillRect(Math.round(mx - tw / 2 - 3), ly - 1, Math.round(tw + 6), 11);
              ctx.fillStyle = isSel
                ? '#ffd038'
                : isHov
                  ? '#58e4be'
                  : moon.retrograde
                    ? '#e4a8ff'
                    : '#cfe0ff';
              ctx.fillText(label, Math.round(mx), ly);
            }

            // System header stamp on canvas
            ctx.textAlign = 'left';
            ctx.textBaseline = 'top';
            ctx.font = 'bold 11px monospace';
            ctx.fillStyle = '#ffd038';
            ctx.fillText(
              `${host.name} SYSTEM — ${moons.length} ACCURATE MOON${moons.length === 1 ? '' : 'S'}`,
              12,
              10
            );
            ctx.font = '9px monospace';
            ctx.fillStyle = '#9eb4d4';
            ctx.fillText(
              moons.length === 0
                ? `${host.name} has zero natural satellites.`
                : 'Inner-to-outer orbital order · ↺ Violet dashed = Retrograde orbit · Click any moon to inspect',
              12,
              25
            );
          } else {
            // =====================================================================
            // HELIOCENTRIC SOLAR SYSTEM VIEW (All Planets + ALL Moons Orbiting!)
            // =====================================================================
            const baseScale = Math.min(W, H) / 920;
            const zoom = camRef.current.zoom * Math.max(0.62, baseScale * 1.15);

            // Asteroid belt between Mars (194) and Jupiter (274)
            const beltR = 232 * zoom;
            ctx.fillStyle = 'rgba(136, 152, 188, 0.40)';
            for (const ast of bgSeeds.asteroids) {
              const a = ast.ang + simTimeRef.current * 0.03;
              const ax = originX + Math.cos(a) * (beltR + ast.dr * zoom);
              const ay = originY + Math.sin(a) * (beltR + ast.dr * zoom);
              ctx.fillRect(Math.round(ax), Math.round(ay), 2, 2);
            }

            // Compute heliocentric planet positions
            const planetPos: Record<string, { x: number; y: number }> = {
              sun: { x: originX, y: originY },
            };

            for (const id of PRIMARY_BODY_IDS) {
              if (id === 'sun') continue;
              const body = BODY_MAP[id];
              const orbitR = SCHEMATIC_ORBIT_PX[id] * zoom;
              const angle = body.epochAngleRad + simTimeRef.current * SCHEMATIC_SPEED[id];
              planetPos[id] = {
                x: originX + Math.cos(angle) * orbitR,
                y: originY + Math.sin(angle) * orbitR,
              };

              const isSel = safeSelectedId === id || activeHostPlanetId === id;
              const isHov = hoveredBodyId === id;
              const hasAch = (BODY_ACHIEVEMENT_IDS[id]?.length ?? 0) > 0;
              ctx.strokeStyle = isSel
                ? 'rgba(255, 208, 56, 0.68)'
                : isHov
                  ? 'rgba(88, 228, 190, 0.60)'
                  : hasAch
                    ? 'rgba(86, 128, 208, 0.38)'
                    : 'rgba(64, 86, 140, 0.26)';
              ctx.lineWidth = isSel ? 1.5 : 1;
              ctx.beginPath();
              ctx.arc(originX, originY, orbitR, 0, Math.PI * 2);
              ctx.stroke();
            }

            // Draw dashed transfer arc from Earth to selected planet (or host planet of selected moon)
            if (activeHostPlanetId !== 'earth' && planetPos[activeHostPlanetId]) {
              const earthP = planetPos.earth;
              const targP = planetPos[activeHostPlanetId];
              ctx.save();
              ctx.setLineDash([5, 5]);
              ctx.lineDashOffset = -(frame * 0.45);
              ctx.strokeStyle = 'rgba(88, 228, 190, 0.60)';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(earthP.x, earthP.y);
              const midX = (earthP.x + targP.x) * 0.5 + (originX - (earthP.x + targP.x) * 0.5) * 0.22;
              const midY = (earthP.y + targP.y) * 0.5 + (originY - (earthP.y + targP.y) * 0.5) * 0.22;
              ctx.quadraticCurveTo(midX, midY, targP.x, targP.y);
              ctx.stroke();
              ctx.restore();
            }

            // Draw each primary planet AND all of its orbiting moons!
            for (const id of PRIMARY_BODY_IDS) {
              const body = BODY_MAP[id];
              const pos = planetPos[id];
              if (!body || !pos) continue;

              const drawR = Math.max(
                id === 'pluto' ? 4 : 5,
                Math.round(SCHEMATIC_RADIUS_PX[id] * Math.min(1.4, Math.max(0.75, zoom * 1.15)))
              );
              nextHitMap[id] = { x: pos.x, y: pos.y, hitR: Math.max(13, drawR + 7), isMoon: false };

              // Draw all moons of this planet orbiting around it!
              const moons = moonsByPlanet[id] ?? [];
              if (moons.length > 0) {
                const baseRing = body.hasRings ? drawR * 2.25 + 3 : drawR + 7;
                const maxSpan = Math.min(
                  80 * Math.max(0.85, zoom),
                  baseRing + 10 + moons.length * (zoom > 1.0 ? 6.5 : 3.2)
                );
                const moonRadii = computeMoonOrbitRadiiPx(id, moons, baseRing, maxSpan);

                for (const moon of moons) {
                  const mr = moonRadii[moon.id] ?? baseRing;
                  const ang = moon.epochAngleRad + simTimeRef.current * getMoonAngularSpeed(moon);
                  const mx = pos.x + Math.cos(ang) * mr;
                  const my = pos.y + Math.sin(ang) * mr;

                  const mSel = safeSelectedId === moon.id;
                  const mHov = hoveredBodyId === moon.id;

                  // Subtle moon orbit ring (always visible for Earth's Moon or when zoomed in / planet selected)
                  if (id === 'earth' || zoom >= 0.85 || activeHostPlanetId === id || mSel) {
                    ctx.save();
                    ctx.setLineDash([2, 2]);
                    ctx.strokeStyle = mSel
                      ? 'rgba(255, 208, 56, 0.80)'
                      : moon.retrograde
                        ? 'rgba(218, 138, 255, 0.34)'
                        : 'rgba(164, 192, 240, 0.25)';
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.arc(pos.x, pos.y, mr, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                  }

                  const moonPxR =
                    moon.id === 'moon' || moon.id === 'titan' || moon.id === 'ganymede' || moon.id === 'triton'
                      ? Math.max(2.5, Math.min(4, Math.round(2.5 * Math.max(0.9, zoom))))
                      : 2;

                  nextHitMap[moon.id] = { x: mx, y: my, hitR: Math.max(8, moonPxR + 5), isMoon: true };

                  // Crisp 16-bit moon dot
                  ctx.fillStyle = '#050814';
                  ctx.beginPath();
                  ctx.arc(Math.round(mx), Math.round(my), moonPxR + 1, 0, Math.PI * 2);
                  ctx.fill();
                  ctx.fillStyle = mSel ? '#ffd038' : mHov ? '#58e4be' : moon.colorLight;
                  ctx.beginPath();
                  ctx.arc(Math.round(mx), Math.round(my), moonPxR, 0, Math.PI * 2);
                  ctx.fill();

                  if (mSel) drawSelectionBrackets(mx, my, Math.max(3, moonPxR));

                  // Show moon name when zoomed in, hovered, selected, or Earth's Moon
                  if (mSel || mHov || moon.id === 'moon' || (zoom >= 1.18 && activeHostPlanetId === id)) {
                    ctx.font = 'bold 8px monospace';
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'top';
                    ctx.fillStyle = mSel ? '#ffd038' : mHov ? '#58e4be' : '#a8c6f4';
                    ctx.fillText(moon.name, Math.round(mx), Math.round(my + moonPxR + 3));
                  }
                }
              }

              // Draw the planet itself
              drawPixelPlanet(ctx, body, pos.x, pos.y, drawR, frame);

              const isSelected = safeSelectedId === id;
              const isHovered = hoveredBodyId === id;

              if (isHovered && !isSelected) {
                ctx.strokeStyle = '#58e4be';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(pos.x, pos.y, drawR + 5, 0, Math.PI * 2);
                ctx.stroke();
              }
              if (isSelected) drawSelectionBrackets(pos.x, pos.y, drawR);

              // Planet name + moon count + achievement badge
              const prog = bodyProgressMap[id];
              const labelY = Math.round(pos.y + drawR + (body.hasRings ? 11 : 9));
              ctx.font = isSelected ? 'bold 10px monospace' : 'bold 9px monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'top';

              const titleText = moons.length > 0 ? `${body.name} (${moons.length})` : body.name;
              const textW = ctx.measureText(titleText).width;
              ctx.fillStyle = 'rgba(6, 10, 24, 0.80)';
              ctx.fillRect(Math.round(pos.x - textW / 2 - 3), labelY - 1, Math.round(textW + 6), 11);

              ctx.fillStyle = isSelected ? '#ffd038' : isHovered ? '#58e4be' : '#dce6fa';
              ctx.fillText(titleText, Math.round(pos.x), labelY);

              if (prog && prog.total > 0) {
                const allDone = prog.earned >= prog.total;
                const badgeText = allDone ? `★ ${prog.earned}/${prog.total}` : `${prog.earned}/${prog.total}`;
                ctx.font = 'bold 8px monospace';
                const bw = ctx.measureText(badgeText).width;
                const by = labelY + 11;
                ctx.fillStyle = allDone ? 'rgba(28, 72, 42, 0.92)' : 'rgba(18, 28, 58, 0.88)';
                ctx.fillRect(Math.round(pos.x - bw / 2 - 3), by, Math.round(bw + 6), 10);
                ctx.fillStyle = allDone ? '#88dc58' : '#ffd038';
                ctx.fillText(badgeText, Math.round(pos.x), by + 1);
              }
            }
          }

          bodyHitPosRef.current = nextHitMap;

          // Bottom controls hint
          ctx.textAlign = 'left';
          ctx.textBaseline = 'bottom';
          ctx.font = '10px monospace';
          ctx.fillStyle = 'rgba(154, 178, 224, 0.82)';
          ctx.fillText(
            viewMode === 'planet'
              ? 'CLICK ANY MOON TO INSPECT  ·  DRAG TO PAN  ·  SCROLL TO ZOOM'
              : `ALL ${totalMoonsCount} PLANETARY MOONS INCLUDED  ·  CLICK ANY PLANET OR MOON  ·  DRAG TO PAN  ·  SCROLL TO ZOOM`,
            10,
            H - 8
          );
        }
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [
    paused,
    viewMode,
    focusedPlanetId,
    safeSelectedId,
    activeHostPlanetId,
    hoveredBodyId,
    bgSeeds,
    bodyProgressMap,
    moonsByPlanet,
    totalMoonsCount,
  ]);

  const getCanvasPoint = (clientX: number, clientY: number) => {
    const cv = canvasRef.current;
    if (!cv) return { x: -999, y: -999 };
    const rect = cv.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * cv.width,
      y: ((clientY - rect.top) / rect.height) * cv.height,
    };
  };

  const findHitBody = (x: number, y: number): string | null => {
    let bestId: string | null = null;
    let bestScore = Infinity;
    for (const [id, hit] of Object.entries(bodyHitPosRef.current)) {
      const d = Math.hypot(x - hit.x, y - hit.y);
      if (d <= hit.hitR) {
        // Slightly prioritize moons when clicking directly on them
        const score = d - (hit.isMoon ? 3.5 : 0);
        if (score < bestScore) {
          bestScore = score;
          bestId = id;
        }
      }
    }
    return bestId;
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: camRef.current.panX,
      origPanY: camRef.current.panY,
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 5) {
        dragRef.current.moved = true;
        if (followRef.current) {
          followRef.current = false;
          setFollowSelected(false);
        }
      }
      if (dragRef.current.moved) {
        const panLimit = Math.max(680, Math.round(620 * camRef.current.zoom));
        camRef.current.panX = Math.max(-panLimit, Math.min(panLimit, dragRef.current.origPanX + dx));
        camRef.current.panY = Math.max(-panLimit, Math.min(panLimit, dragRef.current.origPanY + dy));
      }
      return;
    }

    const pt = getCanvasPoint(e.clientX, e.clientY);
    setHoveredBodyId(findHitBody(pt.x, pt.y));
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    dragRef.current.moved = false;

    if (!wasMoved) {
      const pt = getCanvasPoint(e.clientX, e.clientY);
      const hitId = findHitBody(pt.x, pt.y);
      if (hitId) {
        soundEngine.playClick(740);
        selectAndFollowBody(hitId, true);
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.87;
    setZoomClamped(camRef.current.zoom * factor);
  };

  // Dossier data for selected body
  const bodyAchievements = useMemo(() => {
    const ids = BODY_ACHIEVEMENT_IDS[selectedBody.id] ?? [];
    return ids.map((id) => ACHIEVEMENT_MAP[id]).filter(Boolean);
  }, [selectedBody.id]);

  const earnedBodyAchievements = bodyAchievements.filter((a) =>
    campaign.unlockedAchievements.includes(a.id)
  ).length;

  const possibleMissions = useMemo(
    () => getPossibleMissionsForBody(selectedBody.id),
    [selectedBody.id]
  );

  const activeObjectiveTypes = useMemo(
    () => new Set(campaign.contracts.filter((c) => !c.completed).map((c) => c.objectiveType)),
    [campaign.contracts]
  );

  const completedObjectiveTypes = useMemo(
    () => new Set(campaign.contracts.filter((c) => c.completed).map((c) => c.objectiveType)),
    [campaign.contracts]
  );

  const isMissionCompleted = (m: PossibleMissionDef): boolean => {
    if (m.achievementId && campaign.unlockedAchievements.includes(m.achievementId)) return true;
    if (m.objectiveType && completedObjectiveTypes.has(m.objectiveType)) return true;
    return false;
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto lg:overflow-hidden mac-desktop text-[#1a1713] p-3 flex flex-col gap-2.5">
      {/* Top Toolbar */}
      <div className="snes-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <PixelSprite id="body_earth" size={18} />
          <div>
            <div className="font-pixel text-[10px] text-[#1a1713]">
              SOLAR SYSTEM ATLAS — ALL PLANETS &amp; {totalMoonsCount} ACCURATE MOONS
            </div>
            <div className="font-telemetry text-[10px] text-[#383229]">
              Click any planet or moon for achievements, missions &amp; orbital data · Zoom into any planet’s moon system
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick(640);
              applyViewPreset('inner');
            }}
            className={`snes-btn px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
              viewMode === 'inner' ? 'snes-btn-active' : ''
            }`}
          >
            INNER SYSTEM
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick(640);
              applyViewPreset('full');
            }}
            className={`snes-btn px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
              viewMode === 'full' ? 'snes-btn-active' : ''
            }`}
          >
            FULL SOLAR SYSTEM
          </button>
          {activeHostMoons.length > 0 && (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick(740);
                openPlanetMoonSystem(activeHostPlanetId);
              }}
              className={`snes-btn px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
                viewMode === 'planet' && focusedPlanetId === activeHostPlanetId
                  ? 'snes-btn-active'
                  : ''
              }`}
            >
              {activeHostPlanet.name} MOONS ({activeHostMoons.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick(700);
              setZoomClamped(camRef.current.zoom * 1.28);
            }}
            className="snes-btn px-2 py-1 text-[10px] font-bold cursor-pointer"
            title="Zoom in"
          >
            ZOOM +
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick(620);
              setZoomClamped(camRef.current.zoom / 1.28);
            }}
            className="snes-btn px-2 py-1 text-[10px] font-bold cursor-pointer"
            title="Zoom out"
          >
            ZOOM −
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick(720);
              const next = !followSelected;
              setFollowSelected(next);
              followRef.current = next;
            }}
            className={`snes-btn px-2.5 py-1 text-[10px] font-bold cursor-pointer ${
              followSelected ? 'snes-btn-active' : ''
            }`}
          >
            {followSelected ? `◎ FOLLOWING ${selectedBody.name}` : `◎ FOLLOW ${selectedBody.name}`}
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick(600);
              setPaused((p) => !p);
            }}
            className="snes-btn px-2.5 py-1 text-[10px] font-bold cursor-pointer"
          >
            {paused ? '▶ RESUME' : '⏸ PAUSE'}
          </button>
          <button
            type="button"
            onClick={() => {
              soundEngine.playClick(600);
              setFollowSelected(false);
              followRef.current = false;
              camRef.current.panX = 0;
              camRef.current.panY = 0;
            }}
            className="snes-btn px-2.5 py-1 text-[10px] font-bold cursor-pointer"
          >
            RECENTER
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3">
        {/* LEFT: Interactive Map Canvas + Planet & Moon Strips */}
        <section className="lg:col-span-7 xl:col-span-8 flex flex-col gap-2 min-h-[380px] lg:min-h-0">
          {/* Quick-Select Planets Strip */}
          <div className="snes-panel p-1.5 flex flex-col gap-1.5 shrink-0">
            <div className="flex flex-wrap items-center gap-1">
              {PRIMARY_BODY_IDS.map((id) => {
                const b = BODY_MAP[id];
                const prog = bodyProgressMap[id];
                const mCount = (moonsByPlanet[id] ?? []).length;
                const selected = activeHostPlanetId === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      soundEngine.playClick(720);
                      if (viewMode === 'planet') {
                        onSelectBodyId(id);
                        setFollowSelected(false);
                        followRef.current = false;
                        if (mCount > 0) {
                          setFocusedPlanetId(id);
                          camRef.current.panX = 0;
                          camRef.current.panY = 0;
                        } else {
                          applyViewPreset('full');
                        }
                      } else {
                        selectAndFollowBody(id, true);
                      }
                    }}
                    className={`snes-btn px-2 py-1 font-mono text-[10px] font-bold cursor-pointer flex items-center gap-1.5 transition-all ${
                      selected ? 'snes-btn-active' : ''
                    }`}
                  >
                    <span
                      className="inline-block w-2.5 h-2.5 rounded-full border border-[#1f1c17]"
                      style={{ backgroundColor: b.colorMain }}
                    />
                    <span>{b.name}</span>
                    {mCount > 0 && (
                      <span className="text-[8px] opacity-80">
                        ({mCount}m)
                      </span>
                    )}
                    {prog && prog.total > 0 && (
                      <span
                        className={`text-[9px] px-1 ${
                          selected
                            ? 'bg-[#dcd4c2] text-[#1a1713]'
                            : prog.earned >= prog.total
                              ? 'text-[#1b5628]'
                              : 'text-[#6e4400]'
                        }`}
                      >
                        {prog.earned}/{prog.total}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Active Planet's Accurate Moons Sub-Strip */}
            {activeHostMoons.length > 0 && (
              <div className="flex flex-wrap items-center gap-1 border-t border-[#1f1c17] pt-1.5">
                <span className="font-telemetry text-[9px] text-[#1a1713] font-bold mr-1">
                  {activeHostPlanet.name} MOONS ({activeHostMoons.length}):
                </span>
                {activeHostMoons.map((m) => {
                  const isSel = safeSelectedId === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick(760);
                        selectAndFollowBody(m.id, true);
                      }}
                      className={`snes-btn px-1.5 py-0.5 font-mono text-[9px] font-bold cursor-pointer flex items-center gap-1 ${
                        isSel ? 'snes-btn-active' : ''
                      }`}
                    >
                      <span
                        className="inline-block w-2 h-2 rounded-full border border-[#1f1c17]/40"
                        style={{ backgroundColor: m.colorMain }}
                      />
                      <span>{m.name}</span>
                      {m.retrograde && <span>↺</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Interactive Solar System / Planet Moon System Canvas */}
          <div
            ref={wrapRef}
            className="snes-panel flex-1 min-h-[320px] relative overflow-hidden p-1"
          >
            <canvas
              ref={canvasRef}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={() => {
                dragRef.current.active = false;
                setHoveredBodyId(null);
              }}
              onWheel={handleWheel}
              className={`w-full h-full block pixelated select-none border border-[#1f1c17] ${
                hoveredBodyId ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
              }`}
            />

            {/* Top-right compact overlay */}
            <div className="absolute top-3 right-3 bg-[#dad2bf]/95 border-2 border-[#1f1c17] shadow-[2px_2px_0_0_#000] px-2.5 py-1.5 font-telemetry text-[10px] text-[#1a1713] space-y-1 min-w-[162px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#1a1713] font-bold">
                  {selectedBody.name}
                </span>
                <span className="text-[#4a4338] font-bold text-[9px]">{zoomPct}%</span>
              </div>
              {followSelected && (
                <div className="text-[#1b5628] text-[9px] font-bold">
                  ◎ CAMERA TRACKING ORBIT
                </div>
              )}
              {viewMode === 'planet' ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick(640);
                    applyViewPreset('full');
                  }}
                  className="snes-btn px-2 py-0.5 text-[9px] font-bold cursor-pointer w-full"
                >
                  ← BACK TO SOLAR SYSTEM
                </button>
              ) : activeHostMoons.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playClick(740);
                    openPlanetMoonSystem(activeHostPlanetId);
                  }}
                  className="snes-btn px-2 py-0.5 text-[9px] font-bold cursor-pointer w-full"
                >
                  ZOOM INTO {activeHostPlanet.name} MOONS ▶
                </button>
              ) : (
                <div className="text-[#574f42] text-[9px]">0 Natural Satellites</div>
              )}
            </div>
          </div>
        </section>

        {/* RIGHT: Planet / Moon Dossier */}
        <aside className="lg:col-span-5 xl:col-span-4 snes-panel p-3.5 flex flex-col gap-3 min-h-0 lg:overflow-y-auto">
          {/* Breadcrumb if viewing a Moon */}
          {isSelectedMoon && selectedBody.parentId && BODY_MAP[selectedBody.parentId] && (
            <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#1f1c17] shrink-0">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(660);
                  onSelectBodyId(selectedBody.parentId!);
                }}
                className="font-telemetry text-[10px] font-bold text-[#1a1713] hover:underline cursor-pointer"
              >
                ← BACK TO {BODY_MAP[selectedBody.parentId].name}
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(720);
                  openPlanetMoonSystem(selectedBody.parentId!);
                }}
                className="snes-btn px-2 py-0.5 text-[9px] font-bold cursor-pointer"
              >
                VIEW SYSTEM ORBITS
              </button>
            </div>
          )}

          {/* Body Identity Header */}
          <div className="flex items-start gap-3 border-b border-[#1f1c17] pb-3 shrink-0">
            <PlanetPortrait body={selectedBody} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h2 className="font-pixel text-sm text-[#1a1713]">{selectedBody.name}</h2>
                <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-[#cbd5c2] border border-[#1f1c17] text-[#1b5628]">
                  {selectedBody.id === 'earth' ? 'HOMEWORLD' : 'LAUNCH ANYTIME'}
                </span>
                {selectedBody.retrograde && (
                  <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-[#d6cebc] border border-[#1f1c17] text-[#1a1713]">
                    RETROGRADE ↺
                  </span>
                )}
                {selectedBody.landable && selectedBody.id !== 'earth' && (
                  <span className="px-1.5 py-0.5 text-[9px] font-mono font-bold bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713]">
                    LANDABLE
                  </span>
                )}
              </div>
              <div className="font-telemetry text-[10px] text-[#4a4338] font-bold mt-0.5">
                {selectedBody.type}
                {selectedBody.id === 'moon' && campaign.moonMapped ? ' · LANDING ZONES MAPPED' : ''}
              </div>
              <p className="text-[11px] text-[#26221c] mt-1 leading-snug">
                {selectedBody.description}
              </p>
            </div>
          </div>

          {/* Physical & Orbital Telemetry Grid */}
          <div className="grid grid-cols-2 gap-1.5 font-telemetry text-[10px] shrink-0">
            <div className="snes-inset p-2">
              <div className="text-[#4a4338] font-bold">SURFACE GRAVITY</div>
              <div className="text-[#1a1713] font-bold text-xs mt-0.5">
                {selectedBody.surfaceGravity < 0.01
                  ? `${selectedBody.surfaceGravity.toFixed(4)} m/s²`
                  : `${selectedBody.surfaceGravity.toFixed(2)} m/s²`}
              </div>
            </div>
            <div className="snes-inset p-2">
              <div className="text-[#4a4338] font-bold">MEAN RADIUS</div>
              <div className="text-[#1a1713] font-bold text-xs mt-0.5">
                {Math.round(selectedBody.radiusM / 1000).toLocaleString()} km
              </div>
            </div>
            <div className="snes-inset p-2">
              <div className="text-[#4a4338] font-bold">ORBIT DISTANCE</div>
              <div className="text-[#1a1713] font-bold mt-0.5">{formatDistance(selectedBody)}</div>
            </div>
            <div className="snes-inset p-2">
              <div className="text-[#4a4338] font-bold">ORBITAL PERIOD</div>
              <div className="text-[#1a1713] font-bold mt-0.5">
                {formatPeriod(selectedBody)}
                {selectedBody.eccentricity >= 0.1 ? ` · e=${selectedBody.eccentricity.toFixed(2)}` : ''}
              </div>
            </div>
            <div className="snes-inset p-2 col-span-2 flex items-center justify-between">
              <span className="text-[#4a4338] font-bold">ATMOSPHERE</span>
              <span className="text-[#1a1713] font-bold">{selectedBody.atmosphereText}</span>
            </div>
          </div>

          {/* MOONS OF THIS PLANET (when viewing a planet) */}
          {!isSelectedMoon && selectedBody.id !== 'sun' && (
            <div className="space-y-1.5 shrink-0">
              <div className="flex items-center justify-between border-b border-[#1f1c17] pb-1">
                <span className="font-pixel text-[10px] text-[#1a1713]">
                  MOONS OF {selectedBody.name} ({activeHostMoons.length})
                </span>
                {activeHostMoons.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playClick(740);
                      openPlanetMoonSystem(selectedBody.id);
                    }}
                    className="font-telemetry text-[10px] font-bold text-[#1a1713] underline cursor-pointer"
                  >
                    ZOOM TO ORBITS ▶
                  </button>
                )}
              </div>

              {activeHostMoons.length === 0 ? (
                <div className="snes-inset p-2 text-[10px] font-telemetry text-[#4a4338]">
                  {selectedBody.name} has no natural moons.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {activeHostMoons.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        soundEngine.playClick(720);
                        selectAndFollowBody(m.id, true);
                      }}
                      className="snes-inset p-2 text-left hover:bg-[#e8e8e8] cursor-pointer flex items-center gap-2 transition-colors"
                    >
                      <span
                        className="w-3 h-3 rounded-full border border-[#1f1c17] shrink-0"
                        style={{ backgroundColor: m.colorMain }}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-mono text-[10px] font-bold text-[#1a1713] truncate">
                          {m.name} {m.retrograde ? '↺' : ''}
                        </div>
                        <div className="font-telemetry text-[8px] text-[#4a4338] truncate">
                          {Math.round(m.semiMajorAxisM / 1000).toLocaleString()} km · {formatPeriod(m)}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ACHIEVEMENTS FOR THIS WORLD */}
          <div className="space-y-2 shrink-0">
            <div className="flex items-center justify-between border-b border-[#1f1c17] pb-1">
              <div className="flex items-center gap-1.5 font-pixel text-[10px] text-[#1a1713]">
                <PixelSprite id="icon_trophy" size={14} />
                <span>{selectedBody.name} ACHIEVEMENTS</span>
              </div>
              <span className="font-telemetry text-[10px] font-bold text-[#1b5628]">
                {bodyAchievements.length > 0
                  ? `${earnedBodyAchievements} / ${bodyAchievements.length} EARNED`
                  : 'FRONTIER CHART'}
              </span>
            </div>

            {bodyAchievements.length === 0 ? (
              <div className="snes-inset p-2.5 text-[11px] text-[#383229] leading-snug">
                No formal Keibein Parliament medals are assigned to {selectedBody.name} in the
                1950–1970 era yet. Charted by Port Keibein Observatory for deep-space navigation.
              </div>
            ) : (
              <div className="space-y-1.5">
                {bodyAchievements.map((ach) => {
                  const unlocked = campaign.unlockedAchievements.includes(ach.id);
                  return (
                    <div
                      key={ach.id}
                      className={`snes-inset p-2 flex items-start gap-2.5 ${
                        unlocked ? 'bg-[#cbd5c2]' : 'bg-[#dcd4c2]'
                      }`}
                    >
                      <div className="shrink-0 mt-0.5 bg-[#1c1c1c] p-0.5 border border-[#1f1c17]">
                        <PixelSprite
                          id={unlocked ? getMedalIcon(ach.id) : 'medal_locked'}
                          size={22}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-retro text-xs font-bold leading-tight text-[#1a1713]">
                            {ach.title}
                          </span>
                          <span
                            className={`font-telemetry text-[9px] font-bold px-1.5 py-0.5 border border-[#1f1c17] shrink-0 ${
                              unlocked
                                ? 'bg-[#231f1a] text-[#ebe4d3]'
                                : 'bg-[#c3b9a4] text-[#4a4338]'
                            }`}
                          >
                            {unlocked ? 'ACHIEVED' : 'LOCKED'}
                          </span>
                        </div>
                        <p className="text-[10px] text-[#383229] mt-0.5 leading-snug">
                          {ach.description}
                        </p>
                        <div className="font-telemetry text-[9px] mt-1 flex items-center gap-3 font-bold">
                          <span className="text-[#1a1713] flex items-center gap-0.5">
                            <PixelSprite id="res_science" size={10} />+{ach.scienceReward} SCI
                          </span>
                          <span className="text-[#4a4338] flex items-center gap-0.5">
                            <PixelSprite id="res_prestige" size={10} />+{ach.prestigeReward} PRST
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* POSSIBLE MISSIONS FOR THIS WORLD */}
          <div className="space-y-2 shrink-0">
            <div className="flex items-center justify-between border-b border-[#1f1c17] pb-1">
              <div className="flex items-center gap-1.5 font-pixel text-[10px] text-[#1a1713]">
                <PixelSprite id="icon_clipboard" size={14} />
                <span>POSSIBLE MISSIONS</span>
              </div>
              <span className="font-telemetry text-[10px] text-[#4a4338] font-bold">
                {possibleMissions.length} PROFILE{possibleMissions.length === 1 ? '' : 'S'}
              </span>
            </div>

            <div className="space-y-1.5">
              {possibleMissions.map((m) => {
                const done = isMissionCompleted(m);
                const activeInHq = Boolean(m.objectiveType && activeObjectiveTypes.has(m.objectiveType));
                return (
                  <div
                    key={m.id}
                    className={`snes-inset p-2.5 space-y-1 ${
                      done
                        ? 'bg-[#cbd5c2]'
                        : activeInHq
                          ? 'bg-[#d6cebc]'
                          : 'bg-[#dcd4c2]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-retro text-xs font-bold text-[#1a1713] leading-snug">
                        {m.title}
                      </div>
                      <span
                        className={`font-telemetry text-[9px] font-bold px-1.5 py-0.5 border border-[#1f1c17] shrink-0 ${
                          done
                            ? 'bg-[#231f1a] text-[#ebe4d3]'
                            : activeInHq
                              ? 'bg-[#cbd5c2] text-[#1b5628]'
                              : m.playableNow
                                ? 'bg-[#dcd4c2] text-[#1a1713]'
                                : 'bg-[#c3b9a4] text-[#4a4338]'
                        }`}
                      >
                        {done
                          ? 'COMPLETED ✓'
                          : activeInHq
                            ? 'ACTIVE OBJECTIVE'
                            : m.playableNow
                              ? 'OPEN'
                              : 'PLANNED SURVEY'}
                      </span>
                    </div>

                    <p className="text-[10px] text-[#383229] leading-snug">{m.description}</p>

                    <div className="font-telemetry text-[9px] text-[#4a4338] pt-0.5">
                      <strong className="text-[#1a1713]">Hardware:</strong> {m.requirements}
                    </div>

                    <div className="font-telemetry text-[9px] border-t border-[#1f1c17]/25 pt-1 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[#1a1713] font-bold">{m.deltaVNote}</span>
                      <div className="flex items-center gap-2.5 font-bold">
                        {m.rewardMoneyK && (
                          <span className="text-[#1b5628] flex items-center gap-0.5">
                            <PixelSprite id="res_crown" size={10} />+{m.rewardMoneyK}K
                          </span>
                        )}
                        {m.rewardScience && (
                          <span className="text-[#1a1713] flex items-center gap-0.5">
                            <PixelSprite id="res_science" size={10} />+{m.rewardScience} SCI
                          </span>
                        )}
                        {m.prestigeReward && (
                          <span className="text-[#4a4338]">+{m.prestigeReward} PRST</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action Footer */}
          <div className="pt-2 border-t border-[#1f1c17] flex items-center gap-2 shrink-0 mt-auto">
            <button
              type="button"
              onClick={() => {
                soundEngine.playSnap();
                onNavigate('HANGAR');
              }}
              className="snes-btn snes-btn-green flex-1 py-2.5 px-3 font-pixel text-[10px] cursor-pointer flex items-center justify-center gap-1.5"
            >
              <PixelSprite id="nav_hangar" size={14} />
              BUILD ROCKET IN HANGAR
            </button>
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick(640);
                onNavigate('ACHIEVEMENTS');
              }}
              className="snes-btn py-2.5 px-3 font-retro text-xs cursor-pointer flex items-center gap-1"
            >
              <PixelSprite id="nav_milestones" size={14} />
              ALL FIRSTS
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
};
