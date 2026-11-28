// ============================================================================
// KEIBEIN SPACE PROGRAM — REAL-EARTH ORBITAL PHYSICS, LIFE SUPPORT & RELIABILITY
// Refactored from Kerbin constants to Real Earth (EARTH_R = 6,371 km,
// EARTH_ATM_HEIGHT = 100 km, EARTH_SCALE_HEIGHT = 8.5 km).
// Preserves computeOrbit, sampleOrbitTrajectory, analyzeVehicle, stepFlight.
// ============================================================================

import { soundEngine } from './audio';
import { getEffectivePartStats, HERITAGE_MAP, PART_MAP } from './catalog';
import { ensureCrewRoster } from './crew';
import {
  BODY_MAP,
  EARTH_ATM_HEIGHT,
  EARTH_MU,
  EARTH_R,
  EARTH_SCALE_HEIGHT,
  G0,
  getBodyWorldPosEarthRel,
  SEA_LEVEL_RHO,
} from './solarSystem';
import {
  AtmosphereZone,
  CampaignState,
  CloudObj,
  FlightLogEntry,
  FlightState,
  NavGuideState,
  OrbitData,
  PartVariant,
  PlannedNavTrajectory,
  RuntimePart,
  StackPartInstance,
  StageSummary,
  VehicleAnalysis,
} from './types';

// Export Real Earth constants (plus compatibility aliases if any legacy module references them)
export { EARTH_R, EARTH_MU, EARTH_ATM_HEIGHT, EARTH_SCALE_HEIGHT, SEA_LEVEL_RHO, G0 };
export const ATM_HEIGHT = EARTH_ATM_HEIGHT;

export function getAtmosphereZone(altitude: number): AtmosphereZone {
  if (altitude < 120) return 'SURFACE';
  if (altitude < 12_000) return 'TROPOSPHERE';
  if (altitude < 50_000) return 'STRATOSPHERE';
  if (altitude < 80_000) return 'MESOSPHERE';
  if (altitude < EARTH_ATM_HEIGHT) return 'THERMOSPHERE';
  if (altitude < 2_000_000) return 'LOW EARTH ORBIT';
  if (altitude < 36_000_000) return 'HIGH EARTH ORBIT';
  return 'DEEP SPACE';
}

/**
 * Monotonic real-Earth exponential density profile (scale height 8.5 km, fading cleanly to 0 at 100 km).
 * Zero oscillation or sine-wave artifacts.
 */
export function getAtmosphereProps(altitude: number): {
  rho: number;
  pressure: number;
  speedOfSound: number;
  ambientTemp: number;
} {
  if (altitude >= EARTH_ATM_HEIGHT) {
    return { rho: 0, pressure: 0, speedOfSound: 295, ambientTemp: 4 };
  }
  const h = Math.max(0, altitude);
  const taper = h > 90_000 ? Math.max(0, 1 - (h - 90_000) / 10_000) : 1;
  const pressure = Math.exp(-h / EARTH_SCALE_HEIGHT) * taper;
  const rho = SEA_LEVEL_RHO * pressure;

  let ambientTemp = 288;
  if (h < 12_000) {
    ambientTemp = 288 - (h / 12_000) * 71;
  } else if (h < 50_000) {
    ambientTemp = 217 + ((h - 12_000) / 38_000) * 53;
  } else if (h < 85_000) {
    ambientTemp = 270 - ((h - 50_000) / 35_000) * 84;
  } else {
    ambientTemp = 186 + ((h - 85_000) / 15_000) * 30;
  }

  const speedOfSound = 20.05 * Math.sqrt(Math.max(120, ambientTemp));
  return { rho, pressure, speedOfSound, ambientTemp };
}

export function getSegmentIds<T extends { partId: string }>(parts: T[]): number[] {
  let seg = 0;
  return parts.map((p) => {
    const current = seg;
    if (PART_MAP[p.partId]?.subtype === 'decoupler') seg += 1;
    return current;
  });
}

export function stackHeight(parts: Array<{ partId: string }>): number {
  return parts.reduce((sum, p) => sum + (PART_MAP[p.partId]?.height ?? 20), 0);
}

export function analyzeVehicle(
  stack: StackPartInstance[],
  campaign?: CampaignState,
  heritageId?: string
): VehicleAnalysis {
  const warnings: string[] = [];
  const doctrine = campaign?.doctrine ?? 'none';
  const infraCostDiscount = (campaign?.infrastructure.tooling ?? 0) * 0.08;
  const testStandBonus = (campaign?.infrastructure.test_stand ?? 0) * 2;
  const hiveCores = campaign?.hiveCoresBuilt ?? 0;

  let hasCommand = false;
  let isCrewed = false;
  let hasAnimal = false;
  let isProbe = false;
  let hasParachute = false;
  let hasHeatShield = false;
  let hasEscapeTower = false;
  let canRunwayLand = false;
  let hasLander = false;
  let guidanceTier: 0 | 1 | 2 | 3 = 0;
  let crewCapacity = 0;
  let oxygenUnits = 0;
  let waterUnits = 0;
  let foodUnits = 0;
  let batteryWh = 0;

  let totalDryKg = 0;
  let totalFuelKg = 0;
  let totalCostK = 0;
  let totalBuildDays = 0;
  let relProduct = 1;
  const partIdsUsed: string[] = [];

  const totalH = Math.max(1, stackHeight(stack));
  let curY = 0;
  let massMoment = 0;
  let liftMoment = 0;
  let liftWeight = 0;
  let finCount = 0;

  for (const p of stack) {
    const def = PART_MAP[p.partId];
    if (!def) continue;
    partIdsUsed.push(p.partId);
    const stats = getEffectivePartStats(
      p.partId,
      p.variant,
      campaign?.partProgress[p.partId],
      doctrine,
      infraCostDiscount,
      hiveCores
    );
    const partRel = Math.min(99, stats.reliability + testStandBonus);
    const fill = def.category === 'tank' ? Math.max(0.25, Math.min(1, p.fuelFill ?? 1)) : 1;
    const loadedFuelKg = stats.propellantKg * fill;
    const loadedWetKg = stats.dryMassKg + loadedFuelKg;

    if (def.category === 'capsule' || def.category === 'probe' || def.subtype === 'guidance') {
      hasCommand = true;
    }
    if ((def.crewCapacity ?? 0) > 0) {
      isCrewed = true;
      crewCapacity += def.crewCapacity ?? 0;
    }
    if (def.isAnimalPod) hasAnimal = true;
    if (def.isProbe) isProbe = true;
    if (def.subtype === 'parachute') hasParachute = true;
    if (def.subtype === 'heatshield' || (def.heatToleranceK ?? 0) >= 2200) hasHeatShield = true;
    if (def.hasEscapeTower) hasEscapeTower = true;
    if (def.canRunwayLand) canRunwayLand = true;
    if (def.isLander) hasLander = true;
    if ((def.guidanceTier ?? 0) > guidanceTier) guidanceTier = (def.guidanceTier ?? 0) as 0 | 1 | 2 | 3;

    oxygenUnits += def.oxygenUnits ?? 0;
    waterUnits += def.waterUnits ?? 0;
    foodUnits += def.foodUnits ?? 0;
    batteryWh += def.powerCapacityWh ?? 0;

    const shroudMassKg = def.category === 'engine' && p.engineShroud ? 40 : 0;
    const shroudCostK = def.category === 'engine' && p.engineShroud ? 12 : 0;

    totalDryKg += stats.dryMassKg + shroudMassKg;
    totalFuelKg += loadedFuelKg;
    totalCostK += stats.costK + shroudCostK;
    totalBuildDays += stats.buildDays * 0.45;
    if (def.category === 'engine' || def.category === 'capsule' || def.subtype === 'guidance') {
      relProduct *= partRel / 100;
    }

    const centerY = curY + def.height * 0.5;
    massMoment += centerY * (loadedWetKg + shroudMassKg);
    const dragW = (def.dragFactor ?? 0.35) * (shroudMassKg > 0 ? 0.72 : 1);
    liftMoment += centerY * dragW;
    liftWeight += dragW;

    // Stowed internal bay parts inside capsules / probes (computers, batteries, beacons, life support)
    for (const intPart of p.internals ?? []) {
      const iDef = PART_MAP[intPart.partId];
      if (!iDef) continue;
      partIdsUsed.push(intPart.partId);
      const iStats = getEffectivePartStats(
        intPart.partId,
        intPart.variant,
        campaign?.partProgress[intPart.partId],
        doctrine,
        infraCostDiscount,
        hiveCores
      );
      const iRel = Math.min(99, iStats.reliability + testStandBonus);
      if (iDef.isAnimalPod) hasAnimal = true;
      if (iDef.subtype === 'parachute') hasParachute = true;
      if (iDef.subtype === 'guidance') {
        hasCommand = true;
        relProduct *= iRel / 100;
      }
      if ((iDef.guidanceTier ?? 0) > guidanceTier) {
        guidanceTier = (iDef.guidanceTier ?? 0) as 0 | 1 | 2 | 3;
      }
      oxygenUnits += iDef.oxygenUnits ?? 0;
      waterUnits += iDef.waterUnits ?? 0;
      foodUnits += iDef.foodUnits ?? 0;
      batteryWh += iDef.powerCapacityWh ?? 0;

      totalDryKg += iStats.dryMassKg;
      totalCostK += iStats.costK;
      totalBuildDays += iStats.buildDays * 0.2;
      massMoment += centerY * iStats.dryMassKg;
    }

    for (const r of p.radials) {
      const rDef = PART_MAP[r.partId];
      if (!rDef) continue;
      partIdsUsed.push(r.partId);
      const rStats = getEffectivePartStats(
        r.partId,
        r.variant,
        campaign?.partProgress[r.partId],
        doctrine,
        infraCostDiscount,
        hiveCores
      );
      if (rDef.subtype === 'fin') finCount += 1;
      if (rDef.subtype === 'parachute') hasParachute = true;
      totalDryKg += rStats.dryMassKg;
      totalFuelKg += rStats.propellantKg;
      totalCostK += rStats.costK;
      totalBuildDays += rStats.buildDays * 0.25;
      oxygenUnits += rDef.oxygenUnits ?? 0;
      waterUnits += rDef.waterUnits ?? 0;
      foodUnits += rDef.foodUnits ?? 0;
      batteryWh += rDef.powerCapacityWh ?? 0;

      const ry = curY + r.offsetY * def.height;
      massMoment += ry * rStats.wetMassKg;
      const aeroW = rDef.subtype === 'fin' ? 2.4 : 0.4;
      liftMoment += ry * aeroW;
      liftWeight += aeroW;
    }

    curY += def.height;
  }

  const totalMassKg = totalDryKg + totalFuelKg;
  const comRatio = totalMassKg > 0 ? massMoment / (totalMassKg * totalH) : 0.5;
  const colRatio = liftWeight > 0 ? liftMoment / (liftWeight * totalH) : 0.5;

  // Stage-by-stage real Tsiolkovsky Delta-V simulation (from bottom stage upward)
  const stages: StageSummary[] = [];
  let remaining = stack.map((p) => {
    const def = PART_MAP[p.partId];
    const st = getEffectivePartStats(
      p.partId,
      p.variant,
      campaign?.partProgress[p.partId],
      doctrine,
      infraCostDiscount,
      hiveCores
    );
    const fill = def?.category === 'tank' ? Math.max(0.25, Math.min(1, p.fuelFill ?? 1)) : 1;
    const internalDryKg = (p.internals ?? []).reduce((sum, ip) => {
      const ist = getEffectivePartStats(
        ip.partId,
        ip.variant,
        campaign?.partProgress[ip.partId],
        doctrine,
        infraCostDiscount,
        hiveCores
      );
      return sum + ist.dryMassKg;
    }, 0);
    const shroudDryKg = p.engineShroud ? 40 : 0;
    return {
      partId: p.partId,
      variant: p.variant,
      dryKg: st.dryMassKg + internalDryKg + shroudDryKg,
      fuelKg: st.propellantKg * fill,
      thrustSlKn: st.thrustSlKn,
      thrustVacKn: st.thrustVacKn,
      ispSl: st.ispSl,
      ispVac: st.ispVac,
      radials: p.radials.map((r) => {
        const rst = getEffectivePartStats(
          r.partId,
          r.variant,
          campaign?.partProgress[r.partId],
          doctrine,
          infraCostDiscount,
          hiveCores
        );
        return {
          partId: r.partId,
          dryKg: rst.dryMassKg,
          fuelKg: rst.propellantKg,
          thrustSlKn: rst.thrustSlKn,
          thrustVacKn: rst.thrustVacKn,
          ispSl: rst.ispSl,
          ispVac: rst.ispVac,
        };
      }),
    };
  });

  let totalDeltaV = 0;
  let liftoffThrustKn = 0;

  for (let sIdx = 0; sIdx < 12 && remaining.length > 0; sIdx++) {
    const segs = getSegmentIds(remaining);
    const maxSeg = Math.max(0, ...segs);
    const activeParts = remaining.filter((_, i) => segs[i] === maxSeg);

    let stageThrustKn = 0;
    let mdotTotalKgS = 0;
    let stageSelfFuelKg = 0;
    let hasMainEngine = false;
    const partNames: string[] = [];

    for (const p of activeParts) {
      const def = PART_MAP[p.partId];
      if (!def) continue;
      if (p.thrustVacKn > 0 && def.propellant !== 'monoprop') {
        const thrustKn = sIdx === 0 && p.thrustSlKn > 0 ? p.thrustSlKn : p.thrustVacKn;
        const isp = Math.max(120, sIdx === 0 && p.ispSl > 0 ? p.ispSl : p.ispVac);
        stageThrustKn += thrustKn;
        mdotTotalKgS += (thrustKn * 1000) / (isp * G0);
        partNames.push(def.shortName);
        if (p.fuelKg > 0) stageSelfFuelKg += p.fuelKg;
        else hasMainEngine = true;
      }
      for (const r of p.radials) {
        const rDef = PART_MAP[r.partId];
        if (!rDef || rDef.propellant === 'monoprop') continue;
        if (r.thrustVacKn > 0) {
          const thrustKn = sIdx === 0 && r.thrustSlKn > 0 ? r.thrustSlKn : r.thrustVacKn;
          const isp = Math.max(120, sIdx === 0 && r.ispSl > 0 ? r.ispSl : r.ispVac);
          stageThrustKn += thrustKn;
          mdotTotalKgS += (thrustKn * 1000) / (isp * G0);
          if (r.fuelKg > 0) stageSelfFuelKg += r.fuelKg;
          else hasMainEngine = true;
          partNames.push(rDef.shortName);
        }
      }
    }

    if (sIdx === 0) liftoffThrustKn = stageThrustKn;

    const stageTankFuelKg = hasMainEngine
      ? activeParts.reduce((sum, p) => {
          const def = PART_MAP[p.partId];
          return sum + (def && p.thrustVacKn === 0 ? p.fuelKg : 0);
        }, 0)
      : 0;

    const burnFuelKg = stageSelfFuelKg + stageTankFuelKg;
    const wetMassKg = remaining.reduce(
      (sum, p) =>
        sum +
        p.dryKg +
        p.fuelKg +
        p.radials.reduce((rs, r) => rs + r.dryKg + r.fuelKg, 0),
      0
    );

    let dv = 0;
    let burnTime = 0;
    if (stageThrustKn > 0 && mdotTotalKgS > 0 && burnFuelKg > 0) {
      const effIsp = (stageThrustKn * 1000) / (mdotTotalKgS * G0);
      const dryAfter = Math.max(50, wetMassKg - burnFuelKg);
      dv = effIsp * G0 * Math.log(wetMassKg / dryAfter);
      burnTime = burnFuelKg / mdotTotalKgS;
      totalDeltaV += dv;
    }

    if (stageThrustKn > 0) {
      stages.push({
        stageIndex: sIdx + 1,
        deltaV: Math.round(dv),
        twr: wetMassKg > 0 ? (stageThrustKn * 1000) / (wetMassKg * G0) : 0,
        burnTime,
        wetMassKg,
        thrustKn: stageThrustKn,
        partNames: Array.from(new Set(partNames)),
      });
    }

    const lastDec = remaining.map((p) => PART_MAP[p.partId]?.subtype).lastIndexOf('decoupler');
    if (lastDec < 0) break;
    remaining = remaining.slice(0, lastDec);
  }

  // Air-launch bonus for Skyhook
  if (heritageId && HERITAGE_MAP[heritageId]?.airLaunchHeadStartMs) {
    totalDeltaV += HERITAGE_MAP[heritageId].airLaunchHeadStartMs!;
  }

  const liftoffTwr = totalMassKg > 0 ? (liftoffThrustKn * 1000) / (totalMassKg * G0) : 0;
  const hasEngine = liftoffThrustKn > 0;
  const overallReliability = Math.max(25, Math.min(99, Math.round(relProduct * 100)));

  if (!hasCommand) warnings.push('Add a Nosecone, Capsule, or Probe to the top of the rocket.');
  if (!hasEngine) warnings.push('Attach an Engine at the bottom of the stack.');
  else if (liftoffTwr < 1.0) warnings.push(`Liftoff TWR is ${liftoffTwr.toFixed(2)} — TOO HEAVY TO LIFT OFF! Trim tank fuel % or drop a tank.`);
  else if (liftoffTwr < 1.12) warnings.push(`Liftoff TWR is ${liftoffTwr.toFixed(2)} — sluggish off the pad (aim for 1.15–1.60).`);
  if (stack.length >= 2 && finCount === 0 && totalMassKg < 60_000) {
    warnings.push('No Aero Fins — early rockets veer & tumble in dense air without tail fins!');
  }
  if (stack.length >= 2 && comRatio > colRatio + 0.06) {
    warnings.push('Unstable balance (CoM behind CoL) — mount fins lower or trim bottom weight.');
  }
  if (hasCommand && guidanceTier === 0) {
    warnings.push('No Flight Computer inside nosecone/capsule — manual/ballistic flight only (no SAS).');
  }
  if (hasCommand && !isCrewed && batteryWh < 60) {
    warnings.push('Low battery capacity — drag a Battery into your Nosecone/Capsule bay!');
  }
  if ((isCrewed || hasAnimal || hasCommand) && !hasParachute && !canRunwayLand) {
    warnings.push('No Parachute stowed — a parachute is required for a safe Earth landing!');
  }
  const stackPayloadEnd = findPayloadEndIndex(stack);
  const stackHasLowerBooster = stack
    .slice(stackPayloadEnd + 1)
    .some((p) => PART_MAP[p.partId]?.category === 'tank' || PART_MAP[p.partId]?.category === 'engine');
  const stackHasDecoupler = stack.some((p) => PART_MAP[p.partId]?.subtype === 'decoupler');
  if (hasCommand && stackHasLowerBooster && !stackHasDecoupler) {
    warnings.push('No Decoupler ring installed — lower booster cannot separate and risks exploding on reentry!');
  }
  if (hasCommand && !hasHeatShield && !canRunwayLand) {
    warnings.push('No Heat Shield attached — early pods face high risk of burning up on reentry!');
  }
  if (isCrewed && doctrine === 'precision') {
    const hasNonPremiumCrew = stack.some(
      (p) => (PART_MAP[p.partId]?.crewCapacity ?? 0) > 0 && p.variant !== 'premium'
    );
    if (hasNonPremiumCrew) {
      warnings.push('Precision Doctrine requires PREMIUM (Man-Rated) crew capsules.');
    }
  }
  if (campaign) {
    const padCap = [35_000, 180_000, 400_000, 900_000, 3_500_000][
      Math.min(4, campaign.infrastructure.launch_pad ?? 0)
    ];
    if (totalMassKg > padCap) {
      warnings.push(`Exceeds Launch Pad limit (${Math.round(padCap / 1000)}t). Upgrade Pad in Research!`);
    }
  }

  return {
    totalMassKg,
    dryMassKg: totalDryKg,
    fuelMassKg: totalFuelKg,
    totalCostK: Math.max(20, Math.round(totalCostK)),
    buildDays: Math.max(3, Math.round(totalBuildDays * (1 - (campaign?.infrastructure.vab_bay ?? 0) * 0.15))),
    liftoffThrustKn,
    liftoffTwr,
    totalDeltaV: Math.round(totalDeltaV),
    overallReliability,
    hasCommand,
    isCrewed,
    hasAnimal,
    isProbe,
    hasEngine,
    hasParachute,
    hasHeatShield,
    hasEscapeTower,
    canRunwayLand,
    hasLander,
    guidanceTier,
    crewCapacity,
    oxygenUnits: Math.max(isCrewed ? 120 : 0, oxygenUnits),
    waterUnits: Math.max(isCrewed ? 120 : 0, waterUnits),
    foodUnits: Math.max(isCrewed ? 120 : 0, foodUnits),
    batteryWh: Math.max(isCrewed ? 120 : 25, batteryWh),
    comRatio,
    colRatio,
    stages,
    warnings,
    partIdsUsed: Array.from(new Set(partIdsUsed)),
  };
}

export function generateClouds(): CloudObj[] {
  const clouds: CloudObj[] = [];
  // Deterministic seeded clouds (no per-frame random shimmer!)
  let seed = 19507;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const addLayer = (layer: 0 | 1 | 2, count: number, altMin: number, altMax: number, wMin: number, wMax: number, hMin: number, hMax: number) => {
    for (let i = 0; i < count; i++) {
      clouds.push({
        angle: (rand() - 0.5) * 0.08,
        altitude: Math.round(altMin + rand() * (altMax - altMin)),
        layer,
        width: Math.round(wMin + rand() * (wMax - wMin)),
        height: Math.round(hMin + rand() * (hMax - hMin)),
        seed: Math.floor(rand() * 9999),
      });
    }
  };
  addLayer(0, 42, 450, 6_200, 52, 108, 18, 32);
  addLayer(1, 34, 6_400, 15_500, 64, 126, 14, 24);
  addLayer(2, 28, 15_500, 28_500, 76, 148, 7, 13);
  return clouds;
}

export function computeOrbit(x: number, y: number, vx: number, vy: number): OrbitData {
  const r = Math.max(1, Math.hypot(x, y));
  const v2 = vx * vx + vy * vy;
  const energy = v2 / 2 - EARTH_MU / r;
  const h = x * vy - y * vx;
  const progradeSign = h <= 0 ? 1 : -1;

  const ex = (vy * h) / EARTH_MU - x / r;
  const ey = (-vx * h) / EARTH_MU - y / r;
  const rawEcc = Math.hypot(ex, ey);
  const posAngle = Math.atan2(y, x);
  const argPeriapsis = rawEcc < 1e-5 ? posAngle : Math.atan2(ey, ex);

  const upX = x / r;
  const upY = y / r;
  const vRad = vx * upX + vy * upY;
  const vTan = Math.abs(vx * upY - vy * upX);
  const flightPathAngleDeg = (Math.atan2(vRad, Math.max(0.01, vTan)) * 180) / Math.PI;

  if (energy >= -1000) {
    const eccHyp = Math.max(1.0001, rawEcc);
    const rPe = h * h > 1 ? (h * h) / (EARTH_MU * (1 + eccHyp)) : 0;
    return {
      ap: Infinity,
      pe: Math.max(-EARTH_R, rPe - EARTH_R),
      semiMajor: Infinity,
      eccentricity: eccHyp,
      period: Infinity,
      timeToAp: Infinity,
      timeToPe: Infinity,
      escaping: true,
      argPeriapsis,
      trueAnomaly: 0,
      progradeSign,
      specificEnergy: energy,
      flightPathAngleDeg,
    };
  }

  const a = -EARTH_MU / (2 * energy);
  const ecc = Math.min(1, rawEcc);
  const ap = Math.max(0, a * (1 + ecc) - EARTH_R);
  const pe = a * (1 - ecc) - EARTH_R;
  const period = 2 * Math.PI * Math.sqrt((a * a * a) / EARTH_MU);

  const rvDot = x * vx + y * vy;
  let E: number;
  if (ecc < 1e-5) {
    let dAng = posAngle - argPeriapsis;
    if (h < 0) dAng = -dAng;
    E = ((dAng % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  } else {
    const eCosE = 1 - r / a;
    const eSinE = rvDot / Math.sqrt(EARTH_MU * a);
    E = Math.atan2(eSinE, eCosE);
    if (E < 0) E += Math.PI * 2;
  }

  const M = E - ecc * Math.sin(E);
  const n = (2 * Math.PI) / period;
  const nu =
    ecc >= 0.99999
      ? Math.PI
      : ((Math.atan2(Math.sqrt(Math.max(0, 1 - ecc * ecc)) * Math.sin(E), Math.cos(E) - ecc) %
          (Math.PI * 2)) +
          Math.PI * 2) %
        (Math.PI * 2);

  const dMAp = ((Math.PI - M) + Math.PI * 2) % (Math.PI * 2);
  const dMPe = (Math.PI * 2 - M) % (Math.PI * 2);

  return {
    ap,
    pe,
    semiMajor: a,
    eccentricity: ecc,
    period,
    timeToAp: isFinite(dMAp / n) ? dMAp / n : 0,
    timeToPe: isFinite(dMPe / n) ? dMPe / n : 0,
    escaping: false,
    argPeriapsis,
    trueAnomaly: nu,
    progradeSign,
    specificEnergy: energy,
    flightPathAngleDeg,
  };
}

export interface SampledTrajectory {
  points: Array<{ x: number; y: number }>;
  closed: boolean;
  impactPoint: { x: number; y: number } | null;
  arrows: Array<{ x: number; y: number; dx: number; dy: number }>;
}

/**
 * Singularity-free Keplerian trajectory sampler around Earth (both bound & hyperbolic escape).
 */
export function sampleOrbitTrajectory(
  x: number,
  y: number,
  vx: number,
  vy: number,
  orb: OrbitData,
  maxDrawRadius: number,
  steps = 128
): SampledTrajectory {
  const h = x * vy - y * vx;
  const dir = h >= 0 ? 1 : -1;
  const cosW = Math.cos(orb.argPeriapsis);
  const sinW = Math.sin(orb.argPeriapsis);

  if (orb.escaping) {
    const p = (h * h) / EARTH_MU;
    const e = Math.max(1.0001, orb.eccentricity);
    const points: Array<{ x: number; y: number }> = [];
    const arrows: Array<{ x: number; y: number; dx: number; dy: number }> = [];

    if (p < 10_000) {
      const rNow = Math.hypot(x, y) || EARTH_R;
      const ux = x / rNow;
      const uy = y / rNow;
      const endR = Math.max(rNow + 500_000, maxDrawRadius);
      points.push({ x, y }, { x: ux * endR, y: uy * endR });
      return { points, closed: false, impactPoint: null, arrows };
    }

    const rNow = Math.hypot(x, y) || EARTH_R;
    const rvDot = x * vx + y * vy;
    const cosNuNow = Math.max(-1, Math.min(1, (p / rNow - 1) / e));
    const nuNow = (rvDot >= 0 ? 1 : -1) * Math.acos(cosNuNow);
    const asymp = Math.acos(-1 / e);
    const cosNuMax = Math.max(-1 / e + 0.015, Math.min(1, (p / maxDrawRadius - 1) / e));
    const nuLimit = Math.min(asymp - 0.03, Math.acos(cosNuMax));
    const nuStart = Math.max(-nuLimit, Math.min(nuLimit, nuNow));
    const nuEnd = nuLimit;
    if (nuEnd <= nuStart + 0.005) return { points: [], closed: false, impactPoint: null, arrows: [] };

    const segSteps = Math.max(24, Math.floor(steps * 0.7));
    for (let i = 0; i <= segSteps; i++) {
      const nu = nuStart + (i / segSteps) * (nuEnd - nuStart);
      const denom = 1 + e * Math.cos(nu);
      if (denom <= 0.01) break;
      const rad = p / denom;
      if (rad < EARTH_R * 0.98) continue;
      if (rad > maxDrawRadius * 1.15) break;
      const xOrb = rad * Math.cos(nu);
      const yOrb = dir * rad * Math.sin(nu);
      points.push({ x: xOrb * cosW - yOrb * sinW, y: xOrb * sinW + yOrb * cosW });
    }
    if (points.length >= 6) {
      const mid = Math.floor(points.length * 0.5);
      arrows.push({ x: points[mid].x, y: points[mid].y, dx: points[mid + 1].x - points[mid].x, dy: points[mid + 1].y - points[mid].y });
    }
    return { points, closed: false, impactPoint: null, arrows };
  }

  const a = orb.semiMajor;
  const e = Math.min(1, Math.max(0, orb.eccentricity));
  if (!isFinite(a) || a <= 0) return { points: [], closed: false, impactPoint: null, arrows: [] };

  const b = a * Math.sqrt(Math.max(0, 1 - e * e));
  const pointAtE = (E: number) => {
    const xOrb = a * (Math.cos(E) - e);
    const yOrb = dir * b * Math.sin(E);
    return { x: xOrb * cosW - yOrb * sinW, y: xOrb * sinW + yOrb * cosW };
  };

  if (orb.pe >= 0) {
    const points: Array<{ x: number; y: number }> = [];
    for (let i = 0; i <= steps; i++) points.push(pointAtE((i / steps) * Math.PI * 2));
    const arrows: Array<{ x: number; y: number; dx: number; dy: number }> = [];
    for (const sE of [Math.PI * 0.5, Math.PI * 1.5]) {
      const p1 = pointAtE(sE);
      const p2 = pointAtE(sE + 0.03);
      arrows.push({ x: p1.x, y: p1.y, dx: p2.x - p1.x, dy: p2.y - p1.y });
    }
    return { points, closed: true, impactPoint: null, arrows };
  }

  if (orb.ap < 500) return { points: [], closed: false, impactPoint: null, arrows: [] };

  const cosSurf = e > 1e-6 ? Math.max(-1, Math.min(1, (1 - EARTH_R / a) / e)) : -1;
  const eExit = Math.acos(cosSurf);
  const eImpact = Math.PI * 2 - eExit;
  if (eImpact <= eExit + 1e-4) return { points: [], closed: false, impactPoint: null, arrows: [] };

  const points: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= steps; i++) points.push(pointAtE(eExit + (i / steps) * (eImpact - eExit)));
  const impactPoint = pointAtE(eImpact);
  const arrows: Array<{ x: number; y: number; dx: number; dy: number }> = [];
  if (eImpact - eExit > 0.15) {
    const midE = (Math.PI + eImpact) * 0.5;
    const p1 = pointAtE(midE);
    const p2 = pointAtE(Math.min(eImpact, midE + 0.02));
    if (Math.hypot(p2.x - p1.x, p2.y - p1.y) > 50) {
      arrows.push({ x: p1.x, y: p1.y, dx: p2.x - p1.x, dy: p2.y - p1.y });
    }
  }
  return { points, closed: false, impactPoint, arrows };
}

export function addLog(state: FlightState, text: string, level: FlightLogEntry['level'] = 'info'): void {
  state.logs.unshift({ time: state.time, text, level });
  if (state.logs.length > 32) state.logs.pop();
}

export function setBanner(state: FlightState, text: string, duration = 140): void {
  state.banner = text;
  state.bannerTimer = duration;
}

export function igniteBottomStage(parts: RuntimePart[]): boolean {
  const segs = getSegmentIds(parts);
  const maxSeg = Math.max(0, ...segs);
  let ignited = false;
  parts.forEach((p, i) => {
    if (segs[i] === maxSeg) {
      const def = PART_MAP[p.partId];
      if (def && (def.thrustVacKn ?? 0) > 0 && def.propellant !== 'monoprop' && !p.failed) {
        p.on = true;
        ignited = true;
      }
      for (const r of p.radials) {
        const rDef = PART_MAP[r.partId];
        if (!r.jettisoned && !r.failed && rDef && (rDef.thrustVacKn ?? 0) > 0 && rDef.propellant !== 'monoprop') {
          r.on = true;
          ignited = true;
        }
      }
    }
  });
  return ignited;
}

export function calcRuntimeMassAndFuel(parts: RuntimePart[], campaign?: CampaignState): {
  massKg: number;
  fuelKg: number;
  maxFuelKg: number;
  stageFuelRatio: number;
} {
  let massKg = 0;
  let fuelKg = 0;
  let maxFuelKg = 0;
  const segs = getSegmentIds(parts);
  const maxSeg = Math.max(0, ...segs);
  let activeFuel = 0;
  let activeMax = 0;

  parts.forEach((p, idx) => {
    const st = getEffectivePartStats(p.partId, p.variant, campaign?.partProgress[p.partId], campaign?.doctrine);
    massKg += st.dryMassKg + p.fuelKg + (p.engineShroud && !p.shroudJettisoned ? 40 : 0);
    for (const ip of p.internals ?? []) {
      const ist = getEffectivePartStats(ip.partId, ip.variant, campaign?.partProgress[ip.partId], campaign?.doctrine);
      massKg += ist.dryMassKg;
    }
    if (p.maxFuelKg > 0) {
      fuelKg += p.fuelKg;
      maxFuelKg += p.maxFuelKg;
      if (segs[idx] === maxSeg) {
        activeFuel += p.fuelKg;
        activeMax += p.maxFuelKg;
      }
    }
    for (const r of p.radials) {
      if (r.jettisoned) continue;
      const rst = getEffectivePartStats(r.partId, r.variant, campaign?.partProgress[r.partId], campaign?.doctrine);
      massKg += rst.dryMassKg + r.fuelKg;
      if (r.maxFuelKg > 0) {
        fuelKg += r.fuelKg;
        maxFuelKg += r.maxFuelKg;
        if (segs[idx] === maxSeg) {
          activeFuel += r.fuelKg;
          activeMax += r.maxFuelKg;
        }
      }
    }
  });

  return {
    massKg: Math.max(50, massKg),
    fuelKg,
    maxFuelKg,
    stageFuelRatio: activeMax > 0 ? activeFuel / activeMax : 0,
  };
}

const KEIBEIN_ASTRONAUTS = [
  'CMDR. TAREN VOS',
  'PLT. ELENA KORS',
  'ENG. MAREN DAHL',
  'PLT. JORIS LIND',
  'SCI. NORA VELT',
];

export function createFlightState(
  vehicleName: string,
  stack: StackPartInstance[],
  campaign: CampaignState,
  heritageId?: string
): FlightState {
  const analysis = analyzeVehicle(stack, campaign, heritageId);
  const parts: RuntimePart[] = stack.map((sp) => {
    const def = PART_MAP[sp.partId];
    const st = getEffectivePartStats(sp.partId, sp.variant, campaign.partProgress[sp.partId], campaign.doctrine);
    const fill = def?.category === 'tank' ? Math.max(0.25, Math.min(1, sp.fuelFill ?? 1)) : 1;
    const loadedFuel = Math.round(st.propellantKg * fill);
    return {
      uid: sp.uid,
      partId: sp.partId,
      variant: sp.variant,
      fuelKg: loadedFuel,
      maxFuelKg: loadedFuel,
      on: false,
      failed: false,
      engineShroud: Boolean(sp.engineShroud),
      shroudJettisoned: false,
      internals: (sp.internals ?? []).map((ip) => ({ ...ip })),
      radials: sp.radials.map((r) => {
        const rst = getEffectivePartStats(r.partId, r.variant, campaign.partProgress[r.partId], campaign.doctrine);
        return {
          uid: r.uid,
          partId: r.partId,
          variant: r.variant,
          side: r.side,
          offsetY: r.offsetY,
          fuelKg: rst.propellantKg,
          maxFuelKg: rst.propellantKg,
          on: false,
          failed: false,
          jettisoned: false,
        };
      }),
    };
  });

  const mf = calcRuntimeMassAndFuel(parts, campaign);
  const hasCo2Scrubber = parts.some(
    (p) =>
      PART_MAP[p.partId]?.co2Scrubber ||
      (p.internals ?? []).some((ip) => PART_MAP[ip.partId]?.co2Scrubber) ||
      p.radials.some((r) => PART_MAP[r.partId]?.co2Scrubber)
  );
  const waterRecycleRate = Math.min(
    0.75,
    parts.reduce(
      (m, p) =>
        Math.max(
          m,
          PART_MAP[p.partId]?.waterRecycling ?? 0,
          ...(p.internals ?? []).map((ip) => PART_MAP[ip.partId]?.waterRecycling ?? 0),
          ...p.radials.map((r) => PART_MAP[r.partId]?.waterRecycling ?? 0)
        ),
      0
    )
  );
  const o2RegenRate = Math.min(
    0.75,
    parts.reduce(
      (m, p) =>
        Math.max(
          m,
          PART_MAP[p.partId]?.o2Regen ?? 0,
          ...(p.internals ?? []).map((ip) => PART_MAP[ip.partId]?.o2Regen ?? 0),
          ...p.radials.map((r) => PART_MAP[r.partId]?.o2Regen ?? 0)
        ),
      0
    )
  );
  const hasRtg = parts.some(
    (p) =>
      PART_MAP[p.partId]?.isRtg ||
      (p.internals ?? []).some((ip) => PART_MAP[ip.partId]?.isRtg) ||
      p.radials.some((r) => PART_MAP[r.partId]?.isRtg)
  );
  const maxHullTemp = Math.max(
    1450,
    ...parts.map((p) =>
      getEffectivePartStats(p.partId, p.variant, campaign.partProgress[p.partId], campaign.doctrine).heatToleranceK
    )
  );

  // Air-launch head start (L93 Skyhook starts at 14 km moving at 1,200 m/s east!)
  const isAirLaunch = Boolean(heritageId && HERITAGE_MAP[heritageId]?.airLaunchHeadStartMs);
  const startY = EARTH_R + (isAirLaunch ? 14_000 : 0);
  const startVx = isAirLaunch ? 1200 : 0;
  const startVy = isAirLaunch ? 240 : 0;
  const epochSec = ((campaign.year - 1950) * 365.25 + (campaign.month - 1) * 30.4) * 86_400;

  const roster = ensureCrewRoster(campaign.crewRoster);
  const rosterMap = new Map(roster.map((m) => [m.id, m]));
  const crewIds: string[] = [];
  const crewNames: string[] = [];
  const animalIds: string[] = [];
  const animalNames: string[] = [];
  let animalSpecies: FlightState['animalSpecies'] = undefined;

  const usedIds = new Set<string>();
  for (const sp of stack) {
    const def = PART_MAP[sp.partId];
    if (!def) continue;
    const cap = def.crewCapacity ?? 0;
    const isAnimal = Boolean(def.isAnimalPod);

    if (sp.assignedCrewIds !== undefined) {
      for (const cid of sp.assignedCrewIds) {
        if (usedIds.has(cid)) continue;
        const member = rosterMap.get(cid);
        if (!member || !member.recruited || member.status !== 'ready') continue;
        usedIds.add(cid);
        if (member.kind === 'astronaut') {
          crewIds.push(member.id);
          crewNames.push(member.name);
        } else {
          animalIds.push(member.id);
          animalNames.push(member.name);
          if (!animalSpecies && member.species) animalSpecies = member.species;
        }
      }
    } else if (cap > 0) {
      // Fallback for legacy blueprints without explicit assignedCrewIds
      for (const member of roster) {
        if (crewIds.length >= analysis.crewCapacity) break;
        if (member.kind === 'astronaut' && member.recruited && member.status === 'ready' && !usedIds.has(member.id)) {
          usedIds.add(member.id);
          crewIds.push(member.id);
          crewNames.push(member.name);
        }
      }
    } else if (isAnimal) {
      const firstAnimal = roster.find(
        (m) => m.kind === 'animal' && m.recruited && m.status === 'ready' && !usedIds.has(m.id)
      );
      if (firstAnimal) {
        usedIds.add(firstAnimal.id);
        animalIds.push(firstAnimal.id);
        animalNames.push(firstAnimal.name);
        if (!animalSpecies && firstAnimal.species) animalSpecies = firstAnimal.species;
      }
    }
  }

  const crewCount = crewIds.length;
  const isCrewed = crewCount > 0;
  const hasAnimal = animalIds.length > 0;

  return {
    vehicleName,
    heritageId,
    parts,
    x: 0,
    y: startY,
    vx: startVx,
    vy: startVy,
    ang: isAirLaunch ? 0.42 : 0,
    omega: 0,
    gimbal: 0,
    throttle: 1.0,
    time: 0,
    missionStartEpochSec: epochSec,
    warp: 1,
    debris: [],
    particles: [],
    chuteState: 'stowed',
    chuteAutoWarpTriggered: false,
    fairingState: parts.some((p) => isPayloadShellPart(p.partId)) ? 'sealed' : 'none',
    solarDeployed: false,
    aborted: false,
    over: '',
    exploded: false,
    explosionTimer: 0,
    orbitAchieved: false,
    landed: !isAirLaunch,
    launched: isAirLaunch,
    phase: isAirLaunch ? 'ASCENT' : 'PRELAUNCH',

    isCrewed,
    hasAnimal,
    crewIds,
    crewNames,
    crewCount,
    animalIds,
    animalNames,
    animalSpecies,
    oxygen: analysis.oxygenUnits,
    maxOxygen: Math.max(1, analysis.oxygenUnits),
    water: analysis.waterUnits,
    maxWater: Math.max(1, analysis.waterUnits),
    food: analysis.foodUnits,
    maxFood: Math.max(1, analysis.foodUnits),
    co2Level: 0,
    hasCo2Scrubber,
    waterRecycleRate,
    o2RegenRate,
    lsWarn50: false,
    lsWarn25: false,
    lsWarn10: false,
    lifeSupportDaysLeft: isCrewed
      ? computeLifeSupportDaysLeftFromValues(
          analysis.oxygenUnits,
          analysis.waterUnits,
          analysis.foodUnits,
          Math.max(1, crewCount),
          o2RegenRate,
          waterRecycleRate,
          true
        )
      : 0,
    navGuide: null,

    batteryWh: analysis.batteryWh,
    maxBatteryWh: Math.max(100, analysis.batteryWh),
    powerGenW: 0,
    powerDrawW: 12,
    hasRtg,

    altitude: isAirLaunch ? 14_000 : 0,
    speed: Math.hypot(startVx, startVy),
    verticalSpeed: startVy,
    horizontalSpeed: startVx,
    mach: 0,
    dynamicPressureKpa: 0,
    atmPressure: isAirLaunch ? getAtmosphereProps(14_000).pressure : 1,
    atmDensity: isAirLaunch ? getAtmosphereProps(14_000).rho : SEA_LEVEL_RHO,
    gForce: 1,
    hullTemp: 288,
    maxHullTemp,
    heatFlux: 0,
    massKg: mf.massKg,
    thrustKn: 0,
    effectiveIsp: 0,
    twr: analysis.liftoffTwr,
    burnTimeSec: analysis.stages[0]?.burnTime ?? 0,
    fuelKg: mf.fuelKg,
    maxFuelKg: mf.maxFuelKg,
    rcsEnabled: true,
    rcsFuel: 100,
    maxRcsFuel: 100,
    rcsTorqueCmd: 0,
    stageFuelRatio: mf.stageFuelRatio,
    zone: isAirLaunch ? 'STRATOSPHERE' : 'SURFACE',
    orbit: computeOrbit(0, startY, startVx, startVy),
    soiBodyId: 'earth',
    soiOrbit: null,
    lastStageTime: -999,

    mainFlame: 0,
    boosterFlame: 0,

    guidanceTier: analysis.guidanceTier,
    guidanceFailed: false,
    comRatio: analysis.comRatio,
    colRatio: analysis.colRatio,
    sasMode: analysis.guidanceTier >= 1 ? 'STAB' : 'OFF',
    program: 'IDLE',
    programPhase: isAirLaunch
      ? 'AIR-DROP IGNITION READY'
      : analysis.guidanceTier === 0
      ? 'NO FLIGHT COMPUTER · MANUAL / BALLISTIC'
      : 'PRELAUNCH · PRESS SPACE TO LAUNCH',
    targetAp: 200_000,
    autoStage: campaign.settings.assistLevel === 'cadet',
    autoChute: analysis.hasParachute,
    usedAutopilot: false,
    targetBodyId: 'moon',
    maneuverNodes: [],
    scriptRules:
      campaign.savedScripts[0]?.rules ?? [
        { id: 'r1', enabled: true, variable: 'altitude', operator: '>', threshold: 2000, action: 'pitch', value: 78 },
        { id: 'r2', enabled: true, variable: 'altitude', operator: '>', threshold: 25000, action: 'pitch', value: 45 },
        { id: 'r3', enabled: true, variable: 'altitude', operator: '>', threshold: 65000, action: 'pitch', value: 8 },
        { id: 'r4', enabled: true, variable: 'ap', operator: '>', threshold: 200000, action: 'throttle', value: 0 },
      ],
    ascentPitchTurnStartM: 1_500,
    ascentPitchTurnEndM: 75_000,

    maxAltReached: isAirLaunch ? 14_000 : 0,
    maxQReached: 0,
    maxGReached: 1,
    maxTempReached: 288,
    brokeMach: isAirLaunch,
    crossedKarman: false,
    reachedMoonEncounter: false,
    reachedVenusEncounter: false,
    reachedMarsEncounter: false,
    reachedJupiterEncounter: false,
    experimentsRun: [],
    failures: [],
    recorder: [],
    lastRecordTime: -1,

    banner: isAirLaunch ? 'SKYHOOK AIR-LAUNCH RELEASED!' : 'PAD READY · PRESS SPACE FOR IGNITION',
    bannerTimer: 140,
    logs: [
      { time: 0, text: `${vehicleName.toUpperCase()} ON KEIBEIN PAD 1`, level: 'info' },
      {
        time: 0,
        text: isCrewed
          ? `CREW ABOARD (${crewCount}): ${crewNames.join(', ')} · LIFE SUPPORT STANDBY`
          : hasAnimal
          ? `BIO-PIONEER ABOARD: ${animalNames.join(', ').toUpperCase()} · TELEMETRY ONLINE`
          : 'UNMANNED FLIGHT · BATTERY TELEMETRY ONLINE',
        level: 'success',
      },
    ],
  };
}

function rollPartReliabilityFailure(
  state: FlightState,
  partId: string,
  variant: 'budget' | 'standard' | 'premium',
  campaign: CampaignState,
  eventScale = 0.22
): boolean {
  const def = PART_MAP[partId];
  if (!def) return false;
  const st = getEffectivePartStats(partId, variant, campaign.partProgress[partId], campaign.doctrine);
  const testStand = (campaign.infrastructure.test_stand ?? 0) * 2;
  const isEarlyTeething = st.reliability < 76;
  const diffScale =
    campaign.settings.difficulty === 'story'
      ? isEarlyTeething
        ? 0.28
        : 0.35
      : campaign.settings.difficulty === 'director'
      ? 1.4
      : isEarlyTeething
      ? 0.95
      : 0.85;
  const rel = Math.min(99.2, st.reliability + testStand);
  let failProb = ((100 - rel) / 100) * eventScale * diffScale;

  // Special historical engineering quirks (Section 12)
  if (def.combustionInstability && !st.lv3PerkUnlocked) failProb *= 1.45;
  if (def.clusterCount && def.clusterCount >= 20 && !st.lv3PerkUnlocked) failProb *= 1.6;

  if (Math.random() < failProb) {
    const kind = def.combustionInstability
      ? 'combustion_instability'
      : def.clusterCount
      ? 'cascade_failure'
      : def.subtype === 'guidance'
      ? 'guidance_glitch'
      : def.subtype === 'parachute'
      ? 'chute_foul'
      : 'engine_out';

    const message =
      kind === 'combustion_instability'
        ? `${def.name}: COMBUSTION INSTABILITY!`
        : kind === 'cascade_failure'
        ? `${def.name}: 30-ENGINE CASCADE SHUTDOWN!`
        : kind === 'guidance_glitch'
        ? `${def.name}: GUIDANCE COMPUTER FAULT — MANUAL!`
        : `${def.name}: HARDWARE FAILURE!`;

    state.failures.push({
      time: state.time,
      partId,
      partName: def.name,
      kind,
      message,
      plainExplanation:
        kind === 'combustion_instability'
          ? `Your ${def.name} suffered high-frequency pressure oscillations in the combustion chamber. Upgrading to Lv3 adds injector baffles to prevent this!`
          : kind === 'cascade_failure'
          ? `One motor in the 30-engine ${def.name} cluster failed and triggered adjacent shutdowns. Flight heritage and Lv3 KORD isolation cut this risk in half.`
          : kind === 'guidance_glitch'
          ? `The ${def.name} lost lock, dropping the craft into manual piloting. Upgrade to Premium or higher avionics tiers for stronger redundancy.`
          : `The ${def.name} (${variant} variant, ${rel.toFixed(0)}% Rel) malfunctioned under flight loads. Run a Failure Investigation in HQ to earn science and restore reliability.`,
      rawDetails: `t+${state.time.toFixed(1)}s | part=${partId} (${variant}) | effRel=${rel.toFixed(1)}% | alt=${Math.round(state.altitude)}m | q=${state.dynamicPressureKpa.toFixed(1)}kPa`,
    });
    setBanner(state, message, 180);
    addLog(state, message, 'danger');
    soundEngine.playWarning();

    // Emit localized engine-bay flash & spark burst on hardware failure
    if (kind === 'combustion_instability' || kind === 'cascade_failure' || kind === 'engine_out') {
      const burstCols = ['#ffffff', '#fff080', '#ff9828', '#ff3818', '#525a6e'];
      for (let i = 0; i < 24 && state.particles.length < 240; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 50 + Math.random() * 140;
        state.particles.push({
          x: (Math.random() - 0.5) * 14,
          y: 16 + (Math.random() - 0.5) * 14,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 0.45 + Math.random() * 0.55,
          maxLife: 1.0,
          size: 4 + Math.random() * 7,
          color: burstCols[Math.floor(Math.random() * burstCols.length)],
          kind: i % 3 === 0 ? 'spark' : i % 2 === 0 ? 'flame' : 'smoke',
        });
      }
    }
    return true;
  }
  return false;
}

export function triggerExplosion(state: FlightState): void {
  if (state.exploded) return;
  state.exploded = true;
  state.explosionTimer = 0.001;
  state.mainFlame = 0;
  state.boosterFlame = 0;
  state.throttle = 0;
  soundEngine.stopThrust();
  soundEngine.playCrash();

  // Blast remaining rocket parts outward as spinning debris chunks
  for (let i = 0; i < state.parts.length; i++) {
    const p = state.parts[i];
    const ang = (i / Math.max(1, state.parts.length)) * Math.PI * 2 + (Math.random() - 0.5) * 0.8;
    const kick = 45 + Math.random() * 95;
    state.debris.push({
      parts: [{ ...p, on: false, radials: p.radials.map((r) => ({ ...r, on: false })) }],
      x: state.x + Math.cos(ang) * 8,
      y: state.y + Math.sin(ang) * 8,
      vx: state.vx * 0.25 + Math.cos(ang) * kick,
      vy: state.vy * 0.25 + Math.abs(Math.sin(ang)) * kick + 35,
      ang: state.ang + (Math.random() - 0.5) * 1.4,
      omega: (Math.random() - 0.5) * 9.5,
      age: 0,
    });
  }

  // Dense 16-bit SNES fireball, expanding smoke clouds, and flying embers
  const firePalette = ['#ffffff', '#fff8a0', '#ffd438', '#ff881c', '#e83414', '#a81814'];
  const smokePalette = ['#42485c', '#2c3040', '#5a6278', '#1a1e2a'];
  for (let i = 0; i < 82; i++) {
    const a = Math.random() * Math.PI * 2;
    const isSpark = i < 24;
    const isSmoke = i >= 56;
    const sp = isSpark
      ? 110 + Math.random() * 210
      : isSmoke
      ? 22 + Math.random() * 75
      : 30 + Math.random() * 125;
    state.particles.push({
      x: (Math.random() - 0.5) * 18,
      y: (Math.random() - 0.5) * 18,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - (isSmoke ? 24 : 8),
      life: isSpark
        ? 0.55 + Math.random() * 0.65
        : isSmoke
        ? 1.2 + Math.random() * 1.1
        : 0.45 + Math.random() * 0.75,
      maxLife: 2.3,
      size: isSpark ? 3 + Math.random() * 3 : isSmoke ? 10 + Math.random() * 14 : 8 + Math.random() * 14,
      color: isSpark
        ? '#fff090'
        : isSmoke
        ? smokePalette[Math.floor(Math.random() * smokePalette.length)]
        : firePalette[Math.floor(Math.random() * firePalette.length)],
      kind: isSpark ? 'spark' : isSmoke ? 'smoke' : 'flame',
    });
  }
}

export function triggerAbort(state: FlightState): void {
  if (state.over) return;
  const hasLes = state.parts.some((p) => PART_MAP[p.partId]?.hasEscapeTower);
  const crewIdx = state.parts.findIndex((p) => (PART_MAP[p.partId]?.crewCapacity ?? 0) > 0);

  state.aborted = true;
  state.program = 'IDLE';
  state.throttle = 0;

  if (crewIdx >= 0 && hasLes) {
    // Fire LES tractor rocket, jettison booster below capsule, deploy chute safely!
    const kept = state.parts.slice(0, crewIdx + 1);
    const dropped = state.parts.slice(crewIdx + 1);
    if (dropped.length > 0) {
      state.debris.push({
        parts: dropped,
        x: state.x,
        y: state.y,
        vx: state.vx,
        vy: state.vy - 18,
        ang: state.ang,
        omega: 0.9,
        age: 0,
      });
    }
    state.parts = kept.filter((p) => !PART_MAP[p.partId]?.hasEscapeTower);
    const r = Math.hypot(state.x, state.y) || EARTH_R;
    state.vx += (state.x / r) * 95 + 24;
    state.vy += (state.y / r) * 95;
    state.chuteState = 'full';
    state.phase = 'LANDING';
    soundEngine.playDecouple();
    setBanner(state, 'ESCAPE TOWER FIRED! CREW PULLED CLEAR!', 200);
    addLog(state, 'ABORT EXECUTED · LES PULLED CAPSULE TO SAFETY', 'success');
  } else {
    state.over = 'aborted_safe';
    soundEngine.playDecouple();
    setBanner(state, 'RANGE SAFETY ABORT — MISSION TERMINATED', 180);
    addLog(state, 'RANGE SAFETY ABORT ACTIVATED', 'warn');
  }
}

function findPayloadEndIndex(parts: Array<{ partId: string }>): number {
  let payloadEnd = 0;
  for (let i = 0; i < parts.length; i++) {
    const def = PART_MAP[parts[i].partId];
    if (
      def &&
      (def.category === 'capsule' ||
        def.category === 'probe' ||
        def.subtype === 'heatshield' ||
        def.subtype === 'parachute')
    ) {
      payloadEnd = i;
    }
  }
  return payloadEnd;
}

function spawnStageSeparationParticles(state: FlightState): void {
  const palette = ['#ffffff', '#fff4a0', '#ffd038', '#ff8c24', '#d8e4f4'];
  for (let i = 0; i < 16 && state.particles.length < 340; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 35 + Math.random() * 95;
    const isSmoke = i >= 10;
    state.particles.push({
      x: (Math.random() - 0.5) * 10,
      y: (Math.random() - 0.5) * 10,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: isSmoke ? 0.5 + Math.random() * 0.45 : 0.25 + Math.random() * 0.28,
      maxLife: 0.95,
      size: isSmoke ? 5 + Math.random() * 5 : 2.5 + Math.random() * 2.5,
      color: isSmoke ? '#cbd6ea' : palette[Math.floor(Math.random() * 4)],
      kind: isSmoke ? 'smoke' : 'spark',
    });
  }
}

export interface NextStageAction {
  label: string;
  action: 'launch' | 'drop_boosters' | 'decouple' | 'jettison_stage' | 'chute' | 'none';
  stagesRemaining: number;
  hasStowedChute: boolean;
}

export function getNextStageAction(state: FlightState): NextStageAction {
  const hasStowedChute = state.chuteState === 'stowed' && Boolean(findParachutePart(state));
  const decouplerCount = state.parts.filter((p) => PART_MAP[p.partId]?.subtype === 'decoupler').length;
  const radialBoosterCount = state.parts.some((p) =>
    p.radials.some((r) => {
      const d = PART_MAP[r.partId];
      return !r.jettisoned && d && (d.thrustVacKn ?? 0) > 0 && d.propellant !== 'monoprop';
    })
  )
    ? 1
    : 0;
  const stagesRemaining = decouplerCount + radialBoosterCount;

  if (state.phase === 'PRELAUNCH') {
    return { label: '🚀 LAUNCH ROCKET (SPACE)', action: 'launch', stagesRemaining: Math.max(1, stagesRemaining), hasStowedChute };
  }

  const hasEmptyRadial = state.parts.some((p) =>
    p.radials.some((r) => {
      const d = PART_MAP[r.partId];
      return !r.jettisoned && d && (d.thrustVacKn ?? 0) > 0 && d.propellant !== 'monoprop' && r.fuelKg <= 5;
    })
  );
  if (hasEmptyRadial) {
    return { label: 'DROP BOOSTERS (SPACE)', action: 'drop_boosters', stagesRemaining, hasStowedChute };
  }
  if (decouplerCount > 0) {
    return { label: 'SEPARATE STAGE (SPACE)', action: 'decouple', stagesRemaining, hasStowedChute };
  }
  if (radialBoosterCount > 0) {
    return { label: 'JETTISON BOOSTERS (SPACE)', action: 'drop_boosters', stagesRemaining, hasStowedChute };
  }
  if (hasStowedChute) {
    return { label: 'DEPLOY CHUTE (SPACE)', action: 'chute', stagesRemaining: 0, hasStowedChute };
  }
  return { label: 'NO DECOUPLER / STAGES', action: 'none', stagesRemaining: 0, hasStowedChute };
}

export function triggerStage(state: FlightState, campaign: CampaignState, manual = true): void {
  if (state.over) return;

  // 0. If still PRELAUNCH, SPACE ignites the bottom stage and lifts off!
  if (state.phase === 'PRELAUNCH') {
    const lit = igniteBottomStage(state.parts);
    if (lit) {
      // Ignition reliability check on bottom engines
      const segs = getSegmentIds(state.parts);
      const maxSeg = Math.max(0, ...segs);
      let anyFailedAtIgnition = false;
      state.parts.forEach((p, idx) => {
        if (segs[idx] === maxSeg && p.on) {
          if (campaign.settings.hardIgnitionFailures || Math.random() < 0.5) {
            if (rollPartReliabilityFailure(state, p.partId, p.variant, campaign, 0.20)) {
              p.failed = true;
              p.on = false;
              anyFailedAtIgnition = true;
            }
          }
        }
      });
      const survivingLit = state.parts.some(
        (p, idx) =>
          segs[idx] === maxSeg &&
          (p.on || p.radials.some((rd) => !rd.jettisoned && rd.on))
      );
      if (anyFailedAtIgnition && !survivingLit) {
        state.launched = true;
        state.landed = false;
        state.over = 'crash';
        triggerExplosion(state);
        setBanner(state, 'PAD IGNITION EXPLOSION — VEHICLE LOST!', 240);
        addLog(state, 'CATASTROPHIC ENGINE EXPLOSION ON LAUNCH PAD', 'danger');
        return;
      }
      if (state.throttle < 0.05) state.throttle = 1.0;
      state.launched = true;
      state.landed = false;
      state.phase = 'ASCENT';
      state.lastStageTime = state.time;
      soundEngine.playDecouple();
      setBanner(state, 'IGNITION! LIFTOFF FROM KEIBEIN PAD 1!', 140);
      addLog(state, 'MAIN ENGINE IGNITION · ASCENT PHASE (LS CONSUMPTION PAUSED)', 'success');
    }
    return;
  }

  // 1. Jettison empty radial boosters first
  let jettisoned = false;
  for (const p of state.parts) {
    for (const r of p.radials) {
      const rDef = PART_MAP[r.partId];
      if (!r.jettisoned && rDef && (rDef.thrustVacKn ?? 0) > 0 && rDef.propellant !== 'monoprop' && r.fuelKg <= 5) {
        r.jettisoned = true;
        r.on = false;
        jettisoned = true;
        const sideSign = r.side === 'right' ? 1 : -1;
        state.debris.push({
          parts: [{ uid: r.uid, partId: r.partId, variant: r.variant, fuelKg: 0, maxFuelKg: r.maxFuelKg, on: false, failed: false, radials: [] }],
          x: state.x,
          y: state.y,
          vx: state.vx + sideSign * 11 * Math.cos(state.ang),
          vy: state.vy - sideSign * 11 * Math.sin(state.ang),
          ang: state.ang,
          omega: sideSign * 1.1,
          age: 0,
        });
      }
    }
  }
  if (jettisoned) {
    state.lastStageTime = state.time;
    spawnStageSeparationParticles(state);
    soundEngine.playDecouple();
    setBanner(state, 'STRAP-ON BOOSTERS JETTISONED!');
    addLog(state, 'RADIAL BOOSTERS SEPARATED CLEANLY', 'info');
    return;
  }

  // 2. Decouple lowest decoupler
  const decIdx = state.parts.map((p) => PART_MAP[p.partId]?.subtype).lastIndexOf('decoupler');
  if (decIdx >= 0) {
    const dropped = state.parts.splice(decIdx).map((dp) => ({
      ...dp,
      on: false,
      radials: dp.radials.map((rd) => ({ ...rd, on: false })),
    }));
    const sn = Math.sin(state.ang);
    const cs = Math.cos(state.ang);
    state.debris.push({
      parts: dropped,
      x: state.x,
      y: state.y,
      vx: state.vx - 11 * sn,
      vy: state.vy - 11 * cs,
      ang: state.ang,
      omega: (Math.random() < 0.5 ? -1 : 1) * (0.55 + Math.random() * 0.75),
      age: 0,
    });

    // If the newly exposed upper-stage engine had an interstage cylindrical aero shell, jettison both shell halves!
    const exposedBottom = state.parts[state.parts.length - 1];
    if (exposedBottom && exposedBottom.engineShroud && !exposedBottom.shroudJettisoned) {
      const eDef = PART_MAP[exposedBottom.partId];
      if (eDef && eDef.category === 'engine') {
        exposedBottom.shroudJettisoned = true;
        const abovePart = state.parts[state.parts.length - 2];
        const aboveDef = abovePart ? PART_MAP[abovePart.partId] : null;
        const droppedTopDef = dropped.find((dp) => {
          const d = PART_MAP[dp.partId];
          return d && d.subtype !== 'decoupler' && d.subtype !== 'heatshield' && d.id !== 'C11';
        });
        const belowDef = droppedTopDef ? PART_MAP[droppedTopDef.partId] : null;
        const topW = Math.max(eDef.width + 2, aboveDef?.width ?? eDef.width + 2);
        const botW = Math.max(eDef.width + 2, belowDef?.width ?? topW);
        const rightWorldX = Math.cos(state.ang);
        const rightWorldY = -Math.sin(state.ang);
        for (const side of ['left', 'right'] as const) {
          const sign = side === 'right' ? 1 : -1;
          state.debris.push({
            parts: [],
            x: state.x + rightWorldX * sign * 7,
            y: state.y + rightWorldY * sign * 7,
            vx: state.vx + rightWorldX * sign * 24 - 6 * sn,
            vy: state.vy + rightWorldY * sign * 24 - 6 * cs,
            ang: state.ang + sign * 0.06,
            omega: sign * 2.1,
            age: 0,
            engineShroudHalf: {
              side,
              topW,
              botW,
              height: eDef.height + 2,
            },
          });
        }
      }
    }

    const lit = igniteBottomStage(state.parts);
    if (lit) {
      // Check upper-stage ignition reliability
      const segs = getSegmentIds(state.parts);
      const maxSeg = Math.max(0, ...segs);
      let upperFailed = false;
      state.parts.forEach((p, idx) => {
        if (segs[idx] === maxSeg && p.on) {
          if (rollPartReliabilityFailure(state, p.partId, p.variant, campaign, 0.16)) {
            p.failed = true;
            p.on = false;
            upperFailed = true;
          }
        }
      });
      const survivingUpper = state.parts.some(
        (p, idx) =>
          segs[idx] === maxSeg &&
          (p.on || p.radials.some((rd) => !rd.jettisoned && rd.on))
      );
      if (upperFailed && !survivingUpper) {
        state.over = 'crash';
        triggerExplosion(state);
        setBanner(state, 'UPPER STAGE IGNITION EXPLOSION!', 240);
        addLog(state, 'UPPER STAGE ENGINE EXPLODED ON STAGING', 'danger');
        return;
      }
    }
    state.lastStageTime = state.time;
    spawnStageSeparationParticles(state);
    soundEngine.playDecouple();
    setBanner(state, lit ? 'STAGE SEPARATION · UPPER STAGE LIT!' : 'STAGE SEPARATED!');
    addLog(state, lit ? 'STAGE DECOUPLED · NEXT ENGINE IGNITED' : 'STAGE DECOUPLED', 'info');
    return;
  }

  // 3. Manual jettison of remaining attached radial boosters (even if partially fueled)
  if (manual) {
    let manualRadialDrop = false;
    for (const p of state.parts) {
      for (const r of p.radials) {
        const rDef = PART_MAP[r.partId];
        if (!r.jettisoned && rDef && (rDef.thrustVacKn ?? 0) > 0 && rDef.propellant !== 'monoprop') {
          r.jettisoned = true;
          r.on = false;
          manualRadialDrop = true;
          const sideSign = r.side === 'right' ? 1 : -1;
          state.debris.push({
            parts: [{ uid: r.uid, partId: r.partId, variant: r.variant, fuelKg: r.fuelKg, maxFuelKg: r.maxFuelKg, on: false, failed: false, radials: [] }],
            x: state.x,
            y: state.y,
            vx: state.vx + sideSign * 12 * Math.cos(state.ang),
            vy: state.vy - sideSign * 12 * Math.sin(state.ang),
            ang: state.ang,
            omega: sideSign * 1.25,
            age: 0,
          });
        }
      }
    }
    if (manualRadialDrop) {
      state.lastStageTime = state.time;
      spawnStageSeparationParticles(state);
      soundEngine.playDecouple();
      setBanner(state, 'BOOSTERS JETTISONED CLEANLY!');
      addLog(state, 'MANUAL RADIAL BOOSTER SEPARATION', 'info');
      return;
    }

    // Strict decoupler rule: cannot separate stacked boosters without a decoupler ring installed!
    const payloadEnd = findPayloadEndIndex(state.parts);
    const hasLowerUnseparated = state.parts.length > payloadEnd + 1;
    const hasStowedChute = state.chuteState === 'stowed' && Boolean(findParachutePart(state));
    if (hasLowerUnseparated && (!hasStowedChute || state.altitude > EARTH_ATM_HEIGHT * 0.65)) {
      setBanner(state, 'NO DECOUPLER INSTALLED — CANNOT SEPARATE STAGE!', 150);
      addLog(state, 'STAGING BLOCKED: NO DECOUPLER RING BETWEEN STAGES', 'warn');
      return;
    }
  }

  // 4. Deploy parachute if aboard (stack, internal capsule bay, or radial)
  deployParachute(state, campaign, false);
}

/** Returns true if a part should be enclosed inside a cylindrical payload shell (probes AND landers). */
export function isPayloadShellPart(partId: string): boolean {
  const def = PART_MAP[partId];
  return Boolean(def && (def.category === 'probe' || def.isLander));
}

export interface PayloadFairingSpan {
  startIdx: number;
  endIdx: number;
  width: number;
  bodyHeight: number;
  noseH: number;
  isMidStack: boolean;
  topW: number;
  belowW: number;
  centerOffsetFromTopPx: number;
  totalStackHeightPx: number;
  hasProbe: boolean;
  hasLander: boolean;
}

/** Compute cylindrical payload fairing spans for all contiguous probe and/or lander sections in the stack. */
export function getPayloadFairingSpans(parts: Array<{ partId: string }>): PayloadFairingSpan[] {
  const spans: PayloadFairingSpan[] = [];
  const partYs: number[] = [];
  let totalH = 0;
  for (let i = 0; i < parts.length; i++) {
    partYs.push(totalH);
    const d = PART_MAP[parts[i].partId];
    if (d) totalH += d.height;
  }

  let i = 0;
  while (i < parts.length) {
    if (isPayloadShellPart(parts[i].partId)) {
      const startIdx = i;
      const spanTopY = partYs[i];
      let spanH = 0;
      let maxPartW = 0;
      let hasProbe = false;
      let hasLander = false;

      while (i < parts.length && isPayloadShellPart(parts[i].partId)) {
        const def = PART_MAP[parts[i].partId]!;
        spanH += def.height;
        maxPartW = Math.max(maxPartW, def.width);
        if (def.category === 'probe') hasProbe = true;
        if (def.isLander) hasLander = true;
        i++;
      }
      const endIdx = i - 1;
      const isMidStack = startIdx > 0;

      let topW = maxPartW + 6;
      for (let k = startIdx - 1; k >= 0; k--) {
        const nDef = PART_MAP[parts[k].partId];
        if (!nDef) continue;
        if (nDef.subtype === 'decoupler' || nDef.subtype === 'heatshield' || nDef.id === 'C11') continue;
        topW = nDef.width;
        break;
      }

      let belowW = maxPartW + 6;
      for (let k = endIdx + 1; k < parts.length; k++) {
        const nDef = PART_MAP[parts[k].partId];
        if (!nDef) continue;
        if (nDef.subtype === 'decoupler' || nDef.subtype === 'heatshield' || nDef.id === 'C11') continue;
        belowW = nDef.width;
        break;
      }

      const width = Math.max(
        20,
        maxPartW + 6,
        isMidStack ? Math.min(Math.max(topW, belowW), maxPartW + 10) : Math.min(belowW, maxPartW + 10)
      );
      const noseH = isMidStack ? 0 : Math.max(10, Math.round(width * 0.46));
      const bodyHeight = Math.max(18, spanH + 4);
      const centerOffsetFromTopPx = spanTopY + spanH * 0.5 - noseH * 0.3;

      spans.push({
        startIdx,
        endIdx,
        width,
        bodyHeight,
        noseH,
        isMidStack,
        topW,
        belowW,
        centerOffsetFromTopPx,
        totalStackHeightPx: Math.max(24, totalH),
        hasProbe,
        hasLander,
      });
    } else {
      i++;
    }
  }
  return spans;
}

/** Backwards-compatible helper returning the first payload fairing span metrics. */
export function getProbeFairingMetrics(parts: Array<{ partId: string }>): {
  width: number;
  bodyHeight: number;
  noseH: number;
  centerOffsetFromTopPx: number;
  totalStackHeightPx: number;
} | null {
  const first = getPayloadFairingSpans(parts)[0];
  if (!first) return null;
  return {
    width: first.width,
    bodyHeight: first.bodyHeight,
    noseH: first.noseH,
    centerOffsetFromTopPx: first.centerOffsetFromTopPx,
    totalStackHeightPx: first.totalStackHeightPx,
  };
}

/** Burst open all cylindrical probe & lander payload fairing shells — only allowed once in space (>= 100 km)! */
export function deployProbeFairing(state: FlightState): boolean {
  if (state.over || state.fairingState !== 'sealed') return false;

  const spans = getPayloadFairingSpans(state.parts);
  const anyLander = spans.some((s) => s.hasLander);
  const anyProbe = spans.some((s) => s.hasProbe);
  const shellNoun =
    anyLander && anyProbe ? 'PAYLOAD' : anyLander ? 'LANDER' : 'PROBE';

  if (state.altitude < EARTH_ATM_HEIGHT) {
    soundEngine.playWarning();
    setBanner(state, `REACH SPACE (>100 KM) TO BURST ${shellNoun} SHELL!`, 160);
    addLog(
      state,
      `${shellNoun} SHELL LOCKED AT ${Math.round(state.altitude / 1000)} KM — REACH 100 KM SPACE FIRST`,
      'warn'
    );
    return false;
  }

  state.fairingState = 'deployed';
  const activeSpans: PayloadFairingSpan[] =
    spans.length > 0
      ? spans
      : [
          {
            startIdx: 0,
            endIdx: 0,
            width: 24,
            bodyHeight: 24,
            noseH: 11,
            isMidStack: false,
            topW: 24,
            belowW: 24,
            centerOffsetFromTopPx: 12,
            totalStackHeightPx: 80,
            hasProbe: true,
            hasLander: false,
          },
        ];

  // World-frame nose (up) and lateral (right) vectors matching canvas rotation state.ang
  const upWorldX = Math.sin(state.ang);
  const upWorldY = Math.cos(state.ang);
  const rightWorldX = Math.cos(state.ang);
  const rightWorldY = -Math.sin(state.ang);

  for (const metrics of activeSpans) {
    const forwardOffsetM =
      (metrics.totalStackHeightPx * 0.5 - metrics.centerOffsetFromTopPx) * 2.1;

    for (const side of ['left', 'right'] as const) {
      const sign = side === 'right' ? 1 : -1;
      state.debris.push({
        parts: [],
        x: state.x + upWorldX * forwardOffsetM + rightWorldX * sign * 9,
        y: state.y + upWorldY * forwardOffsetM + rightWorldY * sign * 9,
        vx: state.vx + rightWorldX * sign * 36 + upWorldX * 8,
        vy: state.vy + rightWorldY * sign * 36 + upWorldY * 8,
        ang: state.ang + sign * 0.08,
        omega: sign * 2.4,
        age: 0,
        fairingHalf: {
          side,
          width: metrics.width,
          height: metrics.bodyHeight,
          noseH: metrics.noseH,
          isMidStack: metrics.isMidStack,
        },
      });
    }

    // Pyro bolt separation sparks & cold-gas puffs along each clamshell seam
    const seamY =
      (metrics.centerOffsetFromTopPx - metrics.totalStackHeightPx * 0.5) * 0.85;
    const sparkPalette = ['#ffffff', '#fff4a0', '#ffd038', '#ff9828'];
    for (let i = 0; i < 18 && state.particles.length < 340; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const isVapor = i >= 12;
      const sp = isVapor ? 24 + Math.random() * 55 : 55 + Math.random() * 115;
      const spreadAng = state.ang + (side > 0 ? 0 : Math.PI) + (Math.random() - 0.5) * 0.85;
      state.particles.push({
        x: (Math.random() - 0.5) * 6,
        y: seamY + (Math.random() - 0.5) * 14,
        vx: Math.cos(spreadAng) * sp,
        vy: Math.sin(spreadAng) * sp,
        life: isVapor ? 0.55 + Math.random() * 0.45 : 0.28 + Math.random() * 0.3,
        maxLife: 1.0,
        size: isVapor ? 5 + Math.random() * 4 : 2.5 + Math.random() * 2.5,
        color: isVapor ? '#dcd4c2' : sparkPalette[Math.floor(Math.random() * sparkPalette.length)],
        kind: isVapor ? 'vapor' : 'spark',
      });
    }
  }

  soundEngine.playDecouple();
  setBanner(
    state,
    anyLander && anyProbe
      ? 'PROBE & LANDER SHELLS BURST OPEN!'
      : anyLander
      ? 'LANDER SHELL BURST OPEN — LANDER DEPLOYED!'
      : 'PROBE SHELL BURST OPEN — PAYLOAD DEPLOYED!',
    175
  );
  addLog(state, `CYLINDRICAL ${shellNoun} FAIRING JETTISONED IN SPACE!`, 'success');
  return true;
}

// ============================================================================
// LIFE SUPPORT ENDURANCE CALIBRATION (100 O2 UNITS ≈ 1 CREW-DAY @ 86,400s)
// ============================================================================
const O2_PER_CREW_SEC = 100 / 86_400; // ~0.0011574 units/s
const H2O_PER_CREW_SEC = 85 / 86_400; // ~0.0009838 units/s
const FOOD_PER_CREW_SEC = 70 / 86_400; // ~0.0008102 units/s
const CO2_NO_SCRUB_PER_CREW_SEC = 60 / 86_400; // ~1.6 days without scrubber before critical

function computeLifeSupportDaysLeftFromValues(
  oxygen: number,
  water: number,
  food: number,
  crew: number,
  o2RegenRate: number,
  waterRecycleRate: number,
  powerAvailable: boolean
): number {
  const c = Math.max(1, crew);
  const o2Rate = O2_PER_CREW_SEC * c * (powerAvailable ? Math.max(0.12, 1 - o2RegenRate) : 1.0);
  const h2oRate = H2O_PER_CREW_SEC * c * (powerAvailable ? Math.max(0.12, 1 - waterRecycleRate) : 1.0);
  const foodRate = FOOD_PER_CREW_SEC * c;
  const o2Days = oxygen / (o2Rate * 86_400);
  const h2oDays = water / (h2oRate * 86_400);
  const foodDays = food / (foodRate * 86_400);
  return Math.max(0, Math.min(o2Days, h2oDays, foodDays));
}

export function computeLifeSupportDaysLeft(state: FlightState): number {
  if (!state.isCrewed) return 0;
  return computeLifeSupportDaysLeftFromValues(
    state.oxygen,
    state.water,
    state.food,
    Math.max(1, state.crewCount),
    state.o2RegenRate,
    state.waterRecycleRate,
    state.batteryWh > 1
  );
}

// ============================================================================
// MINI-MAP CLICK-TO-NAVIGATE GUIDED CO-PILOT (NAV_GUIDE)
// ============================================================================
function fmtAltBrief(m: number): string {
  if (!isFinite(m)) return 'ESCAPE';
  if (Math.abs(m) >= 1_000_000) return `${(m / 1_000_000).toFixed(1)} Mm`;
  return `${Math.round(m / 1000).toLocaleString()} km`;
}

function fmtCountdownBrief(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s >= 86_400) return `${(s / 86_400).toFixed(1)}d`;
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h}h ${m}m`;
  }
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}m ${String(r).padStart(2, '0')}s` : `${r}s`;
}

/** Engage the Guided Flight Director toward any celestial body clicked on the mini-map. */
export function startGuidedNavToBody(state: FlightState, bodyId: string): boolean {
  if (state.over || state.landed) return false;
  if (state.guidanceTier === 0 || state.guidanceFailed) {
    soundEngine.playWarning();
    setBanner(state, 'FLIGHT COMPUTER REQUIRED FOR GUIDED AUTOPILOT!', 150);
    return false;
  }
  if (state.altitude < EARTH_ATM_HEIGHT) {
    soundEngine.playWarning();
    setBanner(state, 'REACH ORBIT (>100 KM) TO ENGAGE MINI-MAP AUTOPILOT!', 160);
    return false;
  }
  const body = BODY_MAP[bodyId];
  if (!body) return false;

  state.targetBodyId = bodyId;
  state.program = 'NAV_GUIDE';
  state.usedAutopilot = true;
  const label = bodyId === 'earth' ? 'EARTH RETURN' : body.name.toUpperCase();
  state.navGuide = {
    kind: 'body',
    label,
    targetBodyId: bodyId,
    phase: 'COAST_WINDOW',
    requiresPilotTask: false,
    taskKey: '',
    lastSlowdownTaskKey: '',
    desiredLocalAngle: null,
    headingLabel: bodyId === 'earth' ? 'RETROGRADE' : 'PROGRADE',
    directiveTitle: `LOCKING COURSE TO ${label}`,
    directiveDetail: 'COMPUTING TRANSFER WINDOW & BURN VECTOR...',
    actionHint: 'STANDBY',
    remainingDvMs: 0,
    totalBurnDvMs: 0,
    timeToNodeS: 0,
    transferBurnDone: false,
    maneuverKind: bodyId === 'earth' ? 'return' : bodyId === 'moon' ? 'moon_tli' : 'escape',
  };
  state.programPhase = `GUIDED NAV: ${label}`;
  soundEngine.playClick(860);
  setBanner(state, `GUIDED AUTOPILOT ENGAGED → ${label}`, 150);
  addLog(state, `MINI-MAP AUTOPILOT LOCKED ON ${label}`, 'success');
  return true;
}

/** Engage the Guided Flight Director toward any custom Earth-relative orbital point clicked on the Orbit Map. */
export function startGuidedNavToPoint(state: FlightState, worldX: number, worldY: number): boolean {
  if (state.over || state.landed) return false;
  if (state.guidanceTier === 0 || state.guidanceFailed) {
    soundEngine.playWarning();
    setBanner(state, 'FLIGHT COMPUTER REQUIRED FOR GUIDED AUTOPILOT!', 150);
    return false;
  }
  if (state.altitude < EARTH_ATM_HEIGHT) {
    soundEngine.playWarning();
    setBanner(state, 'REACH ORBIT (>100 KM) TO PLOT CUSTOM ORBIT!', 160);
    return false;
  }

  const rClick = Math.hypot(worldX, worldY);
  // Clicking inside Earth's disk initiates Earth Return / Deorbit!
  if (rClick <= EARTH_R + EARTH_ATM_HEIGHT * 0.9) {
    return startGuidedNavToBody(state, 'earth');
  }

  const targetAltM = Math.max(125_000, Math.min(350_000_000, rClick - EARTH_R));
  const label = `${fmtAltBrief(targetAltM)} ORBIT`;

  state.program = 'NAV_GUIDE';
  state.usedAutopilot = true;
  state.navGuide = {
    kind: 'custom_orbit',
    label,
    targetAltM,
    targetWorldX: worldX,
    targetWorldY: worldY,
    phase: 'COAST_WINDOW',
    requiresPilotTask: false,
    taskKey: '',
    lastSlowdownTaskKey: '',
    desiredLocalAngle: null,
    headingLabel: 'PROGRADE',
    directiveTitle: `PLOTTING TRANSFER TO ${label}`,
    directiveDetail: 'CALCULATING HOHMANN TRANSFER NODE...',
    actionHint: 'STANDBY',
    remainingDvMs: 0,
    totalBurnDvMs: 0,
    timeToNodeS: 0,
    transferBurnDone: false,
    maneuverKind: targetAltM >= state.altitude ? 'raise' : 'lower',
  };
  state.programPhase = `GUIDED NAV: ${label}`;
  soundEngine.playClick(860);
  setBanner(state, `GUIDED AUTOPILOT ENGAGED → ${label}`, 150);
  addLog(state, `MINI-MAP AUTOPILOT PLOTTED TRANSFER TO ${label}`, 'success');
  return true;
}

/** Cancel the Guided Flight Director and return to manual / SAS flight. */
export function cancelGuidedNav(state: FlightState): void {
  if (state.program === 'NAV_GUIDE') {
    state.program = 'IDLE';
    state.programPhase = state.sasMode === 'OFF' ? 'MANUAL FLIGHT' : `ATTITUDE HOLD: ${state.sasMode}`;
  }
  state.navGuide = null;
}

/**
 * Compute the true Keplerian planned mission trajectory for the active Guided Co-Pilot
 * destination so both the Mission Map and Mini Orbit Scope clearly display where the ship will go.
 */
export function computePlannedNavTrajectory(state: FlightState): PlannedNavTrajectory | null {
  if (state.program !== 'NAV_GUIDE' || !state.navGuide) return null;
  const nav = state.navGuide;
  const orbit = state.orbit;
  const r = Math.hypot(state.x, state.y) || EARTH_R;
  const shipPosAng = Math.atan2(state.y, state.x);
  const proSign = orbit.progradeSign >= 0 ? 1 : -1;

  const sampleHohmannHalfEllipse = (
    rStart: number,
    rEnd: number,
    startAng: number,
    steps = 64,
    stopAtSurface = false
  ) => {
    const a = (rStart + rEnd) * 0.5;
    const e = Math.abs(rEnd - rStart) / Math.max(1, rStart + rEnd);
    const p = a * Math.max(0.0001, 1 - e * e);
    const raising = rEnd >= rStart;
    const pts: Array<{ x: number; y: number }> = [];
    const arrows: Array<{ x: number; y: number; dx: number; dy: number }> = [];
    let atmEntryPt: { x: number; y: number } | null = null;

    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const dAng = frac * Math.PI;
      const nu = raising ? dAng : Math.PI + dAng;
      const rad = p / Math.max(0.05, 1 + e * Math.cos(nu));
      const ang = startAng + proSign * dAng;
      const px = rad * Math.cos(ang);
      const py = rad * Math.sin(ang);
      if (!atmEntryPt && !raising && rad <= EARTH_R + EARTH_ATM_HEIGHT && rStart > EARTH_R + EARTH_ATM_HEIGHT) {
        atmEntryPt = { x: px, y: py };
      }
      pts.push({ x: px, y: py });
      if (stopAtSurface && rad <= EARTH_R) break;
    }

    for (const idxFrac of [0.28, 0.62, 0.86]) {
      const idx = Math.floor(idxFrac * (pts.length - 2));
      if (idx >= 0 && idx + 1 < pts.length) {
        arrows.push({
          x: pts[idx].x,
          y: pts[idx].y,
          dx: pts[idx + 1].x - pts[idx].x,
          dy: pts[idx + 1].y - pts[idx].y,
        });
      }
    }
    return { pts, arrows, atmEntryPt };
  };

  // 1. CUSTOM CLICKED ORBIT POINT AROUND EARTH
  if (nav.kind === 'custom_orbit' && nav.targetAltM !== undefined) {
    const targetR = EARTH_R + nav.targetAltM;
    const targetAng =
      nav.targetWorldX !== undefined && nav.targetWorldY !== undefined
        ? Math.atan2(nav.targetWorldY, nav.targetWorldX)
        : shipPosAng + proSign * Math.PI;
    const burnOrbAng =
      nav.phase === 'BURNING' || nav.phase === 'BURN_START'
        ? shipPosAng
        : targetAng + Math.PI;
    const rBurn = r;

    if (!nav.transferBurnDone) {
      const { pts, arrows } = sampleHohmannHalfEllipse(rBurn, targetR, burnOrbAng, 64, false);
      const endPt = pts[pts.length - 1] ?? {
        x: targetR * Math.cos(burnOrbAng + proSign * Math.PI),
        y: targetR * Math.sin(burnOrbAng + proSign * Math.PI),
      };
      const aTrans = (rBurn + targetR) * 0.5;
      const vTrans = Math.sqrt(Math.max(0, EARTH_MU * (2 / rBurn - 1 / aTrans)));
      const vHere = Math.sqrt(EARTH_MU / rBurn);
      const dv1 = nav.remainingDvMs > 1 ? nav.remainingDvMs : Math.abs(vTrans - vHere);
      const vAtEnd = Math.sqrt(Math.max(0, EARTH_MU * (2 / targetR - 1 / aTrans)));
      const vCircEnd = Math.sqrt(EARTH_MU / targetR);
      const dv2 = Math.abs(vCircEnd - vAtEnd);
      return {
        points: pts,
        closed: false,
        arrows,
        targetOrbitRadiusM: targetR,
        burnNode: {
          x: rBurn * Math.cos(burnOrbAng),
          y: rBurn * Math.sin(burnOrbAng),
          label: `1. BURN ${Math.round(dv1)}m/s`,
        },
        arrivalNode: {
          x: endPt.x,
          y: endPt.y,
          label: `2. CIRC ${Math.round(dv2)}m/s`,
        },
        color: '#38e0ff',
      };
    } else {
      // Transfer burn is done: ship's live trajectory IS the transfer ellipse; highlight Circ node + target ring!
      const raising = nav.maneuverKind !== 'lower';
      const nodeAng = raising ? orbit.argPeriapsis + Math.PI : orbit.argPeriapsis;
      const nodeR = raising
        ? EARTH_R + Math.max(state.altitude, orbit.ap)
        : EARTH_R + Math.max(EARTH_ATM_HEIGHT, orbit.pe);
      return {
        points: [],
        closed: false,
        arrows: [],
        targetOrbitRadiusM: targetR,
        arrivalNode:
          nav.phase === 'COMPLETE'
            ? undefined
            : {
                x: nodeR * Math.cos(nodeAng),
                y: nodeR * Math.sin(nodeAng),
                label:
                  nav.remainingDvMs > 1
                    ? `2. CIRC ${Math.round(nav.remainingDvMs)}m/s`
                    : '2. CIRC BURN',
              },
        color: '#38e0ff',
      };
    }
  }

  // 2. CELESTIAL BODY TARGETS
  const targetId = nav.targetBodyId ?? 'moon';

  // 2A. EARTH RETURN / DEORBIT
  if (targetId === 'earth') {
    if (orbit.pe <= 24_000 && !orbit.escaping) {
      // Live orbit already enters atmosphere; highlight 100 km reentry point
      const { atmEntryPt } = sampleHohmannHalfEllipse(
        r,
        Math.max(EARTH_R * 0.95, EARTH_R + orbit.pe),
        shipPosAng,
        56,
        true
      );
      return {
        points: [],
        closed: false,
        arrows: [],
        arrivalNode: atmEntryPt
          ? { x: atmEntryPt.x, y: atmEntryPt.y, label: 'REENTRY (100km)' }
          : undefined,
        color: '#ff9848',
      };
    }
    const rTargetPe = EARTH_R + 18_000;
    const { pts, arrows, atmEntryPt } = sampleHohmannHalfEllipse(r, rTargetPe, shipPosAng, 64, true);
    const aDeorb = (r + rTargetPe) * 0.5;
    const vDeorb = Math.sqrt(Math.max(0, EARTH_MU * (2 / r - 1 / aDeorb)));
    const vHere = Math.sqrt(EARTH_MU / r);
    const dvDeorb = nav.remainingDvMs > 1 ? nav.remainingDvMs : Math.abs(vHere - vDeorb);
    return {
      points: pts,
      closed: false,
      arrows,
      burnNode: {
        x: state.x,
        y: state.y,
        label: `1. DEORBIT ${Math.round(dvDeorb)}m/s`,
      },
      arrivalNode: atmEntryPt
        ? { x: atmEntryPt.x, y: atmEntryPt.y, label: '2. REENTRY (100km)' }
        : pts.length > 0
        ? { x: pts[pts.length - 1].x, y: pts[pts.length - 1].y, label: '2. ENTRY' }
        : undefined,
      color: '#ff9848',
    };
  }

  // 2B. MOON TRANSLUNAR INJECTION (TLI)
  if (targetId === 'moon') {
    const epochNow = state.missionStartEpochSec + state.time;
    const moonPos = getBodyWorldPosEarthRel('moon', epochNow);
    const moonAng = Math.atan2(moonPos.y, moonPos.x);
    const moonDist = Math.hypot(moonPos.x, moonPos.y) || 384_400_000;
    const tliOrbAng =
      nav.phase === 'BURNING' || nav.phase === 'BURN_START'
        ? shipPosAng
        : moonAng - proSign * 2.24;

    if (!nav.transferBurnDone) {
      const { pts, arrows } = sampleHohmannHalfEllipse(r, moonDist, tliOrbAng, 72, false);
      const endPt = pts[pts.length - 1] ?? moonPos;
      const aTli = (r + moonDist) * 0.5;
      const vTli = Math.sqrt(Math.max(0, EARTH_MU * (2 / r - 1 / aTli)));
      const vHere = Math.sqrt(EARTH_MU / r);
      const dvTli = nav.remainingDvMs > 1 ? nav.remainingDvMs : Math.abs(vTli - vHere);
      return {
        points: pts,
        closed: false,
        arrows,
        burnNode: {
          x: r * Math.cos(tliOrbAng),
          y: r * Math.sin(tliOrbAng),
          label: `1. TLI ${Math.round(dvTli)}m/s`,
        },
        arrivalNode: {
          x: endPt.x,
          y: endPt.y,
          label: '2. MOON INTERCEPT',
        },
        color: '#38e0ff',
      };
    } else {
      // Transfer locked: mark intercept near Moon
      const apAng = orbit.argPeriapsis + Math.PI;
      const apR = Math.min(moonDist * 1.08, EARTH_R + Math.max(state.altitude, orbit.ap));
      return {
        points: [],
        closed: false,
        arrows: [],
        arrivalNode: {
          x: apR * Math.cos(apAng),
          y: apR * Math.sin(apAng),
          label: 'MOON ENCOUNTER',
        },
        color: '#48f090',
      };
    }
  }

  // 2C. INTERPLANETARY ESCAPE (MARS, VENUS, JUPITER, OUTER WORLDS)
  const targetBody = BODY_MAP[targetId];
  const bodyName = (targetBody?.name ?? targetId).toUpperCase();
  const rootPlanetId =
    targetBody?.parentId && targetBody.parentId !== 'sun' ? targetBody.parentId : targetId;
  const extraEscapeDv =
    rootPlanetId === 'venus'
      ? 350
      : rootPlanetId === 'mars'
      ? 520
      : rootPlanetId === 'mercury'
      ? 1100
      : rootPlanetId === 'jupiter'
      ? 1450
      : 1950;
  const vTargetEsc = Math.sqrt((2 * EARTH_MU) / r) + extraEscapeDv;
  const vHereEsc = Math.sqrt(EARTH_MU / r);
  const dvEsc = nav.remainingDvMs > 1 ? nav.remainingDvMs : Math.max(0, vTargetEsc - vHereEsc);
  const tx = -proSign * Math.sin(shipPosAng);
  const ty = proSign * Math.cos(shipPosAng);
  const escOrb = computeOrbit(state.x, state.y, tx * vTargetEsc, ty * vTargetEsc);
  const escTraj = sampleOrbitTrajectory(
    state.x,
    state.y,
    tx * vTargetEsc,
    ty * vTargetEsc,
    escOrb,
    Math.max(EARTH_R * 24, r * 14),
    72
  );
  // Keep forward half starting from ship position
  let closestIdx = 0;
  let bestD = Infinity;
  for (let i = 0; i < escTraj.points.length; i++) {
    const d = Math.hypot(escTraj.points[i].x - state.x, escTraj.points[i].y - state.y);
    if (d < bestD) {
      bestD = d;
      closestIdx = i;
    }
  }
  const fwdPts = escTraj.points.slice(closestIdx);
  const arrows: Array<{ x: number; y: number; dx: number; dy: number }> = [];
  for (const frac of [0.25, 0.55, 0.85]) {
    const idx = Math.floor(frac * (fwdPts.length - 2));
    if (idx >= 0 && idx + 1 < fwdPts.length) {
      arrows.push({
        x: fwdPts[idx].x,
        y: fwdPts[idx].y,
        dx: fwdPts[idx + 1].x - fwdPts[idx].x,
        dy: fwdPts[idx + 1].y - fwdPts[idx].y,
      });
    }
  }
  const endPt = fwdPts[fwdPts.length - 1];
  return {
    points: nav.transferBurnDone ? [] : fwdPts,
    closed: false,
    arrows: nav.transferBurnDone ? [] : arrows,
    burnNode: nav.transferBurnDone
      ? undefined
      : {
          x: state.x,
          y: state.y,
          label: `1. ESCAPE ${Math.round(dvEsc)}m/s`,
        },
    arrivalNode: endPt
      ? { x: endPt.x, y: endPt.y, label: `→ ${bodyName}` }
      : undefined,
    color: '#38e0ff',
  };
}

/**
 * One-click smart warp to skip the in-between coasting or burning time right up to the next pilot task.
 */
export function engageSmartNavWarp(state: FlightState): void {
  if (state.program !== 'NAV_GUIDE' || !state.navGuide) return;
  const nav = state.navGuide;
  if (nav.requiresPilotTask) {
    state.warp = 1;
    return;
  }
  if (nav.phase === 'BURNING' || nav.phase === 'CIRC_BURNING') {
    if (state.warp > 1) {
      state.warp = 1;
      return;
    }
    if (state.altitude < EARTH_ATM_HEIGHT) {
      state.warp = 4;
      return;
    }
    const estS = nav.estBurnRemainingS ?? 0;
    if (estS > 6_500) {
      state.warp = 100_000;
    } else if (estS > 1_000) {
      state.warp = 10_000;
    } else if (estS > 300) {
      state.warp = 1_000;
    } else if (estS > 100) {
      state.warp = 500;
    } else if (estS > 40) {
      state.warp = 100;
    } else if (estS > 16) {
      state.warp = 50;
    } else if (estS > 7) {
      state.warp = 10;
    } else if (estS > 3) {
      state.warp = 4;
    } else if (estS > 1.3) {
      state.warp = 2;
    } else {
      state.warp = 1;
    }
    return;
  }
  if (nav.phase === 'COAST_WINDOW' || nav.phase === 'COAST_ARRIVAL') {
    if (state.warp > 1) {
      state.warp = 1;
      return;
    }
    if (state.altitude < EARTH_ATM_HEIGHT) {
      state.warp = 4;
      return;
    }
    const t = nav.timeToNodeS;
    if (t <= 0) {
      state.warp = 1000;
    } else if (t > 60_000) {
      state.warp = 100_000;
    } else if (t > 12_000) {
      state.warp = 10_000;
    } else if (t > 2_800) {
      state.warp = 1_000;
    } else if (t > 650) {
      state.warp = 500;
    } else if (t > 200) {
      state.warp = 100;
    } else if (t > 55) {
      state.warp = 50;
    } else if (t > 16) {
      state.warp = 10;
    } else if (t > 4) {
      state.warp = 4;
    } else if (t > 1.5) {
      state.warp = 2;
    } else {
      state.warp = 1;
    }
  }
}

function updateGuidedNav(
  state: FlightState,
  campaign: CampaignState,
  orbit: OrbitData,
  r: number,
  alt: number,
  speed: number,
  localPrograde: number,
  atmPressure: number
): number | null {
  const nav = state.navGuide;
  if (!nav) {
    state.program = 'IDLE';
    return null;
  }

  const proAngle = localPrograde;
  const retAngle = wrapAngle(localPrograde + Math.PI);
  const shipPosAng = Math.atan2(state.y, state.x);
  const thetaNow = Math.atan2(state.x, state.y);
  const curLocalAngle = wrapAngle(state.ang - thetaNow);
  const proSign = orbit.progradeSign >= 0 ? 1 : -1;
  const aMax = Math.max(1.2, computeMaxActiveStageAccel(state, campaign, atmPressure));
  const nextStage = getNextStageAction(state);

  const forwardAngleTo = (targetOrbAng: number): number => {
    let diff = (targetOrbAng - shipPosAng) * proSign;
    while (diff < 0) diff += Math.PI * 2;
    while (diff >= Math.PI * 2) diff -= Math.PI * 2;
    return diff;
  };

  const headingErrDeg = (targetLocalAngle: number): number =>
    Math.abs((wrapAngle(targetLocalAngle - curLocalAngle) * 180) / Math.PI);

  const estBurnSec = (dvMs: number): number => {
    const effA = Math.max(0.4, aMax * Math.max(0.15, state.throttle > 0.05 ? state.throttle : 1));
    return Math.max(0, dvMs / effA);
  };

  // Check if current stage has an ignited engine with fuel ready to burn
  const segs = getSegmentIds(state.parts);
  const maxSeg = segs.length > 0 ? Math.max(...segs) : 0;
  let hasLiveEngineWithFuel = false;
  let stageTankFuel = 0;
  state.parts.forEach((p, idx) => {
    if (segs[idx] !== maxSeg) return;
    const def = PART_MAP[p.partId];
    if (def?.category === 'tank' || (p.maxFuelKg > 0 && (def?.thrustVacKn ?? 0) <= 0)) {
      stageTankFuel += p.fuelKg;
    }
    for (const rd of p.radials) {
      if (!rd.jettisoned && (PART_MAP[rd.partId]?.category === 'tank' || (rd.maxFuelKg > 0 && (PART_MAP[rd.partId]?.thrustVacKn ?? 0) <= 0))) {
        stageTankFuel += rd.fuelKg;
      }
    }
  });
  state.parts.forEach((p, idx) => {
    if (segs[idx] !== maxSeg) return;
    const def = PART_MAP[p.partId];
    if (def && (def.thrustVacKn ?? 0) > 0 && p.on && !p.failed) {
      const fuel = p.maxFuelKg > 0 ? p.fuelKg : stageTankFuel;
      if (fuel > 0.5) hasLiveEngineWithFuel = true;
    }
    for (const rd of p.radials) {
      if (rd.jettisoned || rd.failed || !rd.on) continue;
      const rDef = PART_MAP[rd.partId];
      if (rDef && (rDef.thrustVacKn ?? 0) > 0 && rDef.propellant !== 'monoprop') {
        const fuel = rd.maxFuelKg > 0 ? rd.fuelKg : stageTankFuel;
        if (fuel > 0.5) hasLiveEngineWithFuel = true;
      }
    }
  });

  const canStageForPropulsion =
    nextStage.action !== 'none' &&
    nextStage.action !== 'chute' &&
    state.parts.some(
      (p) =>
        (PART_MAP[p.partId]?.thrustVacKn ?? 0) > 0 ||
        p.radials.some((rd) => !rd.jettisoned && (PART_MAP[rd.partId]?.thrustVacKn ?? 0) > 0)
    );

  const setTask = (
    phase: NavGuideState['phase'],
    requiresPilotTask: boolean,
    taskKey: string,
    desiredLocalAngle: number | null,
    headingLabel: string,
    directiveTitle: string,
    directiveDetail: string,
    actionHint: string,
    remainingDvMs = 0,
    timeToNodeS = 0,
    opts?: {
      estBurnRemainingS?: number;
      nextTaskLabel?: string;
      dropWarpOnce?: boolean;
    }
  ) => {
    nav.phase = phase;
    nav.requiresPilotTask = requiresPilotTask;
    nav.taskKey = taskKey;
    nav.desiredLocalAngle = desiredLocalAngle;
    nav.headingLabel = headingLabel;
    nav.directiveTitle = directiveTitle;
    nav.directiveDetail = directiveDetail;
    nav.actionHint = actionHint;
    nav.remainingDvMs = Math.max(0, remainingDvMs);
    if (remainingDvMs > nav.totalBurnDvMs) {
      nav.totalBurnDvMs = remainingDvMs;
    }
    nav.timeToNodeS = Math.max(0, timeToNodeS);
    nav.estBurnRemainingS = opts?.estBurnRemainingS;
    nav.nextTaskLabel = opts?.nextTaskLabel;
    state.programPhase = `${nav.label} · ${directiveTitle}`;

    if (requiresPilotTask || opts?.dropWarpOnce) {
      if (nav.lastSlowdownTaskKey !== taskKey) {
        nav.lastSlowdownTaskKey = taskKey;
        if (state.warp > 1) {
          state.warp = 1;
        }
        soundEngine.playClick(920);
        addLog(state, `CO-PILOT TASK: ${directiveTitle} (${actionHint})`, 'info');
      } else if (requiresPilotTask && state.warp > 1) {
        state.warp = 1;
      }
    }
  };

  // TASK PRIORITY 1: Burst sealed probe/lander cylindrical shell once safely in space
  if (state.fairingState === 'sealed' && alt >= EARTH_ATM_HEIGHT) {
    const spans = getPayloadFairingSpans(state.parts);
    const hasLander = spans.some((s) => s.hasLander);
    const hasProbe = spans.some((s) => s.hasProbe);
    const shellName = hasLander && hasProbe ? 'PAYLOAD' : hasLander ? 'LANDER' : 'PROBE';
    setTask(
      'PREP_SHELL',
      true,
      'prep_shell',
      proAngle,
      'PROGRADE',
      `BURST ${shellName} SHELL`,
      `IN SPACE (>100 KM) — RELEASE CYLINDER SHELL BEFORE MANEUVER`,
      'PRESS [F]'
    );
    return proAngle;
  }

  // TASK PRIORITY 2: Decouple spent/empty booster stage proactively whenever propulsion stages remain
  if (
    !hasLiveEngineWithFuel &&
    canStageForPropulsion &&
    nav.phase !== 'COMPLETE' &&
    nav.phase !== 'READY_ACTION'
  ) {
    setTask(
      'STAGE_NOW',
      true,
      `stage_prep_${state.parts.length}`,
      proAngle,
      'HOLD ATTITUDE',
      'DECOUPLE SPENT STAGE',
      `STAGE EMPTY — ${nextStage.label} TO IGNITE NEXT ENGINE`,
      'PRESS [SPACE]'
    );
    return proAngle;
  }

  // ==========================================================================
  // DESTINATION TYPE 1: CUSTOM CLICKED ORBIT POINT AROUND EARTH
  // ==========================================================================
  if (nav.kind === 'custom_orbit') {
    const targetAltM = nav.targetAltM ?? 300_000;
    const rTarget = EARTH_R + targetAltM;
    const tol = Math.max(20_000, targetAltM * 0.065);
    const targetAng =
      nav.targetWorldX !== undefined && nav.targetWorldY !== undefined
        ? Math.atan2(nav.targetWorldY, nav.targetWorldX)
        : shipPosAng + Math.PI;
    const burnOrbAng = targetAng + Math.PI;
    nav.burnNodeWorldX = r * Math.cos(burnOrbAng);
    nav.burnNodeWorldY = r * Math.sin(burnOrbAng);

    const raising = nav.maneuverKind !== 'lower';

    // Check if orbit is already at target altitude (both Ap & Pe within tolerance, or circularization finished!)
    const orbitMatched =
      !orbit.escaping &&
      ((Math.abs(orbit.ap - targetAltM) <= tol && Math.abs(orbit.pe - targetAltM) <= tol) ||
        (nav.transferBurnDone &&
          (raising
            ? orbit.pe >= Math.min(targetAltM, alt) - tol &&
              orbit.pe >= targetAltM - tol * 1.35 &&
              Math.abs(orbit.ap - orbit.pe) <= Math.max(tol * 2.5, targetAltM * 0.16)
            : orbit.ap <= Math.max(targetAltM, alt) + tol &&
              orbit.ap <= targetAltM + tol * 1.35 &&
              Math.abs(orbit.ap - orbit.pe) <= Math.max(tol * 2.5, targetAltM * 0.16))));

    if (orbitMatched) {
      if (state.throttle > 0.02) {
        setTask(
          'CUT_THROTTLE',
          true,
          'custom_cut_done',
          proAngle,
          'PROGRADE',
          'TURN OFF THRUST NOW!',
          `TARGET ${nav.label} REACHED — CUT ENGINES`,
          'PRESS [X]'
        );
        return proAngle;
      }
      setTask(
        'COMPLETE',
        false,
        'custom_complete',
        proAngle,
        'PROGRADE',
        `${nav.label} ACHIEVED!`,
        `AP ${fmtAltBrief(orbit.ap)} · PE ${fmtAltBrief(orbit.pe)} — CLICK ANY NEW TARGET ON MAP`,
        'ORBIT LOCKED',
        0,
        0,
        { dropWarpOnce: true }
      );
      return proAngle;
    }

    if (!nav.transferBurnDone) {
      const transferMargin = Math.min(8_000, tol * 0.25);
      const transferTargetReached = raising
        ? orbit.escaping || orbit.ap >= targetAltM - transferMargin
        : !orbit.escaping && orbit.pe <= targetAltM + transferMargin;

      if (transferTargetReached) {
        nav.transferBurnDone = true;
        nav.totalBurnDvMs = 0;
        if (state.throttle > 0.02) {
          setTask(
            'CUT_THROTTLE',
            true,
            'custom_cut_transfer',
            raising ? proAngle : retAngle,
            raising ? 'PROGRADE' : 'RETROGRADE',
            'TURN OFF THRUST NOW!',
            `TRANSFER ${raising ? 'AP' : 'PE'} SET TO ${fmtAltBrief(targetAltM)} · CUT ENGINE TO COAST`,
            'PRESS [X]'
          );
          return raising ? proAngle : retAngle;
        }
      } else {
        const aTrans = (r + rTarget) * 0.5;
        const vTrans = Math.sqrt(Math.max(0, EARTH_MU * (2 / r - 1 / aTrans)));
        const dvNeed = Math.max(10, Math.abs(vTrans - speed));
        const burnAng = raising ? proAngle : retAngle;
        const headLbl = raising ? 'PROGRADE' : 'RETROGRADE';
        const angDiff = forwardAngleTo(burnOrbAng);
        const periodS = isFinite(orbit.period) && orbit.period > 0 ? orbit.period : 5400;
        const tNode = (angDiff / (Math.PI * 2)) * periodS;
        const leadSec = Math.min(260, Math.max(25, (dvNeed / aMax) * 0.6));

        if (state.throttle <= 0.02 && angDiff > 0.36 && tNode > leadSec && angDiff < Math.PI * 1.82) {
          setTask(
            'COAST_WINDOW',
            false,
            'custom_coast_node',
            burnAng,
            headLbl,
            `COAST TO BURN NODE`,
            `AUTO-HOLDING ${headLbl} · WARP OK — AUTO-STOPS AT 1x FOR IGNITION`,
            `SKIP TO BURN`,
            dvNeed,
            tNode,
            { nextTaskLabel: 'TURN ON THRUST' }
          );
          return burnAng;
        }

        if (state.throttle < 0.08) {
          const errDeg = headingErrDeg(burnAng);
          setTask(
            'BURN_START',
            true,
            'custom_burn_start',
            burnAng,
            headLbl,
            errDeg > 18 ? `ALIGNING TO ${headLbl}...` : `TURN ON THRUST (${headLbl})`,
            errDeg > 18
              ? `AUTOPILOT TURNING NOSE (${Math.round(errDeg)}° LEFT) — THEN TURN ON THRUST`
              : `ALIGNED ${headLbl} · ${raising ? 'RAISE AP' : 'LOWER PE'} TO ${fmtAltBrief(targetAltM)} · ΔV ${Math.round(dvNeed)} m/s`,
            errDeg > 18 ? 'ALIGNING...' : 'PRESS [Z] / [SHIFT]',
            dvNeed,
            0
          );
        } else {
          // ENGINE IS ON -> IN-BETWEEN PHASE! Pilot may warp across the full space ladder (up to 100Kx); computer auto-stops at 1x to cut engine!
          const remS = estBurnSec(dvNeed);
          setTask(
            'BURNING',
            false,
            'custom_burning',
            burnAng,
            headLbl,
            `BURNING TO ${fmtAltBrief(targetAltM)}`,
            `${raising ? 'AP' : 'PE'} ${fmtAltBrief(raising ? orbit.ap : orbit.pe)} / ${fmtAltBrief(targetAltM)} · WARP OK — AUTO-STOPS AT 1x TO CUT ENGINE`,
            'WARP BURN OK',
            dvNeed,
            remS,
            { estBurnRemainingS: remS, nextTaskLabel: 'TURN OFF THRUST' }
          );
        }
        return burnAng;
      }
    }

    // Phase 2: Coast to Ap (if raising) or Pe (if lowering) and Circularize!
    const tToNode = raising ? orbit.timeToAp : orbit.timeToPe;
    const nodeR = EARTH_R + (raising ? Math.max(alt, orbit.ap) : Math.max(EARTH_ATM_HEIGHT, orbit.pe));
    const vCircHere = Math.sqrt(EARTH_MU / Math.max(EARTH_R + 100_000, r));
    const vCircNode = Math.sqrt(EARTH_MU / nodeR);
    const vAtNode =
      !orbit.escaping && orbit.semiMajor > 0
        ? Math.sqrt(Math.max(0, EARTH_MU * (2 / nodeR - 1 / orbit.semiMajor)))
        : speed;
    const alreadyAtCircNode =
      nav.phase === 'CIRC_START' ||
      nav.phase === 'CIRC_BURNING' ||
      (nav.phase === 'CUT_THROTTLE' && nav.taskKey === 'custom_cut_done');
    const dvCirc = alreadyAtCircNode
      ? Math.max(4, Math.abs(vCircHere - speed))
      : Math.max(10, Math.abs(vCircNode - vAtNode));
    const circAng = raising ? proAngle : retAngle;
    const circHead = raising ? 'PROGRADE' : 'RETROGRADE';
    const leadTime = Math.min(240, Math.max(12, (dvCirc / aMax) * 0.55));
    const periodOrDefault = isFinite(orbit.period) && orbit.period > 0 ? orbit.period : 5400;
    const justPassedNode = tToNode > periodOrDefault - 18;
    const nearNode =
      alreadyAtCircNode ||
      tToNode <= leadTime ||
      justPassedNode;

    if (!nearNode) {
      if (state.throttle > 0.02) {
        setTask(
          'CUT_THROTTLE',
          true,
          'custom_cut_coast',
          circAng,
          circHead,
          'TURN OFF THRUST TO COAST!',
          `COAST TO ${raising ? 'APOAPSIS' : 'PERIAPSIS'} (T-${fmtCountdownBrief(tToNode)}) BEFORE CIRCULARIZING`,
          'PRESS [X]',
          dvCirc,
          tToNode
        );
        return circAng;
      }
      setTask(
        'COAST_ARRIVAL',
        false,
        'custom_coast_circ',
        circAng,
        circHead,
        `COASTING TO ${raising ? 'APOAPSIS' : 'PERIAPSIS'}`,
        `AUTO-HOLDING ${circHead} · WARP OK — AUTO-STOPS AT 1x FOR CIRCULARIZATION`,
        'SKIP COAST',
        dvCirc,
        tToNode,
        { nextTaskLabel: 'TURN ON THRUST (CIRC)' }
      );
      return circAng;
    }

    // At circularization node!
    if (state.throttle < 0.08) {
      const errDeg = headingErrDeg(circAng);
      setTask(
        'CIRC_START',
        true,
        'custom_circ_start',
        circAng,
        circHead,
        errDeg > 18 ? `ALIGNING TO ${circHead}...` : `TURN ON THRUST (CIRCULARIZE)`,
        errDeg > 18
          ? `AUTOPILOT TURNING NOSE (${Math.round(errDeg)}° LEFT) — THEN TURN ON THRUST`
          : `AT ${raising ? 'AP' : 'PE'} · THRUST ${circHead} TO LOCK ${nav.label} · ΔV ${Math.round(dvCirc)} m/s`,
        errDeg > 18 ? 'ALIGNING...' : 'PRESS [Z] / [SHIFT]',
        dvCirc,
        0
      );
    } else {
      const remS = estBurnSec(dvCirc);
      setTask(
        'CIRC_BURNING',
        false,
        'custom_circ_burning',
        circAng,
        circHead,
        `CIRCULARIZING AT ${nav.label}`,
        `PE ${fmtAltBrief(orbit.pe)} · AP ${fmtAltBrief(orbit.ap)} · WARP OK — AUTO-STOPS AT 1x TO CUT ENGINE`,
        'WARP BURN OK',
        dvCirc,
        remS,
        { estBurnRemainingS: remS, nextTaskLabel: 'TURN OFF THRUST' }
      );
    }
    return circAng;
  }

  // ==========================================================================
  // DESTINATION TYPE 2: CELESTIAL BODY (EARTH RETURN / MOON / PLANETS)
  // ==========================================================================
  const targetId = nav.targetBodyId ?? 'moon';

  // --- CASE 2A: EARTH RETURN / DEORBIT ---
  if (targetId === 'earth') {
    const payloadEnd = findPayloadEndIndex(state.parts);
    const hasLowerStageAttached =
      state.parts.slice(payloadEnd + 1).some((p) => PART_MAP[p.partId]?.subtype === 'decoupler') &&
      state.parts.slice(payloadEnd + 1).some((p) => PART_MAP[p.partId]?.category === 'tank' || PART_MAP[p.partId]?.category === 'engine');

    if (orbit.pe <= 24_000 && !orbit.escaping) {
      if (state.throttle > 0.02) {
        setTask(
          'CUT_THROTTLE',
          true,
          'earth_cut_deorbit',
          retAngle,
          'RETROGRADE',
          'TURN OFF THRUST — DEORBIT SET!',
          `PERIAPSIS AT ${fmtAltBrief(orbit.pe)} · CUT ENGINES FOR REENTRY`,
          'PRESS [X]'
        );
        return retAngle;
      }
      if (alt > EARTH_ATM_HEIGHT + 12_000 && hasLowerStageAttached) {
        setTask(
          'STAGE_NOW',
          true,
          `earth_decouple_${state.parts.length}`,
          retAngle,
          'RETROGRADE (SHIELD)',
          'DECOUPLE LOWER STAGE FOR REENTRY',
          'SHED SERVICE MODULE / BOOSTERS BEFORE ATMOSPHERIC ENTRY',
          'PRESS [SPACE]'
        );
        return retAngle;
      }
      if (alt < 12_000 && state.chuteState === 'stowed') {
        setTask(
          'READY_ACTION',
          true,
          'earth_chute',
          retAngle,
          'RETROGRADE',
          'DEPLOY RECOVERY PARACHUTE!',
          `ALTITUDE ${fmtAltBrief(alt)} · OPEN CHUTE FOR SAFE TOUCHDOWN`,
          'PRESS [P]'
        );
        return retAngle;
      }
      if (state.chuteState === 'semi' || state.chuteState === 'full') {
        setTask(
          'COMPLETE',
          false,
          'earth_chute_done',
          retAngle,
          'CANOPY DESCENT',
          'PARACHUTE DEPLOYED — FLOATING HOME',
          'CHUTE OPEN · AUTO-WARP 50x DESCENT TO TOUCHDOWN',
          'LANDING',
          0,
          0
        );
        return retAngle;
      }
      setTask(
        'COAST_ARRIVAL',
        false,
        'earth_reentry_coast',
        retAngle,
        'RETROGRADE (SHIELD)',
        alt > EARTH_ATM_HEIGHT ? 'COASTING TO REENTRY' : 'REENTRY DESCENT',
        alt > EARTH_ATM_HEIGHT
          ? `PE ${fmtAltBrief(orbit.pe)} · HEAT SHIELD LOCKED RETROGRADE · WARP OK`
          : `HOLDING HEAT SHIELD RETROGRADE · AUTO-STOPS AT 1x BELOW 12 KM FOR CHUTE`,
        alt > EARTH_ATM_HEIGHT ? 'SKIP TO ENTRY' : 'DESCENDING',
        0,
        alt > EARTH_ATM_HEIGHT ? orbit.timeToPe : Math.max(1, (alt - 12_000) / Math.max(40, Math.abs(state.verticalSpeed))),
        { nextTaskLabel: alt > EARTH_ATM_HEIGHT && hasLowerStageAttached ? 'DECOUPLE STAGE' : 'DEPLOY CHUTE' }
      );
      return retAngle;
    }

    const rTargetPe = EARTH_R + 18_000;
    const aDeo = (r + rTargetPe) * 0.5;
    const vDeo = Math.sqrt(Math.max(0, EARTH_MU * (2 / r - 1 / aDeo)));
    const dvNeed = Math.max(20, speed - vDeo);

    if (state.throttle < 0.08) {
      const errDeg = headingErrDeg(retAngle);
      setTask(
        'BURN_START',
        true,
        'earth_deorbit_start',
        retAngle,
        'RETROGRADE',
        errDeg > 18 ? 'ALIGNING TO RETROGRADE...' : 'TURN ON THRUST (DEORBIT)',
        errDeg > 18
          ? `AUTOPILOT SWINGING RETROGRADE (${Math.round(errDeg)}° LEFT) — THEN TURN ON THRUST`
          : `ALIGNED RETROGRADE · DROP PE BELOW 24 KM · ΔV ${Math.round(dvNeed)} m/s`,
        errDeg > 18 ? 'ALIGNING...' : 'PRESS [Z] / [SHIFT]',
        dvNeed
      );
    } else {
      const remS = estBurnSec(dvNeed);
      setTask(
        'BURNING',
        false,
        'earth_deorbit_burn',
        retAngle,
        'RETROGRADE',
        'DEORBIT BURNING',
        `PE ${fmtAltBrief(orbit.pe)} → 18 KM · WARP OK — AUTO-STOPS AT 1x TO CUT ENGINE`,
        'WARP BURN OK',
        dvNeed,
        remS,
        { estBurnRemainingS: remS, nextTaskLabel: 'TURN OFF THRUST' }
      );
    }
    return retAngle;
  }

  // --- CASE 2B: MOON TRANSLUNAR INJECTION (TLI) ---
  if (targetId === 'moon') {
    const epochNow = state.missionStartEpochSec + state.time;
    const moonPos = getBodyWorldPosEarthRel('moon', epochNow);
    const moonAng = Math.atan2(moonPos.y, moonPos.x);
    const moonDist = Math.hypot(moonPos.x, moonPos.y) || 384_400_000;
    const tliOrbAng = moonAng - proSign * 2.24;
    nav.burnNodeWorldX = r * Math.cos(tliOrbAng);
    nav.burnNodeWorldY = r * Math.sin(tliOrbAng);

    const tliLocked = state.reachedMoonEncounter || orbit.ap >= 325_000_000 || orbit.escaping;

    if (tliLocked) {
      nav.transferBurnDone = true;
      if (state.throttle > 0.02) {
        setTask(
          'CUT_THROTTLE',
          true,
          'moon_cut_tli',
          proAngle,
          'PROGRADE',
          'TURN OFF THRUST — TLI COMPLETE!',
          `LUNAR TRANSFER LOCKED (AP ${fmtAltBrief(orbit.ap)}) · CUT ENGINE NOW`,
          'PRESS [X]'
        );
        return proAngle;
      }

      if (state.reachedMoonEncounter || alt >= 240_000_000) {
        setTask(
          'READY_ACTION',
          true,
          'moon_commit_land',
          retAngle,
          'RETROGRADE (APPROACH)',
          'LUNAR ENCOUNTER REACHED!',
          'CLICK "COMMIT TO LUNAR LANDING ▶" ON LEFT PANEL TO DESCEND TO THE MOON',
          'COMMIT TO LUNAR LANDING'
        );
        return retAngle;
      }

      setTask(
        'COAST_ARRIVAL',
        false,
        'moon_coast_tli',
        proAngle,
        'PROGRADE',
        'COASTING TO THE MOON',
        `AP ${fmtAltBrief(orbit.ap)} · WARP OK — AUTO-STOPS AT 1x FOR LUNAR ENCOUNTER`,
        'SKIP TO MOON',
        0,
        orbit.timeToAp,
        { nextTaskLabel: 'COMMIT TO LUNAR LANDING' }
      );
      return proAngle;
    }

    const aTli = (r + moonDist) * 0.5;
    const vTli = Math.sqrt(Math.max(0, EARTH_MU * (2 / r - 1 / aTli)));
    const dvNeed = Math.max(40, vTli - speed);
    const angDiff = forwardAngleTo(tliOrbAng);
    const periodS = isFinite(orbit.period) && orbit.period > 0 ? orbit.period : 5400;
    const tNode = (angDiff / (Math.PI * 2)) * periodS;
    const leadSec = Math.min(320, Math.max(30, (dvNeed / aMax) * 0.55));

    if (state.throttle <= 0.02 && orbit.ap < 25_000_000 && angDiff > 0.42 && tNode > leadSec && angDiff < Math.PI * 1.8) {
      setTask(
        'COAST_WINDOW',
        false,
        'moon_coast_window',
        proAngle,
        'PROGRADE (TLI)',
        'COASTING TO MOON TLI NODE',
        `AUTO-HOLDING PROGRADE · WARP OK — AUTO-STOPS AT 1x FOR TLI IGNITION`,
        'SKIP TO TLI NODE',
        dvNeed,
        tNode,
        { nextTaskLabel: 'TURN ON THRUST (TLI)' }
      );
      return proAngle;
    }

    if (state.throttle < 0.08) {
      const errDeg = headingErrDeg(proAngle);
      setTask(
        'BURN_START',
        true,
        'moon_tli_start',
        proAngle,
        'PROGRADE (TLI)',
        errDeg > 18 ? 'ALIGNING TO PROGRADE...' : 'TURN ON THRUST — MOON TLI!',
        errDeg > 18
          ? `AUTOPILOT ALIGNING PROGRADE (${Math.round(errDeg)}° LEFT) — THEN TURN ON THRUST`
          : `ALIGNED FOR LUNAR INJECTION · TARGET AP 384 Mm · ΔV ${Math.round(dvNeed)} m/s`,
        errDeg > 18 ? 'ALIGNING...' : 'PRESS [Z] / [SHIFT]',
        dvNeed
      );
    } else {
      const remS = estBurnSec(dvNeed);
      setTask(
        'BURNING',
        false,
        'moon_tli_burning',
        proAngle,
        'PROGRADE (TLI)',
        'LUNAR INJECTION BURN',
        `AP ${fmtAltBrief(orbit.ap)} → 340+ Mm · WARP OK — AUTO-STOPS AT 1x TO CUT ENGINE`,
        'WARP BURN OK',
        dvNeed,
        remS,
        { estBurnRemainingS: remS, nextTaskLabel: 'TURN OFF THRUST' }
      );
    }
    return proAngle;
  }

  // --- CASE 2C: INTERPLANETARY TARGET (MARS, VENUS, JUPITER, OUTER WORLDS) ---
  const targetBody = BODY_MAP[targetId];
  const bodyName = (targetBody?.name ?? targetId).toUpperCase();
  const rootPlanetId =
    targetBody?.parentId && targetBody.parentId !== 'sun' ? targetBody.parentId : targetId;
  const extraEscapeDv =
    rootPlanetId === 'venus'
      ? 350
      : rootPlanetId === 'mars'
      ? 520
      : rootPlanetId === 'mercury'
      ? 1100
      : rootPlanetId === 'jupiter'
      ? 1450
      : 1950;
  const vEscapeHere = Math.sqrt((2 * EARTH_MU) / r);
  const vTargetEsc = vEscapeHere + extraEscapeDv;
  const encountered =
    (rootPlanetId === 'mars' && state.reachedMarsEncounter) ||
    (rootPlanetId === 'venus' && state.reachedVenusEncounter) ||
    (rootPlanetId === 'jupiter' && state.reachedJupiterEncounter);

  if (encountered) {
    if (state.throttle > 0.02) {
      setTask(
        'CUT_THROTTLE',
        true,
        `ip_cut_enc_${targetId}`,
        proAngle,
        'PROGRADE',
        'TURN OFF THRUST — ENCOUNTER!',
        `${bodyName} ENCOUNTER REACHED · CUT ENGINES`,
        'PRESS [X]'
      );
      return proAngle;
    }
    setTask(
      'READY_ACTION',
      true,
      `ip_ready_${targetId}`,
      retAngle,
      'RETROGRADE',
      `${bodyName} ENCOUNTER REACHED!`,
      rootPlanetId === 'mars' || rootPlanetId === 'venus'
        ? `CLICK "COMMIT TO ${bodyName} LANDING/DESCENT ▶" ON LEFT PANEL`
        : `${bodyName} FLYBY DATA ACQUIRED — MISSION OBJECTIVE COMPLETE`,
      rootPlanetId === 'mars' || rootPlanetId === 'venus' ? 'COMMIT TO DESCENT' : 'FLYBY COMPLETE'
    );
    return retAngle;
  }

  const escapeAchieved = orbit.escaping && (speed >= vTargetEsc - 80 || alt > 80_000_000);
  if (escapeAchieved) {
    nav.transferBurnDone = true;
    if (state.throttle > 0.02) {
      setTask(
        'CUT_THROTTLE',
        true,
        `ip_cut_${targetId}`,
        proAngle,
        'PROGRADE',
        'TURN OFF THRUST — TRANSFER SET!',
        `INTERPLANETARY TRAJECTORY TO ${bodyName} LOCKED · CUT ENGINE`,
        'PRESS [X]'
      );
      return proAngle;
    }
    setTask(
      'COAST_ARRIVAL',
      false,
      `ip_coast_${targetId}`,
      proAngle,
      'PROGRADE',
      `CRUISING TO ${bodyName}`,
      `ESCAPE LOCKED · WARP OK — AUTO-STOPS AT 1x AT ${bodyName} ENCOUNTER`,
      'SKIP CRUISE',
      0,
      0,
      { nextTaskLabel: `${bodyName} ENCOUNTER` }
    );
    return proAngle;
  }

  const dvNeed = Math.max(50, vTargetEsc - speed);
  if (state.throttle < 0.08) {
    const errDeg = headingErrDeg(proAngle);
    setTask(
      'BURN_START',
      true,
      `ip_burn_start_${targetId}`,
      proAngle,
      'PROGRADE (ESCAPE)',
      errDeg > 18 ? 'ALIGNING TO PROGRADE...' : `TURN ON THRUST → ${bodyName}`,
      errDeg > 18
        ? `AUTOPILOT ALIGNING PROGRADE (${Math.round(errDeg)}° LEFT) — THEN TURN ON THRUST`
        : `ALIGNED PROGRADE · ACCELERATE PAST EARTH ESCAPE · ΔV ${Math.round(dvNeed)} m/s`,
      errDeg > 18 ? 'ALIGNING...' : 'PRESS [Z] / [SHIFT]',
      dvNeed
    );
  } else {
    const remS = estBurnSec(dvNeed);
    setTask(
      'BURNING',
      false,
      `ip_burning_${targetId}`,
      proAngle,
      'PROGRADE (ESCAPE)',
      `ESCAPE BURN → ${bodyName}`,
      `SPD ${(speed / 1000).toFixed(2)} / ${(vTargetEsc / 1000).toFixed(2)} km/s · WARP OK — AUTO-STOPS AT 1x TO CUT ENGINE`,
      'WARP BURN OK',
      dvNeed,
      remS,
      { estBurnRemainingS: remS, nextTaskLabel: 'TURN OFF THRUST' }
    );
  }
  return proAngle;
}

function findParachutePart(
  state: FlightState
): { partId: string; variant: PartVariant } | null {
  for (const p of state.parts) {
    if (PART_MAP[p.partId]?.subtype === 'parachute') {
      return { partId: p.partId, variant: p.variant };
    }
    for (const ip of p.internals ?? []) {
      if (PART_MAP[ip.partId]?.subtype === 'parachute') {
        return { partId: ip.partId, variant: ip.variant };
      }
    }
    for (const r of p.radials) {
      if (!r.jettisoned && PART_MAP[r.partId]?.subtype === 'parachute') {
        return { partId: r.partId, variant: r.variant };
      }
    }
  }
  return null;
}

export function deployParachute(
  state: FlightState,
  campaign: CampaignState,
  isAuto = false
): boolean {
  const chutePart = findParachutePart(state);
  if (state.chuteState !== 'stowed' || !chutePart) return false;

  if (state.altitude > EARTH_ATM_HEIGHT * 0.65) {
    if (!isAuto) setBanner(state, 'TOO HIGH FOR PARACHUTE (>65 KM)!');
    return false;
  }

  // Generous supersonic opening tolerance: only extreme hypersonic q tears a manual chute
  if (!isAuto && state.dynamicPressureKpa > 65 && state.speed > 950) {
    state.chuteState = 'torn';
    soundEngine.playCrash();
    setBanner(state, 'CHUTE TORN BY HYPERSONIC AIRFLOW!');
    addLog(state, 'PARACHUTE RIPPED OFF (EXTREME DYNAMIC PRESSURE)', 'danger');
    return false;
  }

  // Rare partial foul only under high manual stress (auto-chute always opens cleanly)
  if (
    !isAuto &&
    state.dynamicPressureKpa > 42 &&
    rollPartReliabilityFailure(state, chutePart.partId, chutePart.variant, campaign, 0.06)
  ) {
    state.chuteState = 'semi';
    soundEngine.playChute();
    setBanner(state, 'DROGUE DEPLOYED UNDER LOAD — MAIN WILL OPEN BELOW 3.5 KM!', 160);
    return true;
  }

  state.chuteState = state.altitude < 3_500 ? 'full' : 'semi';
  soundEngine.playChute();
  if (state.verticalSpeed < -0.5 && state.altitude > 100 && !state.chuteAutoWarpTriggered) {
    state.warp = 50;
    state.chuteAutoWarpTriggered = true;
  }
  setBanner(
    state,
    isAuto
      ? state.chuteState === 'full'
        ? 'AUTO-CHUTE: MAIN CANOPY DEPLOYED · 50x DESCENT!'
        : 'AUTO-CHUTE: DROGUE CANOPY DEPLOYED · 50x DESCENT!'
      : state.chuteState === 'full'
      ? 'MAIN RECOVERY PARACHUTES DEPLOYED · 50x DESCENT!'
      : 'DROGUE PARACHUTE DEPLOYED · 50x DESCENT!'
  );
  addLog(
    state,
    isAuto
      ? 'AUTO-CHUTE DEPLOYED · AUTO-WARP 50x ENGAGED'
      : 'RECOVERY PARACHUTE DEPLOYED · AUTO-WARP 50x ENGAGED',
    'success'
  );
  return true;
}

function computeMaxActiveStageAccel(
  state: FlightState,
  campaign: CampaignState,
  atmPressure: number
): number {
  const segs = getSegmentIds(state.parts);
  const maxSeg = Math.max(0, ...segs);
  let maxThrustKn = 0;

  state.parts.forEach((p, idx) => {
    if (segs[idx] !== maxSeg) return;
    const def = PART_MAP[p.partId];
    if (def && !p.failed && (def.thrustVacKn ?? 0) > 0 && def.propellant !== 'monoprop') {
      const st = getEffectivePartStats(p.partId, p.variant, campaign.partProgress[p.partId], campaign.doctrine);
      maxThrustKn += st.thrustVacKn + (st.thrustSlKn - st.thrustVacKn) * atmPressure;
    }
    for (const rd of p.radials) {
      if (rd.jettisoned || rd.failed) continue;
      const rDef = PART_MAP[rd.partId];
      if (rDef && (rDef.thrustVacKn ?? 0) > 0 && rDef.propellant !== 'monoprop') {
        const rst = getEffectivePartStats(rd.partId, rd.variant, campaign.partProgress[rd.partId], campaign.doctrine);
        maxThrustKn += rst.thrustVacKn + (rst.thrustSlKn - rst.thrustVacKn) * atmPressure;
      }
    }
  });

  return (maxThrustKn * 1000) / Math.max(100, state.massKg);
}

function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

export interface FlightInput {
  left: boolean;
  right: boolean;
  throttleUp: boolean;
  throttleDown: boolean;
}

export function stepFlight(
  state: FlightState,
  input: FlightInput,
  rawDt: number,
  campaign: CampaignState
): void {
  if (state.over) {
    if (state.exploded) {
      state.explosionTimer += rawDt;
      // Secondary lingering embers & rising smoke during first 1.6s of blast
      if (state.explosionTimer < 1.6 && state.particles.length < 180) {
        const a = Math.random() * Math.PI * 2;
        const sp = 18 + Math.random() * 55;
        state.particles.push({
          x: (Math.random() - 0.5) * 28,
          y: (Math.random() - 0.5) * 24,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 35,
          life: 0.7 + Math.random() * 0.6,
          maxLife: 1.3,
          size: 7 + Math.random() * 10,
          color: Math.random() < 0.45 ? '#ff7820' : '#3a4054',
          kind: Math.random() < 0.45 ? 'flame' : 'smoke',
        });
      }
    }
    for (const deb of state.debris) {
      deb.x += deb.vx * rawDt;
      deb.y += deb.vy * rawDt;
      deb.vy -= 28 * rawDt;
      deb.ang += deb.omega * rawDt;
      deb.age += rawDt;
    }
    for (const pt of state.particles) {
      pt.x += pt.vx * rawDt;
      pt.y += pt.vy * rawDt;
      if (pt.kind === 'smoke') {
        pt.vx *= 0.96;
        pt.vy = pt.vy * 0.96 - 14 * rawDt;
        pt.size += 7 * rawDt;
      } else if (pt.kind === 'spark') {
        pt.vy += 95 * rawDt;
      } else {
        pt.vx *= 0.95;
        pt.vy *= 0.95;
        pt.size = Math.max(2, pt.size - 4 * rawDt);
      }
      pt.life -= rawDt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - 1);
    soundEngine.stopThrust();
    return;
  }

  // Manual throttle input ALWAYS responds cleanly & releases autopilot throttle lock
  // (EXCEPT in NAV_GUIDE mode, where the pilot manually executes guided burns while the co-pilot holds heading!)
  if (input.throttleUp || input.throttleDown) {
    if (state.program !== 'IDLE' && state.program !== 'NAV_GUIDE') {
      state.program = 'IDLE';
      state.programPhase = 'MANUAL THROTTLE OVERRIDE';
    }
    if (input.throttleUp) state.throttle = Math.min(1, state.throttle + 0.72 * rawDt);
    if (input.throttleDown) state.throttle = Math.max(0, state.throttle - 0.72 * rawDt);
  }
  state.throttle = Math.max(0, Math.min(1, Number.isFinite(state.throttle) ? state.throttle : 0));

  const rNow = Math.hypot(state.x, state.y);
  const altNow = rNow - EARTH_R;

  const chuteFloating =
    (state.chuteState === 'semi' || state.chuteState === 'full') &&
    state.launched &&
    !state.landed &&
    state.thrustKn <= 0.5;

  // Guided Co-Pilot smart warp management:
  // - Active instant pilot tasks (Turn On Thrust, Turn Off Thrust, Decouple, Burst Shell, Chute) lock at 1x!
  // - In-between BURNING / CIRC_BURNING phases allow smooth burn warp across the full normal space ladder
  //   (1x, 2x, 4x, 10x, 50x, 100x, 500x, 1Kx, 10Kx, 100Kx) without cutting throttle, easing down cleanly before cutoff!
  // - In-between COAST phases allow up to 100Kx warp and automatically ease down before burn nodes!
  const nav = state.program === 'NAV_GUIDE' ? state.navGuide : null;
  const navTaskActiveNow = Boolean(nav?.requiresPilotTask);
  const navBurningNow = Boolean(
    nav && (nav.phase === 'BURNING' || nav.phase === 'CIRC_BURNING')
  );
  const navCoastingNow = Boolean(
    nav && (nav.phase === 'COAST_WINDOW' || nav.phase === 'COAST_ARRIVAL')
  );

  if (navTaskActiveNow) {
    if (state.warp > 1) state.warp = 1;
  } else if (navBurningNow && nav && altNow >= EARTH_ATM_HEIGHT) {
    const remS = nav.estBurnRemainingS ?? 60;
    const maxSafeBurnWarp =
      remS <= 1.2
        ? 1
        : remS <= 2.8
        ? 2
        : remS <= 6
        ? 4
        : remS <= 14
        ? 10
        : remS <= 35
        ? 50
        : remS <= 90
        ? 100
        : remS <= 260
        ? 500
        : remS <= 900
        ? 1_000
        : remS <= 6_000
        ? 10_000
        : 100_000;
    if (state.warp > maxSafeBurnWarp) {
      state.warp = maxSafeBurnWarp;
    }
    if (state.warp > 100_000) state.warp = 100_000;
  } else if (chuteFloating) {
    if (altNow <= 85 && state.warp > 1) {
      state.warp = 1;
    } else if (state.warp > 50) {
      state.warp = 50;
    }
  } else if (altNow < EARTH_ATM_HEIGHT) {
    if (navCoastingNow && nav?.targetBodyId === 'earth' && altNow < 18_000 && state.chuteState === 'stowed') {
      if (state.warp > 1) state.warp = 1;
    } else if (state.warp > 4) {
      state.warp = 4;
    }
  } else {
    // In space (>= 100 km): full deep-space speed skip up to 100,000x!
    if (navCoastingNow && nav) {
      if (nav.targetBodyId === 'earth' && altNow < 150_000 && state.verticalSpeed < 0) {
        if (state.warp > 10) state.warp = 10;
      } else if (nav.timeToNodeS > 0) {
        const tN = nav.timeToNodeS;
        const maxSafeCoast =
          tN < 1.5
            ? 1
            : tN < 4
            ? 2
            : tN < 14
            ? 4
            : tN < 45
            ? 10
            : tN < 180
            ? 50
            : tN < 600
            ? 100
            : tN < 2400
            ? 500
            : tN < 8000
            ? 1000
            : tN < 45000
            ? 10000
            : 100_000;
        if (state.warp > maxSafeCoast) {
          state.warp = maxSafeCoast;
        }
      }
    }
    const maxThrustWarp = altNow > 400_000 ? 50 : 10;
    if (state.thrustKn > 0.5 && state.warp > maxThrustWarp) {
      state.throttle = 0;
      addLog(state, `THROTTLE CUT FOR ${state.warp}x SPACE WARP`, 'info');
    }
    if (state.warp > 100_000) state.warp = 100_000;
  }

  const totalSimDt = rawDt * state.warp;
  const maxSubSteps =
    navBurningNow && state.warp > 1
      ? state.warp >= 100
        ? 140
        : 80
      : chuteFloating && state.warp >= 20
      ? 56
      : state.warp >= 100
      ? 64
      : 28;
  const targetStepDt =
    navBurningNow && state.warp > 1
      ? state.warp >= 100
        ? Math.max(0.08, totalSimDt / maxSubSteps)
        : 0.04
      : altNow >= EARTH_ATM_HEIGHT && state.thrustKn <= 0.5 && state.warp >= 50
      ? Math.max(0.25, totalSimDt / maxSubSteps)
      : 0.04;
  const subSteps = Math.max(1, Math.min(maxSubSteps, Math.ceil(totalSimDt / targetStepDt)));
  const dt = totalSimDt / subSteps;

  const wasNavTask = state.program === 'NAV_GUIDE' && Boolean(state.navGuide?.requiresPilotTask);
  const prevTaskKey = state.navGuide?.taskKey ?? '';
  for (let i = 0; i < subSteps; i++) {
    integrateSubStep(state, input, dt, campaign);
    if (state.over || state.landed) break;
    if (
      state.program === 'NAV_GUIDE' &&
      state.navGuide &&
      ((!wasNavTask && state.navGuide.requiresPilotTask) ||
        (state.navGuide.phase === 'COMPLETE' && state.navGuide.taskKey !== prevTaskKey))
    ) {
      // Immediately halt high-warp substeps the moment a new co-pilot task or arrival triggers!
      break;
    }
  }

  // Record flight data every 1.2s of mission time (capped at 360 samples)
  if (state.launched && state.time - state.lastRecordTime >= 1.2 && state.recorder.length < 360) {
    state.lastRecordTime = state.time;
    state.recorder.push({
      time: Math.round(state.time * 10) / 10,
      altitude: Math.round(state.altitude),
      speed: Math.round(state.speed),
      gForce: Math.round(state.gForce * 10) / 10,
      hullTemp: Math.round(state.hullTemp),
      isp: Math.round(state.effectiveIsp),
      fuelPct: state.maxFuelKg > 0 ? Math.round((state.fuelKg / state.maxFuelKg) * 100) : 0,
      qKpa: Math.round(state.dynamicPressureKpa * 10) / 10,
    });
  }

  // Velocity-aligned reentry AND exit (ascent) aerodynamic heat particles (strictly upper/mid atmosphere only!)
  const exitHeatVisual =
    !state.over &&
    state.altitude > 8_000 &&
    state.altitude < 84_000 &&
    state.verticalSpeed > 20 &&
    state.mach > 2.2
      ? Math.min(0.85, (state.mach - 2.2) / 4.2) * Math.max(0.18, Math.min(1, state.atmDensity * 18))
      : 0;
  const reentryHeatVisual =
    !state.over &&
    state.chuteState === 'stowed' &&
    state.verticalSpeed < -10 &&
    state.altitude > 16_000 &&
    state.altitude < 96_000 &&
    state.speed > 500
      ? state.heatFlux
      : 0;
  const effectiveHeatVis = Math.max(reentryHeatVisual, exitHeatVisual);

  if (!state.over && effectiveHeatVis > 0.04 && state.speed > 260) {
    const hf = effectiveHeatVis;
    const isReentry = state.verticalSpeed < 0 && reentryHeatVisual > 0.04;
    const upX = state.x / rNow;
    const upY = state.y / rNow;
    const eastX = upY;
    const eastY = -upX;
    const vEast = state.vx * eastX + state.vy * eastY;
    const vUp = state.vx * upX + state.vy * upY;
    const spd = Math.hypot(vEast, vUp) || 1;
    const wakeX = -vEast / spd;
    const wakeY = vUp / spd;
    const perpX = -wakeY;
    const perpY = wakeX;

    const palette = isReentry
      ? ['#ffffff', '#fff690', '#ffd030', '#ff8418', '#ff3c10', '#d01814', '#c850ff']
      : ['#ffffff', '#fff4a8', '#ffd048', '#ff8828', '#ff5418'];
    const count = Math.min(20, Math.max(3, Math.floor(3 + hf * (isReentry ? 17 : 7))));
    for (let i = 0; i < count && state.particles.length < 340; i++) {
      const isSpark = isReentry && i % 3 === 0;
      const lat = (Math.random() - 0.5) * (isReentry ? 30 + hf * 38 : 14 + hf * 18);
      const wakeSpd = (isReentry ? (isSpark ? 340 : 210) : 145) + hf * (isReentry ? 340 : 240) + Math.random() * 140;
      const startOff = isReentry ? 16 + Math.random() * 10 : 26;
      state.particles.push({
        x: -wakeX * startOff + perpX * lat,
        y: -wakeY * startOff + perpY * lat,
        vx: wakeX * wakeSpd + perpX * (Math.random() - 0.5) * (isReentry ? 95 : 65),
        vy: wakeY * wakeSpd + perpY * (Math.random() - 0.5) * (isReentry ? 95 : 65),
        life: isReentry ? (isSpark ? 0.35 + Math.random() * 0.45 : 0.34 + Math.random() * 0.42) : 0.2 + Math.random() * 0.3,
        maxLife: isReentry ? 0.8 : 0.5,
        size: isSpark
          ? 2 + hf * 2.5 + Math.random() * 2
          : (isReentry ? 4.5 : 2.5) + hf * (isReentry ? 7.5 : 4.5) + Math.random() * 4.5,
        color: isSpark
          ? (Math.random() < 0.45 ? '#ffffff' : '#ffe868')
          : palette[Math.floor(Math.random() * palette.length)],
        kind: isSpark ? 'spark' : 'flame',
      });
    }
  }

  // Launch exhaust plume & billowing pad steam below 18 km
  const flamePower = Math.max(state.mainFlame, state.boosterFlame);
  if (!state.over && state.launched && flamePower > 0.05 && state.altitude < 18_000) {
    const tailDist = Math.min(72, Math.max(24, stackHeight(state.parts) * 0.42));
    const exDirX = -Math.sin(state.ang);
    const exDirY = Math.cos(state.ang);
    const spawnCount = state.altitude < 400 ? 4 : 2;
    for (let i = 0; i < spawnCount && state.particles.length < 220; i++) {
      const spread = (Math.random() - 0.5) * (state.altitude < 250 ? 68 : 22);
      const spd = 75 + flamePower * 120 + Math.random() * 55;
      state.particles.push({
        x: exDirX * tailDist + (Math.random() - 0.5) * 8,
        y: exDirY * tailDist + (Math.random() - 0.5) * 6,
        vx: exDirX * spd + spread,
        vy: exDirY * spd + (Math.random() - 0.5) * 18,
        life: state.altitude < 250 ? 0.65 + Math.random() * 0.45 : 0.35 + Math.random() * 0.25,
        maxLife: 1.1,
        size: state.altitude < 250 ? 6 + Math.random() * 6 : 3 + Math.random() * 4,
        color: i === 0 && Math.random() < 0.45 ? '#ffd468' : Math.random() < 0.5 ? '#e8eff8' : '#b8c4d8',
        kind: 'smoke',
      });
    }
  }

  // Space / Upper-Atmosphere Cold-Gas RCS Attitude Thruster Air Puffs!
  if (
    !state.over &&
    !state.exploded &&
    state.launched &&
    Math.abs(state.rcsTorqueCmd) > 0.05 &&
    (state.altitude > 10_000 || state.rcsEnabled)
  ) {
    const dir = state.rcsTorqueCmd > 0 ? 1 : -1;
    const strength = Math.min(1, Math.abs(state.rcsTorqueCmd));
    const halfH = Math.min(54, Math.max(14, stackHeight(state.parts) * 0.44));
    // Craft axis in screen-space particle coordinates (ship nose points along (sin(ang), -cos(ang)))
    const noseX = Math.sin(state.ang);
    const noseY = -Math.cos(state.ang);
    // Perpendicular right vector of craft in screen coords: (cos(ang), sin(ang))
    const rightX = Math.cos(state.ang);
    const rightY = Math.sin(state.ang);
    const rcsPalette = ['#ffffff', '#e4f6ff', '#bce8ff', '#d6ecff'];
    const puffsPerEnd = strength > 0.55 ? 2 : 1;

    for (let i = 0; i < puffsPerEnd && state.particles.length < 320; i++) {
      // Top nose thruster fires OPPOSITE to turn direction (-dir * right) to rotate nose toward +dir
      const jetSpdTop = 78 + strength * 68 + Math.random() * 38;
      const spreadTop = (Math.random() - 0.5) * 26;
      state.particles.push({
        x: noseX * (halfH * 0.82) - rightX * dir * 8 + (Math.random() - 0.5) * 2,
        y: noseY * (halfH * 0.82) - rightY * dir * 8 + (Math.random() - 0.5) * 2,
        vx: -rightX * dir * jetSpdTop + noseX * spreadTop,
        vy: -rightY * dir * jetSpdTop + noseY * spreadTop,
        life: 0.24 + Math.random() * 0.20,
        maxLife: 0.44,
        size: 2.2 + strength * 1.8 + Math.random() * 1.4,
        color: rcsPalette[Math.floor(Math.random() * rcsPalette.length)],
        kind: 'smoke',
      });

      // Bottom tail thruster fires WITH turn direction (+dir * right) to complete the torque couple
      const jetSpdBot = 72 + strength * 62 + Math.random() * 34;
      const spreadBot = (Math.random() - 0.5) * 26;
      state.particles.push({
        x: -noseX * (halfH * 0.78) + rightX * dir * 9 + (Math.random() - 0.5) * 2,
        y: -noseY * (halfH * 0.78) + rightY * dir * 9 + (Math.random() - 0.5) * 2,
        vx: rightX * dir * jetSpdBot + noseX * spreadBot,
        vy: rightY * dir * jetSpdBot + noseY * spreadBot,
        life: 0.24 + Math.random() * 0.20,
        maxLife: 0.44,
        size: 2.2 + strength * 1.8 + Math.random() * 1.4,
        color: rcsPalette[Math.floor(Math.random() * rcsPalette.length)],
        kind: 'smoke',
      });
    }
  }

  for (const pt of state.particles) {
    pt.x += pt.vx * rawDt;
    pt.y += pt.vy * rawDt;
    if (pt.kind === 'smoke') {
      pt.vx *= 0.97;
      pt.vy *= 0.97;
      pt.size += 5 * rawDt;
    } else if (pt.kind === 'flame') {
      pt.vx *= 0.96;
      pt.vy *= 0.96;
      pt.size = Math.max(1.5, pt.size - 4 * rawDt);
    } else if (pt.kind === 'spark') {
      pt.vy += 35 * rawDt;
    }
    pt.life -= rawDt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  if (state.bannerTimer > 0) state.bannerTimer -= 1;

  soundEngine.updateThrust(
    state.mainFlame,
    state.boosterFlame,
    state.atmPressure,
    Math.abs(state.rcsTorqueCmd)
  );
}

function integrateSubStep(
  state: FlightState,
  input: FlightInput,
  dt: number,
  campaign: CampaignState
): void {
  const r = Math.hypot(state.x, state.y);
  const alt = Math.max(0, r - EARTH_R);
  const theta = Math.atan2(state.x, state.y);
  const upX = state.x / r;
  const upY = state.y / r;
  const eastX = upY;
  const eastY = -upX;

  const atm = getAtmosphereProps(alt);
  const vRadial = state.vx * upX + state.vy * upY;
  const vHoriz = state.vx * eastX + state.vy * eastY;
  const speed = Math.hypot(state.vx, state.vy);
  const mach = atm.pressure > 0.0002 ? speed / atm.speedOfSound : 0;
  const qPa = 0.5 * atm.rho * speed * speed;
  const qKpa = qPa / 1000;

  const localPrograde = speed > 2 ? Math.atan2(vHoriz, vRadial) : 0;
  const localAngle = wrapAngle(state.ang - theta);

  const orbit = computeOrbit(state.x, state.y, state.vx, state.vy);
  state.orbit = orbit;

  // --- MISSION PHASE STATE MACHINE ---
  if (!state.launched) {
    state.phase = 'PRELAUNCH';
  } else if (state.landed) {
    state.phase = 'LANDED';
  } else if (alt < EARTH_ATM_HEIGHT && vRadial < -10 && state.maxAltReached > 250) {
    state.phase =
      state.chuteState !== 'stowed' || alt < 12_000 || state.maxAltReached < 30_000
        ? 'LANDING'
        : 'REENTRY';
  } else if (!orbit.escaping && orbit.pe >= EARTH_ATM_HEIGHT && alt >= EARTH_ATM_HEIGHT) {
    state.phase = orbit.ap > 200_000_000 ? 'TRANSFER' : 'ORBIT';
  } else if (state.orbitAchieved && orbit.escaping) {
    state.phase = 'TRANSFER';
  } else if (alt < EARTH_ATM_HEIGHT && (state.thrustKn > 1 || (state.time < 220 && vRadial > 0))) {
    state.phase = 'ASCENT';
  } else {
    state.phase = 'COAST';
  }

  // --- KEIBEIN FLIGHT COMPUTER AUTOPILOT & SCRIPT SANDBOX ---
  let desiredLocalAngle: number | null = null;
  const computerActive = !state.guidanceFailed && state.guidanceTier > 0;

  if (state.guidanceTier === 0) {
    state.program = 'IDLE';
    state.sasMode = 'OFF';
    state.programPhase = 'NO FLIGHT COMPUTER · MANUAL / BALLISTIC';
  }

  // Clicking AUTO-ORBIT LAUNCH on the launchpad ignites and launches automatically!
  if (computerActive && !state.launched && state.program === 'AUTO_ASCENT') {
    state.throttle = 1.0;
    triggerStage(state, campaign);
  }

  if (computerActive && state.launched) {
    if (state.program === 'AUTO_ASCENT') {
      state.usedAutopilot = true;
      const targetAp = Math.max(130_000, state.targetAp);
      const safePeTarget = Math.max(
        EARTH_ATM_HEIGHT + 22_000,
        Math.min(targetAp - 8_000, targetAp * 0.92)
      );
      const inOrbitNow =
        !orbit.escaping &&
        alt >= EARTH_ATM_HEIGHT &&
        (orbit.pe >= EARTH_ATM_HEIGHT + 8_000 || (orbit.pe >= EARTH_ATM_HEIGHT && state.fuelKg <= 0.5));

      if (inOrbitNow) {
        state.throttle = 0;
        state.program = 'IDLE';
        state.sasMode = 'PRO';
        state.programPhase = 'ORBIT LOCKED · MECO COMPLETE';
        addLog(state, 'AUTO-ORBIT COMPLETE · STABLE EARTH ORBIT ACHIEVED', 'success');
      } else {
        // Compute vis-viva circularization burn timing using true upper-stage acceleration
        const rAp = EARTH_R + Math.max(alt, orbit.ap);
        const vCirc = Math.sqrt(EARTH_MU / rAp);
        const vAtAp =
          !orbit.escaping && orbit.semiMajor > 0
            ? Math.sqrt(Math.max(0, EARTH_MU * (2 / rAp - 1 / orbit.semiMajor)))
            : Math.abs(vHoriz);
        const dvNeed = Math.max(0, vCirc - vAtAp);
        const aMax = Math.max(1.2, computeMaxActiveStageAccel(state, campaign, atm.pressure));
        const burnDur = dvNeed / aMax;
        const lowTwrStage = aMax < 5.5;
        const leadTime = Math.min(lowTwrStage ? 420 : 260, Math.max(22, burnDur * (lowTwrStage ? 0.68 : 0.56)));

        const climbingToAp = vRadial > 0 && orbit.timeToAp <= orbit.period * 0.5;
        const effectiveTargetAp =
          lowTwrStage && burnDur > 220 ? Math.max(targetAp, 240_000) : targetAp;
        const nearAp = alt >= Math.max(EARTH_ATM_HEIGHT, orbit.ap - 14_000);
        const readyToCirc =
          orbit.ap >= EARTH_ATM_HEIGHT + 12_000 &&
          alt >= 65_000 &&
          (!climbingToAp || orbit.timeToAp <= leadTime || nearAp || (lowTwrStage && alt >= 95_000));

        if (readyToCirc) {
          // PHASE 3: Active Circularization Burn (holds altitude above 100 km even for low-TWR upper stages!)
          state.sasMode = 'HORIZ';
          let pitchUp = 0;
          if (vRadial < 0) {
            const altUrgency = alt < 140_000 ? 1.55 : 1.0;
            pitchUp = Math.min(Math.PI * 0.36, Math.max(0, -vRadial * 0.0042 * altUrgency));
          } else if (lowTwrStage && alt < 150_000 && vRadial < 140 && orbit.pe < EARTH_ATM_HEIGHT) {
            // Low-TWR upper stage keeps a gentle upward bias to sustain altitude during long burn
            pitchUp = Math.min(0.45, Math.max(0, (140 - vRadial) * 0.0028));
          }
          desiredLocalAngle = Math.PI * 0.5 - pitchUp;

          const aligned = Math.abs(wrapAngle(localAngle - desiredLocalAngle)) < 0.72;
          const emergencyHold = alt < 110_000 && vRadial < -20;
          const errPe = Math.max(0, safePeTarget - orbit.pe);
          if (aligned || emergencyHold) {
            state.throttle = Math.max(0.24, Math.min(1, errPe / 25_000));
          } else {
            state.throttle = 0;
          }
          state.programPhase =
            vRadial < 0
              ? `CIRCULARIZING (HOLD ALT · PE ${Math.round(orbit.pe / 1000)}km)`
              : `CIRCULARIZING AT AP (PE ${Math.round(orbit.pe / 1000)}km)`;
        } else if (orbit.ap < effectiveTargetAp) {
          // PHASE 1: Realistic Smooth Gravity Turn to Target Apoapsis
          state.sasMode = 'GRAV';
          const turnStart = Math.min(1_200, state.ascentPitchTurnStartM);
          const turnEnd = Math.min(72_000, state.ascentPitchTurnEndM);
          if (alt < turnStart || speed < 65) {
            desiredLocalAngle = 0;
            state.programPhase = 'ASCENT: VERTICAL LIFTOFF';
          } else if (alt < turnEnd && !(alt > 42_000 && orbit.ap > EARTH_ATM_HEIGHT + 30_000)) {
            const frac = Math.min(
              1,
              Math.pow((alt - turnStart) / Math.max(10_000, turnEnd - turnStart), 0.62)
            );
            let targetAngle = frac * (Math.PI * 0.475);
            // Prevent leveling off too flat inside dense atmosphere before climbing toward space
            if (alt > 22_000 && orbit.ap < EARTH_ATM_HEIGHT + 20_000 && vRadial < 320) {
              const liftBias = Math.min(0.38, (320 - vRadial) * 0.0012);
              targetAngle = Math.max(0.2, targetAngle - liftBias);
            }
            desiredLocalAngle = targetAngle;
            state.programPhase = `GRAVITY TURN · PITCH ${Math.round(90 - (desiredLocalAngle * 180) / Math.PI)}°`;
          } else {
            const pitchUp =
              vRadial < 25
                ? Math.min(0.45, (25 - vRadial) * 0.0042)
                : lowTwrStage && alt < 130_000 && vRadial < 220
                ? Math.min(0.32, (220 - vRadial) * 0.0015)
                : 0;
            desiredLocalAngle = Math.PI * 0.5 - pitchUp;
            state.programPhase = 'ACCELERATING TO ORBITAL SPEED';
          }

          const apRem = effectiveTargetAp - orbit.ap;
          if (alt > 45_000 && apRem < 14_000 && !lowTwrStage) {
            state.throttle = Math.max(0.3, Math.min(1, apRem / 14_000));
          } else if (alt < 24_000 && qKpa > 32) {
            state.throttle = Math.max(0.32, Math.min(1, 1 - (qKpa - 32) / 28));
          } else {
            state.throttle = 1.0;
          }
        } else {
          // PHASE 2: Coast to Circularization Ignition Point (pre-align nose East above 65 km)
          state.throttle = 0;
          if (alt > 65_000) {
            state.sasMode = 'HORIZ';
            desiredLocalAngle = Math.PI * 0.5;
          } else {
            state.sasMode = 'PRO';
            desiredLocalAngle = localPrograde;
          }
          const tBurn = Math.max(0, Math.round(orbit.timeToAp - leadTime));
          state.programPhase = `COAST TO CIRC BURN (T-${tBurn}s)`;
        }
      }
    } else if (state.program === 'CIRCULARIZE') {
      state.usedAutopilot = true;
      const circTargetPe = Math.max(
        EARTH_ATM_HEIGHT + 15_000,
        Math.min(orbit.ap - 8_000, Math.max(EARTH_ATM_HEIGHT + 20_000, state.targetAp - 12_000))
      );
      if (orbit.ap < EARTH_ATM_HEIGHT) {
        state.throttle = 0;
        state.program = 'IDLE';
        state.programPhase = 'ABORT: AP BELOW 100 KM';
      } else if (!orbit.escaping && orbit.pe >= circTargetPe && alt >= EARTH_ATM_HEIGHT) {
        state.throttle = 0;
        state.program = 'IDLE';
        state.sasMode = 'PRO';
        state.programPhase = 'ORBIT CIRCULARIZED';
        addLog(state, 'CIRCULARIZATION COMPLETE', 'success');
      } else {
        const rAp = EARTH_R + Math.max(alt, orbit.ap);
        const vCirc = Math.sqrt(EARTH_MU / rAp);
        const vAtAp =
          !orbit.escaping && orbit.semiMajor > 0
            ? Math.sqrt(Math.max(0, EARTH_MU * (2 / rAp - 1 / orbit.semiMajor)))
            : Math.abs(vHoriz);
        const dvNeed = Math.max(0, vCirc - vAtAp);
        const aMax = Math.max(1.2, computeMaxActiveStageAccel(state, campaign, atm.pressure));
        const lowTwrStage = aMax < 5.5;
        const leadTime = Math.min(lowTwrStage ? 420 : 240, Math.max(20, (dvNeed / aMax) * (lowTwrStage ? 0.68 : 0.56)));
        const climbingToAp = vRadial > 0 && orbit.timeToAp <= orbit.period * 0.5;
        const nearAp = alt >= Math.max(EARTH_ATM_HEIGHT, orbit.ap - 14_000);

        if (climbingToAp && orbit.timeToAp > leadTime && !nearAp) {
          state.throttle = 0;
          desiredLocalAngle = Math.PI * 0.5;
          state.programPhase = `COAST TO CIRC BURN (T-${Math.round(orbit.timeToAp - leadTime)}s)`;
        } else {
          let pitchUp = 0;
          if (vRadial < 0) {
            const altUrgency = alt < 140_000 ? 1.55 : 1.0;
            pitchUp = Math.min(Math.PI * 0.36, Math.max(0, -vRadial * 0.0042 * altUrgency));
          } else if (lowTwrStage && alt < 150_000 && vRadial < 140 && orbit.pe < EARTH_ATM_HEIGHT) {
            pitchUp = Math.min(0.45, Math.max(0, (140 - vRadial) * 0.0028));
          }
          desiredLocalAngle = Math.PI * 0.5 - pitchUp;
          const aligned = Math.abs(wrapAngle(localAngle - desiredLocalAngle)) < 0.65;
          const errPe = Math.max(0, circTargetPe - orbit.pe);
          state.throttle = aligned ? Math.max(0.24, Math.min(1, errPe / 25_000)) : 0;
          state.programPhase = 'FIRING CIRCULARIZATION BURN';
        }
      }
    } else if (state.program === 'DEORBIT') {
      desiredLocalAngle = wrapAngle(localPrograde + Math.PI);
      if (orbit.pe <= 12_000) {
        state.throttle = 0;
        state.program = 'IDLE';
        state.sasMode = 'RET';
        state.programPhase = 'DEORBIT SET · HIGH-SPEED REENTRY';
        addLog(state, 'DEORBIT COMPLETE · PE 12 KM (STEEP ENTRY)', 'success');
      } else {
        state.throttle = Math.abs(wrapAngle(localAngle - desiredLocalAngle)) < 0.22 ? 0.9 : 0;
        state.programPhase = 'RETROGRADE DEORBIT BURN';
      }
    } else if (state.program === 'SCRIPT') {
      // Level 3 Flight Director Sandboxed WHEN/THEN Autopilot Script Runner
      state.programPhase = 'EXEC SCRIPT RULES';
      for (const rule of state.scriptRules) {
        if (!rule.enabled) continue;
        const val =
          rule.variable === 'altitude'
            ? alt
            : rule.variable === 'speed'
            ? speed
            : rule.variable === 'ap'
            ? orbit.ap
            : rule.variable === 'pe'
            ? orbit.pe
            : rule.variable === 'time'
            ? state.time
            : state.stageFuelRatio * 100;
        const matched = rule.operator === '>' ? val > rule.threshold : val < rule.threshold;
        if (matched) {
          if (rule.action === 'pitch') {
            // Pitch 90 = straight up, 0 = east horizon
            desiredLocalAngle = ((90 - Math.max(-90, Math.min(90, rule.value))) * Math.PI) / 180;
          } else if (rule.action === 'throttle') {
            state.throttle = Math.max(0, Math.min(1, rule.value / 100));
          } else if (rule.action === 'sas_pro') {
            state.sasMode = 'PRO';
          } else if (rule.action === 'sas_ret') {
            state.sasMode = 'RET';
          } else if (rule.action === 'stage' && state.stageFuelRatio <= 0.01) {
            triggerStage(state, campaign);
          }
        }
      }
    } else if (state.program === 'NAV_GUIDE') {
      desiredLocalAngle = updateGuidedNav(
        state,
        campaign,
        orbit,
        r,
        alt,
        speed,
        localPrograde,
        atm.pressure
      );
    } else {
      state.programPhase =
        state.sasMode === 'OFF' ? 'MANUAL PILOT CONTROL' : `ATTITUDE HOLD: ${state.sasMode}`;
    }
  } else if (state.guidanceFailed) {
    state.program = 'IDLE';
    state.sasMode = 'OFF';
    state.programPhase = 'COMPUTER FAULT — MANUAL RECOVERY!';
  }

  // --- POWER MANAGEMENT (SOLAR / FUEL CELL / RTG vs AVIONICS & LIFE SUPPORT) ---
  let genW = 0;
  for (const p of state.parts) {
    const def = PART_MAP[p.partId];
    if (def?.powerGenW) {
      genW += def.isRtg || def.subtype !== 'power' || state.solarDeployed ? def.powerGenW : 0;
    }
    for (const ip of p.internals ?? []) {
      const iDef = PART_MAP[ip.partId];
      if (!iDef?.powerGenW) continue;
      if (iDef.isRtg || iDef.id === 'PW04' || iDef.subtype !== 'power') {
        genW += iDef.powerGenW;
      }
    }
    for (const rd of p.radials) {
      if (rd.jettisoned) continue;
      const rDef = PART_MAP[rd.partId];
      if (!rDef?.powerGenW) continue;
      if (rDef.isRtg || rDef.id === 'PW04' || state.solarDeployed) {
        genW += rDef.powerGenW;
      }
    }
  }
  const drawW =
    6 +
    (state.sasMode !== 'OFF' || state.program !== 'IDLE' ? 14 : 0) +
    (state.isCrewed && state.hasCo2Scrubber ? 10 : 0);
  state.powerGenW = genW;
  state.powerDrawW = drawW;
  if (state.launched && !state.landed) {
    // Real Watt-hour integration (1 Wh = 1 W for 3600s) so multi-day lunar coasts work accurately!
    state.batteryWh = Math.max(0, Math.min(state.maxBatteryWh, state.batteryWh + ((genW - drawW) / 3600) * dt));
    if (!state.isCrewed && state.batteryWh <= 0.01 && state.time > 20) {
      state.over = 'power_dead';
      setBanner(state, 'PROBE BATTERY DEPLETED — SIGNAL LOST!', 220);
      addLog(state, 'UNMANNED PROBE POWER EXHAUSTED', 'danger');
      return;
    }
  }

  // --- UPGRADED LIFE SUPPORT (Calibrated to Real Crew-Days: 100 O2 ≈ 1 Crew-Day @ 86,400s) ---
  // CRITICAL RULE: Food, Water & Oxygen MUST NOT be consumed during PRELAUNCH or ASCENT!
  // Drain begins ONLY after ascent ends (COAST / ORBIT / TRANSFER / REENTRY / LANDING).
  const lsDrainAllowed =
    state.isCrewed &&
    state.phase !== 'PRELAUNCH' &&
    state.phase !== 'ASCENT' &&
    state.phase !== 'LANDED' &&
    state.program !== 'AUTO_ASCENT';

  if (state.isCrewed) {
    state.lifeSupportDaysLeft = computeLifeSupportDaysLeft(state);
  }

  if (lsDrainAllowed) {
    const crew = Math.max(1, state.crewCount);
    const powerAvailable = state.batteryWh > 1;
    const o2Eff = powerAvailable ? Math.max(0.12, 1 - state.o2RegenRate) : 1.0;
    const h2oEff = powerAvailable ? Math.max(0.12, 1 - state.waterRecycleRate) : 1.0;

    state.oxygen = Math.max(0, state.oxygen - O2_PER_CREW_SEC * crew * o2Eff * dt);
    state.water = Math.max(0, state.water - H2O_PER_CREW_SEC * crew * h2oEff * dt);
    state.food = Math.max(0, state.food - FOOD_PER_CREW_SEC * crew * dt);

    // CO2 scrubbing depends on scrubber + electrical power
    if (state.hasCo2Scrubber && powerAvailable) {
      state.co2Level = Math.max(0, state.co2Level - 0.15 * dt);
    } else {
      state.co2Level = Math.min(100, state.co2Level + CO2_NO_SCRUB_PER_CREW_SEC * crew * dt);
    }

    state.lifeSupportDaysLeft = computeLifeSupportDaysLeft(state);

    const minPct = Math.min(
      state.oxygen / state.maxOxygen,
      state.water / state.maxWater,
      state.food / state.maxFood
    );
    if (!state.lsWarn50 && minPct < 0.5) {
      state.lsWarn50 = true;
      addLog(state, 'LIFE SUPPORT: SUPPLIES AT 50%', 'warn');
    }
    if (!state.lsWarn25 && minPct < 0.25) {
      state.lsWarn25 = true;
      setBanner(state, 'CAUTION: LIFE SUPPORT BELOW 25%!', 160);
      addLog(state, 'LIFE SUPPORT BELOW 25% — PLAN RETURN!', 'warn');
    }
    if (!state.lsWarn10 && minPct < 0.1) {
      state.lsWarn10 = true;
      soundEngine.playWarning();
      setBanner(state, 'CRITICAL: LIFE SUPPORT BELOW 10%!', 180);
      addLog(state, 'CRITICAL LIFE SUPPORT (<10%)!', 'danger');
    }

    if ((state.oxygen <= 0.01 || state.co2Level >= 99.5) && alt > 10_000) {
      state.over = 'suffocated';
      soundEngine.playCrash();
      setBanner(state, state.co2Level >= 99.5 ? 'CO2 TOXICITY — CREW LOST!' : 'CREW OXYGEN DEPLETED!', 240);
      addLog(state, 'CRITICAL LIFE SUPPORT FAILURE', 'danger');
      return;
    }
  }

  // --- ATTITUDE & RCS CONTROL ---
  const manualTurn = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  // Cold-gas attitude jets fire visibly whenever orienting in space/upper atmosphere (>10 km) or with RCS enabled
  const canUseRcs = state.launched && ((state.rcsEnabled && state.rcsFuel > 0.01) || alt > 10_000);
  const maxTurnRate = 2.6;
  let rcsCmd = 0;

  if (state.launched) {
    if (manualTurn !== 0) {
      state.omega += manualTurn * maxTurnRate * 3.2 * dt;
      state.omega = Math.max(-2.8, Math.min(2.8, state.omega));
      state.gimbal = manualTurn;
      if (canUseRcs) rcsCmd = manualTurn;
    } else if (
      computerActive &&
      (state.batteryWh > 0.1 || state.mainFlame > 0.05 || state.program !== 'IDLE')
    ) {
      if (desiredLocalAngle === null) {
        if (state.sasMode === 'PRO' && speed > 5) desiredLocalAngle = localPrograde;
        else if (state.sasMode === 'RET' && speed > 5) desiredLocalAngle = wrapAngle(localPrograde + Math.PI);
        else if (state.sasMode === 'UP') desiredLocalAngle = 0;
        else if (state.sasMode === 'HORIZ') desiredLocalAngle = Math.PI * 0.5;
        else if (state.sasMode === 'RAD_OUT') desiredLocalAngle = 0;
        else if (state.sasMode === 'NORM') desiredLocalAngle = Math.PI * 0.25;
        else if (state.sasMode === 'GRAV') {
          const frac = alt < 1_500 ? 0 : Math.min(1, Math.pow((alt - 1_500) / 72_000, 0.72));
          desiredLocalAngle = frac * (Math.PI * 0.49);
        }
      }
      if (desiredLocalAngle !== null) {
        const err = wrapAngle(desiredLocalAngle - localAngle);
        const accel = Math.max(-7.5, Math.min(7.5, err * 4.5 - state.omega * 3.0));
        state.omega += accel * dt;
        state.gimbal = Math.max(-1, Math.min(1, err * 2.2));
        if (canUseRcs && Math.abs(accel) > 0.35) rcsCmd = Math.max(-1, Math.min(1, accel / 3.5));
      } else if (state.sasMode === 'STAB') {
        if (canUseRcs && Math.abs(state.omega) > 0.14) {
          rcsCmd = Math.max(-1, Math.min(1, -state.omega * 0.8));
        }
        state.omega *= 1 - Math.min(1, 4.5 * dt);
        state.gimbal *= 0.85;
      } else {
        state.omega *= 1 - Math.min(0.4, 0.4 * dt);
        state.gimbal *= 0.85;
      }
    } else {
      state.gimbal *= 0.85;
    }
  }

  state.rcsTorqueCmd = !state.launched ? 0 : rcsCmd;
  if (Math.abs(state.rcsTorqueCmd) > 0.05 && state.rcsEnabled && state.rcsFuel > 0) {
    state.rcsFuel = Math.max(0, state.rcsFuel - Math.abs(state.rcsTorqueCmd) * 0.9 * dt);
  }

  // Aero fin stabilization & realistic Redstone-era instability (finless / tail-heavy rockets tumble!)
  const finCount = state.parts.reduce(
    (sum, p) => sum + p.radials.filter((rd) => !rd.jettisoned && PART_MAP[rd.partId]?.subtype === 'fin').length,
    0
  );
  if (state.launched && atm.rho > 0.005 && speed > 25 && state.chuteState === 'stowed') {
    const aoa = wrapAngle(localPrograde - localAngle);
    const aeroFactor = Math.min(1.6, atm.rho * (speed / 130));
    if (finCount > 0) {
      state.omega += aoa * aeroFactor * (0.5 + finCount * 0.3) * dt;
      state.omega *= 1 - Math.min(0.45, atm.rho * 0.7 * dt);
    } else if (atm.rho > 0.012 && speed > 32 && state.massKg < 60_000) {
      // No tail fins in dense air: aerodynamic center sits ahead of CoM -> pitch divergence + wind gust!
      const gust = Math.sin(state.time * 2.7 + state.x * 0.002) * 0.32 + 0.14;
      state.omega += (-aoa * 1.45 + gust) * Math.min(1.5, aeroFactor * 1.25) * dt;
    }
    // Tail-heavy rocket (CoM behind CoL) also suffers aerodynamic flip torque
    const balanceDiff = (state.comRatio ?? 0.5) - (state.colRatio ?? 0.5);
    if (balanceDiff > 0.07 && atm.rho > 0.012 && speed > 45) {
      const flipMag = Math.min(1.8, (balanceDiff - 0.06) * 8.0) * Math.min(1.3, aeroFactor);
      const sign = Math.abs(aoa) > 0.03 ? -Math.sign(aoa) : Math.sin(state.time * 1.9) >= 0 ? 1 : -1;
      state.omega += sign * flipMag * dt;
    }
  }

  if (state.chuteState === 'semi' || state.chuteState === 'full') {
    const retroErr = wrapAngle(localPrograde + Math.PI - localAngle);
    state.omega += retroErr * 3.5 * dt;
    state.omega *= 1 - Math.min(0.8, 3.2 * dt);
  }

  state.ang += state.omega * dt;

  // --- PROPULSION & MASS FLOW (SL / VAC ISP INTERPOLATION) ---
  const segs = getSegmentIds(state.parts);
  const maxSeg = Math.max(0, ...segs);
  let totalThrustKn = 0;
  let totalMdotKgS = 0;
  let mainFlame = 0;
  let boosterFlame = 0;
  let activeStageEmpty = false;
  let anyActiveEngine = false;
  let anyEngineHasFuel = false;
  let radialsEmpty = false;
  let anyRadialThruster = false;
  let anyRadialHasFuel = false;

  const activeTanks = state.parts.filter((p, idx) => {
    if (segs[idx] !== maxSeg || p.fuelKg <= 0.5) return false;
    const def = PART_MAP[p.partId];
    return def?.category === 'tank' || (def?.thrustVacKn ?? 0) === 0;
  });
  const activeRadialTanks = state.parts.flatMap((p, idx) =>
    segs[idx] === maxSeg
      ? p.radials.filter((rd) => !rd.jettisoned && rd.fuelKg > 0.5 && PART_MAP[rd.partId]?.category === 'tank')
      : []
  );
  const stackTankFuel = activeTanks.reduce((s, p) => s + p.fuelKg, 0);
  const radialTankFuel = activeRadialTanks.reduce((s, r) => s + r.fuelKg, 0);
  const totalStageTankFuel = stackTankFuel + radialTankFuel;

  if (state.launched) {
    state.parts.forEach((p, idx) => {
      if (segs[idx] !== maxSeg) return;
      const def = PART_MAP[p.partId];
      if (!def) return;
      const st = getEffectivePartStats(p.partId, p.variant, campaign.partProgress[p.partId], campaign.doctrine);

      if (p.on && !p.failed && st.thrustVacKn > 0 && def.propellant !== 'monoprop') {
        anyActiveEngine = true;
        const isSolid = def.propellant === 'solid';
        const isElectric = def.propellant === 'electric';
        const effThrottle = isSolid ? 1.0 : state.throttle;
        const hasFuel = p.maxFuelKg > 0 ? p.fuelKg > 0.5 : totalStageTankFuel > 0.5;
        const hasElectricPower = !isElectric || state.batteryWh > 1;
        if (hasFuel) anyEngineHasFuel = true;

        if (effThrottle > 0.01 && hasFuel && hasElectricPower) {
          // 1950s Redstone-era combustion roughness & early unflown turbopump hiccup risk
          const flightsLogged = campaign.partProgress[p.partId]?.flights ?? 0;
          const isUnprovenEarly = st.reliability < 74 && flightsLogged < 2;
          const roughness = isUnprovenEarly
            ? 1 + Math.sin(state.time * 19.3) * 0.032 + Math.cos(state.time * 31.7) * 0.018
            : 1;
          if (
            isUnprovenEarly &&
            state.time > 4 &&
            campaign.settings.difficulty !== 'story' &&
            Math.random() < 0.0022 * ((100 - st.reliability) / 100) * dt
          ) {
            if (rollPartReliabilityFailure(state, p.partId, p.variant, campaign, 0.35)) {
              p.failed = true;
              p.on = false;
              const lastFail = state.failures[state.failures.length - 1];
              const otherLive = state.parts.some(
                (op, oIdx) =>
                  oIdx !== idx &&
                  segs[oIdx] === maxSeg &&
                  ((op.on && !op.failed) || op.radials.some((rd) => !rd.jettisoned && rd.on && !rd.failed))
              );
              if (
                lastFail?.kind === 'combustion_instability' ||
                lastFail?.kind === 'cascade_failure' ||
                !otherLive
              ) {
                state.over = 'crash';
                triggerExplosion(state);
                setBanner(state, 'ENGINE EXPLOSION — VEHICLE LOST!', 240);
                addLog(state, `${def.name} SUFFERED CATASTROPHIC EXPLOSION`, 'danger');
                return;
              }
              return;
            }
          }
          const thrustKn = (st.thrustVacKn + (st.thrustSlKn - st.thrustVacKn) * atm.pressure) * effThrottle * roughness;
          const isp = Math.max(100, st.ispVac + (st.ispSl - st.ispVac) * atm.pressure);
          const mdotKgS = (thrustKn * 1000) / (isp * G0);
          totalThrustKn += thrustKn;
          totalMdotKgS += mdotKgS;

          if (p.maxFuelKg > 0) {
            p.fuelKg = Math.max(0, p.fuelKg - mdotKgS * dt);
          } else if (stackTankFuel > 0.5) {
            const consumed = Math.min(stackTankFuel, mdotKgS * dt);
            for (const tk of activeTanks) {
              tk.fuelKg = Math.max(0, tk.fuelKg - consumed * (tk.fuelKg / stackTankFuel));
            }
          } else if (radialTankFuel > 0.5) {
            const consumed = Math.min(radialTankFuel, mdotKgS * dt);
            for (const tk of activeRadialTanks) {
              tk.fuelKg = Math.max(0, tk.fuelKg - consumed * (tk.fuelKg / radialTankFuel));
            }
          }
          if (isSolid) boosterFlame = Math.max(boosterFlame, 1);
          else mainFlame = Math.max(mainFlame, effThrottle);
        } else if (!hasFuel) {
          p.on = false;
          activeStageEmpty = true;
        }
      }

      for (const rd of p.radials) {
        if (rd.jettisoned || rd.failed) continue;
        const rDef = PART_MAP[rd.partId];
        if (!rDef || (rDef.thrustVacKn ?? 0) <= 0 || rDef.propellant === 'monoprop') continue;
        const rst = getEffectivePartStats(rd.partId, rd.variant, campaign.partProgress[rd.partId], campaign.doctrine);
        anyRadialThruster = true;
        const isSolid = rDef.propellant === 'solid';
        const effThrottle = isSolid ? 1.0 : state.throttle;
        const hasFuel = rd.maxFuelKg > 0 ? rd.fuelKg > 0.5 : totalStageTankFuel > 0.5;
        if (hasFuel) anyRadialHasFuel = true;
        if (rd.on && effThrottle > 0.01 && hasFuel) {
          const thrustKn = (rst.thrustVacKn + (rst.thrustSlKn - rst.thrustVacKn) * atm.pressure) * effThrottle;
          const isp = Math.max(100, rst.ispVac + (rst.ispSl - rst.ispVac) * atm.pressure);
          const mdotKgS = (thrustKn * 1000) / (isp * G0);
          totalThrustKn += thrustKn;
          totalMdotKgS += mdotKgS;
          if (rd.maxFuelKg > 0) rd.fuelKg = Math.max(0, rd.fuelKg - mdotKgS * dt);
          else if (totalStageTankFuel > 0) {
            const consumed = Math.min(totalStageTankFuel, mdotKgS * dt);
            for (const tk of activeTanks) {
              tk.fuelKg = Math.max(0, tk.fuelKg - consumed * (tk.fuelKg / Math.max(1, stackTankFuel)));
            }
          }
          boosterFlame = Math.max(boosterFlame, effThrottle);
        } else if (rd.maxFuelKg > 0 && rd.fuelKg <= 0.5) {
          rd.on = false;
          radialsEmpty = true;
        }
      }
    });
  }

  // Auto-staging (enabled when autoStage is ON, or always during AUTO_ASCENT / CIRCULARIZE;
  // intentionally paused during NAV_GUIDE so the co-pilot directs the pilot to decouple manually!)
  const autoStageActive =
    state.program !== 'NAV_GUIDE' &&
    (state.autoStage || state.program === 'AUTO_ASCENT' || state.program === 'CIRCULARIZE');
  if (autoStageActive && state.launched && state.time - state.lastStageTime > 0.6) {
    if (anyRadialThruster && radialsEmpty) {
      triggerStage(state, campaign, false);
    } else if (
      !anyEngineHasFuel &&
      !anyRadialHasFuel &&
      totalStageTankFuel <= 0.5 &&
      (activeStageEmpty || !anyActiveEngine) &&
      state.parts.some((p) => PART_MAP[p.partId]?.subtype === 'decoupler')
    ) {
      triggerStage(state, campaign, false);
    }
  }

  // Mid-flight guidance glitch roll (very rare, respects difficulty)
  if (
    state.launched &&
    !state.guidanceFailed &&
    state.guidanceTier > 0 &&
    state.time > 15 &&
    Math.random() < 0.00025 * dt
  ) {
    const gPart =
      state.parts.find((p) => PART_MAP[p.partId]?.subtype === 'guidance') ??
      state.parts
        .flatMap((p) => p.internals ?? [])
        .find((ip) => PART_MAP[ip.partId]?.subtype === 'guidance');
    if (gPart && rollPartReliabilityFailure(state, gPart.partId, gPart.variant, campaign, 0.12)) {
      state.guidanceFailed = true;
    }
  }

  const mf = calcRuntimeMassAndFuel(state.parts, campaign);
  state.massKg = mf.massKg;
  state.fuelKg = mf.fuelKg;
  state.maxFuelKg = mf.maxFuelKg;
  state.stageFuelRatio = mf.stageFuelRatio;
  state.thrustKn = totalThrustKn;
  state.effectiveIsp = totalMdotKgS > 0 ? (totalThrustKn * 1000) / (totalMdotKgS * G0) : 0;
  state.mainFlame = mainFlame;
  state.boosterFlame = boosterFlame;

  // --- FORCES: GRAVITY, THRUST, REAL-EARTH DRAG & PARACHUTE ---
  const gravAccel = EARTH_MU / (r * r);
  const axGrav = -gravAccel * upX;
  const ayGrav = -gravAccel * upY;

  const thrustAccel = (totalThrustKn * 1000) / state.massKg;
  const axThrust = thrustAccel * Math.sin(state.ang);
  const ayThrust = thrustAccel * Math.cos(state.ang);

  // Reentry aerodynamics: fiery upper-atmo plunge, high-risk unshielded/undecoupled reentry,
  // realistic terminal velocity (~62-88 m/s without chute so parachute is required for safe landing),
  // and automatic 100x descent warp under open canopy!
  const hasHeatShield = state.parts.some(
    (p) =>
      PART_MAP[p.partId]?.subtype === 'heatshield' ||
      (PART_MAP[p.partId]?.heatToleranceK ?? 0) >= 2200 ||
      (p.internals ?? []).some((ip) => PART_MAP[ip.partId]?.subtype === 'heatshield')
  );
  const canRunwayLand = state.parts.some((p) => PART_MAP[p.partId]?.canRunwayLand);
  const payloadEndIdx = findPayloadEndIndex(state.parts);
  const hasAttachedBooster = state.parts
    .slice(payloadEndIdx + 1)
    .some((p) => PART_MAP[p.partId]?.category === 'tank' || PART_MAP[p.partId]?.category === 'engine');

  let dragArea = 1.35 + state.parts.length * 0.18;
  let cd = mach > 1.2 ? Math.max(0.22, 0.42 - (mach - 1.2) * 0.05) : 0.42;
  if (state.fairingState === 'sealed' && vRadial >= -10) {
    // Sleek cylindrical probe fairing shell slices cleanly through atmospheric ascent
    cd *= 0.88;
  }
  const activeEngineShrouds = state.parts.filter(
    (p) => p.engineShroud && !p.shroudJettisoned && PART_MAP[p.partId]?.category === 'engine'
  ).length;
  if (activeEngineShrouds > 0 && state.chuteState === 'stowed') {
    // Cylindrical aerodynamic engine shells streamline interstages & cut atmospheric drag!
    cd *= Math.max(0.72, 1 - activeEngineShrouds * 0.1);
  }
  if (state.chuteState === 'stowed' && vRadial < -10) {
    if (alt > 34_000 && speed > 550) {
      // High-altitude entry: slice cleanly into upper atmosphere for dramatic reentry streak
      cd *= 0.85;
    } else if (alt <= 34_000) {
      // Mid/lower atmosphere aerobraking: decelerates hypersonic entry enough for chutes,
      // while keeping sea-level terminal velocity around ~65-85 m/s so landing WITHOUT a chute is fatal!
      const brakeBlend = Math.min(1, (34_000 - alt) / 16_000);
      const targetCdA = hasAttachedBooster
        ? Math.max(0.7, state.massKg * 0.0018)
        : Math.max(0.55, state.massKg * 0.0033);
      const curCdA = cd * dragArea;
      const desiredCdA = curCdA + (targetCdA - curCdA) * brakeBlend;
      cd = 0.95;
      dragArea = desiredCdA / cd;
    }
  }
  if (state.chuteState === 'semi') {
    dragArea += Math.max(460, state.massKg * 0.14);
    cd = 0.85;
  }
  if (state.chuteState === 'full') {
    dragArea += Math.max(2200, state.massKg * 0.44);
    cd = 0.96;
  }
  if (state.chuteState === 'semi' && alt < 3_500 && vRadial < 0) {
    state.chuteState = 'full';
    soundEngine.playChute();
    setBanner(state, 'MAIN CHUTES FULLY INFLATED!', 110);
    addLog(state, 'MAIN RECOVERY CANOPY FULLY INFLATED', 'success');
  }
  // If chute was opened while ascending/hovering and now begins floating down, auto-engage 50x warp once
  if (
    (state.chuteState === 'semi' || state.chuteState === 'full') &&
    !state.chuteAutoWarpTriggered &&
    vRadial < -0.5 &&
    alt > 100 &&
    state.thrustKn <= 0.5
  ) {
    state.warp = 50;
    state.chuteAutoWarpTriggered = true;
    addLog(state, 'AUTO-WARP 50x ENGAGED FOR PARACHUTE DESCENT', 'info');
  }
  // Reliable Auto-Chute: opens drogue on descent below 12 km and main below 3.5 km
  if (
    state.autoChute &&
    state.launched &&
    !state.landed &&
    state.chuteState === 'stowed' &&
    vRadial < -2 &&
    state.maxAltReached > 45 &&
    alt < 12_000 &&
    (qKpa < 95 || alt < 8_000)
  ) {
    deployParachute(state, campaign, true);
  }

  const dragForceN = 0.5 * atm.rho * speed * speed * cd * dragArea;
  // Smoothly cap peak deceleration so parachute inflation & blunt reentry never cause artificial 500G+ spikes
  const rawDragAccel = speed > 0.1 ? dragForceN / state.massKg : 0;
  const maxSmoothDragAccel =
    state.chuteState === 'full'
      ? Math.max(85, speed * 0.45)
      : state.chuteState === 'semi'
      ? Math.max(80, speed * 0.18)
      : vRadial < -10 && hasHeatShield && !hasAttachedBooster
      ? 145
      : 220;
  const dragAccel =
    speed > 0.1
      ? Math.min(speed / Math.max(dt, 0.01), rawDragAccel, maxSmoothDragAccel)
      : 0;
  const axDrag = speed > 0.1 ? -(state.vx / speed) * dragAccel : 0;
  const ayDrag = speed > 0.1 ? -(state.vy / speed) * dragAccel : 0;

  if (state.launched && !state.landed) {
    if (alt >= EARTH_ATM_HEIGHT && totalThrustKn <= 0.5 && dt > 0.2) {
      // 2nd-order Velocity-Verlet orbital integration keeps orbits rock-solid at 1Kx-100Kx deep-space warp!
      const xNext = state.x + state.vx * dt + 0.5 * axGrav * dt * dt;
      const yNext = state.y + state.vy * dt + 0.5 * ayGrav * dt * dt;
      const rNext = Math.hypot(xNext, yNext) || EARTH_R;
      const gNext = EARTH_MU / (rNext * rNext);
      const axNext = -gNext * (xNext / rNext);
      const ayNext = -gNext * (yNext / rNext);
      state.x = xNext;
      state.y = yNext;
      state.vx += 0.5 * (axGrav + axNext) * dt;
      state.vy += 0.5 * (ayGrav + ayNext) * dt;
      state.time += dt;
    } else {
      state.vx += (axGrav + axThrust + axDrag) * dt;
      state.vy += (ayGrav + ayThrust + ayDrag) * dt;
      state.x += state.vx * dt;
      state.y += state.vy * dt;
      state.time += dt;
    }
  }

  // Recompute telemetry
  const newR = Math.hypot(state.x, state.y);
  const newAlt = newR - EARTH_R;
  const newSpeed = Math.hypot(state.vx, state.vy);
  const feltG = Math.hypot(axThrust + axDrag, ayThrust + ayDrag) / G0;
  state.gForce = state.landed ? 1 : feltG;
  state.maxGReached = Math.max(state.maxGReached, state.gForce);

  // Aerodynamic Heating & Upper/Mid-Atmosphere Reentry Plasma Envelope (extinguishes cleanly by 16 km!)
  const isReentryCorridor =
    vRadial < -15 && state.chuteState === 'stowed' && newAlt > 14_000 && newAlt < 96_000 && newSpeed > 440;
  const heatInput =
    newSpeed > 440 && newAlt > 14_000 && state.chuteState === 'stowed'
      ? atm.rho * Math.pow(newSpeed, 2.55) * 0.68e-6
      : 0;
  // Early pods without a heat shield AND stacks with undecoupled boosters heat dramatically faster on reentry!
  const heatShieldBonus = hasAttachedBooster
    ? hasHeatShield
      ? 1.05
      : 1.65
    : hasHeatShield
    ? 0.14
    : 1.25;
  const coolingRate = newAlt < 24_000 ? 0.22 + atm.pressure * 0.58 : 0.065 + atm.pressure * 0.30;
  const cooling = (state.hullTemp - atm.ambientTemp) * coolingRate;
  state.hullTemp = Math.max(atm.ambientTemp, state.hullTemp + (heatInput * heatShieldBonus - cooling) * dt);
  state.maxTempReached = Math.max(state.maxTempReached, state.hullTemp);

  // Effective thermal failure limit drops when exposed unshielded hulls or undecoupled fuel tanks face reentry fire
  const effectiveMaxHullTemp = hasAttachedBooster
    ? Math.min(state.maxHullTemp, 1280)
    : hasHeatShield
    ? state.maxHullTemp
    : Math.min(state.maxHullTemp, 1400);

  // Upper/mid-atmosphere plasma ionization: ignites near 96 km, peaks in mesosphere/stratosphere, extinguishes by 16 km!
  const topFade = Math.min(1, Math.max(0, (96_000 - newAlt) / 14_000));
  const lowFade = Math.min(1, Math.max(0, (newAlt - 16_000) / 10_000));
  const reentryPlasma =
    vRadial < -10 && state.chuteState === 'stowed' && newAlt > 16_000 && newAlt < 96_000 && newSpeed > 500
      ? Math.min(
          1,
          topFade *
            lowFade *
            Math.pow(Math.max(0, newSpeed - 440) / 1020, 1.35) *
            Math.min(1.65, Math.exp(-(newAlt - 16_000) / 20_000) * 3.8)
        )
      : 0;
  const exitPlasma =
    vRadial >= -10 && newAlt > 8_000 && newAlt < 86_000 && newSpeed > 680
      ? Math.min(
          0.9,
          Math.pow((newSpeed - 680) / 1450, 1.4) * Math.min(1.25, Math.exp(-newAlt / 14_000) * 5.2)
        )
      : 0;
  state.heatFlux =
    newAlt <= 16_000 || state.chuteState !== 'stowed'
      ? exitPlasma
      : Math.min(1, Math.max(reentryPlasma, exitPlasma, Math.max(0, (heatInput - 20) / 320) * lowFade));

  if (state.hullTemp > effectiveMaxHullTemp) {
    state.over = 'overheat';
    triggerExplosion(state);
    const reason = hasAttachedBooster
      ? 'UNDECOUPLED BOOSTER EXPLODED IN REENTRY!'
      : 'UNSHIELDED POD BURNED UP IN REENTRY!';
    setBanner(state, reason, 240);
    addLog(
      state,
      hasAttachedBooster
        ? `REENTRY EXPLOSION: ATTACHED BOOSTER OVERHEATED (${Math.round(state.hullTemp)}K)`
        : `HULL EXCEEDED ${effectiveMaxHullTemp}K MAX RATING — NO HEAT SHIELD`,
      'danger'
    );
    return;
  }

  // High-probability catastrophic reentry breakup for unshielded pods or undecoupled booster stacks!
  // Properly decoupled + heat-shielded capsules have ZERO random reentry explosion risk.
  if (
    isReentryCorridor &&
    (!hasHeatShield || hasAttachedBooster) &&
    newAlt < 76_000 &&
    newSpeed > 520 &&
    (state.heatFlux > 0.24 || state.hullTemp > 680)
  ) {
    const severity = Math.max(0.25, state.heatFlux) * (newSpeed / 950);
    const hazardRatePerSec =
      hasAttachedBooster && !hasHeatShield
        ? 0.24 * severity
        : hasAttachedBooster
        ? 0.16 * severity
        : 0.13 * severity;
    const stepProb = 1 - Math.exp(-hazardRatePerSec * dt);
    if (Math.random() < stepProb) {
      state.over = 'overheat';
      triggerExplosion(state);
      const reason = hasAttachedBooster
        ? 'UNDECOUPLED STAGE EXPLODED DURING REENTRY!'
        : 'UNSHIELDED CAPSULE EXPLODED IN REENTRY!';
      setBanner(state, reason, 240);
      addLog(
        state,
        hasAttachedBooster
          ? 'CATASTROPHIC REENTRY BREAKUP — LOWER BOOSTER WAS NOT DECOUPLED!'
          : 'CATASTROPHIC REENTRY EXPLOSION — NO HEAT SHIELD / CORK ATTACHED!',
        'danger'
      );
      return;
    }
  }

  // Aerodynamic structural breakup: NEVER falsely destroys properly decoupled & heat-shielded capsules or craft under open chutes!
  const isProtectedReentry =
    vRadial < 0 && ((hasHeatShield && !hasAttachedBooster) || state.chuteState !== 'stowed');
  const qLimit = isProtectedReentry ? Infinity : hasAttachedBooster && vRadial < -20 ? 115 : 240;
  const gLimit = state.chuteState !== 'stowed' ? Infinity : isProtectedReentry ? 35 : 22;
  if (state.launched && alt < 55_000 && (qKpa > qLimit || state.gForce > gLimit)) {
    state.over = 'crash';
    triggerExplosion(state);
    setBanner(state, 'AERODYNAMIC STRUCTURAL BREAKUP!', 240);
    addLog(
      state,
      qKpa > qLimit
        ? `DYNAMIC PRESSURE OVER-STRESS (${Math.round(qKpa)} kPa) — VEHICLE BROKE UP`
        : `STRUCTURAL G-LOAD FAILURE (${state.gForce.toFixed(1)}G) — VEHICLE LOST`,
      'danger'
    );
    return;
  }

  // Ground contact & recovery (chutes give soft splashdown/touchdown; landing without chutes impacts fast & explodes!)
  if (state.launched && newAlt <= 0) {
    const nx = state.x / newR;
    const ny = state.y / newR;
    state.x = nx * EARTH_R;
    state.y = ny * EARTH_R;
    const impactSpeed = Math.hypot(state.vx, state.vy);
    const chuteOpen = state.chuteState === 'full' || state.chuteState === 'semi';
    const safeSpeedLimit = chuteOpen ? 18 : canRunwayLand ? 32 : 11;
    const tippedHard = !chuteOpen && Math.abs(localAngle) > 0.92 && (impactSpeed > 5 || state.time > 2.2);

    if ((impactSpeed > safeSpeedLimit && state.maxAltReached > 10) || tippedHard) {
      state.over = 'crash';
      state.warp = 1;
      triggerExplosion(state);
      setBanner(
        state,
        tippedHard && impactSpeed <= safeSpeedLimit
          ? 'LAUNCHPAD TIP-OVER EXPLOSION!'
          : !chuteOpen
          ? `NO CHUTE — FATAL IMPACT AT ${Math.round(impactSpeed)} M/S!`
          : `SURFACE IMPACT AT ${Math.round(impactSpeed)} M/S!`,
        240
      );
      addLog(
        state,
        !chuteOpen
          ? `VEHICLE DESTROYED ON IMPACT (${Math.round(impactSpeed)} m/s) — PARACHUTE REQUIRED!`
          : `VEHICLE LOST ON IMPACT (${Math.round(impactSpeed)} m/s)`,
        'danger'
      );
      return;
    } else {
      state.vx = 0;
      state.vy = 0;
      state.omega = 0;
      state.warp = 1;
      state.landed = true;
      state.phase = 'LANDED';
      state.throttle = 0;
      if (state.maxAltReached > 1_000) {
        soundEngine.playOrbitFanfare();
        setBanner(state, 'SAFE TOUCHDOWN & RECOVERY!', 200);
        addLog(state, 'VEHICLE RECOVERED SAFELY ON EARTH', 'success');
      }
    }
  }

  state.altitude = Math.max(0, newAlt);
  state.speed = newSpeed;
  state.verticalSpeed = state.vx * upX + state.vy * upY;
  state.horizontalSpeed = state.vx * eastX + state.vy * eastY;
  state.mach = mach;
  state.dynamicPressureKpa = qKpa;
  state.atmPressure = atm.pressure;
  state.atmDensity = atm.rho;
  state.twr = (totalThrustKn * 1000) / (state.massKg * gravAccel);
  state.burnTimeSec = totalMdotKgS > 0 ? totalStageTankFuel / totalMdotKgS : 0;
  state.zone = getAtmosphereZone(state.altitude);

  // Milestones & Solar System Encounters
  if (state.altitude > state.maxAltReached) state.maxAltReached = state.altitude;
  if (qKpa > state.maxQReached) state.maxQReached = qKpa;
  if (!state.brokeMach && mach >= 1.0) {
    state.brokeMach = true;
    addLog(state, 'SUPERSONIC: MACH 1.0 CROSSED', 'success');
  }
  if (!state.crossedKarman && state.altitude >= EARTH_ATM_HEIGHT) {
    state.crossedKarman = true;
    if (state.fairingState === 'sealed') {
      setBanner(state, 'IN SPACE (100 KM) — PRESS [F] TO BURST PROBE SHELL!', 190);
      addLog(state, 'EXITED EARTH ATMOSPHERE (100 KM) · PROBE SHELL READY [F]', 'success');
    } else {
      setBanner(state, 'KARMAN LINE (100 KM) — WELCOME TO SPACE!', 150);
      addLog(state, 'EXITED EARTH ATMOSPHERE (100 KM)', 'success');
    }
  }

  const newOrb = computeOrbit(state.x, state.y, state.vx, state.vy);
  state.orbit = newOrb;

  if (!state.orbitAchieved && !newOrb.escaping && newOrb.pe >= EARTH_ATM_HEIGHT && state.altitude >= EARTH_ATM_HEIGHT) {
    state.orbitAchieved = true;
    soundEngine.playOrbitFanfare();
    setBanner(state, 'STABLE LOW EARTH ORBIT ACHIEVED!', 200);
    addLog(state, `ORBIT LOCKED: AP ${Math.round(newOrb.ap / 1000)}KM · PE ${Math.round(newOrb.pe / 1000)}KM`, 'success');
  }

  // Real Solar System Encounter Detection (Moon / Venus / Mars / Jupiter)
  const epochNow = state.missionStartEpochSec + state.time;
  const moonPos = getBodyWorldPosEarthRel('moon', epochNow);
  const distToMoon = Math.hypot(state.x - moonPos.x, state.y - moonPos.y);
  if (!state.reachedMoonEncounter && (distToMoon < 66_000_000 || (!newOrb.escaping && newOrb.ap > 340_000_000))) {
    state.reachedMoonEncounter = true;
    soundEngine.playOrbitFanfare();
    setBanner(state, 'LUNAR ENCOUNTER TRAJECTORY ACHIEVED!', 220);
    addLog(state, 'ENTERED MOON SPHERE OF INFLUENCE — LANDING AVAILABLE!', 'success');
    if (campaign.settings.autoWarpStop) state.warp = 1;
  }
  if (newOrb.escaping && newSpeed > 11_300) {
    if (!state.reachedVenusEncounter && state.targetBodyId === 'venus') {
      state.reachedVenusEncounter = true;
      setBanner(state, 'VENUS TRANSFER TRAJECTORY CONFIRMED!', 200);
      addLog(state, 'INTERPLANETARY INJECTION TOWARD VENUS!', 'success');
    }
    if (!state.reachedMarsEncounter && state.targetBodyId === 'mars') {
      state.reachedMarsEncounter = true;
      setBanner(state, 'MARS TRANSFER TRAJECTORY CONFIRMED!', 200);
      addLog(state, 'INTERPLANETARY INJECTION TOWARD MARS!', 'success');
    }
    if (!state.reachedJupiterEncounter && state.targetBodyId === 'jupiter' && newSpeed > 13_800) {
      state.reachedJupiterEncounter = true;
      setBanner(state, 'JUPITER DEEP-SPACE ESCAPE CONFIRMED!', 200);
      addLog(state, 'HYPERBOLIC INJECTION TOWARD JUPITER!', 'success');
    }
  }

  // Update drifting debris
  for (const d of state.debris) {
    d.age += dt;
    const dr = Math.hypot(d.x, d.y) || EARTH_R;
    const dg = EARTH_MU / (dr * dr);
    d.vx += (-dg * (d.x / dr)) * dt;
    d.vy += (-dg * (d.y / dr)) * dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.ang += d.omega * dt;
  }
  state.debris = state.debris.filter((d) => d.age < 25);
}
