/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { CrewRosterScreen } from './components/CrewRosterScreen';
import {
  AchievementsScreen,
  ArchiveScreen,
  GlossaryScreen,
  SettingsScreen,
} from './components/ExtraScreens';
import { FinanceScreen } from './components/FinanceScreen';
import { FlightScreen } from './components/FlightScreen';
import { HangarScreen } from './components/HangarScreen';
import { LandingScreen } from './components/LandingScreen';
import { NewspaperView } from './components/NewspaperView';
import { ProgramHQ } from './components/ProgramHQ';
import { ResearchScreen } from './components/ResearchScreen';
import { ResultsScreen } from './components/ResultsScreen';
import { SolarMapScreen } from './components/SolarMapScreen';
import { TitleScreen } from './components/TitleScreen';
import { PixelSprite } from './components/PixelSprite';
import { VisualId } from './render/visualRegistry';
import { soundEngine } from './game/audio';
import {
  advanceCampaignYear,
  canResearchNode,
  createInitialCampaign,
  createSandboxCampaign,
  evaluateMissionAndApply,
  loadCampaignFromStorage,
  loadSandboxFromStorage,
  saveCampaignToStorage,
} from './game/campaign';
import { getUpgradeCost, PART_MAP } from './game/catalog';
import { createFlightState } from './game/physics';
import { INFRASTRUCTURE_TRACK, TECH_NODE_MAP } from './game/techTree';
import {
  AssistLevel,
  CampaignState,
  DifficultyPreset,
  DoctrineChoice,
  FlightState,
  GameScreen,
  GameSettings,
  LandingOutcome,
  LandingTargetConfig,
  MissionResultSummary,
  NewspaperEdition,
  RocketBlueprint,
  UpgradeLevel,
} from './game/types';

const NAV_TABS: Array<{ id: GameScreen; label: string; icon: VisualId }> = [
  { id: 'HQ', label: 'HQ', icon: 'nav_hq' },
  { id: 'SOLAR_MAP', label: 'SOLAR MAP', icon: 'body_earth' },
  { id: 'CREW', label: 'CREW & BIO', icon: 'nav_crew' },
  { id: 'RESEARCH', label: 'TECH & INFRA', icon: 'nav_research' },
  { id: 'HANGAR', label: 'HANGAR (VAB)', icon: 'nav_hangar' },
  { id: 'FINANCE', label: 'FINANCE', icon: 'nav_finance' },
  { id: 'ACHIEVEMENTS', label: 'MILESTONES', icon: 'nav_milestones' },
  { id: 'ARCHIVE', label: 'CHRONICLE', icon: 'nav_chronicle' },
  { id: 'GLOSSARY', label: 'HANDBOOK', icon: 'nav_handbook' },
  { id: 'SETTINGS', label: 'SETTINGS', icon: 'nav_settings' },
];

const MONTH_NAMES = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export default function App() {
  const savedInit = loadCampaignFromStorage();
  const [hasSavedGame, setHasSavedGame] = useState<boolean>(Boolean(savedInit));
  const [hasSandboxSave, setHasSandboxSave] = useState<boolean>(() =>
    Boolean(loadSandboxFromStorage())
  );
  const [campaign, setCampaign] = useState<CampaignState>(
    () => savedInit ?? createInitialCampaign('standard')
  );
  const [screen, setScreen] = useState<GameScreen>('TITLE');
  const [introPageIdx, setIntroPageIdx] = useState<number>(0);
  const [selectedMapBodyId, setSelectedMapBodyId] = useState<string>('earth');

  // Active Hangar Rocket Blueprint (starts empty so the player designs & experiments from scratch!)
  const [blueprint, setBlueprint] = useState<RocketBlueprint>(() => ({
    name: 'Keibein Test-1',
    stack: [],
  }));

  // Active Flight & Mission Context
  const flightRef = useRef<FlightState | null>(null);
  const activeLaunchMetaRef = useRef<{ partIds: string[]; costK: number }>({
    partIds: [],
    costK: 0,
  });
  const [landingBody, setLandingBody] = useState<LandingTargetConfig['bodyId']>('moon');
  const [lastResult, setLastResult] = useState<MissionResultSummary | null>(null);
  const [activeNewspaper, setActiveNewspaper] = useState<NewspaperEdition | null>(null);
  const [postNewspaperScreen, setPostNewspaperScreen] = useState<GameScreen>('HQ');

  // Persist active slot automatically (Career vs Sandbox stored separately!) & sync audio
  useEffect(() => {
    if (screen !== 'TITLE') {
      saveCampaignToStorage(campaign);
      if (campaign.isSandbox) setHasSandboxSave(true);
      else setHasSavedGame(true);
    }
    soundEngine.setEnabled(campaign.settings.soundEnabled);
    soundEngine.setMusicEnabled(campaign.settings.musicEnabled);
  }, [campaign, screen]);

  // Switch chiptune music theme based on active screen
  useEffect(() => {
    if (screen === 'FLIGHT') soundEngine.setMusicTheme('flight');
    else if (screen === 'LANDING') soundEngine.setMusicTheme('landing');
    else if (screen === 'INTRO_NEWSPAPER' || screen === 'YEAR_NEWSPAPER')
      soundEngine.setMusicTheme('newspaper');
    else if (screen === 'TITLE') soundEngine.setMusicTheme('none');
    else soundEngine.setMusicTheme('menu');
  }, [screen]);

  const introEditions = campaign.newspapers.filter((n) => n.isIntro);

  // ---- CAMPAIGN ACTIONS ----

  const handleStartNew = (difficulty: DifficultyPreset) => {
    const fresh = createInitialCampaign(difficulty);
    setCampaign(fresh);
    setBlueprint({
      name: 'Keibein Test-1',
      stack: [],
    });
    setIntroPageIdx(0);
    setScreen('INTRO_NEWSPAPER');
  };

  const handleContinue = () => {
    const loaded = loadCampaignFromStorage();
    if (loaded) setCampaign(loaded);
    setScreen('HQ');
  };

  const handleEnterSandbox = (reset = false) => {
    const sb = reset ? createSandboxCampaign() : loadSandboxFromStorage() ?? createSandboxCampaign();
    saveCampaignToStorage(sb);
    setHasSandboxSave(true);
    setCampaign(sb);
    setBlueprint({
      name: 'Keibein Sandbox-1',
      stack: [],
    });
    setScreen('HQ');
  };

  const handleReturnToTitle = () => {
    soundEngine.stopThrust();
    setScreen('TITLE');
  };

  const handleImportJsonText = (jsonText: string) => {
    const parsed = JSON.parse(jsonText) as CampaignState;
    if (!parsed || typeof parsed.year !== 'number' || !Array.isArray(parsed.unlockedTechIds)) {
      throw new Error('Invalid save file');
    }
    setCampaign(parsed);
    saveCampaignToStorage(parsed);
    if (parsed.isSandbox) setHasSandboxSave(true);
    else setHasSavedGame(true);
    setScreen('HQ');
  };

  const handleUnlockTech = (nodeId: string) => {
    const check = canResearchNode(nodeId, campaign);
    const node = TECH_NODE_MAP[nodeId];
    if (!check.ok || !node) return;
    setCampaign((prev) => ({
      ...prev,
      science: prev.science - node.costScience,
      unlockedTechIds: [...prev.unlockedTechIds, nodeId],
    }));
  };

  const handleSelectDoctrine = (choice: DoctrineChoice) => {
    setCampaign((prev) => ({ ...prev, doctrine: choice }));
  };

  const handleUpgradeInfra = (infraId: string) => {
    const def = INFRASTRUCTURE_TRACK.find((i) => i.id === infraId);
    if (!def) return;
    setCampaign((prev) => {
      const curLv = prev.infrastructure[infraId] ?? 0;
      if (curLv >= def.maxLevel) return prev;
      const sciCost = def.scienceCosts[curLv];
      const moneyCost = def.moneyCostsK[curLv];
      if (prev.science < sciCost || prev.moneyK < moneyCost) return prev;
      return {
        ...prev,
        science: prev.science - sciCost,
        moneyK: prev.moneyK - moneyCost,
        infrastructure: { ...prev.infrastructure, [infraId]: curLv + 1 },
        yearStats: {
          ...prev.yearStats,
          researchMoneyK: prev.yearStats.researchMoneyK + moneyCost,
        },
      };
    });
  };

  const handleUpgradePart = (partId: string) => {
    const def = PART_MAP[partId];
    if (!def) return;
    setCampaign((prev) => {
      const prog = prev.partProgress[partId];
      if (!prog || prog.upgradeLevel >= 3) return prev;
      const nextLv = (prog.upgradeLevel + 1) as UpgradeLevel;
      const cost = getUpgradeCost(def, nextLv);
      if (prev.science < cost.science || prev.moneyK < cost.moneyK) return prev;
      return {
        ...prev,
        science: prev.science - cost.science,
        moneyK: prev.moneyK - cost.moneyK,
        partProgress: {
          ...prev.partProgress,
          [partId]: { ...prog, upgradeLevel: nextLv },
        },
        yearStats: {
          ...prev.yearStats,
          researchMoneyK: prev.yearStats.researchMoneyK + cost.moneyK,
        },
      };
    });
  };

  const handleInvestigatePart = (partId: string) => {
    const testStandDiscount = (campaign.infrastructure.test_stand ?? 0) * 0.15;
    const costK = Math.max(15, Math.round(55 * (1 - testStandDiscount)));
    setCampaign((prev) => {
      const prog = prev.partProgress[partId];
      if (!prog || !prog.investigationPending || prev.moneyK < costK) return prev;
      return {
        ...prev,
        moneyK: prev.moneyK - costK,
        science: prev.science + 18,
        partProgress: {
          ...prev.partProgress,
          [partId]: { ...prog, failurePenalty: 0, investigationPending: false },
        },
      };
    });
  };

  const handleRecruitCrew = (memberId: string) => {
    setCampaign((prev) => {
      const target = (prev.crewRoster ?? []).find((m) => m.id === memberId);
      if (!target || target.recruited || target.status !== 'ready') return prev;
      if (!prev.isSandbox && prev.moneyK < target.recruitCostK) return prev;
      return {
        ...prev,
        moneyK: prev.isSandbox ? prev.moneyK : prev.moneyK - target.recruitCostK,
        crewRoster: prev.crewRoster.map((m) =>
          m.id === memberId ? { ...m, recruited: true } : m
        ),
      };
    });
  };

  const handleRolloutAndLaunch = (bp: RocketBlueprint, costK: number) => {
    if (!campaign.isSandbox && campaign.moneyK < costK) return;
    const updatedCampaign: CampaignState = {
      ...campaign,
      moneyK: campaign.isSandbox ? campaign.moneyK : campaign.moneyK - costK,
      yearStats: {
        ...campaign.yearStats,
        launchCostsK: campaign.yearStats.launchCostsK + (campaign.isSandbox ? 0 : costK),
      },
    };
    const partIds = Array.from(
      new Set(
        bp.stack.flatMap((s) => [
          s.partId,
          ...s.radials.map((r) => r.partId),
          ...(s.internals ?? []).map((i) => i.partId),
        ])
      )
    );
    activeLaunchMetaRef.current = { partIds, costK };
    flightRef.current = createFlightState(bp.name, bp.stack, updatedCampaign, bp.heritageId);
    setCampaign(updatedCampaign);
    setScreen('FLIGHT');
  };

  const finalizeFlight = (landingOutcome?: LandingOutcome) => {
    soundEngine.stopThrust();
    const st = flightRef.current;
    if (!st) {
      setScreen('HQ');
      return;
    }

    const { nextCampaign, summary, specialNewspaper } = evaluateMissionAndApply(
      campaign,
      st,
      activeLaunchMetaRef.current.partIds,
      activeLaunchMetaRef.current.costK,
      landingOutcome
    );

    setLastResult(summary);

    // Check if calendar crossed December -> trigger Year-End Budget & Newspaper after Results!
    if (nextCampaign.month > 12) {
      const { nextCampaign: newYearCamp, newspaper: yearPaper } =
        advanceCampaignYear(nextCampaign);
      setCampaign(newYearCamp);
      setActiveNewspaper(specialNewspaper ?? yearPaper);
      setPostNewspaperScreen('HQ');
    } else {
      setCampaign(nextCampaign);
      if (specialNewspaper) {
        setActiveNewspaper(specialNewspaper);
        setPostNewspaperScreen('HQ');
      } else {
        setActiveNewspaper(null);
      }
    }

    setScreen('RESULTS');
  };

  const handleAdvanceYearManual = () => {
    const { nextCampaign, newspaper } = advanceCampaignYear(campaign);
    setCampaign(nextCampaign);
    setActiveNewspaper(newspaper);
    setPostNewspaperScreen('HQ');
    setScreen('YEAR_NEWSPAPER');
  };

  const handleBorrowLoan = (amountK: number) => {
    setCampaign((prev) => ({
      ...prev,
      moneyK: prev.moneyK + amountK,
      debtK: prev.debtK + amountK,
      publicOpinion: Math.max(10, prev.publicOpinion - 3),
    }));
  };

  const handleRepayLoan = (amountK: number) => {
    setCampaign((prev) => {
      const pay = Math.min(amountK, prev.debtK, prev.moneyK);
      if (pay <= 0) return prev;
      return {
        ...prev,
        moneyK: prev.moneyK - pay,
        debtK: prev.debtK - pay,
      };
    });
  };

  const handleUpdateSettings = (patch: Partial<GameSettings>) => {
    setCampaign((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const handleChangeAssist = (level: AssistLevel) => {
    handleUpdateSettings({ assistLevel: level });
    if (flightRef.current) {
      flightRef.current.autoStage = level === 'cadet';
      flightRef.current.autoChute = level === 'cadet';
    }
  };

  const rootClass = `w-screen h-screen flex flex-col overflow-hidden mac-desktop text-[#1a1713] ${
    campaign.settings.colorblindPalette ? 'cb-palette' : ''
  }`;
  const scaleStyle =
    campaign.settings.uiScale > 1 ? { fontSize: `${campaign.settings.uiScale * 100}%` } : undefined;

  // ---- FULL-SCREEN DEDICATED SCENES (NO TOP MANAGEMENT NAV BAR) ----
  if (screen === 'TITLE') {
    return (
      <div className={rootClass} style={scaleStyle}>
        <TitleScreen
          hasSavedGame={hasSavedGame}
          hasSandboxSave={hasSandboxSave}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onEnterSandbox={handleEnterSandbox}
          onImportSave={handleImportJsonText}
        />
      </div>
    );
  }

  if (screen === 'INTRO_NEWSPAPER') {
    const edition = introEditions[introPageIdx] ?? campaign.newspapers[0];
    const isLast = introPageIdx >= introEditions.length - 1;
    return (
      <div className={rootClass} style={scaleStyle}>
        <NewspaperView
          edition={edition}
          pageLabel={`PROLOGUE PAGE ${introPageIdx + 1} OF ${Math.max(1, introEditions.length)}`}
          primaryButtonLabel={isLast ? 'ENTER KEIBEIN HQ ▶' : 'NEXT PAGE ▶'}
          onPrimaryAction={() => {
            if (isLast) setScreen('HQ');
            else setIntroPageIdx((i) => i + 1);
          }}
          secondaryButtonLabel={!isLast ? 'SKIP TO HQ' : undefined}
          onSecondaryAction={!isLast ? () => setScreen('HQ') : undefined}
        />
      </div>
    );
  }

  if (screen === 'YEAR_NEWSPAPER' && activeNewspaper) {
    return (
      <div className={rootClass} style={scaleStyle}>
        <NewspaperView
          edition={activeNewspaper}
          primaryButtonLabel="CONTINUE TO HEADQUARTERS ▶"
          onPrimaryAction={() => {
            setActiveNewspaper(null);
            setScreen(postNewspaperScreen);
          }}
        />
      </div>
    );
  }

  if (screen === 'FLIGHT') {
    return (
      <div className={rootClass} style={scaleStyle}>
        <FlightScreen
          campaign={campaign}
          flightRef={flightRef}
          onChangeAssist={handleChangeAssist}
          onEnterLanding={(bodyId) => {
            soundEngine.stopThrust();
            setLandingBody(bodyId);
            setScreen('LANDING');
          }}
          onFinishMission={() => finalizeFlight(undefined)}
        />
      </div>
    );
  }

  if (screen === 'LANDING') {
    const st = flightRef.current;
    const canAutoLand = (st?.guidanceTier ?? 0) >= 2;
    return (
      <div className={rootClass} style={scaleStyle}>
        <LandingScreen
          bodyId={landingBody}
          isCrewed={Boolean(st?.isCrewed)}
          moonMapped={campaign.moonMapped}
          canAutoLand={canAutoLand}
          onComplete={(outcome) => finalizeFlight(outcome)}
        />
      </div>
    );
  }

  if (screen === 'RESULTS' && lastResult) {
    return (
      <div className={rootClass} style={scaleStyle}>
        <ResultsScreen
          summary={lastResult}
          bestRunRecorder={campaign.bestRunRecorder}
          onContinue={() => {
            if (activeNewspaper) {
              setScreen('YEAR_NEWSPAPER');
            } else {
              setScreen('HQ');
            }
          }}
        />
      </div>
    );
  }

  // ---- MANAGEMENT HUB SHELL WITH PERSISTENT 1984 MACINTOSH BEIGE MENU BAR ----
  return (
    <div className={rootClass} style={scaleStyle}>
      <header className="snes-header-bar px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Keibein Roundel + Program Title */}
        <div className="flex items-center gap-2">
          <div className="border border-[#1f1c17] bg-[#c5bba6] p-0.5">
            <PixelSprite id="icon_roundel" size={24} />
          </div>
          <div className="leading-tight">
            <div className="font-pixel text-[12px] text-[#1a1713] tracking-wide flex items-center gap-1.5">
              <span>KEIBEIN SPACE PROGRAM</span>
              {campaign.isSandbox && (
                <span className="px-1.5 py-0.5 bg-[#231f1a] text-[#ebe4d3] font-telemetry text-[9px] font-bold">
                  SANDBOX
                </span>
              )}
            </div>
            <div className="font-telemetry text-[10px] text-[#4a4338] font-semibold flex items-center gap-1.5 mt-0.5">
              <span>
                {campaign.isSandbox
                  ? 'FREE-FOR-ALL · ALL UNLOCKED'
                  : `${MONTH_NAMES[Math.max(0, Math.min(11, campaign.month - 1))]} ${campaign.year}`}
              </span>
              <span className="inline-flex items-center gap-0.5 text-[#1a1713]">
                <PixelSprite id="res_prestige" size={11} />
                {campaign.prestige}
              </span>
            </div>
          </div>
        </div>

        {/* Main Screen Navigation Tabs in 1984 Macintosh Beige Keycap Style */}
        <nav className="flex flex-wrap items-center gap-1">
          {NAV_TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => {
                soundEngine.playClick();
                setScreen(t.id);
              }}
              className={`px-2 py-1 font-retro text-[11px] font-semibold border-[1.5px] rounded-[4px] cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap ${
                screen === t.id
                  ? 'bg-[#231f1a] text-[#ebe4d3] border-[#1f1c17]'
                  : 'bg-[#ddd6c4] text-[#1a1713] border-[#1f1c17] hover:bg-[#c7beaa]'
              }`}
            >
              <PixelSprite id={t.icon} size={14} />
              <span>{t.label}</span>
            </button>
          ))}
        </nav>

        {/* Live Treasury, Science, Audio & Mode Switch */}
        <div className="flex items-center gap-1.5 font-telemetry text-[10px]">
          <span className="px-1.5 py-0.5 bg-[#dcd4c2] border border-[#1f1c17] text-[#1b5628] font-bold flex items-center gap-1">
            <PixelSprite id="res_crown" size={13} />
            {campaign.isSandbox ? '₭∞' : `₭${campaign.moneyK.toLocaleString()}K`}
          </span>
          <span className="px-1.5 py-0.5 bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] font-bold flex items-center gap-1">
            <PixelSprite id="res_science" size={13} />
            {campaign.isSandbox ? '∞ SCI' : `${campaign.science} SCI`}
          </span>
          <button
            onClick={() =>
              handleUpdateSettings({ soundEnabled: !campaign.settings.soundEnabled })
            }
            className="snes-btn px-2 py-0.5 text-[#1a1713] text-[9px] font-bold cursor-pointer flex items-center gap-1"
            title="Toggle Sound Effects"
          >
            <PixelSprite id={campaign.settings.soundEnabled ? 'res_sfx_on' : 'res_sfx_off'} size={13} />
            {campaign.settings.soundEnabled ? 'ON' : 'OFF'}
          </button>
          <button
            onClick={() => {
              soundEngine.playClick(540);
              handleReturnToTitle();
            }}
            className="snes-btn px-2 py-0.5 text-[#1a1713] text-[9px] font-bold cursor-pointer whitespace-nowrap"
            title="Return to Title Screen (Switch Career / Sandbox)"
          >
            TITLE
          </button>
        </div>
      </header>

      {/* Active Management Screen */}
      {screen === 'HQ' && (
        <ProgramHQ
          campaign={campaign}
          onNavigate={setScreen}
          onOpenSolarMap={(bodyId) => {
            if (bodyId) setSelectedMapBodyId(bodyId);
            setScreen('SOLAR_MAP');
          }}
          onAdvanceYear={handleAdvanceYearManual}
          onInvestigatePart={handleInvestigatePart}
        />
      )}
      {screen === 'SOLAR_MAP' && (
        <SolarMapScreen
          campaign={campaign}
          selectedBodyId={selectedMapBodyId}
          onSelectBodyId={setSelectedMapBodyId}
          onNavigate={setScreen}
        />
      )}
      {screen === 'CREW' && (
        <CrewRosterScreen
          campaign={campaign}
          onRecruitMember={handleRecruitCrew}
          onNavigate={setScreen}
        />
      )}
      {screen === 'RESEARCH' && (
        <ResearchScreen
          campaign={campaign}
          onUnlockTech={handleUnlockTech}
          onSelectDoctrine={handleSelectDoctrine}
          onUpgradeInfra={handleUpgradeInfra}
        />
      )}
      {screen === 'HANGAR' && (
        <HangarScreen
          campaign={campaign}
          blueprint={blueprint}
          onChangeBlueprint={setBlueprint}
          onUpgradePart={handleUpgradePart}
          onLaunch={handleRolloutAndLaunch}
        />
      )}
      {screen === 'FINANCE' && (
        <FinanceScreen
          campaign={campaign}
          onBorrowLoan={handleBorrowLoan}
          onRepayLoan={handleRepayLoan}
        />
      )}
      {screen === 'ACHIEVEMENTS' && <AchievementsScreen campaign={campaign} />}
      {screen === 'ARCHIVE' && <ArchiveScreen campaign={campaign} />}
      {screen === 'GLOSSARY' && <GlossaryScreen />}
      {screen === 'SETTINGS' && (
        <SettingsScreen
          campaign={campaign}
          onUpdateSettings={handleUpdateSettings}
          onImportCampaign={(data) => {
            setCampaign(data);
            saveCampaignToStorage(data);
          }}
          onResetCampaign={(diff) => handleStartNew(diff)}
        />
      )}
    </div>
  );
}
