import React, { useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { canResearchNode } from '../game/campaign';
import { HERITAGE_MAP, PART_MAP } from '../game/catalog';
import {
  INFRASTRUCTURE_TRACK,
  TECH_BRANCH_META,
  TECH_NODE_MAP,
  TECH_TREE_NODES,
} from '../game/techTree';
import { CampaignState, DoctrineChoice, TechBranch, TechNodeDef } from '../game/types';
import { FacilityId, getFacilitySprite } from '../render/facilitySprites';
import { PartThumbnail } from './PartThumbnail';
import { PixelSprite } from './PixelSprite';

interface Props {
  campaign: CampaignState;
  onUnlockTech: (nodeId: string) => void;
  onSelectDoctrine: (choice: DoctrineChoice) => void;
  onUpgradeInfra: (infraId: string) => void;
}

const BRANCH_ORDER: TechBranch[] = ['propulsion', 'crew', 'avionics', 'science', 'infrastructure'];

const CARD_W = 228;
const CARD_H = 98;
const COL_STEP = 268;
const ROW_STEP = 114;
const BOARD_PAD_X = 28;
const BOARD_PAD_Y = 74;

const ERA_BANNERS: Array<{
  id: TechNodeDef['era'];
  title: string;
  years: string;
  startCol: number;
  spanCols: number;
  bgTint: string;
  accent: string;
}> = [
  {
    id: '1950s_early',
    title: 'THE ROCKET AGE',
    years: '1950–1956',
    startCol: 0,
    spanCols: 2,
    bgTint: 'rgba(0, 0, 0, 0.03)',
    accent: '#000000',
  },
  {
    id: '1950s_late',
    title: 'THE SATELLITE RACE',
    years: '1957–1961',
    startCol: 2,
    spanCols: 2,
    bgTint: 'rgba(255, 255, 255, 0.28)',
    accent: '#000000',
  },
  {
    id: '1960s_early',
    title: 'THE MANNED ERA',
    years: '1962–1966',
    startCol: 4,
    spanCols: 2,
    bgTint: 'rgba(0, 0, 0, 0.03)',
    accent: '#000000',
  },
  {
    id: '1960s_late',
    title: 'TO THE MOON',
    years: '1967–1970',
    startCol: 6,
    spanCols: 2,
    bgTint: 'rgba(255, 255, 255, 0.28)',
    accent: '#000000',
  },
];

// Clean non-overlapping Civ V column & row assignments for all 34 nodes (preserving techTree.ts untouched!)
const CIV_GRID_POS: Record<string, { col: number; row: number }> = {
  // Propulsion (rows 0..1)
  prop_ballistic: { col: 0, row: 0 },
  prop_stretched: { col: 1, row: 0 },
  prop_orbital_light: { col: 2, row: 0 },
  prop_kerolox_cluster: { col: 2, row: 1 },
  prop_stage_half: { col: 3, row: 0 },
  prop_hydrolox: { col: 3, row: 1 },
  prop_hypergolic: { col: 4, row: 0 },
  prop_soyuz_upper: { col: 4, row: 1 },
  prop_hive_modular: { col: 5, row: 0 },
  prop_keibein_exotic: { col: 5, row: 1 },
  prop_superheavy: { col: 6, row: 0 },
  prop_cluster_heavy: { col: 6, row: 1 },
  prop_lunar_engines: { col: 7, row: 0 },
  prop_nuclear_electric: { col: 7, row: 1 },

  // Crew & Life Support (rows 2..3)
  crew_animal: { col: 1, row: 2 },
  crew_suborbital: { col: 2, row: 2 },
  crew_orbital: { col: 3, row: 2 },
  crew_multi: { col: 4, row: 2 },
  crew_long_duration: { col: 5, row: 2 },
  crew_reusable: { col: 5, row: 3 },
  crew_lunar: { col: 6, row: 2 },
  crew_lander: { col: 7, row: 2 },
  crew_station: { col: 7, row: 3 },

  // Avionics & Guidance (row 4)
  av_gyro: { col: 0, row: 4 },
  av_analog: { col: 2, row: 4 },
  av_digital: { col: 4, row: 4 },
  av_rendezvous: { col: 5, row: 4 },
  av_lunar_comp: { col: 6, row: 4 },

  // Science & Probes (rows 5..6)
  sci_first_sat: { col: 2, row: 5 },
  sci_earth_apps: { col: 3, row: 5 },
  sci_lunar_probes: { col: 4, row: 5 },
  sci_interplanetary: { col: 5, row: 5 },
  sci_lunar_landers: { col: 6, row: 5 },
  sci_planetary_entry: { col: 6, row: 6 },
  sci_outer_system: { col: 7, row: 5 },

  // Industry & Infrastructure (row 7)
  ind_foundries: { col: 1, row: 7 },
  ind_doctrine: { col: 4, row: 7 },
  ind_heavy_complex: { col: 6, row: 7 },
};

const BOARD_W = BOARD_PAD_X * 2 + 8 * COL_STEP;
const BOARD_H = BOARD_PAD_Y + 8 * ROW_STEP + 36;

const FacilityPreviewCanvas: React.FC<{ id: FacilityId; tier: number; size?: number; animTick: number }> = ({
  id,
  tier,
  size = 84,
  animTick,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cv.width, cv.height);
    const sprite = getFacilitySprite(id, tier, { animFrame: animTick & 1 });
    ctx.drawImage(sprite, 0, 0, cv.width, cv.height);
  }, [id, tier, animTick]);

  return (
    <canvas
      ref={ref}
      width={48}
      height={48}
      style={{ width: size, height: size }}
      className="pixelated block shrink-0 bg-[#1c1c1c] border-2 border-[#1f1c17]"
    />
  );
};

export const ResearchScreen: React.FC<Props> = ({
  campaign,
  onUnlockTech,
  onSelectDoctrine,
  onUpgradeInfra,
}) => {
  const [tab, setTab] = useState<'tree' | 'infra'>('tree');
  const [branchFilter, setBranchFilter] = useState<TechBranch | 'all'>('all');
  const [selectedNodeId, setSelectedNodeId] = useState<string>('prop_stretched');
  const [hoveredNodeId, setHoveredNodeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(0.88);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 14, y: 8 });
  const [animTick, setAnimTick] = useState<number>(0);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ active: boolean; sx: number; sy: number; ox: number; oy: number }>({
    active: false,
    sx: 0,
    sy: 0,
    ox: 0,
    oy: 0,
  });

  // Gentle 2Hz animation tick for blinking lights & radar dishes in Infrastructure tab
  useEffect(() => {
    if (tab !== 'infra') return;
    const iv = window.setInterval(() => setAnimTick((t) => (t + 1) % 4), 520);
    return () => window.clearInterval(iv);
  }, [tab]);

  const selectedNode: TechNodeDef = TECH_NODE_MAP[selectedNodeId] ?? TECH_TREE_NODES[0];
  const selectedStatus = canResearchNode(selectedNode.id, campaign);
  const isSelectedUnlocked = campaign.unlockedTechIds.includes(selectedNode.id);

  const visibleNodes = useMemo(
    () =>
      branchFilter === 'all'
        ? TECH_TREE_NODES
        : TECH_TREE_NODES.filter((n) => n.branch === branchFilter),
    [branchFilter]
  );

  // Compute pixel positions for every visible node
  const nodePosMap = useMemo(() => {
    const map: Record<string, { x: number; y: number }> = {};
    const filteredRowOrder = new Map<number, number>();
    if (branchFilter !== 'all') {
      const uniqueRows = Array.from(
        new Set(visibleNodes.map((n) => CIV_GRID_POS[n.id]?.row ?? 0))
      ).sort((a, b) => a - b);
      uniqueRows.forEach((r, idx) => filteredRowOrder.set(r, idx));
    }

    for (const node of visibleNodes) {
      const gp = CIV_GRID_POS[node.id] ?? { col: 0, row: 0 };
      const rowIdx = branchFilter === 'all' ? gp.row : filteredRowOrder.get(gp.row) ?? 0;
      map[node.id] = {
        x: BOARD_PAD_X + gp.col * COL_STEP,
        y: BOARD_PAD_Y + rowIdx * ROW_STEP,
      };
    }
    return map;
  }, [visibleNodes, branchFilter]);

  const activeFocusId = hoveredNodeId ?? selectedNodeId;

  const edges = useMemo(() => {
    const out: Array<{
      fromId: string;
      toId: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      researched: boolean;
      highlighted: boolean;
    }> = [];
    for (const node of visibleNodes) {
      const toPos = nodePosMap[node.id];
      if (!toPos) continue;
      for (const preId of node.prereqs) {
        const fromPos = nodePosMap[preId];
        if (!fromPos) continue;
        const researched =
          campaign.unlockedTechIds.includes(preId) &&
          campaign.unlockedTechIds.includes(node.id);
        const highlighted = activeFocusId === preId || activeFocusId === node.id;
        out.push({
          fromId: preId,
          toId: node.id,
          x1: fromPos.x + CARD_W,
          y1: fromPos.y + CARD_H * 0.5,
          x2: toPos.x,
          y2: toPos.y + CARD_H * 0.5,
          researched,
          highlighted,
        });
      }
    }
    return out;
  }, [visibleNodes, nodePosMap, campaign.unlockedTechIds, activeFocusId]);

  const nextAvailableNode = useMemo(
    () =>
      TECH_TREE_NODES.find(
        (n) => !campaign.unlockedTechIds.includes(n.id) && canResearchNode(n.id, campaign).ok
      ) ??
      TECH_TREE_NODES.find((n) => !campaign.unlockedTechIds.includes(n.id)),
    [campaign]
  );

  const jumpToNode = (nodeId: string) => {
    setBranchFilter('all');
    setSelectedNodeId(nodeId);
    const gp = CIV_GRID_POS[nodeId];
    const vp = viewportRef.current;
    if (!gp || !vp) return;
    const nx = BOARD_PAD_X + gp.col * COL_STEP;
    const ny = BOARD_PAD_Y + gp.row * ROW_STEP;
    const rect = vp.getBoundingClientRect();
    setPan({
      x: Math.round(rect.width * 0.5 - (nx + CARD_W * 0.5) * zoom),
      y: Math.round(rect.height * 0.5 - (ny + CARD_H * 0.5) * zoom),
    });
  };

  const doctrineReady =
    campaign.unlockedTechIds.includes('ind_doctrine') && campaign.doctrine === 'none';

  const onMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
  };
  const onMouseMove = (e: React.MouseEvent) => {
    if (!dragRef.current.active) return;
    setPan({
      x: dragRef.current.ox + (e.clientX - dragRef.current.sx),
      y: dragRef.current.oy + (e.clientY - dragRef.current.sy),
    });
  };
  const onMouseUp = () => {
    dragRef.current.active = false;
  };
  const onWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.08 : -0.08;
    setZoom((z) => Math.max(0.45, Math.min(1.25, +(z + delta).toFixed(2))));
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 mac-desktop text-[#1a1713] p-2.5 gap-2.5 overflow-hidden">
      {/* Top Toolbar */}
      <div className="snes-panel px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              soundEngine.playClick();
              setTab('tree');
            }}
            className={`snes-btn px-3 py-1.5 text-[10px] font-bold tracking-wider cursor-pointer flex items-center gap-1.5 ${
              tab === 'tree' ? 'snes-btn-active' : ''
            }`}
          >
            <PixelSprite id="nav_research" size={14} />
            TECH TREE ({campaign.unlockedTechIds.length}/{TECH_TREE_NODES.length})
          </button>
          <button
            onClick={() => {
              soundEngine.playClick();
              setTab('infra');
            }}
            className={`snes-btn px-3 py-1.5 text-[10px] font-bold tracking-wider cursor-pointer flex items-center gap-1.5 ${
              tab === 'infra' ? 'snes-btn-active' : ''
            }`}
          >
            <PixelSprite id="icon_wrench" size={14} />
            INFRASTRUCTURE TRACK (SHARES SCIENCE POOL!)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3 font-telemetry text-[11px]">
          <span className="flex items-center gap-1 text-[#1a1713] font-bold">
            <PixelSprite id="res_science" size={14} />
            {campaign.isSandbox ? '∞ SCI' : `${campaign.science} SCI`}
          </span>
          <span className="flex items-center gap-1 text-[#1b5628] font-bold">
            <PixelSprite id="res_crown" size={14} />
            {campaign.isSandbox ? '₭∞' : `₭${campaign.moneyK.toLocaleString()}K`}
          </span>
          <span className="flex items-center gap-1 text-[#1a1713] font-bold">
            <PixelSprite id="icon_clock" size={14} />
            YEAR {campaign.year}
          </span>
          {campaign.doctrine !== 'none' && (
            <span className="px-2 py-0.5 bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] text-[9px] font-bold">
              DOCTRINE: {campaign.doctrine === 'cheap_cheerful' ? 'CHEAP & CHEERFUL' : 'PRECISION ENG.'}
            </span>
          )}
        </div>
      </div>

      {/* Doctrine Mastery Banner */}
      {doctrineReady && (
        <div className="snes-panel-gold p-3 shrink-0">
          <div className="font-pixel text-[10px] text-[#1a1713] mb-1 flex items-center gap-2">
            <PixelSprite id="icon_flag" size={16} />
            NATIONAL ENGINEERING DOCTRINE DECISION — CHOOSE KEIBEIN&apos;S INDUSTRIAL PATH
          </div>
          <p className="text-[11px] text-[#383229] mb-2">
            Your Industry division has reached Doctrine Mastery. Pick one permanent national philosophy:
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            <button
              onClick={() => {
                soundEngine.playOrbitFanfare();
                onSelectDoctrine('cheap_cheerful');
              }}
              className="snes-btn snes-btn-gold text-left p-2.5 cursor-pointer"
            >
              <div className="font-retro text-xs font-bold">
                1. CHEAP &amp; CHEERFUL (MASS-PRODUCTION)
              </div>
              <div className="text-[10px] mt-0.5 opacity-90">
                -15% hardware cost across all parts, unlocks mass-produced Hive Family &amp; Pebble-Tank discount (-3% per core), -2% base reliability.
              </div>
            </button>
            <button
              onClick={() => {
                soundEngine.playOrbitFanfare();
                onSelectDoctrine('precision');
              }}
              className="snes-btn text-left p-2.5 cursor-pointer"
            >
              <div className="font-retro text-xs font-bold">
                2. PRECISION ENGINEERING (MAN-RATED)
              </div>
              <div className="text-[10px] mt-0.5 opacity-90">
                +6% reliability across all parts, unlocks ultra-reliable Doctrine Line &ldquo;Sturdy&rdquo; (97% Rel), +15% hardware cost, requires Premium crew capsules.
              </div>
            </button>
          </div>
        </div>
      )}

      {tab === 'tree' ? (
        <div className="flex-1 flex flex-col lg:flex-row gap-2.5 min-h-0 overflow-hidden">
          {/* LEFT/MAIN CIV V STYLE TECH TREE VIEWPORT (REF 3) */}
          <div className="flex-1 flex flex-col min-h-0 snes-panel overflow-hidden">
            {/* Branch Filter, Jump-to-Next & Zoom Bar */}
            <div className="px-2.5 py-1.5 bg-[#c3b9a4] border-b-2 border-[#1f1c17] flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  onClick={() => setBranchFilter('all')}
                  className={`snes-btn px-2 py-0.5 font-mono text-[9px] font-bold cursor-pointer ${
                    branchFilter === 'all' ? 'snes-btn-active' : ''
                  }`}
                >
                  ALL 5 BRANCHES
                </button>
                {BRANCH_ORDER.map((b) => (
                  <button
                    key={b}
                    onClick={() => setBranchFilter(b)}
                    className={`snes-btn px-2 py-0.5 font-mono text-[9px] font-bold cursor-pointer ${
                      branchFilter === b ? 'snes-btn-active' : ''
                    }`}
                  >
                    {TECH_BRANCH_META[b].short}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5 font-mono text-[9px]">
                {nextAvailableNode && (
                  <button
                    onClick={() => {
                      soundEngine.playClick();
                      jumpToNode(nextAvailableNode.id);
                    }}
                    className="snes-btn snes-btn-gold px-2 py-0.5 font-bold cursor-pointer"
                  >
                    NEXT AVAILABLE »
                  </button>
                )}
                <button
                  onClick={() => setZoom((z) => Math.max(0.45, +(z - 0.1).toFixed(2)))}
                  className="snes-btn px-1.5 py-0.5 cursor-pointer"
                >
                  -
                </button>
                <span className="px-1 text-[#1a1713] font-bold">{Math.round(zoom * 100)}%</span>
                <button
                  onClick={() => setZoom((z) => Math.min(1.25, +(z + 0.1).toFixed(2)))}
                  className="snes-btn px-1.5 py-0.5 cursor-pointer"
                >
                  +
                </button>
                <button
                  onClick={() => {
                    setZoom(0.88);
                    setPan({ x: 14, y: 8 });
                  }}
                  className="snes-btn px-1.5 py-0.5 cursor-pointer"
                >
                  RESET
                </button>
              </div>
            </div>

            {/* Interactive Civ V Pannable / Zoomable Canvas */}
            <div
              ref={viewportRef}
              onMouseDown={onMouseDown}
              onMouseMove={onMouseMove}
              onMouseUp={onMouseUp}
              onMouseLeave={onMouseUp}
              onWheel={onWheel}
              className="flex-1 relative overflow-hidden bg-[#bfb5a1] cursor-grab active:cursor-grabbing select-none"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(0,0,0,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.08) 1px, transparent 1px)',
                backgroundSize: '32px 32px',
              }}
            >
              <div
                style={{
                  transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                  transformOrigin: '0 0',
                  width: BOARD_W,
                  height: BOARD_H,
                  position: 'relative',
                }}
              >
                {/* 4 ERA COLUMN BACKDROPS & CHEVRON BANNER HEADERS (REF 3!) */}
                {ERA_BANNERS.map((era) => {
                  const left = BOARD_PAD_X + era.startCol * COL_STEP - 12;
                  const width = era.spanCols * COL_STEP - 14;
                  return (
                    <div
                      key={era.id}
                      style={{
                        position: 'absolute',
                        left,
                        top: 8,
                        width,
                        height: BOARD_H - 20,
                        backgroundColor: era.bgTint,
                        borderLeft: '1px dashed rgba(0, 0, 0, 0.25)',
                      }}
                      className="pointer-events-none"
                    >
                      <div
                        className="h-11 flex items-center justify-between px-4 border-2"
                        style={{
                          background: 'linear-gradient(180deg, #dcd4c2 0%, #c5bba6 100%)',
                          borderColor: '#000000',
                          clipPath: 'polygon(0 0, calc(100% - 14px) 0, 100% 50%, calc(100% - 14px) 100%, 0 100%, 10px 50%)',
                        }}
                      >
                        <span
                          className="font-pixel text-[10px] tracking-wider pl-2 font-bold"
                          style={{ color: era.accent }}
                        >
                          {era.title}
                        </span>
                        <span className="font-telemetry text-[11px] font-bold text-[#383229] pr-4">
                          {era.years}
                        </span>
                      </div>
                    </div>
                  );
                })}

                {/* THICK SHADOWED ELBOW SVG CONNECTORS WITH ARROWHEADS (REF 3!) */}
                <svg
                  width={BOARD_W}
                  height={BOARD_H}
                  className="absolute inset-0 pointer-events-none"
                >
                  <defs>
                    <marker id="arrow-gold" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 7 4 L 0 7 z" fill="#000000" />
                    </marker>
                    <marker id="arrow-cyan" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 7 4 L 0 7 z" fill="#145c28" />
                    </marker>
                    <marker id="arrow-dim" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                      <path d="M 0 1 L 7 4 L 0 7 z" fill="#666666" />
                    </marker>
                  </defs>
                  {edges.map((e, idx) => {
                    const midX = e.x1 + Math.min(22, (e.x2 - e.x1) * 0.45);
                    const path = `M ${e.x1} ${e.y1} L ${midX} ${e.y1} L ${midX} ${e.y2} L ${e.x2 - 4} ${e.y2}`;
                    const stroke = e.highlighted
                      ? '#145c28'
                      : e.researched
                      ? '#000000'
                      : '#666666';
                    const marker = e.highlighted
                      ? 'url(#arrow-cyan)'
                      : e.researched
                      ? 'url(#arrow-gold)'
                      : 'url(#arrow-dim)';
                    return (
                      <g key={`${e.fromId}_${e.toId}_${idx}`}>
                        <path
                          d={path}
                          fill="none"
                          stroke="#dcd4c2"
                          strokeWidth={e.highlighted ? 6 : 4}
                        />
                        <path
                          d={path}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={e.highlighted ? 3 : e.researched ? 2.5 : 1.75}
                          markerEnd={marker}
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* CIV V TECH NODE CARDS (Never Truncated, Big Icon Plate, Unlock Mini-Sprites!) */}
                {visibleNodes.map((node) => {
                  const pos = nodePosMap[node.id];
                  if (!pos) return null;
                  const unlocked = campaign.unlockedTechIds.includes(node.id);
                  const check = canResearchNode(node.id, campaign);
                  const isSel = selectedNode.id === node.id;
                  const isAvailable = !unlocked && check.ok;
                  const yearLocked = !unlocked && campaign.year < node.year;

                  return (
                    <button
                      key={node.id}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                      onClick={() => {
                        soundEngine.playClick();
                        setSelectedNodeId(node.id);
                      }}
                      style={{
                        position: 'absolute',
                        left: pos.x,
                        top: pos.y,
                        width: CARD_W,
                        minHeight: CARD_H,
                        boxShadow: '2px 2px 0 0 #000000',
                      }}
                      className={`text-left flex items-stretch border-2 transition-transform cursor-pointer relative ${
                        unlocked
                          ? 'bg-[#d6cebc] border-[#1f1c17] text-[#1a1713]'
                          : isAvailable
                          ? 'bg-[#dcd4c2] border-[#1f1c17] text-[#1a1713] tech-card-available'
                          : 'bg-[#b8ae99] border-[#555555] text-[#4a4338]'
                      } ${isSel ? 'ring-2 ring-black scale-[1.02] z-10' : 'hover:bg-[#dcd4c2]'}`}
                    >
                      {/* Left Branch Stripe */}
                      <div
                        className="w-1.5 shrink-0"
                        style={{
                          backgroundColor: unlocked ? '#000000' : isAvailable ? '#145c28' : '#777777',
                        }}
                      />

                      <div className="flex-1 p-1.5 flex items-center gap-2 min-w-0">
                        {/* Framed 44x44 Icon Plate */}
                        <div
                          className={`w-11 h-11 shrink-0 border-2 flex items-center justify-center ${
                            unlocked
                              ? 'bg-[#1c1c1c] border-[#1f1c17]'
                              : isAvailable
                              ? 'bg-[#1c1c1c] border-[#1f1c17]'
                              : 'bg-[#2a2a2a] border-[#555555] opacity-75'
                          }`}
                        >
                          <PixelSprite id={`tech:${node.id}`} size={36} />
                        </div>

                        {/* Title (Never Truncated!), Cost Chip, & Unlock Mini-Sprites */}
                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-1">
                          <div className="flex items-start justify-between gap-1">
                            <div className="font-retro text-[10px] font-bold leading-tight whitespace-normal break-words">
                              {node.name}
                            </div>
                            <span className="shrink-0 mt-0.5">
                              {unlocked ? (
                                <PixelSprite id="icon_check" size={14} />
                              ) : !isAvailable ? (
                                <PixelSprite id="icon_lock" size={13} />
                              ) : null}
                            </span>
                          </div>

                          <div className="flex items-center gap-1.5 font-telemetry text-[9px]">
                            <span
                              className={`px-1.5 py-0.5 border font-bold ${
                                unlocked
                                  ? 'bg-black border-[#1f1c17] text-white'
                                  : isAvailable
                                  ? 'bg-[#cbd5c2] border-[#1f1c17] text-[#1b5628]'
                                  : 'bg-[#c3b9a4] border-[#666666] text-[#4a4338]'
                              }`}
                            >
                              {unlocked
                                ? 'RESEARCHED'
                                : yearLocked
                                ? `${node.year} · ${node.costScience} SCI`
                                : `${node.costScience} SCI`}
                            </span>
                            {!yearLocked && !unlocked && (
                              <span className="text-[8px] text-[#4a4338] font-bold">{node.year}</span>
                            )}
                          </div>

                          {/* Row of Actual 18x18 Unlock Mini-Sprites (REF 3!) */}
                          <div className="flex items-center gap-1 flex-wrap">
                            {node.unlocksPartIds.slice(0, 5).map((pid) => (
                              <div
                                key={pid}
                                title={PART_MAP[pid]?.name ?? pid}
                                className="w-5 h-5 bg-[#1c1c1c] border border-[#1f1c17] flex items-center justify-center"
                              >
                                <PartThumbnail partId={pid} size={18} />
                              </div>
                            ))}
                            {node.unlocksPartIds.length > 5 && (
                              <span className="text-[8px] font-telemetry text-[#383229] font-bold">
                                +{node.unlocksPartIds.length - 5}
                              </span>
                            )}
                            {(node.unlocksVehicleIds ?? []).map((vid) => (
                              <div
                                key={vid}
                                title={`Craft: ${HERITAGE_MAP[vid]?.name ?? vid}`}
                                className="w-5 h-5 bg-[#1c1c1c] border border-[#1f1c17] flex items-center justify-center"
                              >
                                <PixelSprite id="icon_rocket" size={14} />
                              </div>
                            ))}
                            {node.unlocksDoctrine && (
                              <div
                                title="Unlocks National Space Doctrine"
                                className="w-5 h-5 bg-[#1c1c1c] border border-[#1f1c17] flex items-center justify-center"
                              >
                                <PixelSprite id="icon_flag" size={14} />
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Corner Minimap (REF 3) */}
              <div className="hidden md:block absolute bottom-8 right-2.5 w-44 h-22 bg-[#dad2bf]/95 border-2 border-[#1f1c17] p-1 pointer-events-none">
                <div className="relative w-full h-full">
                  {TECH_TREE_NODES.map((n) => {
                    const gp = CIV_GRID_POS[n.id];
                    if (!gp) return null;
                    const done = campaign.unlockedTechIds.includes(n.id);
                    const avail = !done && canResearchNode(n.id, campaign).ok;
                    return (
                      <div
                        key={n.id}
                        style={{
                          position: 'absolute',
                          left: `${(gp.col / 8) * 100}%`,
                          top: `${(gp.row / 8) * 100}%`,
                          width: 12,
                          height: 5,
                          backgroundColor:
                            n.id === selectedNode.id
                              ? '#8c1414'
                              : done
                              ? '#000000'
                              : avail
                              ? '#145c28'
                              : '#b0b0b0',
                        }}
                      />
                    );
                  })}
                </div>
              </div>

              {/* Bottom Civ V State Legend (REF 3 exact legend!) */}
              <div className="absolute bottom-1.5 left-2 right-2 px-2.5 py-1 bg-[#dad2bf]/95 border-2 border-[#1f1c17] font-mono text-[9px] text-[#1a1713] flex flex-wrap items-center justify-between gap-2 pointer-events-none">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="flex items-center gap-1 text-[#1a1713] font-bold">
                    <span className="inline-block w-2.5 h-2.5 border border-[#1f1c17] bg-black" />
                    RESEARCHED (gold, check)
                  </span>
                  <span className="flex items-center gap-1 text-[#1b5628] font-bold">
                    <span className="inline-block w-2.5 h-2.5 border border-[#1f1c17] bg-[#cbd5c2]" />
                    AVAILABLE (teal glow)
                  </span>
                  <span className="flex items-center gap-1 text-[#574f42]">
                    <span className="inline-block w-2.5 h-2.5 border border-[#555555] bg-[#b8ae99]" />
                    LOCKED (grey, padlock)
                  </span>
                </div>
                <span className="text-[#4a4338] font-bold">DRAG TO PAN · SCROLL TO ZOOM</span>
              </div>
            </div>
          </div>

          {/* RIGHT CIV V RICH DETAIL INSPECTOR CARD (REF 3 bottom-right style!) */}
          <div className="w-full lg:w-84 snes-panel-gold p-3 flex flex-col gap-2.5 shrink-0 overflow-y-auto">
            {/* Illustrated Frame + Featured Icon Banner */}
            <div className="relative h-24 border-2 border-[#1f1c17] overflow-hidden flex items-center justify-center gap-3 px-3 mac-desktop">
              <div className="w-16 h-16 bg-[#1c1c1c] border-2 border-[#1f1c17] flex items-center justify-center shadow-[2px_2px_0_0_#000]">
                <PixelSprite id={`tech:${selectedNode.id}`} size={52} />
              </div>
              {selectedNode.unlocksPartIds[0] && (
                <div className="w-16 h-16 bg-[#1c1c1c] border-2 border-[#1f1c17] flex items-center justify-center shadow-[2px_2px_0_0_#000]">
                  <PartThumbnail partId={selectedNode.unlocksPartIds[0]} size={52} />
                </div>
              )}
              <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 bg-[#dcd4c2] border border-[#1f1c17] font-telemetry text-[9px] text-[#1a1713] font-bold">
                {selectedNode.year}
              </div>
            </div>

            <div>
              <div className="font-mono text-[9px] font-bold uppercase tracking-wider text-[#4a4338]">
                {TECH_BRANCH_META[selectedNode.branch].label}
              </div>
              <h2 className="font-pixel text-[11px] text-[#1a1713] mt-1 leading-snug">
                {selectedNode.name}
              </h2>
              <p className="text-[11px] text-[#26221c] mt-1.5 leading-relaxed">
                {selectedNode.description}
              </p>
            </div>

            {selectedNode.prereqs.length > 0 && (
              <div className="snes-inset p-2">
                <div className="font-mono text-[9px] text-[#4a4338] font-bold mb-1">PREREQUISITES</div>
                <div className="flex flex-wrap gap-1">
                  {selectedNode.prereqs.map((pid) => {
                    const done = campaign.unlockedTechIds.includes(pid);
                    return (
                      <button
                        key={pid}
                        onClick={() => jumpToNode(pid)}
                        className={`px-1.5 py-0.5 font-mono text-[9px] border flex items-center gap-1 cursor-pointer font-bold ${
                          done
                            ? 'bg-[#cbd5c2] border-[#1f1c17] text-[#1b5628]'
                            : 'bg-[#dfc5be] border-[#8c1e1a] text-[#8c1e1a]'
                        }`}
                      >
                        <PixelSprite id={done ? 'icon_check' : 'icon_lock'} size={10} />
                        {TECH_NODE_MAP[pid]?.name ?? pid}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="snes-inset p-2 flex-1 min-h-0 flex flex-col">
              <div className="font-mono text-[9px] text-[#4a4338] font-bold mb-1.5">
                UNLOCKS HARDWARE ({selectedNode.unlocksPartIds.length})
              </div>
              <div className="space-y-1.5 overflow-y-auto pr-1 max-h-52">
                {selectedNode.unlocksPartIds.map((pid) => {
                  const p = PART_MAP[pid];
                  if (!p) return null;
                  return (
                    <div
                      key={pid}
                      className="p-1.5 bg-[#f2f2f2] border border-[#1f1c17] flex items-center gap-2"
                    >
                      <div className="w-9 h-9 bg-[#1c1c1c] border border-[#1f1c17] flex items-center justify-center shrink-0">
                        <PartThumbnail partId={pid} size={32} />
                      </div>
                      <div className="min-w-0 flex-1 text-[10px]">
                        <div className="flex justify-between gap-1 font-mono font-bold">
                          <span className="text-[#1a1713]">
                            {p.name}
                          </span>
                          <span className="text-[#1b5628] shrink-0">₭{p.costK}K</span>
                        </div>
                        <div className="text-[9px] text-[#383229] mt-0.5 leading-snug">{p.lore}</div>
                      </div>
                    </div>
                  );
                })}
                {(selectedNode.unlocksVehicleIds ?? []).map((vid) => {
                  const v = HERITAGE_MAP[vid];
                  if (!v) return null;
                  return (
                    <div
                      key={vid}
                      className="p-1.5 bg-[#d6cebc] border-2 border-[#1f1c17] flex items-center gap-2 text-[10px]"
                    >
                      <PixelSprite id="icon_rocket" size={24} />
                      <div>
                        <div className="font-mono font-bold text-[#1a1713]">
                          CRAFT: {v.name} ({v.year})
                        </div>
                        <div className="text-[9px] text-[#383229]">{v.leoPayloadDesc}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-1">
              {isSelectedUnlocked ? (
                <div className="w-full py-2 text-center font-pixel text-[10px] bg-[#cbd5c2] border-2 border-[#1f1c17] text-[#1b5628] flex items-center justify-center gap-2">
                  <PixelSprite id="icon_check" size={14} />
                  RESEARCH COMPLETE
                </div>
              ) : (
                <button
                  disabled={!selectedStatus.ok}
                  onClick={() => {
                    soundEngine.playOrbitFanfare();
                    onUnlockTech(selectedNode.id);
                  }}
                  className={`snes-btn w-full py-2.5 font-pixel text-[10px] cursor-pointer flex items-center justify-center gap-2 ${
                    selectedStatus.ok ? 'snes-btn-green' : ''
                  }`}
                >
                  <PixelSprite id="res_science" size={14} />
                  {selectedStatus.ok
                    ? `RESEARCH ${selectedNode.costScience} SCI`
                    : selectedStatus.reason?.toUpperCase()}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* TIERED 16-BIT INFRASTRUCTURE TRACK (Live BEFORE -> AFTER Facility Sprites!) */
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 pr-1">
          {INFRASTRUCTURE_TRACK.map((infra) => {
            const curLv = campaign.infrastructure[infra.id] ?? 0;
            const maxed = curLv >= infra.maxLevel;
            const nextSci = maxed ? 0 : infra.scienceCosts[curLv];
            const nextMoney = maxed ? 0 : infra.moneyCostsK[curLv];
            const canAfford =
              !maxed && campaign.science >= nextSci && campaign.moneyK >= nextMoney;
            const facId = infra.id as FacilityId;

            return (
              <div key={infra.id} className="snes-panel p-3.5 flex flex-col justify-between gap-2.5">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-pixel text-[10px] text-[#1a1713] leading-snug">{infra.name}</h3>
                    <div className="flex items-center gap-1 shrink-0">
                      {Array.from({ length: infra.maxLevel }).map((_, i) => (
                        <span
                          key={i}
                          className={`w-2.5 h-2.5 border border-[#1f1c17] ${
                            i < curLv
                              ? 'bg-black'
                              : 'bg-[#dcd4c2]'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* BEFORE -> AFTER Visual Tier Facility Evolution Preview! */}
                  <div className="snes-inset p-2.5 flex items-center justify-center gap-3">
                    <div className="flex flex-col items-center gap-1">
                      <FacilityPreviewCanvas id={facId} tier={curLv} size={84} animTick={animTick} />
                      <span className="font-telemetry text-[9px] text-[#4a4338] font-bold">
                        CURRENT T{curLv}
                      </span>
                    </div>

                    {!maxed ? (
                      <>
                        <div className="font-pixel text-sm text-[#1a1713]">»</div>
                        <div className="flex flex-col items-center gap-1">
                          <div className="ring-2 ring-black">
                            <FacilityPreviewCanvas
                              id={facId}
                              tier={curLv + 1}
                              size={84}
                              animTick={animTick}
                            />
                          </div>
                          <span className="font-telemetry text-[9px] text-[#1a1713] font-bold">
                            UPGRADE T{curLv + 1}
                          </span>
                        </div>
                      </>
                    ) : (
                      <div className="flex flex-col items-center gap-1 text-[#1b5628]">
                        <PixelSprite id="icon_check" size={24} />
                        <span className="font-pixel text-[9px]">MAX TIER</span>
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] text-[#26221c] leading-snug">{infra.description}</p>

                  <div className="snes-inset px-2.5 py-2 font-telemetry text-[10px] space-y-1">
                    <div>
                      <span className="text-[#4a4338] font-bold">ACTIVE: </span>
                      <span className="text-[#1b5628] font-bold">{infra.effectLabel(curLv)}</span>
                    </div>
                    {!maxed && (
                      <div>
                        <span className="text-[#4a4338] font-bold">NEXT T{curLv + 1}: </span>
                        <span className="text-[#1a1713] font-bold">
                          {infra.effectLabel(curLv + 1)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {maxed ? (
                  <div className="py-2 text-center font-pixel text-[9px] bg-[#cbd5c2] border-2 border-[#1f1c17] text-[#1b5628] flex items-center justify-center gap-1.5">
                    <PixelSprite id="icon_check" size={14} />
                    MAXIMUM TIER REACHED
                  </div>
                ) : (
                  <button
                    disabled={!canAfford}
                    onClick={() => {
                      soundEngine.playOrbitFanfare();
                      onUpgradeInfra(infra.id);
                    }}
                    className={`snes-btn py-2 font-retro text-xs font-bold cursor-pointer flex items-center justify-center gap-2 ${
                      canAfford ? 'snes-btn-gold' : ''
                    }`}
                  >
                    <PixelSprite id="icon_wrench" size={14} />
                    UPGRADE T{curLv + 1} ({nextSci} SCI + ₭{nextMoney}K)
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
