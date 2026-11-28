// ============================================================================
// KEIBEIN GAZETTE — 1950s/1960s PERIOD NEWSPAPER GENERATOR (Section 6)
// Includes 3-page Intro sequence, Special Firsts Front Pages, Procedural
// Year-End Editions, and Keibein National Science & Engineering Dispatches.
// ============================================================================

import { PART_CATALOG } from './catalog';
import { CampaignState, NewspaperArticle, NewspaperEdition } from './types';

export function createIntroNewspapers(): NewspaperEdition[] {
  return [
    {
      id: 'intro_1',
      year: 1950,
      month: 1,
      issueNumber: 1,
      bannerTitle: 'THE KEIBEIN CHRONICLE',
      editionTag: 'SPECIAL EDITION · JANUARY 1950 · PRICE 2₭',
      mainHeadline: 'KEIBEIN EYES THE HIGH FRONTIER!',
      subHeadline: 'Coastal Engineers & Astronomers Unveil Bold Plan to Reach Outer Space',
      leadBody:
        'A historic white paper from Keibein City’s Royal Observatory and coastal propulsion labs has captured the nation’s imagination. Leading physicists declare that liquid-fueled rockets can lift Keibein instruments past the edge of the atmosphere—opening an unprecedented era of science, orbital flight, and planetary exploration.',
      illustration: 'launch',
      isIntro: true,
      sideArticles: [
        {
          kicker: 'PARLIAMENT BRIEF',
          headline: 'ASSEMBLY DEBATES NATIONAL ROCKET CHARTER',
          body: 'Senators from Port Keibein argue our maritime republic is ready to chart the skies just as our ships once charted the seas.',
        },
        {
          kicker: 'SCIENCE DESK',
          headline: 'KARMAN LINE DEFINED AT 100 KM',
          body: 'Physicists agree: above one hundred kilometers, wings lose their bite and only orbital mechanics rule.',
        },
      ],
      notifications: ['Page 1 of 3 — Click NEXT PAGE to read Parliament’s historic decision.'],
    },
    {
      id: 'intro_2',
      year: 1950,
      month: 2,
      issueNumber: 2,
      bannerTitle: 'THE KEIBEIN CHRONICLE',
      editionTag: 'EXTRA! · FEBRUARY 1950 · PRICE 2₭',
      mainHeadline: 'KEIBEIN FOUNDS NATIONAL SPACE DIRECTORATE!',
      subHeadline: 'Parliament Grants Initial ₭1,200K Treasury to Build Coastal Launch Complex',
      leadBody:
        'In a thunderous midnight vote, the Grand Assembly established the Keibein National Space Program (KNSP). Coastal marshes east of Port Keibein have been cleared for Pad One, a modest rocket foundry, and a draft tracking tower. Citizens gathered outside the Capitol waving teal-and-gold banners.',
      illustration: 'parliament',
      isIntro: true,
      sideArticles: [
        {
          kicker: 'ENGINEERS HIRED',
          headline: 'WREN-A LIQUID ENGINE PASSES BENCH FIRE',
          body: 'Built from welded steel and alcohol pumps, Keibein’s first liquid rocket motor roared on the test stand without melting its throat.',
        },
        {
          kicker: 'TREASURY NOTE',
          headline: 'ANNUAL BUDGET TIED TO RESULTS',
          body: 'Finance officials remind citizens: Parliament will reward scientific milestones, while costly explosions will trim next year’s grant.',
        },
      ],
      notifications: ['Page 2 of 3 — Click NEXT PAGE to receive your official appointment.'],
    },
    {
      id: 'intro_3',
      year: 1950,
      month: 3,
      issueNumber: 3,
      bannerTitle: 'THE KEIBEIN CHRONICLE',
      editionTag: 'MORNING EDITION · MARCH 1950 · PRICE 2₭',
      mainHeadline: 'YOU ARE APPOINTED SPACE DIRECTOR!',
      subHeadline: 'Launch Pad One & Vertical Assembly Hangar Await Your First Original Rocket Design',
      leadBody:
        'Prime Minister Valen signed your warrant at dawn: you now hold full command of Keibein’s budget, research labs, rocket hangars, and flight operations. Design your own rockets from scratch, earn Science Points to unlock new engines and capsules, and carry the Keibein roundel to orbit, the Moon, and the planets whenever you are ready!',
      illustration: 'keibein_flag',
      isIntro: true,
      sideArticles: [
        {
          kicker: 'DIRECTOR’S BRIEFING',
          headline: 'FIRST GOAL: REACH 50 KM & 100 KM',
          body: 'Visit the Hangar, experiment with tanks, engines, fins, and nosecone avionics to build your own test rocket from scratch, roll out to the pad, and see if it flies!',
        },
        {
          kicker: 'OPEN HORIZON',
          headline: 'EARTH, MOON & DEEP SPACE',
          body: 'Choose your national engineering doctrine, master real orbital mechanics, and keep your crews fed, hydrated, and breathing as Keibein reaches for the stars.',
        },
      ],
      notifications: ['Click ENTER PROGRAM HQ to begin your tenure as Director!'],
    },
  ];
}

// Purely Keibein national science, industry, and observatory dispatches
const KEIBEIN_SCIENCE_DISPATCHES: Record<number, { headline: string; body: string }> = {
  1950: {
    headline: 'PORT KEIBEIN FOUNDRY REFINES STEEL TANK WELDING',
    body: 'Coastal shipbuilders lend precision welding crews to the Space Directorate, sharing lessons from pressure-hull fabrication.',
  },
  1951: {
    headline: 'KEIBEIN UNIVERSITY OPENS AERODYNAMICS WIND TUNNEL',
    body: 'Young engineers test fin profiles and nosecone cones at supersonic speeds to curb early flight tumbles.',
  },
  1952: {
    headline: 'HIGH-ALTITUDE TELEMETRY ANTENNAS RING THE COAST',
    body: 'New ground-tracking dishes allow Keibein flight controllers to record cleaner pressure, heat, and speed curves.',
  },
  1953: {
    headline: 'METALLURGY LABS IMPROVE COMBUSTION CHAMBER ALLOYS',
    body: 'Keibein metallurgists unveil higher-temperature liners capable of handling stretched alcohol and kerosene motors.',
  },
  1954: {
    headline: 'NATIONAL OBSERVATORY CHARTS UPPER ATMOSPHERE',
    body: 'Balloon readings and sounding telemetry give Keibein scientists a sharper map of drag and reentry heating.',
  },
  1955: {
    headline: 'PRECISION GYROSCOPE WORKSHOP EXPANDS IN KEIBEIN CITY',
    body: 'Watchmakers and electrical engineers team up to miniaturize guidance units that fit neatly inside spacecraft bays.',
  },
  1956: {
    headline: 'COASTAL SHIPYARDS BUILD HEAVY ROCKET TRANSPORT BARGES',
    body: 'Port Keibein prepares deeper docks and rail spurs so multi-stage heavy boosters can roll straight to Pad One.',
  },
  1957: {
    headline: 'AMATEUR RADIO CLUBS PREPARE TO LISTEN TO SPACE',
    body: 'Thousands of citizens across the provinces tune home receivers skyward, eager to hear Keibein satellites overhead.',
  },
  1958: {
    headline: 'AVIATION MEDICINE INSTITUTE TESTS LIFE-SUPPORT RIGS',
    body: 'Keibein flight surgeons evaluate pressure suits, oxygen scrubbers, and high-G centrifuges for future astronauts.',
  },
  1959: {
    headline: 'LUNAR CARTOGRAPHY TEAM MAPS CRATER LANDING PLAINS',
    body: 'Observatory telescopes photograph smooth lunar maria and ridges to guide future Keibein Moon expeditions.',
  },
  1960: {
    headline: 'CRYOGENIC FUEL PLANT BREAKS GROUND NEAR PAD ONE',
    body: 'New liquefaction towers prepare Port Keibein to chill liquid oxygen and liquid hydrogen for high-energy upper stages.',
  },
  1961: {
    headline: 'TEST PILOTS APPLY BY THE HUNDREDS FOR ASTRONAUT CORPS',
    body: 'Keibein’s bravest naval aviators and research pilots volunteer to ride the nation’s capsules into the void.',
  },
  1962: {
    headline: 'DEEP-SPACE DISH NETWORK TUNES FOR PLANETARY SIGNALS',
    body: 'Giant steerable antennas in the northern hills prepare to track Keibein probes bound for Venus and Mars.',
  },
  1963: {
    headline: 'HEAT-SHIELD CERAMICS SURVIVE ARC-JET FURNACE TRIALS',
    body: 'Ablative resin tiles forged in Keibein City withstand searing reentry temperatures for safer crew returns.',
  },
  1964: {
    headline: 'DIGITAL FLIGHT COMPUTERS SHRINK TO CABIN SIZE',
    body: 'Core-memory guidance assemblies give Keibein crews reliable orbital navigation and precision burn control.',
  },
  1965: {
    headline: 'HEAVY STATIC-FIRE STAND SHAKES COASTAL MARSHES',
    body: 'Acoustic engineers reinforce Port Keibein bunkers ahead of mega-thrust lunar-class propulsion tests.',
  },
  1966: {
    headline: 'LANDER SIMULATOR RIG TRAINS PILOTS FOR LOW GRAVITY',
    body: 'A towering crane gantry lets Keibein pilots practice soft vertical touchdowns under lunar gravity profiles.',
  },
  1967: {
    headline: 'QUALITY INSPECTORS STREAMLINE STAGE SEPARATION TESTS',
    body: 'Pyrotechnic decoupler rings and dual-redundant parachutes pass rigorous pad qualification runs.',
  },
  1968: {
    headline: 'PUBLIC PLANETARIUMS PACKED AS LUNAR ERA NEARS',
    body: 'Families across the republic gather to trace Keibein flight trajectories across glowing star domes.',
  },
  1969: {
    headline: 'KEIBEIN SCHOOLS LAUNCH NATIONAL ASTRONOMY CURRICULUM',
    body: 'A new generation of engineers studies orbital mechanics inspired by the feats of Port Keibein.',
  },
  1970: {
    headline: 'KEIBEIN EYES ORBITAL STATIONS & OUTER PLANETS',
    body: 'Directorate planners sketch long-duration habitats, reusable spaceplanes, and deep-space Jupiter voyages.',
  },
};

export function getKeibeinScienceDispatch(year: number) {
  return (
    KEIBEIN_SCIENCE_DISPATCHES[year] || {
      headline: 'PORT KEIBEIN LABORATORIES PUSH AEROSPACE FRONTIERS',
      body: 'Keibein engineers continue refining propulsion, avionics, and deep-space instrumentation for future missions.',
    }
  );
}

export function generateSpecialFirstNewspaper(
  kind: 'first_satellite' | 'first_crewed_orbit' | 'first_lunar_landing' | 'fatal_accident',
  state: CampaignState,
  vehicleName: string
): NewspaperEdition {
  const issueNumber = state.newspapers.length + 1;

  if (kind === 'first_satellite') {
    return {
      id: `special_sat_${state.year}_${issueNumber}`,
      year: state.year,
      month: state.month,
      issueNumber,
      bannerTitle: 'THE KEIBEIN CHRONICLE',
      editionTag: `SPECIAL EXTRA · ${state.year} · HISTORIC FIRST`,
      mainHeadline: 'KEIBEIN IN ORBIT! NATION CHEERS!',
      subHeadline: `${vehicleName} Places Keibein’s First Artificial Moon Into Stable Orbit`,
      leadBody:
        `Church bells rang across Port Keibein tonight as tracking stations confirmed continuous orbital telemetry from ${vehicleName}. Keibein has entered the space age! Parliament’s Science Committee immediately signaled strong bipartisan backing for next year’s appropriations.`,
      illustration: 'orbit',
      sideArticles: [
        {
          kicker: 'PUBLIC REACTION',
          headline: 'SCHOOLCHILDREN TRACK RADIO BEEPS',
          body: 'Amateur radio clubs across the provinces tuned in as Keibein’s satellite arched cleanly above the 100 km Karman line.',
        },
        {
          kicker: 'ENGINEERING TRIUMPH',
          headline: 'PORT KEIBEIN FOUNDRIES CELEBRATE',
          body: 'Shipyard welders, university physicists, and pad crews toasted the ingenuity of Keibein’s coastal rocket engineers.',
        },
      ],
      notifications: ['Major Milestone Achieved: +Prestige & +Public Opinion boost!'],
    };
  }

  if (kind === 'first_crewed_orbit') {
    return {
      id: `special_crew_${state.year}_${issueNumber}`,
      year: state.year,
      month: state.month,
      issueNumber,
      bannerTitle: 'THE KEIBEIN CHRONICLE',
      editionTag: `SPECIAL EXTRA · ${state.year} · HEROES RETURN`,
      mainHeadline: 'KEIBEIN ASTRONAUTS CONQUER ORBIT!',
      subHeadline: `Crew of ${vehicleName} Returns Safely After Circling Earth`,
      leadBody:
        `Ticker-tape parades are already planned down Independence Boulevard after ${vehicleName} carried Keibein citizens safely into weightless Earth orbit and brought them home through fiery reentry. "Earth glows like a teal jewel against pitch velvet," the flight commander radioed.`,
      illustration: 'launch',
      sideArticles: [
        {
          kicker: 'MEDICAL REPORT',
          headline: 'LIFE SUPPORT PERFORMS FLAWLESSLY',
          body: 'Flight surgeons confirmed oxygen, hydration, and cabin pressures stayed nominal from coast insertion to recovery.',
        },
        {
          kicker: 'NEXT FRONTIER',
          headline: 'EYES TURN TOWARD THE MOON',
          body: 'With orbital flight mastered, Parliament asks whether a Keibein lander could soon touch lunar soil.',
        },
      ],
      notifications: ['Historic Crewed First! Annual budget outlook surges upward.'],
    };
  }

  if (kind === 'first_lunar_landing') {
    return {
      id: `special_moon_${state.year}_${issueNumber}`,
      year: state.year,
      month: state.month,
      issueNumber,
      bannerTitle: 'THE KEIBEIN CHRONICLE',
      editionTag: `IMMORTAL EDITION · ${state.year} · MOON CONQUERED`,
      mainHeadline: 'KEIBEIN FLAGS FLY ON THE MOON!',
      subHeadline: `${vehicleName} Executes Precision Lunar Touchdown`,
      leadBody:
        `History stood still today as Keibein’s lander settled gently onto the grey craters of the Moon, 384,400 kilometers from home. Moments later, the teal-and-gold Keibein banner stood proud amid crisp bootprints. Prime Minister Valen declared a national holiday across the republic.`,
      illustration: 'moon',
      sideArticles: [
        {
          kicker: 'GEOLOGY BONANZA',
          headline: 'LUNAR SAMPLES PROMISE DECADES OF SCIENCE',
          body: 'Keibein universities will analyze lunar regolith and seismic readouts for years to come.',
        },
        {
          kicker: 'NATIONAL PRIDE',
          headline: 'PARLIAMENT HONORS SPACE DIRECTORATE',
          body: 'Citizens across every province celebrated Port Keibein’s historic voyage to another world.',
        },
      ],
      notifications: ['Ultimate Milestone Achieved! +50 Prestige & massive funding surge!'],
    };
  }

  return {
    id: `special_tragedy_${state.year}_${issueNumber}`,
    year: state.year,
    month: state.month,
    issueNumber,
    bannerTitle: 'THE KEIBEIN CHRONICLE',
    editionTag: `MOURNING EDITION · ${state.year}`,
    mainHeadline: 'NATION MOURNS FALLEN SPACE PIONEERS',
    subHeadline: `Parliament Opens Inquiry Following Loss of ${vehicleName}`,
    leadBody:
      `Flags across Keibein flew at half-mast today following the catastrophic loss of ${vehicleName} and its courageous crew. Opposition lawmakers have demanded an immediate safety review and strict reliability audits before the next crewed launch is cleared.`,
    illustration: 'tragedy',
    sideArticles: [
      {
        kicker: 'INVESTIGATION BOARD',
        headline: 'FAILURE ANALYSIS MANDATED',
        body: 'Engineers urge the Director to run a full Failure Investigation on faulted hardware to restore reliability ratings.',
      },
      {
        kicker: 'BUDGET IMPACT',
        headline: 'TREASURY WARNS OF FUNDING CUTS',
        body: 'Public confidence took a sharp blow; restoring trust with safe unmanned tests will be essential.',
      },
    ],
    notifications: ['Major Political Shock: Public Opinion & next year’s grant reduced.'],
  };
}

export function generateYearEndNewspaper(
  state: CampaignState,
  completedYear: number,
  nextYearGrantK: number,
  grantReason: string,
  politicalHeadline: string,
  politicalBody: string
): NewspaperEdition {
  const scienceDispatch = getKeibeinScienceDispatch(completedYear);
  const ys = state.yearStats;
  const issueNumber = state.newspapers.length + 1;

  // Newly available hardware for completedYear + 1
  const nextYear = completedYear + 1;
  const newlyDatedParts = PART_CATALOG.filter((p) => p.year === nextYear).map((p) => `${p.name} (${p.category.toUpperCase()})`);

  // Procedural headline selection with real variety
  let mainHeadline = `KEIBEIN SPACE PROGRAM CLOSES ${completedYear}`;
  let subHeadline = `${ys.launches} Launch${ys.launches === 1 ? '' : 'es'} Logged · Parliament Sets ${nextYear} Budget at ₭${nextYearGrantK.toLocaleString()}K`;
  let illustration: NewspaperEdition['illustration'] = 'launch';

  if (ys.crewDeaths > 0) {
    mainHeadline = `SOMBER YEAR FOR KEIBEIN ROCKETS IN ${completedYear}`;
    subHeadline = `Inquiries Reshape Space Directorate Ahead of ${nextYear} Appropriations`;
    illustration = 'tragedy';
  } else if (ys.firsts.length > 0) {
    mainHeadline = `TRIUMPHANT ${completedYear}: ${ys.firsts[0].toUpperCase()}!`;
    subHeadline = `Keibein Celebrates ${ys.firsts.length} Major Record${ys.firsts.length > 1 ? 's' : ''} as Funding Rises to ₭${nextYearGrantK.toLocaleString()}K`;
    illustration = ys.firsts.some((f) => f.toLowerCase().includes('moon')) ? 'moon' : 'orbit';
  } else if (ys.launches === 0) {
    mainHeadline = `SILENT PADS IN ${completedYear}: LAWMAKERS RESTLESS`;
    subHeadline = `Zero Launches Recorded — Treasury Trims ${nextYear} Grant to ₭${nextYearGrantK.toLocaleString()}K`;
    illustration = 'parliament';
  } else if (ys.failures > ys.successes) {
    mainHeadline = `FIERY SETBACKS TEST KEIBEIN ENGINEERS IN ${completedYear}`;
    subHeadline = `${ys.failures} Mission Failure${ys.failures > 1 ? 's' : ''} Prompt Reliability Push for ${nextYear}`;
    illustration = 'launch';
  } else {
    const upbeatTemplates = [
      `STEADY CLIMB: KEIBEIN LOGS ${ys.successes} SUCCESSFUL FLIGHTS`,
      `KEIBEIN ROCKETS SOAR TO ${Math.round(ys.maxAltYearM / 1000).toLocaleString()} KM IN ${completedYear}`,
      `PORT KEIBEIN FOUNDRIES HUM AS ${completedYear} ENDS ON HIGH NOTE`,
    ];
    mainHeadline = upbeatTemplates[completedYear % upbeatTemplates.length];
    illustration = ys.maxAltYearM >= 100_000 ? 'orbit' : 'launch';
  }

  const leadBody =
    ys.launches > 0
      ? `The Keibein National Space Program conducted ${ys.launches} launch${ys.launches === 1 ? '' : 'es'} during ${completedYear}, achieving ${ys.successes} mission success${ys.successes === 1 ? '' : 'es'} and a peak altitude of ${Math.round(ys.maxAltYearM / 1000).toLocaleString()} km. ${grantReason}`
      : `Not a single rocket left Launch Pad One during ${completedYear}. While research teams studied blueprints behind closed doors, Parliament warned the Director that citizens expect rockets flying skyward in ${nextYear}. ${grantReason}`;

  const sideArticles: NewspaperArticle[] = [
    {
      kicker: 'KEIBEIN SCIENCE & INDUSTRY',
      headline: scienceDispatch.headline,
      body: scienceDispatch.body,
      illustration: 'launch',
    },
    {
      kicker: 'CAPITOL POLITICS & ECONOMY',
      headline: politicalHeadline,
      body: politicalBody,
      illustration: 'parliament',
    },
  ];

  const notifications: string[] = [
    `Public Opinion Poll: ${Math.round(state.publicOpinion)}/100 · National Prestige: ${Math.round(state.prestige)}/100`,
    `Keibein Milestones Earned: ${state.unlockedAchievements.length} / 14`,
  ];
  if (state.debtK > 0) {
    notifications.push(`Emergency Loan Outstanding: ₭${state.debtK.toLocaleString()}K (10% annual interest applied).`);
  }

  return {
    id: `year_end_${completedYear}_${issueNumber}`,
    year: nextYear,
    month: 1,
    issueNumber,
    bannerTitle: 'THE KEIBEIN CHRONICLE',
    editionTag: `ANNUAL REVIEW · JANUARY ${nextYear} · ISSUE #${issueNumber}`,
    mainHeadline,
    subHeadline,
    leadBody,
    illustration,
    sideArticles,
    budgetSummary: `${nextYear} Annual Government Grant: ₭${nextYearGrantK.toLocaleString()}K (${grantReason})`,
    newTechSummary:
      newlyDatedParts.length > 0
        ? newlyDatedParts.slice(0, 6)
        : ['Existing era hardware ready for Lv1–Lv3 upgrades and flight-heritage maturation.'],
    notifications,
  };
}
