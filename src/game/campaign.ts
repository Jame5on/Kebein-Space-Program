// ============================================================================
// KEIBEIN CAMPAIGN STATE, ECONOMY, SAVE/LOAD, SCIENCE & YEAR-END ENGINE
// Persists via localStorage + JSON export/import.
// ============================================================================

import { PART_CATALOG, PART_MAP, HERITAGE_MAP } from './catalog';
import { createInitialCrewRoster, ensureCrewRoster } from './crew';
import {
  createIntroNewspapers,
  generateSpecialFirstNewspaper,
  generateYearEndNewspaper,
} from './newspapers';
import { EARTH_ATM_HEIGHT } from './physics';
import {
  ACHIEVEMENTS,
  generateContractsForYear,
  INFRASTRUCTURE_TRACK,
  PARLIAMENT_OBJECTIVES,
  TECH_NODE_MAP,
  TECH_TREE_NODES,
} from './techTree';
import {
  CampaignState,
  DifficultyPreset,
  FlightState,
  LandingOutcome,
  MissionResultSummary,
  NewspaperEdition,
} from './types';

export const SAVE_STORAGE_KEY = 'keibein_space_program_save_v1';
export const SANDBOX_STORAGE_KEY = 'keibein_space_program_sandbox_v1';
export const SANDBOX_UNLIMITED_MONEY_K = 999_999_999;
export const SANDBOX_UNLIMITED_SCIENCE = 999_999;

const POLITICAL_EVENTS = [
  { headline: 'ECONOMIC BOOM SWELLS KEIBEIN TREASURY', body: 'Strong maritime trade yields extra revenue for science grants (+15% annual budget).', mult: 1.15 },
  { headline: 'PARLIAMENT ELECTION SHIFTS SCIENCE COMMITTEE', body: 'Incoming legislators pledge steady support provided rockets fly reliably.', mult: 1.0 },
  { headline: 'MILD RECESSION PROMPTS TREASURY CAUTION', body: 'Finance ministers tighten discretionary spending across ministries (-12% annual budget).', mult: 0.88 },
  { headline: 'PUBLIC SPACE FEVER SWEEPS PROVINCES', body: 'Youth astronomy clubs boom nationwide, encouraging generous funding (+12% annual budget).', mult: 1.12 },
  { headline: 'DEFENSE AUDIT QUESTIONS OVERRUNS', body: 'Lawmakers demand tighter accounting from contractors (-8% annual budget).', mult: 0.92 },
];

export function createInitialCampaign(difficulty: DifficultyPreset = 'standard'): CampaignState {
  const startMoney = difficulty === 'story' ? 1800 : difficulty === 'director' ? 950 : 1200;
  const startSci = difficulty === 'story' ? 20 : difficulty === 'director' ? 0 : 10;
  const partProgress: CampaignState['partProgress'] = {};
  for (const p of PART_CATALOG) {
    partProgress[p.id] = {
      upgradeLevel: 0,
      flights: 0,
      successes: 0,
      failures: 0,
      failurePenalty: 0,
      investigationPending: false,
    };
  }

  return {
    version: 1,
    year: 1950,
    month: 3,
    moneyK: startMoney,
    debtK: 0,
    science: startSci,
    prestige: 20,
    publicOpinion: 62,
    doctrine: 'none',
    unlockedTechIds: ['prop_ballistic', 'av_gyro'],
    infrastructure: {
      tooling: 0,
      launch_pad: 0,
      tracking_net: 0,
      test_stand: 0,
      vab_bay: 0,
    },
    partProgress,
    unlockedAchievements: [],
    experimentCounts: {},
    contracts: generateContractsForYear(1950, []),
    financeHistory: [
      {
        year: 1950,
        annualGrantK: startMoney,
        contractIncomeK: 0,
        launchCostsK: 0,
        upkeepCostsK: 0,
        researchMoneyK: 0,
        loanInterestK: 0,
        endBalanceK: startMoney,
        politicalNote: 'Founding Charter of the Keibein National Space Program',
      },
    ],
    newspapers: createIntroNewspapers(),
    moonMapped: false,
    commsSatellitesActive: 0,
    totalLaunches: 0,
    totalSuccesses: 0,
    totalCrewDeaths: 0,
    yearStats: {
      launches: 0,
      successes: 0,
      failures: 0,
      crewDeaths: 0,
      firsts: [],
      launchCostsK: 0,
      contractIncomeK: 0,
      researchMoneyK: 0,
      maxAltYearM: 0,
    },
    bestRunRecorder: [],
    savedScripts: [
      {
        name: 'Standard Gravity Turn',
        rules: [
          { id: 'r1', enabled: true, variable: 'altitude', operator: '>', threshold: 2000, action: 'pitch', value: 78 },
          { id: 'r2', enabled: true, variable: 'altitude', operator: '>', threshold: 24000, action: 'pitch', value: 45 },
          { id: 'r3', enabled: true, variable: 'altitude', operator: '>', threshold: 65000, action: 'pitch', value: 8 },
          { id: 'r4', enabled: true, variable: 'ap', operator: '>', threshold: 200000, action: 'throttle', value: 0 },
        ],
      },
    ],
    crewRoster: createInitialCrewRoster(),
    settings: {
      assistLevel: difficulty === 'director' ? 'director' : 'cadet',
      difficulty,
      soundEnabled: true,
      musicEnabled: false,
      colorblindPalette: false,
      uiScale: 1,
      advisorBarEnabled: true,
      autoWarpStop: true,
      hardIgnitionFailures: difficulty === 'director',
      hardNoPauseDuringBurns: false,
      hardLimitedMemory: difficulty === 'director',
    },
    tutorialStep: 0,
    hiveCoresBuilt: 0,
  };
}

export function createSandboxCampaign(): CampaignState {
  const base = createInitialCampaign('standard');
  const maxedInfra: Record<string, number> = {};
  for (const track of INFRASTRUCTURE_TRACK) {
    maxedInfra[track.id] = track.maxLevel;
  }
  const maxedParts: CampaignState['partProgress'] = {};
  for (const p of PART_CATALOG) {
    maxedParts[p.id] = {
      upgradeLevel: 3,
      flights: 12,
      successes: 12,
      failures: 0,
      failurePenalty: 0,
      investigationPending: false,
    };
  }
  const allCrew = createInitialCrewRoster().map((m) => ({
    ...m,
    recruited: true,
    status: 'ready' as const,
  }));

  return {
    ...base,
    isSandbox: true,
    year: 1970,
    month: 1,
    moneyK: SANDBOX_UNLIMITED_MONEY_K,
    debtK: 0,
    science: SANDBOX_UNLIMITED_SCIENCE,
    prestige: 100,
    publicOpinion: 100,
    doctrine: 'precision',
    unlockedTechIds: TECH_TREE_NODES.map((n) => n.id),
    infrastructure: maxedInfra,
    partProgress: maxedParts,
    contracts: generateContractsForYear(1970, []),
    financeHistory: [
      {
        year: 1970,
        annualGrantK: 0,
        contractIncomeK: 0,
        launchCostsK: 0,
        upkeepCostsK: 0,
        researchMoneyK: 0,
        loanInterestK: 0,
        endBalanceK: SANDBOX_UNLIMITED_MONEY_K,
        politicalNote: 'Free-for-All Sandbox Charter — Unlimited Funding & Full Tech Unlocked',
      },
    ],
    moonMapped: true,
    commsSatellitesActive: 4,
    crewRoster: allCrew,
    settings: {
      ...base.settings,
      assistLevel: 'cadet',
      difficulty: 'sandbox',
      hardIgnitionFailures: false,
      hardNoPauseDuringBurns: false,
      hardLimitedMemory: false,
    },
  };
}

export function saveCampaignToStorage(state: CampaignState): void {
  try {
    const key = state.isSandbox ? SANDBOX_STORAGE_KEY : SAVE_STORAGE_KEY;
    localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCampaignFromStorage(): CampaignState | null {
  try {
    const raw = localStorage.getItem(SAVE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignState;
    if (parsed && typeof parsed.year === 'number' && Array.isArray(parsed.unlockedTechIds)) {
      parsed.isSandbox = false;
      parsed.contracts = generateContractsForYear(parsed.year, parsed.unlockedAchievements || []);
      parsed.crewRoster = ensureCrewRoster(parsed.crewRoster);
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export function loadSandboxFromStorage(): CampaignState | null {
  try {
    const raw = localStorage.getItem(SANDBOX_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CampaignState;
    if (parsed && typeof parsed.year === 'number' && Array.isArray(parsed.unlockedTechIds)) {
      parsed.isSandbox = true;
      parsed.year = 1970;
      parsed.moneyK = SANDBOX_UNLIMITED_MONEY_K;
      parsed.science = SANDBOX_UNLIMITED_SCIENCE;
      parsed.unlockedTechIds = TECH_TREE_NODES.map((n) => n.id);
      for (const track of INFRASTRUCTURE_TRACK) {
        parsed.infrastructure[track.id] = track.maxLevel;
      }
      for (const p of PART_CATALOG) {
        const cur = parsed.partProgress[p.id];
        parsed.partProgress[p.id] = {
          upgradeLevel: 3,
          flights: cur?.flights ?? 12,
          successes: cur?.successes ?? 12,
          failures: 0,
          failurePenalty: 0,
          investigationPending: false,
        };
      }
      parsed.crewRoster = ensureCrewRoster(parsed.crewRoster).map((m) => ({
        ...m,
        recruited: true,
        status: 'ready' as const,
      }));
      parsed.contracts = generateContractsForYear(1970, parsed.unlockedAchievements || []);
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export function isPartUnlocked(partId: string, state: CampaignState): boolean {
  const part = PART_MAP[partId];
  if (!part) return false;
  if (state.isSandbox) return true;
  return state.unlockedTechIds.includes(part.techNodeId) && state.year >= part.year;
}

export function isVehicleUnlocked(vehicleId: string, state: CampaignState): boolean {
  const v = HERITAGE_MAP[vehicleId];
  if (!v) return false;
  if (state.isSandbox) return true;
  if (v.doctrineReq && state.doctrine !== v.doctrineReq) return false;
  return state.unlockedTechIds.includes(v.techNodeId) && state.year >= v.year;
}

export function canResearchNode(nodeId: string, state: CampaignState): { ok: boolean; reason?: string } {
  const node = TECH_NODE_MAP[nodeId];
  if (!node) return { ok: false, reason: 'Unknown node' };
  if (state.unlockedTechIds.includes(nodeId)) return { ok: false, reason: 'Already researched' };
  if (state.year < node.year) return { ok: false, reason: `Available in ${node.year}` };
  for (const pre of node.prereqs) {
    if (!state.unlockedTechIds.includes(pre)) {
      return { ok: false, reason: `Requires ${TECH_NODE_MAP[pre]?.name ?? pre}` };
    }
  }
  if (state.science < node.costScience) {
    return { ok: false, reason: `Needs ${node.costScience} Science` };
  }
  return { ok: true };
}

/** Diminishing returns helper: 100% -> 55% -> 30% -> 15% */
function diminishingMult(priorCount: number, hasLampSentinel: boolean): number {
  const table = [1.0, 0.55, 0.30, 0.15];
  const base = table[Math.min(table.length - 1, priorCount)];
  return hasLampSentinel ? Math.min(1, base + (1 - base) * 0.5) : base;
}

/**
 * Evaluate completed mission, calculate science (with diminishing returns),
 * achievements, contracts, heritage updates, failure analysis, and special newspapers.
 */
export function evaluateMissionAndApply(
  campaign: CampaignState,
  flight: FlightState,
  partIdsFlown: string[],
  vehicleCostK: number,
  landingOutcome?: LandingOutcome
): {
  nextCampaign: CampaignState;
  summary: MissionResultSummary;
  specialNewspaper?: NewspaperEdition;
} {
  const next: CampaignState = JSON.parse(JSON.stringify(campaign));
  next.crewRoster = ensureCrewRoster(next.crewRoster);
  const trackingBonus = 1 + (next.infrastructure.tracking_net ?? 0) * 0.12 + next.commsSatellitesActive * 0.05;
  const hasLamp = partIdsFlown.includes('P90');
  const flownIds = new Set([...(flight.crewIds ?? []), ...(flight.animalIds ?? [])]);
  const crewScienceMult =
    1 +
    next.crewRoster
      .filter((m) => flownIds.has(m.id))
      .reduce((sum, m) => sum + (m.scienceBonusPct ?? 0) / 100, 0);
  const partScienceMult =
    (1 + partIdsFlown.reduce((sum, pid) => sum + (PART_MAP[pid]?.scienceBonus ?? 0), 0) * 0.6) *
    crewScienceMult;
  const autopilotPenalty = flight.usedAutopilot ? 0.75 : 1.0;

  const scienceBreakdown: Array<{ label: string; amount: number }> = [];
  const addExp = (key: string, label: string, baseSci: number) => {
    const prior = next.experimentCounts[key] ?? 0;
    const amt = Math.max(3, Math.round(baseSci * diminishingMult(prior, hasLamp) * trackingBonus * partScienceMult * autopilotPenalty));
    next.experimentCounts[key] = prior + 1;
    scienceBreakdown.push({ label: prior > 0 ? `${label} (repeat #${prior + 1})` : label, amount: amt });
  };

  // Attempt / Flight Telemetry Science (even rocky 1950s test flights teach your engineers!)
  if (flight.launched && flight.maxAltReached >= 150 && flight.maxAltReached < 5_000) {
    addExp('atm_low_test', 'Low-Altitude Flight Test Data', 8);
  }
  if (flight.maxAltReached >= 5_000) {
    addExp('atm_high', 'High-Atmosphere Telemetry', 14);
  }
  if (flight.maxAltReached >= EARTH_ATM_HEIGHT) {
    addExp('space_low', 'Space Low (Above 100 km) Measurements', 26);
  }
  if (flight.orbitAchieved) {
    addExp('earth_orbit', 'Stable Earth Orbit Experiment Suite', 45);
  }
  if (flight.reachedMoonEncounter) {
    addExp('moon_space', 'Cislunar / Lunar Flyby Science', 80);
  }
  if (flight.reachedVenusEncounter) {
    addExp('venus_space', 'Venus Interplanetary Flyby Data', 110);
  }
  if (flight.reachedMarsEncounter) {
    addExp('mars_space', 'Mars Interplanetary Flyby Data', 115);
  }
  if (flight.reachedJupiterEncounter) {
    addExp('jupiter_space', 'Jupiter Outer-System Telemetry', 160);
  }
  if (flight.failures.length > 0) {
    scienceBreakdown.push({ label: 'Post-Failure Anomaly Telemetry', amount: 12 * flight.failures.length });
  }
  if (landingOutcome && landingOutcome.scienceEarned > 0) {
    scienceBreakdown.push({
      label: `${landingOutcome.bodyId.toUpperCase()} Landing (${landingOutcome.result.toUpperCase()})`,
      amount: landingOutcome.scienceEarned,
    });
  }

  const crewLost =
    flight.isCrewed &&
    (flight.over === 'crash' ||
      flight.over === 'overheat' ||
      flight.over === 'suffocated' ||
      landingOutcome?.result === 'crash');

  const safeReturn =
    !flight.over &&
    (flight.landed ||
      flight.orbitAchieved ||
      flight.reachedMoonEncounter ||
      flight.reachedVenusEncounter ||
      flight.reachedMarsEncounter ||
      flight.reachedJupiterEncounter ||
      (landingOutcome && landingOutcome.result !== 'crash'));

  const missionSuccess = Boolean(
    !crewLost &&
      (safeReturn || flight.maxAltReached >= 50_000) &&
      flight.over !== 'crash' &&
      flight.over !== 'overheat'
  );

  // Runway recovery refund (Gale Spaceplane / Kite Glider = 70% refund on perfect runway landing!)
  let runwayRecoveredK = 0;
  if (landingOutcome?.bodyId === 'earth_runway' && landingOutcome.result === 'perfect') {
    runwayRecoveredK = Math.round(vehicleCostK * 0.7);
  } else if (landingOutcome?.bodyId === 'earth_runway' && landingOutcome.result === 'hard') {
    runwayRecoveredK = Math.round(vehicleCostK * 0.35);
  }

  // Unlock special planetary flags (P09 Moon mapping, P08 Comms income)
  if (partIdsFlown.includes('P09') && (flight.reachedMoonEncounter || flight.orbitAchieved)) {
    next.moonMapped = true;
  }
  if (partIdsFlown.includes('P08') && flight.orbitAchieved) {
    next.commsSatellitesActive += 1;
  }

  // Check Achievements
  const newAchievements: string[] = [];
  let prestigeDelta = missionSuccess ? 3 : -4;
  let opinionDelta = missionSuccess ? 3 : -5;
  let specialNewspaper: NewspaperEdition | undefined;

  const priorAchievements = new Set(campaign.unlockedAchievements);

  const grantAch = (id: string) => {
    if (next.unlockedAchievements.includes(id)) return;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return;
    next.unlockedAchievements.push(id);
    newAchievements.push(def.title);
    next.yearStats.firsts.push(def.title);
    scienceBreakdown.push({ label: `FIRST: ${def.title}`, amount: def.scienceReward });
    prestigeDelta += def.prestigeReward;
    opinionDelta += Math.round(def.prestigeReward * 0.6);

    if (def.specialNewspaperId && !specialNewspaper) {
      specialNewspaper = generateSpecialFirstNewspaper(
        def.specialNewspaperId as 'first_satellite' | 'first_crewed_orbit' | 'first_lunar_landing',
        next,
        flight.vehicleName
      );
      next.newspapers.unshift(specialNewspaper);
    }
  };

  if (flight.maxAltReached >= 50_000) grantAch('first_50km');
  if (flight.maxAltReached >= EARTH_ATM_HEIGHT) grantAch('first_karman');
  if (flight.hasAnimal && flight.maxAltReached >= 80_000 && flight.landed && !flight.over) grantAch('first_animal');
  if (flight.orbitAchieved && partIdsFlown.some((p) => PART_MAP[p]?.isProbe)) grantAch('first_satellite');
  if (flight.isCrewed && !crewLost && flight.maxAltReached >= EARTH_ATM_HEIGHT && flight.landed) grantAch('first_crewed_sub');
  if (flight.isCrewed && !crewLost && flight.orbitAchieved) grantAch('first_crewed_orbit');
  if (flight.reachedMoonEncounter) grantAch('first_lunar_flyby');
  if (next.moonMapped) grantAch('first_lunar_map');
  if (!flight.isCrewed && landingOutcome && landingOutcome.result !== 'crash' && landingOutcome.bodyId !== 'earth_runway') {
    grantAch('first_probe_land');
  }
  if (flight.reachedVenusEncounter || flight.reachedMarsEncounter) grantAch('first_venus_mars');
  if (landingOutcome?.bodyId === 'earth_runway' && landingOutcome.result !== 'crash') grantAch('first_runway');
  if (flight.isCrewed && landingOutcome?.bodyId === 'moon' && landingOutcome.result !== 'crash') grantAch('first_crewed_lunar');
  if (partIdsFlown.includes('C91') && flight.orbitAchieved) grantAch('first_station');
  if (flight.reachedJupiterEncounter) grantAch('first_jupiter');

  // Check Parliament Objectives — ANY uncompleted objective can be achieved immediately with no date gates!
  let moneyEarnedK = runwayRecoveredK;
  const completedContracts: string[] = [];
  for (const obj of PARLIAMENT_OBJECTIVES) {
    if (obj.achievementId && priorAchievements.has(obj.achievementId)) continue;
    let met = false;
    if (obj.objectiveType === 'altitude_50' && flight.maxAltReached >= 50_000) met = true;
    if (obj.objectiveType === 'altitude_100' && flight.maxAltReached >= EARTH_ATM_HEIGHT) met = true;
    if (obj.objectiveType === 'suborbital_animal' && flight.hasAnimal && flight.maxAltReached >= 80_000 && !flight.over) met = true;
    if (obj.objectiveType === 'first_satellite' && flight.orbitAchieved) met = true;
    if (obj.objectiveType === 'polar_weather' && partIdsFlown.includes('P07') && flight.orbitAchieved) met = true;
    if (obj.objectiveType === 'comms_relay' && partIdsFlown.includes('P08') && flight.orbitAchieved) met = true;
    if (obj.objectiveType === 'crewed_suborbital' && flight.isCrewed && !crewLost && flight.maxAltReached >= EARTH_ATM_HEIGHT) met = true;
    if (obj.objectiveType === 'crewed_orbit' && flight.isCrewed && !crewLost && flight.orbitAchieved) met = true;
    if (obj.objectiveType === 'lunar_flyby' && flight.reachedMoonEncounter) met = true;
    if (obj.objectiveType === 'lunar_probe_land' && landingOutcome?.bodyId === 'moon' && landingOutcome.result !== 'crash') met = true;
    if (obj.objectiveType === 'crewed_lunar_land' && flight.isCrewed && landingOutcome?.bodyId === 'moon' && landingOutcome.result !== 'crash') met = true;
    if (obj.objectiveType === 'runway_spaceplane' && landingOutcome?.bodyId === 'earth_runway' && landingOutcome.result !== 'crash') met = true;
    if (obj.objectiveType === 'mars_flyby' && (flight.reachedMarsEncounter || flight.reachedVenusEncounter)) met = true;

    if (met) {
      completedContracts.push(obj.title);
      moneyEarnedK += obj.rewardMoneyK;
      scienceBreakdown.push({ label: `OBJECTIVE: ${obj.title}`, amount: obj.rewardScience });
      prestigeDelta += obj.prestigeReward;
    }
  }
  // Immediately refresh active objectives so new goals appear right away without waiting for a new year
  next.contracts = generateContractsForYear(next.year, next.unlockedAchievements);

  // Crew & Bio-Pioneer Animal Flight Record Updates
  const animalLost =
    flight.hasAnimal &&
    (flight.over === 'crash' ||
      flight.over === 'overheat' ||
      flight.over === 'suffocated' ||
      landingOutcome?.result === 'crash');

  const crewFlown: NonNullable<MissionResultSummary['crewFlown']> = [];
  for (const member of next.crewRoster) {
    if (!flownIds.has(member.id)) continue;
    const lost = member.kind === 'astronaut' ? crewLost : animalLost;
    member.missionsFlown += 1;
    member.maxAltM = Math.max(member.maxAltM, Math.round(flight.maxAltReached));
    if (flight.orbitAchieved) member.orbitAchieved = true;
    if (lost) member.status = 'lost';
    crewFlown.push({
      id: member.id,
      name: member.name,
      kind: member.kind,
      species: member.species,
      lost,
    });
  }

  // Crew Fatality Political Shock!
  if (crewLost) {
    prestigeDelta -= 22;
    opinionDelta -= 26;
    next.totalCrewDeaths += flight.crewCount;
    next.yearStats.crewDeaths += flight.crewCount;
    specialNewspaper = generateSpecialFirstNewspaper('fatal_accident', next, flight.vehicleName);
    next.newspapers.unshift(specialNewspaper);
  }

  // Update Flight Heritage & Failure Penalties per flown part (Section 5G)
  const failedIds = new Set(flight.failures.map((f) => f.partId));
  for (const pid of partIdsFlown) {
    const prog = next.partProgress[pid];
    if (!prog) continue;
    prog.flights += 1;
    if (failedIds.has(pid)) {
      prog.failures += 1;
      prog.failurePenalty = 4;
      prog.investigationPending = true;
    } else if (missionSuccess) {
      prog.successes += 1;
    }
  }
  if (partIdsFlown.includes('T12')) next.hiveCoresBuilt += 1;

  const scienceEarned = scienceBreakdown.reduce((s, item) => s + item.amount, 0);
  if (next.isSandbox) {
    next.science = SANDBOX_UNLIMITED_SCIENCE;
    next.moneyK = SANDBOX_UNLIMITED_MONEY_K;
    next.debtK = 0;
    // In Free-for-All Sandbox, keep crew ready & parts penalty-free so players can freely experiment
    next.crewRoster = next.crewRoster.map((m) => ({ ...m, recruited: true, status: 'ready' }));
    for (const pid of Object.keys(next.partProgress)) {
      next.partProgress[pid].upgradeLevel = 3;
      next.partProgress[pid].failurePenalty = 0;
      next.partProgress[pid].investigationPending = false;
    }
  } else {
    next.science += scienceEarned;
    next.moneyK += moneyEarnedK;
  }
  next.prestige = Math.max(0, Math.min(100, next.prestige + prestigeDelta));
  next.publicOpinion = Math.max(5, Math.min(100, next.publicOpinion + opinionDelta));
  next.totalLaunches += 1;
  if (missionSuccess) next.totalSuccesses += 1;

  next.yearStats.launches += 1;
  if (missionSuccess) next.yearStats.successes += 1;
  else next.yearStats.failures += 1;
  next.yearStats.contractIncomeK += moneyEarnedK;
  next.yearStats.maxAltYearM = Math.max(next.yearStats.maxAltYearM, flight.maxAltReached);

  // Advance calendar by 2 months per launch (stay in 1970 for Sandbox)
  if (!next.isSandbox) {
    next.month += 2;
  }
  if (flight.recorder.length > next.bestRunRecorder.length) {
    next.bestRunRecorder = flight.recorder;
  }

  // Plain-language + Raw "Why did this fail?" diagnostic (Section 14 QoL)
  let plainFailureSummary = 'Mission completed without fatal structural loss.';
  if (flight.over === 'crash') {
    if (flight.altitude > 250) {
      const dangerLog = flight.logs.find((l) => l.level === 'danger')?.text;
      plainFailureSummary = dangerLog
        ? `In-flight structural/engine loss at ${(flight.altitude / 1000).toFixed(1)} km: ${dangerLog}.`
        : `Vehicle suffered an in-flight failure at ${(flight.altitude / 1000).toFixed(1)} km.`;
    } else {
      plainFailureSummary = `Vehicle impacted Earth too fast (${Math.round(flight.speed)} m/s). Add or deploy parachutes below 65 km, or fire a retro-burn before touchdown.`;
    }
  } else if (flight.over === 'overheat') {
    plainFailureSummary = `Reentry friction heated the hull to ${Math.round(flight.maxTempReached)}K, exceeding its ${flight.maxHullTemp}K rating. Attach a Heat Shield (such as Ablative Cork) to early pods and decouple lower boosters before atmospheric reentry!`;
  } else if (flight.over === 'suffocated') {
    plainFailureSummary = 'Crew life support ran out of Oxygen or accumulated lethal CO2. Add higher-tier Life Support modules (LS02/LS03) and keep batteries charged.';
  } else if (flight.over === 'power_dead') {
    plainFailureSummary = 'Unmanned probe battery depleted completely. Attach Solar Panels (PW03), Fuel Cells (PW04), or an RTG (PW05) and deploy solar wings in space.';
  } else if (landingOutcome?.result === 'crash') {
    plainFailureSummary = `Landing touchdown was too hard (V=${landingOutcome.touchdownVSpeed} m/s, H=${landingOutcome.touchdownHSpeed} m/s). Aim for the flat marked safe zone under 5 m/s vertical speed.`;
  } else if (flight.failures.length > 0) {
    plainFailureSummary = flight.failures[0].plainExplanation;
  }

  const rawFailureTelemetry = `maxAlt=${Math.round(flight.maxAltReached)}m | maxQ=${flight.maxQReached.toFixed(1)}kPa | maxG=${flight.maxGReached.toFixed(1)}G | peakTemp=${Math.round(flight.maxTempReached)}K/${flight.maxHullTemp}K | endState=${flight.over || landingOutcome?.result || 'nominal'} | hardwareFaults=${flight.failures.length}`;

  const summary: MissionResultSummary = {
    vehicleName: flight.vehicleName,
    dateLabel: `${campaign.year}-${String(campaign.month).padStart(2, '0')}`,
    success: missionSuccess,
    crewLost,
    maxAltitudeM: flight.maxAltReached,
    orbitAchieved: flight.orbitAchieved,
    targetReached: flight.reachedJupiterEncounter
      ? 'Jupiter'
      : flight.reachedMarsEncounter
      ? 'Mars'
      : flight.reachedVenusEncounter
      ? 'Venus'
      : flight.reachedMoonEncounter
      ? 'Moon'
      : undefined,
    landingOutcome,
    scienceEarned,
    scienceBreakdown,
    moneyEarnedK,
    prestigeDelta,
    publicOpinionDelta: opinionDelta,
    newAchievements,
    completedContracts,
    failures: flight.failures,
    plainFailureSummary,
    rawFailureTelemetry,
    recorder: flight.recorder,
    partIdsFlown,
    crewFlown,
    usedAutopilot: flight.usedAutopilot,
    runwayRecoveredK,
  };

  return { nextCampaign: next, summary, specialNewspaper };
}

/**
 * Advance to January of the next year: compute annual budget grant, upkeep,
 * loan interest, domestic political events, and Year-End Newspaper!
 */
export function advanceCampaignYear(campaign: CampaignState): {
  nextCampaign: CampaignState;
  newspaper: NewspaperEdition;
} {
  const next: CampaignState = JSON.parse(JSON.stringify(campaign));
  const completedYear = next.year;
  const pol = POLITICAL_EVENTS[completedYear % POLITICAL_EVENTS.length];

  // Annual Government Grant Formula (Section 4)
  const diffMult = next.settings.difficulty === 'story' ? 1.35 : next.settings.difficulty === 'director' ? 0.8 : 1.0;
  const eraBase = 900 + Math.max(0, completedYear - 1950) * 165;
  const prestigeBonus = next.prestige * 16;
  const opinionMult = 0.72 + (next.publicOpinion / 100) * 0.56;
  const deathPenalty = next.yearStats.crewDeaths > 0 ? 0.65 : 1.0;
  const commsBonus = next.commsSatellitesActive * 180;

  const annualGrantK = Math.round(
    (eraBase + prestigeBonus) * opinionMult * pol.mult * deathPenalty * diffMult + commsBonus
  );

  // Facility upkeep & Emergency Loan interest (10%)
  const infraLevels = Object.values(next.infrastructure).reduce((s, v) => s + v, 0);
  const upkeepCostsK = 140 + infraLevels * 55;
  const loanInterestK = Math.round(next.debtK * 0.1);

  next.moneyK = next.moneyK + annualGrantK - upkeepCostsK - loanInterestK;
  if (next.moneyK < 0) {
    // Emergency Treasury Bridge Loan automatically covers deficit with consequences
    const shortfall = Math.abs(next.moneyK);
    next.debtK += shortfall;
    next.moneyK = 120;
    next.publicOpinion = Math.max(10, next.publicOpinion - 8);
  }

  const grantReason =
    next.yearStats.crewDeaths > 0
      ? 'Reduced following fatal crew inquiry and mandatory safety overhaul.'
      : next.yearStats.firsts.length > 0
      ? `Expanded on the back of ${next.yearStats.firsts.length} historic national firsts and strong public pride.`
      : next.yearStats.launches === 0
      ? 'Trimmed slightly after a quiet year on Launch Pad One.'
      : 'Adjusted for annual flight performance and public approval.';

  const newspaper = generateYearEndNewspaper(
    next,
    completedYear,
    annualGrantK,
    grantReason,
    pol.headline,
    pol.body
  );

  next.financeHistory.push({
    year: completedYear + 1,
    annualGrantK,
    contractIncomeK: next.yearStats.contractIncomeK,
    launchCostsK: next.yearStats.launchCostsK,
    upkeepCostsK,
    researchMoneyK: next.yearStats.researchMoneyK,
    loanInterestK,
    endBalanceK: next.moneyK,
    politicalNote: pol.headline,
  });

  next.year = Math.min(1970, completedYear + 1);
  next.month = 1;
  next.newspapers.unshift(newspaper);
  next.contracts = generateContractsForYear(next.year, next.unlockedAchievements);
  next.yearStats = {
    launches: 0,
    successes: 0,
    failures: 0,
    crewDeaths: 0,
    firsts: [],
    launchCostsK: 0,
    contractIncomeK: 0,
    researchMoneyK: 0,
    maxAltYearM: 0,
  };

  return { nextCampaign: next, newspaper };
}
