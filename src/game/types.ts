// ============================================================================
// KEIBEIN SPACE PROGRAM (1950-1970) — CORE DATA MODELS & TYPES
// Extensible architecture so 1970+ eras can be appended purely as data.
// ============================================================================

export type GameScreen =
  | 'TITLE'
  | 'INTRO_NEWSPAPER'
  | 'HQ'
  | 'SOLAR_MAP'
  | 'CREW'
  | 'RESEARCH'
  | 'HANGAR'
  | 'FLIGHT'
  | 'LANDING'
  | 'RESULTS'
  | 'YEAR_NEWSPAPER'
  | 'FINANCE'
  | 'ACHIEVEMENTS'
  | 'ARCHIVE'
  | 'SETTINGS'
  | 'GLOSSARY';

export type CrewKind = 'astronaut' | 'animal';
export type AnimalSpecies = 'dog' | 'monkey' | 'mouse' | 'tortoise';

export interface CrewMember {
  id: string;
  kind: CrewKind;
  name: string;
  callsign: string;
  species?: AnimalSpecies; // Only for bio-pioneer animals
  role: string;
  bio: string;
  trait: string;
  bonusLabel: string;
  scienceBonusPct?: number;
  suitColor: string;
  visorColor: string;
  skinOrFurColor: string;
  accentColor: string;
  recruited: boolean;
  recruitCostK: number;
  status: 'ready' | 'lost';
  missionsFlown: number;
  maxAltM: number;
  orbitAchieved: boolean;
}

export type PartCategory =
  | 'engine'
  | 'tank'
  | 'capsule'
  | 'probe'
  | 'support';

export type SupportSubtype =
  | 'heatshield'
  | 'parachute'
  | 'guidance'
  | 'power'
  | 'comms'
  | 'lifesupport'
  | 'decoupler'
  | 'fin'
  | 'shroud';

export type PartVariant = 'budget' | 'standard' | 'premium';
export type UpgradeLevel = 0 | 1 | 2 | 3;
export type PropellantType = 'alcohol' | 'kerolox' | 'hypergolic' | 'hydrolox' | 'solid' | 'nuclear' | 'electric' | 'monoprop';
export type EraId = '1950s_early' | '1950s_late' | '1960s_early' | '1960s_late';

export interface PartCatalogDef {
  id: string;
  name: string;
  shortName: string;
  category: PartCategory;
  subtype?: SupportSubtype;
  year: number;
  era: EraId;
  techNodeId: string;
  original?: boolean; // Original Keibein hardware
  lore: string;       // In-universe Keibein engineer blurb (never names real-world counterparts)

  // Baseline Standard-variant specs (mass in kg, thrust in kN, Isp in s, cost in ₭K)
  dryMassKg: number;
  wetMassKg?: number;       // For tanks/self-contained stages (includes propellant)
  propellant?: PropellantType;
  thrustSlKn?: number;
  thrustVacKn?: number;
  ispSl?: number;
  ispVac?: number;
  reliability: number;      // 0..99 baseline Standard %
  costK: number;            // in thousands of Keibein crowns (₭K)
  buildDays: number;

  // Functional properties
  crewCapacity?: number;
  isAnimalPod?: boolean;
  lifeSupportDays?: number;
  canRunwayLand?: boolean;
  isLander?: boolean;
  isStation?: boolean;
  hasEscapeTower?: boolean;
  hasDockingPort?: boolean;
  isProbe?: boolean;
  scienceBonus?: number;
  tracksMoonSites?: boolean;   // P09 Surveyor Orbiter
  commsIncomeBonus?: number;   // P08 Relay Star
  trackingRangeBonus?: number;
  heatToleranceK?: number;
  dragFactor?: number;
  parachuteDrag?: number;
  steerableChute?: boolean;
  guidanceTier?: 1 | 2 | 3;    // 1=1950s Pilot-1, 2=Analog, 3=Digital
  canRendezvous?: boolean;
  scriptMemoryLines?: number;
  maxManeuverNodes?: number;
  powerCapacityWh?: number;
  powerGenW?: number;
  isRtg?: boolean;
  oxygenUnits?: number;
  waterUnits?: number;
  foodUnits?: number;
  co2Scrubber?: boolean;
  waterRecycling?: number;     // 0..0.75 reduction
  o2Regen?: number;            // 0..0.70 reduction
  radiationHazard?: boolean;   // E92 Lantern NTR
  combustionInstability?: boolean; // E12 Titan Hammer F
  clusterCount?: number;       // E14 Hive-NK x30
  throttleable?: boolean;
  singleShot?: boolean;
  restarts?: number;
  lv3Perk: string;

  // Visual sprite geometry (logical SNES pixels)
  width: number;
  height: number;
  canStack: boolean;
  canRadial: boolean;
  radialOnly?: boolean;
  canInternal?: boolean;      // Support gear that stows inside capsules/probes (batteries, computers, life support, beacons)
  internalBaySlots?: number;  // Avionics/support bay slots inside a capsule or probe nosecone
  spriteStyle: string;
}

export interface PartProgress {
  upgradeLevel: UpgradeLevel;
  flights: number;
  successes: number;
  failures: number;
  failurePenalty: number;       // Temporary -4 Rel until investigated
  investigationPending: boolean;
}

export interface EffectivePartStats {
  costK: number;
  dryMassKg: number;
  wetMassKg: number;
  propellantKg: number;
  thrustSlKn: number;
  thrustVacKn: number;
  ispSl: number;
  ispVac: number;
  reliability: number;
  buildDays: number;
  perfMult: number;
  heatToleranceK: number;
  lv3PerkUnlocked: boolean;
}

export interface RadialPartInstance {
  uid: string;
  partId: string;
  variant: PartVariant;
  side: 'left' | 'right';
  offsetY: number;
  offsetX?: number;
}

export interface InternalPartInstance {
  uid: string;
  partId: string;
  variant: PartVariant;
}

export interface StackPartInstance {
  uid: string;
  partId: string;
  variant: PartVariant;
  radials: RadialPartInstance[];
  internals?: InternalPartInstance[];
  assignedCrewIds?: string[]; // Specific Astronaut or Animal IDs boarded in this capsule
  fuelFill?: number; // 0.25..1.0 fraction of tank propellant loaded (default 1.0)
  engineShroud?: boolean; // Cylindrical aerodynamic fairing shell wrapped around this inline engine
}

export interface HeritageVehicleDef {
  id: string;
  name: string;
  year: number;
  techNodeId: string;
  original?: boolean;
  doctrineReq?: 'cheap_cheerful' | 'precision';
  liftoffMassKg: number;
  leoPayloadDesc: string;
  baseCostK: number;
  baseRel: number;
  lore: string;
  airLaunchHeadStartMs?: number; // L93 Skyhook +1200 m/s
  reusableRunway?: boolean;      // L91 Gale Spaceplane
  parts: Array<{
    partId: string;
    variant?: PartVariant;
    radials?: Array<{ partId: string; side: 'left' | 'right'; offsetY: number }>;
  }>;
}

export interface RocketBlueprint {
  name: string;
  heritageId?: string;
  stack: StackPartInstance[];
}

// ============================================================================
// TECH TREE, DOCTRINE & INFRASTRUCTURE
// ============================================================================

export type TechBranch = 'propulsion' | 'crew' | 'avionics' | 'science' | 'infrastructure';
export type DoctrineChoice = 'none' | 'cheap_cheerful' | 'precision';

export interface TechNodeDef {
  id: string;
  name: string;
  branch: TechBranch;
  era: EraId;
  year: number;
  costScience: number;
  prereqs: string[];
  x: number; // Graph layout coordinates
  y: number;
  description: string;
  unlocksPartIds: string[];
  unlocksVehicleIds?: string[];
  unlocksDoctrine?: boolean;
}

export interface InfrastructureUpgradeDef {
  id: string;
  name: string;
  description: string;
  maxLevel: number;
  scienceCosts: number[];
  moneyCostsK: number[];
  effectLabel: (level: number) => string;
}

// ============================================================================
// ECONOMY, CONTRACTS, ACHIEVEMENTS & NEWSPAPERS
// ============================================================================

export interface ContractDef {
  id: string;
  title: string;
  description: string;
  yearOffered: number;
  deadlineMonth?: number; // legacy optional; objectives no longer have dates/deadlines
  rewardMoneyK: number;
  rewardScience: number;
  prestigeReward: number;
  objectiveType:
    | 'altitude_50'
    | 'altitude_100'
    | 'suborbital_animal'
    | 'first_satellite'
    | 'polar_weather'
    | 'comms_relay'
    | 'crewed_suborbital'
    | 'crewed_orbit'
    | 'lunar_flyby'
    | 'lunar_impact'
    | 'lunar_map'
    | 'lunar_probe_land'
    | 'venus_flyby'
    | 'mars_flyby'
    | 'crewed_lunar_orbit'
    | 'crewed_lunar_land'
    | 'runway_spaceplane'
    | 'station_orbit'
    | 'jupiter_flyby';
  completed: boolean;
  accepted: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  scienceReward: number;
  prestigeReward: number;
  firstYearTarget?: number;
  specialNewspaperId?: string;
}

export interface FinanceRecord {
  year: number;
  annualGrantK: number;
  contractIncomeK: number;
  launchCostsK: number;
  upkeepCostsK: number;
  researchMoneyK: number;
  loanInterestK: number;
  endBalanceK: number;
  politicalNote: string;
}

export interface NewspaperArticle {
  kicker: string;
  headline: string;
  body: string;
  illustration?: 'launch' | 'orbit' | 'moon' | 'rival' | 'parliament' | 'tragedy' | 'keibein_flag';
}

export interface NewspaperEdition {
  id: string;
  year: number;
  month: number;
  issueNumber: number;
  bannerTitle: string;
  editionTag: string;
  mainHeadline: string;
  subHeadline: string;
  leadBody: string;
  illustration: 'launch' | 'orbit' | 'moon' | 'rival' | 'parliament' | 'tragedy' | 'keibein_flag';
  sideArticles: NewspaperArticle[];
  budgetSummary?: string;
  newTechSummary?: string[];
  notifications?: string[];
  isIntro?: boolean;
}

// ============================================================================
// FLIGHT COMPUTER, PHYSICS & LANDING MINIGAME
// ============================================================================

export type AssistLevel = 'cadet' | 'operator' | 'director';
export type DifficultyPreset = 'story' | 'standard' | 'director' | 'sandbox';
export type SasMode = 'OFF' | 'STAB' | 'PRO' | 'RET' | 'NORM' | 'RAD_OUT' | 'UP' | 'HORIZ' | 'GRAV';
export type ComputerProgram = 'IDLE' | 'AUTO_ASCENT' | 'CIRCULARIZE' | 'DEORBIT' | 'SCRIPT' | 'NAV_GUIDE';

export type NavGuidePhase =
  | 'PREP_SHELL'
  | 'COAST_WINDOW'
  | 'STAGE_NOW'
  | 'BURN_START'
  | 'BURNING'
  | 'CUT_THROTTLE'
  | 'COAST_ARRIVAL'
  | 'CIRC_START'
  | 'CIRC_BURNING'
  | 'READY_ACTION'
  | 'COMPLETE';

export interface NavGuideState {
  kind: 'body' | 'custom_orbit';
  label: string;
  targetBodyId?: string;
  targetAltM?: number;
  targetWorldX?: number;
  targetWorldY?: number;
  phase: NavGuidePhase;
  requiresPilotTask: boolean;
  taskKey: string;
  lastSlowdownTaskKey: string;
  desiredLocalAngle: number | null;
  headingLabel: string;
  directiveTitle: string;
  directiveDetail: string;
  actionHint: string;
  nextTaskLabel?: string;
  remainingDvMs: number;
  totalBurnDvMs: number;
  timeToNodeS: number;
  estBurnRemainingS?: number;
  burnNodeWorldX?: number;
  burnNodeWorldY?: number;
  transferBurnDone?: boolean;
  maneuverKind?: 'raise' | 'lower' | 'escape' | 'return' | 'moon_tli';
}

export interface PlannedNavTrajectory {
  points: Array<{ x: number; y: number }>;
  closed: boolean;
  arrows: Array<{ x: number; y: number; dx: number; dy: number }>;
  targetOrbitRadiusM?: number;
  burnNode?: { x: number; y: number; label: string };
  arrivalNode?: { x: number; y: number; label: string };
  color: string;
}
export type MissionPhase =
  | 'PRELAUNCH'
  | 'ASCENT'
  | 'COAST'
  | 'ORBIT'
  | 'TRANSFER'
  | 'REENTRY'
  | 'LANDING'
  | 'LANDED';

export interface ComputerScriptRule {
  id: string;
  enabled: boolean;
  variable: 'altitude' | 'speed' | 'ap' | 'pe' | 'time' | 'stageFuel';
  operator: '>' | '<';
  threshold: number;
  action: 'pitch' | 'throttle' | 'stage' | 'sas_pro' | 'sas_ret';
  value: number;
  rawText?: string;
}

export interface ManeuverNode {
  id: string;
  trueAnomaly: number;
  progradeDv: number; // m/s
  radialDv: number;   // m/s
  burnTimeSec: number;
}

export interface TelemetrySample {
  time: number;
  altitude: number;
  speed: number;
  gForce: number;
  hullTemp: number;
  isp: number;
  fuelPct: number;
  qKpa: number;
}

export interface FlightFailureEvent {
  time: number;
  partId: string;
  partName: string;
  kind: 'engine_out' | 'combustion_instability' | 'cascade_failure' | 'stage_jam' | 'guidance_glitch' | 'chute_foul';
  message: string;
  plainExplanation: string;
  rawDetails: string;
}

export interface OrbitData {
  ap: number;           // apoapsis altitude above Earth surface (m)
  pe: number;           // periapsis altitude above Earth surface (m)
  semiMajor: number;    // semi-major axis a (m)
  eccentricity: number; // e
  period: number;       // orbital period (s)
  timeToAp: number;     // seconds
  timeToPe: number;     // seconds
  escaping: boolean;
  argPeriapsis: number; // rad
  trueAnomaly: number;  // rad
  progradeSign: number;
  specificEnergy: number; // J/kg
  flightPathAngleDeg: number;
}

export interface RuntimeRadial {
  uid: string;
  partId: string;
  variant: PartVariant;
  side: 'left' | 'right';
  offsetY: number;
  offsetX?: number;
  fuelKg: number;
  maxFuelKg: number;
  on: boolean;
  failed: boolean;
  jettisoned: boolean;
}

export interface RuntimePart {
  uid: string;
  partId: string;
  variant: PartVariant;
  fuelKg: number;
  maxFuelKg: number;
  on: boolean;
  failed: boolean;
  radials: RuntimeRadial[];
  internals?: InternalPartInstance[];
  engineShroud?: boolean;
  shroudJettisoned?: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: 'smoke' | 'spark' | 'flame' | 'vapor';
}

export interface DebrisPiece {
  parts: RuntimePart[];
  x: number;
  y: number;
  vx: number;
  vy: number;
  ang: number;
  omega: number;
  age: number;
  fairingHalf?: {
    side: 'left' | 'right';
    width: number;
    height: number;
    noseH: number;
    isMidStack?: boolean;
  };
  engineShroudHalf?: {
    side: 'left' | 'right';
    topW: number;
    botW: number;
    height: number;
  };
}

export interface SandboxPresetPartDef {
  partId: string;
  fuelFill?: number;
  internals?: string[];
  radials?: Array<{ partId: string; side: 'left' | 'right'; offsetY: number }>;
  assignCrewCount?: number;
  engineShroud?: boolean;
}

export interface SandboxPresetDef {
  id: string;
  name: string;
  missionTag: string;
  targetBody: 'earth' | 'moon' | 'mars' | 'venus' | 'jupiter';
  category: 'CREWED' | 'PROBE' | 'STATION';
  description: string;
  stack: SandboxPresetPartDef[];
}

export interface CloudObj {
  angle: number;
  altitude: number;
  layer: 0 | 1 | 2;
  width: number;
  height: number;
  seed: number;
}

export type AtmosphereZone =
  | 'SURFACE'
  | 'TROPOSPHERE'
  | 'STRATOSPHERE'
  | 'MESOSPHERE'
  | 'THERMOSPHERE'
  | 'LOW EARTH ORBIT'
  | 'HIGH EARTH ORBIT'
  | 'DEEP SPACE';

export interface FlightLogEntry {
  time: number;
  text: string;
  level: 'info' | 'warn' | 'success' | 'danger';
}

export interface FlightState {
  vehicleName: string;
  heritageId?: string;
  parts: RuntimePart[];
  // World position relative to Earth center (0, 0). Launchpad is at (0, EARTH_R)
  x: number;
  y: number;
  vx: number;
  vy: number;
  ang: number;
  omega: number;
  gimbal: number;
  throttle: number;
  time: number;
  missionStartEpochSec: number; // Real solar system epoch seconds since 1950-01-01
  warp: number;
  debris: DebrisPiece[];
  particles: Particle[];
  chuteState: 'stowed' | 'semi' | 'full' | 'torn';
  chuteAutoWarpTriggered?: boolean;
  fairingState: 'none' | 'sealed' | 'deployed';
  solarDeployed: boolean;
  aborted: boolean;
  over: '' | 'crash' | 'overheat' | 'suffocated' | 'power_dead' | 'aborted_safe';
  exploded: boolean;
  explosionTimer: number;
  orbitAchieved: boolean;
  landed: boolean;
  launched: boolean;
  phase: MissionPhase;

  // Crew & Upgraded Life Support (ZERO drain during PRELAUNCH and ASCENT!)
  isCrewed: boolean;
  hasAnimal: boolean;
  crewIds: string[];
  crewNames: string[];
  crewCount: number;
  animalIds: string[];
  animalNames: string[];
  animalSpecies?: AnimalSpecies;
  oxygen: number;
  maxOxygen: number;
  water: number;
  maxWater: number;
  food: number;
  maxFood: number;
  co2Level: number;         // 0..100% (scrubbers keep it near 0 if powered)
  hasCo2Scrubber: boolean;
  waterRecycleRate: number;
  o2RegenRate: number;
  lsWarn50: boolean;
  lsWarn25: boolean;
  lsWarn10: boolean;
  lifeSupportDaysLeft?: number;
  navGuide?: NavGuideState | null;

  // Power & Comms (also drives unmanned probes)
  batteryWh: number;
  maxBatteryWh: number;
  powerGenW: number;
  powerDrawW: number;
  hasRtg: boolean;

  // Real-time Telemetry
  altitude: number;
  speed: number;
  verticalSpeed: number;
  horizontalSpeed: number;
  mach: number;
  dynamicPressureKpa: number;
  atmPressure: number;
  atmDensity: number;
  gForce: number;
  hullTemp: number;
  maxHullTemp: number;
  heatFlux: number;
  massKg: number;
  thrustKn: number;
  effectiveIsp: number;
  twr: number;
  burnTimeSec: number;
  comRatio?: number;
  colRatio?: number;
  fuelKg: number;
  maxFuelKg: number;
  rcsEnabled: boolean;
  rcsFuel: number;
  maxRcsFuel: number;
  rcsTorqueCmd: number;
  stageFuelRatio: number;
  zone: AtmosphereZone;
  orbit: OrbitData;
  soiBodyId: 'earth' | 'moon' | 'venus' | 'mars' | 'jupiter';
  soiOrbit: OrbitData | null;
  lastStageTime: number;

  mainFlame: number;
  boosterFlame: number;

  // Flight Computer
  guidanceTier: 0 | 1 | 2 | 3;
  guidanceFailed: boolean;
  sasMode: SasMode;
  program: ComputerProgram;
  programPhase: string;
  targetAp: number;
  autoStage: boolean;
  autoChute: boolean;
  usedAutopilot: boolean;
  targetBodyId: string; // 'moon' | 'venus' | 'mars' | 'jupiter' | 'earth'
  maneuverNodes: ManeuverNode[];
  scriptRules: ComputerScriptRule[];
  ascentPitchTurnStartM: number;
  ascentPitchTurnEndM: number;

  // Mission Milestones & Science Tracking
  maxAltReached: number;
  maxQReached: number;
  maxGReached: number;
  maxTempReached: number;
  brokeMach: boolean;
  crossedKarman: boolean;
  reachedMoonEncounter: boolean;
  reachedVenusEncounter: boolean;
  reachedMarsEncounter: boolean;
  reachedJupiterEncounter: boolean;
  experimentsRun: string[];
  failures: FlightFailureEvent[];
  recorder: TelemetrySample[];
  lastRecordTime: number;

  banner: string;
  bannerTimer: number;
  logs: FlightLogEntry[];
}

export interface StageSummary {
  stageIndex: number;
  deltaV: number;
  twr: number;
  burnTime: number;
  wetMassKg: number;
  thrustKn: number;
  partNames: string[];
}

export interface VehicleAnalysis {
  totalMassKg: number;
  dryMassKg: number;
  fuelMassKg: number;
  totalCostK: number;
  buildDays: number;
  liftoffThrustKn: number;
  liftoffTwr: number;
  totalDeltaV: number;
  overallReliability: number;
  hasCommand: boolean;
  isCrewed: boolean;
  hasAnimal: boolean;
  isProbe: boolean;
  hasEngine: boolean;
  hasParachute: boolean;
  hasHeatShield: boolean;
  hasEscapeTower: boolean;
  canRunwayLand: boolean;
  hasLander: boolean;
  guidanceTier: 0 | 1 | 2 | 3;
  crewCapacity: number;
  oxygenUnits: number;
  waterUnits: number;
  foodUnits: number;
  batteryWh: number;
  comRatio: number;
  colRatio: number;
  stages: StageSummary[];
  warnings: string[];
  partIdsUsed: string[];
}

export interface LandingTargetConfig {
  bodyId: 'moon' | 'mars' | 'venus' | 'earth_runway';
  name: string;
  gravity: number;       // m/s^2
  atmDensity: number;    // relative to Earth SL
  isRunway: boolean;
  mappedSafeBonus: boolean;
  skyTop: string;
  skyBottom: string;
  groundMain: string;
  groundDark: string;
  groundLight: string;
}

export interface LandingOutcome {
  bodyId: LandingTargetConfig['bodyId'];
  result: 'perfect' | 'hard' | 'crash' | 'abort';
  touchdownVSpeed: number;
  touchdownHSpeed: number;
  fuelRemainingPct: number;
  usedAutoLand: boolean;
  scienceEarned: number;
  notes: string;
}

export interface MissionResultSummary {
  vehicleName: string;
  dateLabel: string;
  success: boolean;
  crewLost: boolean;
  maxAltitudeM: number;
  orbitAchieved: boolean;
  targetReached?: string;
  landingOutcome?: LandingOutcome;
  scienceEarned: number;
  scienceBreakdown: Array<{ label: string; amount: number }>;
  moneyEarnedK: number;
  prestigeDelta: number;
  publicOpinionDelta: number;
  newAchievements: string[];
  completedContracts: string[];
  failures: FlightFailureEvent[];
  plainFailureSummary: string;
  rawFailureTelemetry: string;
  recorder: TelemetrySample[];
  partIdsFlown: string[];
  crewFlown?: Array<{ id: string; name: string; kind: CrewKind; species?: AnimalSpecies; lost: boolean }>;
  usedAutopilot: boolean;
  runwayRecoveredK: number;
}

export interface GameSettings {
  assistLevel: AssistLevel;
  difficulty: DifficultyPreset;
  soundEnabled: boolean;
  musicEnabled: boolean;
  colorblindPalette: boolean;
  uiScale: 1 | 1.1;
  advisorBarEnabled: boolean;
  autoWarpStop: boolean;
  hardIgnitionFailures: boolean;
  hardNoPauseDuringBurns: boolean;
  hardLimitedMemory: boolean;
}

export interface CampaignState {
  version: number;
  isSandbox?: boolean;
  year: number;
  month: number; // 1..12
  moneyK: number; // Keibein crowns in thousands (₭K)
  debtK: number;  // Emergency government loan balance
  science: number;
  prestige: number;      // 0..100
  publicOpinion: number; // 0..100 (reported via polls & newspapers)
  rivalStanding?: number; // legacy unused (Keibein-only campaign)
  doctrine: DoctrineChoice;
  unlockedTechIds: string[];
  infrastructure: Record<string, number>;
  partProgress: Record<string, PartProgress>;
  unlockedAchievements: string[];
  experimentCounts: Record<string, number>; // For diminishing returns
  contracts: ContractDef[];
  financeHistory: FinanceRecord[];
  newspapers: NewspaperEdition[];
  moonMapped: boolean;
  commsSatellitesActive: number;
  totalLaunches: number;
  totalSuccesses: number;
  totalCrewDeaths: number;
  yearStats: {
    launches: number;
    successes: number;
    failures: number;
    crewDeaths: number;
    firsts: string[];
    launchCostsK: number;
    contractIncomeK: number;
    researchMoneyK: number;
    maxAltYearM: number;
  };
  bestRunRecorder: TelemetrySample[];
  savedScripts: Array<{ name: string; rules: ComputerScriptRule[] }>;
  crewRoster: CrewMember[];
  settings: GameSettings;
  tutorialStep: number;
  hiveCoresBuilt: number;
}

export interface DragPayload {
  source: 'palette' | 'stack' | 'radial';
  partId: string;
  variant: PartVariant;
  stackUid?: string;
  radialUid?: string;
  hostStackUid?: string;
  clientX: number;
  clientY: number;
}

export interface SnapTarget {
  kind: 'stack-insert' | 'radial' | 'trash';
  insertIndex?: number;
  hostStackUid?: string;
  side?: 'left' | 'right';
  offsetY?: number;
  offsetX?: number;
  canvasX: number;
  canvasY: number;
  label: string;
}
