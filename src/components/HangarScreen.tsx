import React, { useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { isPartUnlocked } from '../game/campaign';
import {
  canInstallInCapsule,
  getEffectivePartStats,
  getInternalBaySlots,
  getUpgradeCost,
  isEngineShroudPart,
  makeUid,
  PART_CATALOG,
  PART_MAP,
  VARIANT_MODS,
} from '../game/catalog';
import { ensureCrewRoster, getSpeciesLabel } from '../game/crew';
import { analyzeVehicle } from '../game/physics';
import { buildSandboxPresetBlueprint, SANDBOX_PRESETS } from '../game/sandboxPresets';
import {
  computeHangarLayout,
  drawHangarScene,
  findBestHangarSnap,
  HangarDragOverlay,
  HangarHitResult,
  HangarLayoutMetrics,
  HangarSnapTarget,
  hitTestHangar,
} from '../game/sprites';
import { getPadMaxMassKg } from '../game/techTree';
import {
  CampaignState,
  InternalPartInstance,
  PartCategory,
  PartVariant,
  RadialPartInstance,
  RocketBlueprint,
  StackPartInstance,
  UpgradeLevel,
} from '../game/types';
import { CrewPortraitCanvas } from './CrewRosterScreen';
import { PartThumbnail } from './PartThumbnail';
import { PixelSprite } from './PixelSprite';

type DragSource =
  | { kind: 'catalog'; partId: string; variant: PartVariant }
  | {
      kind: 'stack';
      item: StackPartInstance;
      originIndex: number;
      baseStack: StackPartInstance[];
    }
  | {
      kind: 'radial';
      partId: string;
      variant: PartVariant;
      originHostUid: string;
      baseStack: StackPartInstance[];
    };

interface ActiveDragState {
  source: DragSource;
  partId: string;
  variant: PartVariant;
  clientX: number;
  clientY: number;
  canvasX: number;
  canvasY: number;
  isInsideBay: boolean;
  snap: HangarSnapTarget | null;
}

interface PendingDrag {
  startX: number;
  startY: number;
  source: DragSource;
  partId: string;
  variant: PartVariant;
  clickHit?: HangarHitResult;
}

interface Props {
  campaign: CampaignState;
  blueprint: RocketBlueprint;
  onChangeBlueprint: (bp: RocketBlueprint) => void;
  onUpgradePart: (partId: string) => void;
  onLaunch: (bp: RocketBlueprint, costK: number) => void;
}

const CATEGORIES: Array<{ id: PartCategory; label: string }> = [
  { id: 'capsule', label: 'CAPSULES' },
  { id: 'probe', label: 'PROBES' },
  { id: 'tank', label: 'TANKS' },
  { id: 'engine', label: 'ENGINES' },
  { id: 'support', label: 'SUPPORT' },
];

export const HangarScreen: React.FC<Props> = ({
  campaign,
  blueprint,
  onChangeBlueprint,
  onUpgradePart,
  onLaunch,
}) => {
  const [cat, setCat] = useState<PartCategory>('capsule');
  const [selectedVariant, setSelectedVariant] = useState<PartVariant>('standard');
  const [inspectPartId, setInspectPartId] = useState<string>('C00');
  const [selectedStackUid, setSelectedStackUid] = useState<string | null>(
    blueprint.stack[0]?.uid ?? null
  );
  const [showMarkers, setShowMarkers] = useState(true);
  const [symmetry, setSymmetry] = useState<1 | 2>(2);
  const [activeDrag, setActiveDrag] = useState<ActiveDragState | null>(null);
  const [hoveredHit, setHoveredHit] = useState<HangarHitResult | null>(null);
  const [bayNotice, setBayNotice] = useState<string | null>(null);
  const [showSandboxPresets, setShowSandboxPresets] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bayRef = useRef<HTMLDivElement | null>(null);
  const baySizeRef = useRef<{ w: number; h: number }>({ w: 420, h: 480 });
  const lastLayoutRef = useRef<HangarLayoutMetrics | null>(null);
  const pendingDragRef = useRef<PendingDrag | null>(null);
  const activeDragRef = useRef<ActiveDragState | null>(null);
  const hoveredHitRef = useRef<HangarHitResult | null>(null);
  const lastSnapKeyRef = useRef<string>('');

  const crewRoster = useMemo(() => ensureCrewRoster(campaign.crewRoster), [campaign.crewRoster]);
  const crewById = useMemo(() => new Map(crewRoster.map((m) => [m.id, m])), [crewRoster]);
  const readyAstronauts = useMemo(
    () => crewRoster.filter((m) => m.kind === 'astronaut' && m.recruited && m.status === 'ready'),
    [crewRoster]
  );
  const readyAnimals = useMemo(
    () => crewRoster.filter((m) => m.kind === 'animal' && m.recruited && m.status === 'ready'),
    [crewRoster]
  );
  const assignedCrewSet = useMemo(() => {
    const s = new Set<string>();
    for (const item of blueprint.stack) {
      for (const cid of item.assignedCrewIds ?? []) s.add(cid);
    }
    return s;
  }, [blueprint.stack]);

  const analysis = useMemo(
    () => analyzeVehicle(blueprint.stack, campaign, blueprint.heritageId),
    [blueprint, campaign]
  );

  const partUpgrades = useMemo(() => {
    const map: Record<string, UpgradeLevel> = {};
    for (const [k, v] of Object.entries(campaign.partProgress)) {
      map[k] = v.upgradeLevel;
    }
    return map;
  }, [campaign.partProgress]);

  const maxStackParts = 10 + (campaign.infrastructure.vab_bay ?? 0) * 4;
  const padMaxKg = getPadMaxMassKg(campaign.infrastructure.launch_pad ?? 0);
  const canAffordLaunch = Boolean(campaign.isSandbox) || campaign.moneyK >= analysis.totalCostK;
  const underPadLimit = Boolean(campaign.isSandbox) || analysis.totalMassKg <= padMaxKg;
  const precisionViolation =
    !campaign.isSandbox &&
    campaign.doctrine === 'precision' &&
    blueprint.stack.some(
      (p) => (PART_MAP[p.partId]?.crewCapacity ?? 0) > 0 && p.variant !== 'premium'
    );
  const canLaunch =
    blueprint.stack.length > 0 &&
    analysis.hasCommand &&
    analysis.hasEngine &&
    canAffordLaunch &&
    underPadLimit &&
    !precisionViolation;

  // Keep fresh refs for 60fps canvas render loop and global pointer listeners
  const blueprintRef = useRef(blueprint);
  blueprintRef.current = blueprint;
  const symmetryRef = useRef(symmetry);
  symmetryRef.current = symmetry;
  const maxStackPartsRef = useRef(maxStackParts);
  maxStackPartsRef.current = maxStackParts;
  const selectedStackUidRef = useRef(selectedStackUid);
  selectedStackUidRef.current = selectedStackUid;
  const partUpgradesRef = useRef(partUpgrades);
  partUpgradesRef.current = partUpgrades;
  const analysisRef = useRef(analysis);
  analysisRef.current = analysis;
  const showMarkersRef = useRef(showMarkers);
  showMarkersRef.current = showMarkers;
  const onChangeBlueprintRef = useRef(onChangeBlueprint);
  onChangeBlueprintRef.current = onChangeBlueprint;

  const clientToCanvas = (clientX: number, clientY: number) => {
    const c = canvasRef.current;
    if (!c) return { cx: 0, cy: 0, inside: false };
    const rect = c.getBoundingClientRect();
    const inside =
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom;
    const cx = rect.width > 0 ? ((clientX - rect.left) / rect.width) * c.width : 0;
    const cy = rect.height > 0 ? ((clientY - rect.top) / rect.height) * c.height : 0;
    return { cx, cy, inside };
  };

  // Global pointer & keyboard listeners for KSP-style drag-and-snap VAB building
  useEffect(() => {
    const computeDragUpdate = (
      source: DragSource,
      partId: string,
      variant: PartVariant,
      clientX: number,
      clientY: number
    ): ActiveDragState => {
      const { cx, cy, inside } = clientToCanvas(clientX, clientY);
      const baseStack =
        source.kind === 'catalog' ? blueprintRef.current.stack : source.baseStack;
      const c = canvasRef.current;
      const bw = c?.width ?? 360;
      const bh = c?.height ?? 360;
      const layout = computeHangarLayout(bw, bh, baseStack);
      const atLimit = baseStack.length >= maxStackPartsRef.current;
      const snap = inside
        ? findBestHangarSnap(layout, baseStack, partId, cx, cy, atLimit)
        : null;

      // Subtle tactile click when snapping onto a new node, internal bay, or radial host
      const snapKey = snap
        ? snap.mode === 'stack'
          ? `s:${snap.insertIndex}`
          : snap.mode === 'internal'
          ? `i:${snap.hostUid}`
          : snap.mode === 'shroud'
          ? `sh:${snap.hostUid}`
          : `r:${snap.hostUid}:${snap.side}`
        : '';
      if (snapKey && snapKey !== lastSnapKeyRef.current) {
        soundEngine.playClick(760);
      }
      lastSnapKeyRef.current = snapKey;

      return {
        source,
        partId,
        variant,
        clientX,
        clientY,
        canvasX: cx,
        canvasY: cy,
        isInsideBay: inside,
        snap,
      };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (pendingDragRef.current && !activeDragRef.current) {
        const pd = pendingDragRef.current;
        if (Math.hypot(e.clientX - pd.startX, e.clientY - pd.startY) >= 5) {
          soundEngine.playClick(520);
          const next = computeDragUpdate(
            pd.source,
            pd.partId,
            pd.variant,
            e.clientX,
            e.clientY
          );
          activeDragRef.current = next;
          setActiveDrag(next);
          hoveredHitRef.current = null;
          setHoveredHit(null);
        }
        return;
      }

      if (activeDragRef.current) {
        const cur = activeDragRef.current;
        const next = computeDragUpdate(
          cur.source,
          cur.partId,
          cur.variant,
          e.clientX,
          e.clientY
        );
        activeDragRef.current = next;
        setActiveDrag(next);
      }
    };

    const handlePointerUp = () => {
      // Short click without drag -> select / inspect part
      if (pendingDragRef.current && !activeDragRef.current) {
        const pd = pendingDragRef.current;
        pendingDragRef.current = null;
        if (pd.clickHit) {
          soundEngine.playClick(620);
          if (pd.clickHit.kind === 'stack') {
            setSelectedStackUid(pd.clickHit.uid);
            setInspectPartId(pd.clickHit.partId);
          } else {
            setSelectedStackUid(pd.clickHit.hostUid);
            setInspectPartId(pd.clickHit.partId);
          }
        } else if (pd.source.kind === 'catalog') {
          setInspectPartId(pd.partId);
        }
        return;
      }

      const drag = activeDragRef.current;
      pendingDragRef.current = null;
      activeDragRef.current = null;
      lastSnapKeyRef.current = '';
      setActiveDrag(null);
      if (!drag) return;

      const bp = blueprintRef.current;
      const baseStack =
        drag.source.kind === 'catalog' ? bp.stack : drag.source.baseStack;
      const def = PART_MAP[drag.partId];

      // Allow dropping an internal support part onto a capsule/probe row inside the Stack list too!
      if (!drag.isInsideBay && def && canInstallInCapsule(drag.partId)) {
        const els = document.elementsFromPoint(drag.clientX, drag.clientY);
        const hostEl = els.find(
          (el) => el instanceof HTMLElement && el.dataset.bayHostUid
        ) as HTMLElement | undefined;
        const dropHostUid = hostEl?.dataset.bayHostUid;
        if (dropHostUid) {
          const host = baseStack.find((s) => s.uid === dropHostUid);
          if (host) {
            const maxSlots = getInternalBaySlots(host.partId);
            const curInternals = host.internals ?? [];
            if (curInternals.length >= maxSlots) {
              soundEngine.playWarning();
              setBayNotice(`${PART_MAP[host.partId]?.shortName ?? 'Capsule'} bay is full (${maxSlots}/${maxSlots}).`);
              return;
            }
            const newInt: InternalPartInstance = {
              uid: makeUid('int'),
              partId: drag.partId,
              variant: drag.variant,
            };
            const nextStack = baseStack.map((item) =>
              item.uid === host.uid
                ? { ...item, internals: [...(item.internals ?? []), newInt] }
                : item
            );
            soundEngine.playSnap();
            setBayNotice(null);
            setSelectedStackUid(host.uid);
            setInspectPartId(drag.partId);
            onChangeBlueprintRef.current({
              ...bp,
              heritageId: undefined,
              stack: nextStack,
            });
            return;
          }
        }
      }

      // Allow dropping SH01 Engine Aero Shell onto an engine row inside the Stack list too!
      if (!drag.isInsideBay && def && isEngineShroudPart(drag.partId)) {
        const els = document.elementsFromPoint(drag.clientX, drag.clientY);
        const hostEl = els.find(
          (el) => el instanceof HTMLElement && el.dataset.engineHostUid
        ) as HTMLElement | undefined;
        const dropHostUid = hostEl?.dataset.engineHostUid;
        if (dropHostUid) {
          const nextStack = baseStack.map((item) =>
            item.uid === dropHostUid ? { ...item, engineShroud: true } : item
          );
          soundEngine.playSnap();
          setBayNotice('ATTACHED CYLINDRICAL ENGINE AERO SHELL (-10% DRAG)');
          setSelectedStackUid(dropHostUid);
          setInspectPartId(drag.partId);
          onChangeBlueprintRef.current({
            ...bp,
            heritageId: undefined,
            stack: nextStack,
          });
          return;
        }
      }

      if (drag.isInsideBay && drag.snap && def) {
        if (drag.snap.mode === 'shroud' && drag.snap.hostUid) {
          const host = baseStack.find((s) => s.uid === drag.snap?.hostUid);
          if (host) {
            const nextStack = baseStack.map((item) =>
              item.uid === host.uid ? { ...item, engineShroud: true } : item
            );
            soundEngine.playSnap();
            setBayNotice(
              `ATTACHED CYLINDER SHELL AROUND ${PART_MAP[host.partId]?.shortName.toUpperCase() ?? 'ENGINE'} (-10% DRAG)`
            );
            setSelectedStackUid(host.uid);
            setInspectPartId(host.partId);
            onChangeBlueprintRef.current({
              ...bp,
              heritageId: undefined,
              stack: nextStack,
            });
            return;
          }
        }
        if (drag.snap.mode === 'internal' && drag.snap.hostUid) {
          const host = baseStack.find((s) => s.uid === drag.snap?.hostUid);
          if (host) {
            const maxSlots = getInternalBaySlots(host.partId);
            const curInternals = host.internals ?? [];
            if (curInternals.length >= maxSlots) {
              soundEngine.playWarning();
              setBayNotice(`${PART_MAP[host.partId]?.shortName ?? 'Capsule'} bay is full (${maxSlots}/${maxSlots}).`);
              return;
            }
            const newInt: InternalPartInstance = {
              uid: makeUid('int'),
              partId: drag.partId,
              variant: drag.variant,
            };
            const nextStack = baseStack.map((item) =>
              item.uid === host.uid
                ? { ...item, internals: [...(item.internals ?? []), newInt] }
                : item
            );
            soundEngine.playSnap();
            setBayNotice(null);
            setSelectedStackUid(host.uid);
            setInspectPartId(drag.partId);
            onChangeBlueprintRef.current({
              ...bp,
              heritageId: undefined,
              stack: nextStack,
            });
            return;
          }
        }

        if (drag.snap.mode === 'stack' && typeof drag.snap.insertIndex === 'number') {
          if (baseStack.length >= maxStackPartsRef.current) {
            soundEngine.playWarning();
            return;
          }
          const newItem: StackPartInstance =
            drag.source.kind === 'stack'
              ? drag.source.item
              : {
                  uid: makeUid('stk'),
                  partId: drag.partId,
                  variant: drag.variant,
                  radials: [],
                  internals: [],
                  assignedCrewIds: (def.crewCapacity ?? 0) > 0 || def.isAnimalPod ? [] : undefined,
                  fuelFill: def.category === 'tank' ? 1 : undefined,
                };
          const nextStack = [...baseStack];
          const insertAt = Math.max(0, Math.min(nextStack.length, drag.snap.insertIndex));
          nextStack.splice(insertAt, 0, newItem);
          soundEngine.playSnap();
          setBayNotice(null);
          setSelectedStackUid(newItem.uid);
          setInspectPartId(newItem.partId);
          onChangeBlueprintRef.current({
            ...bp,
            heritageId: undefined,
            stack: nextStack,
          });
          return;
        }

        if (
          drag.snap.mode === 'radial' &&
          drag.snap.hostUid &&
          drag.snap.side &&
          typeof drag.snap.offsetY === 'number'
        ) {
          const sym = symmetryRef.current;
          const primarySide = drag.snap.side;
          const mirrorSide: 'left' | 'right' = primarySide === 'right' ? 'left' : 'right';
          const offsetY = drag.snap.offsetY;
          const toAdd: RadialPartInstance[] = [
            {
              uid: makeUid('rad'),
              partId: drag.partId,
              variant: drag.variant,
              side: primarySide,
              offsetY,
            },
          ];
          if (sym === 2) {
            toAdd.push({
              uid: makeUid('rad'),
              partId: drag.partId,
              variant: drag.variant,
              side: mirrorSide,
              offsetY,
            });
          }
          const nextStack = baseStack.map((item) =>
            item.uid === drag.snap?.hostUid
              ? { ...item, radials: [...item.radials, ...toAdd] }
              : item
          );
          soundEngine.playSnap();
          setBayNotice(null);
          setSelectedStackUid(drag.snap.hostUid);
          setInspectPartId(drag.partId);
          onChangeBlueprintRef.current({
            ...bp,
            heritageId: undefined,
            stack: nextStack,
          });
          return;
        }
      }

      // Dropped without valid snap:
      // If lifted from existing rocket -> remove it cleanly (KSP trash-by-drag-off!)
      if (drag.source.kind === 'stack' || drag.source.kind === 'radial') {
        soundEngine.playClick(320);
        if (drag.source.kind === 'stack' && selectedStackUidRef.current === drag.source.item.uid) {
          setSelectedStackUid(baseStack[0]?.uid ?? null);
        }
        onChangeBlueprintRef.current({
          ...bp,
          heritageId: undefined,
          stack: baseStack,
        });
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'x' || e.key === 'X') {
        soundEngine.playClick(680);
        setSymmetry((s) => (s === 2 ? 1 : 2));
      } else if (e.key === 'Escape' && (activeDragRef.current || pendingDragRef.current)) {
        soundEngine.playClick(380);
        pendingDragRef.current = null;
        activeDragRef.current = null;
        lastSnapKeyRef.current = '';
        setActiveDrag(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Measure VAB viewport dynamically so canvas fills 100% with zero black bars!
  useEffect(() => {
    const el = bayRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      baySizeRef.current = {
        w: Math.max(260, Math.floor(rect.width)),
        h: Math.max(260, Math.floor(rect.height)),
      };
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Render Hangar Canvas at crisp aspect-matched 16-bit SNES pixel resolution
  useEffect(() => {
    let raf = 0;
    let frame = 0;
    const render = () => {
      const c = canvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        if (ctx) {
          const { w, h } = baySizeRef.current;
          const bw = Math.max(240, Math.round(w * 0.72));
          const bh = Math.max(260, Math.round(h * 0.72));
          if (c.width !== bw || c.height !== bh) {
            c.width = bw;
            c.height = bh;
          }
          const drag = activeDragRef.current;
          const displayStack =
            drag && drag.source.kind !== 'catalog'
              ? drag.source.baseStack
              : blueprintRef.current.stack;
          const def = drag ? PART_MAP[drag.partId] : null;
          const dragOverlay: HangarDragOverlay | null =
            drag && def
              ? {
                  partId: drag.partId,
                  variant: drag.variant,
                  upgradeLv: partUpgradesRef.current[drag.partId] ?? 0,
                  cursorX: drag.canvasX,
                  cursorY: drag.canvasY,
                  isInsideBay: drag.isInsideBay,
                  fromExisting: drag.source.kind !== 'catalog',
                  symmetry: symmetryRef.current,
                  snap: drag.snap,
                  canStack: def.canStack && !def.radialOnly,
                  canRadial: Boolean(def.canRadial || def.radialOnly),
                  canInternal: canInstallInCapsule(drag.partId),
                  canShroud: isEngineShroudPart(drag.partId),
                  atStackLimit: displayStack.length >= maxStackPartsRef.current,
                }
              : null;

          lastLayoutRef.current = drawHangarScene(
            ctx,
            bw,
            bh,
            displayStack,
            analysisRef.current,
            partUpgradesRef.current,
            showMarkersRef.current,
            frame,
            {
              selectedStackUid: selectedStackUidRef.current,
              hoveredHit: hoveredHitRef.current,
              drag: dragOverlay,
            }
          );
        }
      }
      frame += 1;
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, []);

  const unlockedPartsInCat = useMemo(
    () => PART_CATALOG.filter((p) => p.category === cat && isPartUnlocked(p.id, campaign)),
    [cat, campaign]
  );

  const lockedPartsCount = useMemo(
    () => PART_CATALOG.filter((p) => p.category === cat && !isPartUnlocked(p.id, campaign)).length,
    [cat, campaign]
  );

  const addPartToRocket = (partId: string, insertIndex?: number) => {
    const def = PART_MAP[partId];
    if (!def) return;
    const chosenVar: PartVariant =
      campaign.doctrine === 'precision' && (def.crewCapacity ?? 0) > 0
        ? 'premium'
        : selectedVariant;

    // Engine Aero Shell (SH01): wraps cleanly around selected inline engine or first unshrouded inline engine!
    if (isEngineShroudPart(partId)) {
      const selectedEng = blueprint.stack.find(
        (s) =>
          s.uid === selectedStackUid &&
          PART_MAP[s.partId]?.category === 'engine' &&
          !PART_MAP[s.partId]?.radialOnly &&
          !s.engineShroud
      );
      const anyEng = blueprint.stack.find(
        (s) =>
          PART_MAP[s.partId]?.category === 'engine' &&
          !PART_MAP[s.partId]?.radialOnly &&
          !s.engineShroud
      );
      const targetEng = selectedEng ?? anyEng;
      if (targetEng) {
        soundEngine.playSnap();
        setBayNotice(
          `ATTACHED CYLINDER SHELL AROUND ${PART_MAP[targetEng.partId]?.shortName.toUpperCase() ?? 'ENGINE'} (-10% DRAG)`
        );
        setSelectedStackUid(targetEng.uid);
        onChangeBlueprint({
          ...blueprint,
          heritageId: undefined,
          stack: blueprint.stack.map((item) =>
            item.uid === targetEng.uid ? { ...item, engineShroud: true } : item
          ),
        });
        return;
      }
      soundEngine.playWarning();
      const hasAnyEng = blueprint.stack.some(
        (s) => PART_MAP[s.partId]?.category === 'engine' && !PART_MAP[s.partId]?.radialOnly
      );
      setBayNotice(
        hasAnyEng
          ? 'All inline rocket engines already have cylindrical aero shells attached!'
          : 'Add a rocket engine first — then drag or click Engine Aero Shell to wrap it!'
      );
      return;
    }

    // Internal capsule/probe bay equipment (batteries, flight computers, beacons, parachutes, Pioneer Pod)
    if (canInstallInCapsule(partId)) {
      const selectedHost = blueprint.stack.find(
        (s) =>
          s.uid === selectedStackUid &&
          s.partId !== partId &&
          getInternalBaySlots(s.partId) > 0 &&
          (s.internals?.length ?? 0) < getInternalBaySlots(s.partId)
      );
      const anyHost = blueprint.stack.find(
        (s) =>
          s.partId !== partId &&
          getInternalBaySlots(s.partId) > 0 &&
          (s.internals?.length ?? 0) < getInternalBaySlots(s.partId)
      );
      const host = selectedHost ?? anyHost;
      if (host) {
        soundEngine.playSnap();
        setBayNotice(null);
        const newInt: InternalPartInstance = {
          uid: makeUid('int'),
          partId,
          variant: chosenVar,
        };
        const nextStack = blueprint.stack.map((item) =>
          item.uid === host.uid
            ? { ...item, internals: [...(item.internals ?? []), newInt] }
            : item
        );
        setSelectedStackUid(host.uid);
        onChangeBlueprint({ ...blueprint, heritageId: undefined, stack: nextStack });
        return;
      }
      // If part cannot also stack inline, warn the player to add a Nosecone/Capsule first
      if (!def.canStack) {
        soundEngine.playWarning();
        const hasAnyBay = blueprint.stack.some((s) => getInternalBaySlots(s.partId) > 0);
        setBayNotice(
          hasAnyBay
            ? 'All capsule/nosecone internal bays are full! Remove an internal item first.'
            : 'Add a Sounding Nosecone, Capsule, or Probe first — then drop parachutes, batteries & computers inside it!'
        );
        return;
      }
      // Dual-mode part (Pioneer Pod / Parachute) falls through cleanly to stack inline when no bay is open!
    }

    if (def.radialOnly || (!def.canStack && def.canRadial)) {
      if (blueprint.stack.length === 0) {
        soundEngine.playWarning();
        setBayNotice('Add a Tank or core part first before mounting radial parts!');
        return;
      }
      soundEngine.playSnap();
      setBayNotice(null);
      const targetUid =
        selectedStackUid ??
        blueprint.stack.find((s) => PART_MAP[s.partId]?.category === 'tank')?.uid ??
        blueprint.stack[blueprint.stack.length - 1].uid;
      const nextStack = blueprint.stack.map((item) => {
        if (item.uid !== targetUid) return item;
        return {
          ...item,
          radials: [
            ...item.radials,
            { uid: makeUid('rad'), partId, variant: chosenVar, side: 'left' as const, offsetY: 0.72 },
            { uid: makeUid('rad'), partId, variant: chosenVar, side: 'right' as const, offsetY: 0.72 },
          ],
        };
      });
      onChangeBlueprint({ ...blueprint, heritageId: undefined, stack: nextStack });
      return;
    }

    if (blueprint.stack.length >= maxStackParts) {
      soundEngine.playWarning();
      return;
    }

    soundEngine.playSnap();
    setBayNotice(null);
    const newItem: StackPartInstance = {
      uid: makeUid('stk'),
      partId,
      variant: chosenVar,
      radials: [],
      internals: [],
      assignedCrewIds: (def.crewCapacity ?? 0) > 0 || def.isAnimalPod ? [] : undefined,
      fuelFill: def.category === 'tank' ? 1 : undefined,
    };
    const nextStack = [...blueprint.stack];
    if (typeof insertIndex === 'number') {
      nextStack.splice(insertIndex, 0, newItem);
    } else if (def.category === 'capsule' || def.category === 'probe' || def.subtype === 'parachute') {
      nextStack.unshift(newItem);
    } else {
      nextStack.push(newItem);
    }
    setSelectedStackUid(newItem.uid);
    onChangeBlueprint({ ...blueprint, heritageId: undefined, stack: nextStack });
  };

  const removeInternalPart = (hostUid: string, intUid: string) => {
    soundEngine.playClick(340);
    onChangeBlueprint({
      ...blueprint,
      heritageId: undefined,
      stack: blueprint.stack.map((s) =>
        s.uid === hostUid
          ? { ...s, internals: (s.internals ?? []).filter((ip) => ip.uid !== intUid) }
          : s
      ),
    });
  };

  const setTankFuelFill = (uid: string, fill: number) => {
    const clamped = Math.max(0.25, Math.min(1, fill));
    onChangeBlueprint({
      ...blueprint,
      heritageId: undefined,
      stack: blueprint.stack.map((s) => (s.uid === uid ? { ...s, fuelFill: clamped } : s)),
    });
  };

  const toggleEngineShroud = (uid: string) => {
    const cur = blueprint.stack.find((s) => s.uid === uid);
    if (!cur) return;
    const nextVal = !cur.engineShroud;
    soundEngine.playClick(nextVal ? 740 : 420);
    onChangeBlueprint({
      ...blueprint,
      heritageId: undefined,
      stack: blueprint.stack.map((s) =>
        s.uid === uid ? { ...s, engineShroud: nextVal ? true : undefined } : s
      ),
    });
  };

  const removeStackPart = (uid: string) => {
    soundEngine.playClick();
    onChangeBlueprint({
      ...blueprint,
      heritageId: undefined,
      stack: blueprint.stack.filter((s) => s.uid !== uid),
    });
  };

  const moveStackPart = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= blueprint.stack.length) return;
    soundEngine.playClick();
    const copy = [...blueprint.stack];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onChangeBlueprint({ ...blueprint, heritageId: undefined, stack: copy });
  };

  const setStackPartVariant = (uid: string, variant: PartVariant) => {
    soundEngine.playClick();
    onChangeBlueprint({
      ...blueprint,
      stack: blueprint.stack.map((s) => (s.uid === uid ? { ...s, variant } : s)),
    });
  };

  const clearRadials = (uid: string) => {
    soundEngine.playClick();
    onChangeBlueprint({
      ...blueprint,
      stack: blueprint.stack.map((s) => (s.uid === uid ? { ...s, radials: [] } : s)),
    });
  };

  const toggleCrewInCapsule = (hostUid: string, memberId: string) => {
    const host = blueprint.stack.find((s) => s.uid === hostUid);
    if (!host) return;
    const def = PART_MAP[host.partId];
    if (!def) return;
    const maxSeats = def.isAnimalPod ? 1 : def.crewCapacity ?? 0;
    if (maxSeats <= 0) return;

    const current = host.assignedCrewIds ?? [];
    const alreadyInThis = current.includes(memberId);
    soundEngine.playClick(alreadyInThis ? 420 : 720);

    if (alreadyInThis) {
      onChangeBlueprint({
        ...blueprint,
        stack: blueprint.stack.map((s) =>
          s.uid === hostUid
            ? { ...s, assignedCrewIds: current.filter((id) => id !== memberId) }
            : s
        ),
      });
      return;
    }

    // For single-seat pods (like Pioneer Pod or Lark-1), replace occupant smoothly; for multi-seat check capacity
    let nextSeats = current.filter((id) => id !== memberId);
    if (nextSeats.length >= maxSeats) {
      if (maxSeats === 1) {
        nextSeats = [memberId];
      } else {
        setBayNotice(`${def.shortName} is full (${maxSeats}/${maxSeats} seats). Remove someone first.`);
        return;
      }
    } else {
      nextSeats = [...nextSeats, memberId];
    }

    // Remove this crew/animal from any other capsule so nobody is duplicated
    onChangeBlueprint({
      ...blueprint,
      stack: blueprint.stack.map((s) => {
        if (s.uid === hostUid) return { ...s, assignedCrewIds: nextSeats };
        if (s.assignedCrewIds?.includes(memberId)) {
          return { ...s, assignedCrewIds: s.assignedCrewIds.filter((id) => id !== memberId) };
        }
        return s;
      }),
    });
  };

  // Start dragging a new part from the catalog (Pointer Events for instant KSP feel)
  const handleCatalogPointerDown = (e: React.PointerEvent, partId: string) => {
    if (e.button !== 0) return;
    const def = PART_MAP[partId];
    if (!def) return;
    const chosenVar: PartVariant =
      campaign.doctrine === 'precision' && (def.crewCapacity ?? 0) > 0
        ? 'premium'
        : selectedVariant;
    pendingDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      source: { kind: 'catalog', partId, variant: chosenVar },
      partId,
      variant: chosenVar,
    };
  };

  // Hover detection on VAB canvas (shows part outline and grab cursor)
  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activeDragRef.current || pendingDragRef.current) return;
    const layout = lastLayoutRef.current;
    if (!layout) return;
    const { cx, cy } = clientToCanvas(e.clientX, e.clientY);
    const hit = hitTestHangar(layout, cx, cy);
    const prev = hoveredHitRef.current;
    if (hit?.uid !== prev?.uid || hit?.kind !== prev?.kind) {
      hoveredHitRef.current = hit;
      setHoveredHit(hit);
    }
  };

  const handleCanvasPointerLeave = () => {
    if (hoveredHitRef.current) {
      hoveredHitRef.current = null;
      setHoveredHit(null);
    }
  };

  // Pick up an existing stack or radial part directly off the rocket on the VAB canvas
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const layout = lastLayoutRef.current;
    if (!layout) return;
    const { cx, cy } = clientToCanvas(e.clientX, e.clientY);
    const hit = hitTestHangar(layout, cx, cy);
    if (!hit) return;

    e.preventDefault();
    if (hit.kind === 'stack') {
      const pickedItem = blueprint.stack[hit.index];
      if (!pickedItem) return;
      const baseStack = blueprint.stack.filter((s) => s.uid !== pickedItem.uid);
      pendingDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        source: {
          kind: 'stack',
          item: pickedItem,
          originIndex: hit.index,
          baseStack,
        },
        partId: pickedItem.partId,
        variant: pickedItem.variant,
        clickHit: hit,
      };
    } else {
      const host = blueprint.stack[hit.hostIndex];
      const pickedRad = host?.radials.find((r) => r.uid === hit.uid);
      if (!host || !pickedRad) return;
      // When 2x Symmetry is active, lift its mirror partner together just like KSP!
      const partner =
        symmetry === 2
          ? host.radials.find(
              (r) =>
                r.uid !== pickedRad.uid &&
                r.partId === pickedRad.partId &&
                r.side !== pickedRad.side &&
                Math.abs(r.offsetY - pickedRad.offsetY) < 0.08
            )
          : undefined;
      const removeUids = new Set([pickedRad.uid, ...(partner ? [partner.uid] : [])]);
      const baseStack = blueprint.stack.map((s) =>
        s.uid === host.uid
          ? { ...s, radials: s.radials.filter((r) => !removeUids.has(r.uid)) }
          : s
      );
      pendingDragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        source: {
          kind: 'radial',
          partId: pickedRad.partId,
          variant: pickedRad.variant,
          originHostUid: host.uid,
          baseStack,
        },
        partId: pickedRad.partId,
        variant: pickedRad.variant,
        clickHit: hit,
      };
    }
  };

  // Right-click any part directly on the VAB canvas to remove it quickly
  const handleCanvasContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const layout = lastLayoutRef.current;
    if (!layout) return;
    const { cx, cy } = clientToCanvas(e.clientX, e.clientY);
    const hit = hitTestHangar(layout, cx, cy);
    if (!hit) return;

    if (hit.kind === 'stack') {
      removeStackPart(hit.uid);
      return;
    }

    const host = blueprint.stack[hit.hostIndex];
    const pickedRad = host?.radials.find((r) => r.uid === hit.uid);
    if (!host || !pickedRad) return;
    const partner =
      symmetry === 2
        ? host.radials.find(
            (r) =>
              r.uid !== pickedRad.uid &&
              r.partId === pickedRad.partId &&
              r.side !== pickedRad.side &&
              Math.abs(r.offsetY - pickedRad.offsetY) < 0.08
          )
        : undefined;
    const removeUids = new Set([pickedRad.uid, ...(partner ? [partner.uid] : [])]);
    soundEngine.playClick(320);
    onChangeBlueprint({
      ...blueprint,
      heritageId: undefined,
      stack: blueprint.stack.map((s) =>
        s.uid === host.uid
          ? { ...s, radials: s.radials.filter((r) => !removeUids.has(r.uid)) }
          : s
      ),
    });
  };

  const inspectDef = PART_MAP[inspectPartId] ?? PART_CATALOG[0];
  const inspectProg = campaign.partProgress[inspectDef.id];
  const curLv = (inspectProg?.upgradeLevel ?? 0) as UpgradeLevel;
  const infraDiscount = (campaign.infrastructure.tooling ?? 0) * 0.08;
  const curStats = getEffectivePartStats(
    inspectDef.id,
    selectedVariant,
    inspectProg,
    campaign.doctrine,
    infraDiscount,
    campaign.hiveCoresBuilt
  );
  const nextLv = Math.min(3, curLv + 1) as UpgradeLevel;
  const nextStats =
    curLv < 3
      ? getEffectivePartStats(
          inspectDef.id,
          selectedVariant,
          {
            ...(inspectProg ?? {
              upgradeLevel: 0,
              flights: 0,
              successes: 0,
              failures: 0,
              failurePenalty: 0,
              investigationPending: false,
            }),
            upgradeLevel: nextLv,
          },
          campaign.doctrine,
          infraDiscount,
          campaign.hiveCoresBuilt
        )
      : null;
  const upCost = curLv < 3 ? getUpgradeCost(inspectDef, nextLv) : null;
  const canAffordUpgrade =
    upCost !== null &&
    campaign.science >= upCost.science &&
    campaign.moneyK >= upCost.moneyK;

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0 mac-desktop text-[#1a1713] p-2.5 gap-2.5 overflow-hidden">
      {/* LEFT COLUMN: Illustrated Experimental Hardware Catalog (No Presets — Design From Scratch!) */}
      <div className="w-full lg:w-82 snes-panel flex flex-col min-h-0 shrink-0 overflow-hidden">
        <div className="px-2.5 py-2 bg-[#c3b9a4] border-b-2 border-[#1f1c17] flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#1a1713]">
            <PixelSprite id="icon_wrench" size={14} />
            PARTS CATALOG
          </div>
          <span className="font-mono text-[8px] text-[#383229] font-bold tracking-wide">
            BUILD FROM SCRATCH
          </span>
        </div>

        {/* Category Tabs */}
        <div className="grid grid-cols-5 gap-1 p-1.5 bg-[#c3b9a4] border-b border-[#1f1c17]">
          {CATEGORIES.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                soundEngine.playClick();
                setCat(c.id);
              }}
              className={`snes-btn py-1 font-mono text-[8px] font-bold cursor-pointer ${
                cat === c.id ? 'snes-btn-active' : ''
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {/* Quality Variant Selector */}
        <div className="px-2 py-1.5 bg-[#c3b9a4] border-b border-[#1f1c17] flex items-center justify-between gap-1">
          <span className="font-mono text-[9px] text-[#1a1713] font-bold">LIVERY:</span>
          <div className="flex gap-1">
            {(['budget', 'standard', 'premium'] as PartVariant[]).map((v) => (
              <button
                key={v}
                onClick={() => {
                  soundEngine.playClick();
                  setSelectedVariant(v);
                }}
                className={`snes-btn px-2 py-0.5 font-mono text-[9px] font-bold cursor-pointer ${
                  selectedVariant === v ? 'snes-btn-active' : ''
                }`}
              >
                {VARIANT_MODS[v].label.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {cat === 'support' && (
          <div className="px-2 py-1 bg-[#d8d0be] border-b border-[#1f1c17] font-mono text-[8px] text-[#1a1713]">
            TIP: Drag <b className="text-[#1a1713] underline">INT BAY</b> batteries, computers &amp; radios directly into your Nosecone or Capsule!
          </div>
        )}

        {/* Illustrated Part Cards with Stat Bars */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5 bg-[#cfc6b2]">
          {unlockedPartsInCat.map((p) => {
            const prog = campaign.partProgress[p.id];
            const st = getEffectivePartStats(
              p.id,
              selectedVariant,
              prog,
              campaign.doctrine,
              infraDiscount,
              campaign.hiveCoresBuilt
            );
            const relPct = Math.max(0, Math.min(100, st.reliability));
            const pwrPct =
              st.thrustVacKn > 0
                ? Math.min(100, Math.round(Math.log10(st.thrustVacKn + 1) * 28))
                : Math.min(100, Math.round(Math.log10(st.wetMassKg + 10) * 20));
            const isInternalPart = canInstallInCapsule(p.id);
            const baySlots = getInternalBaySlots(p.id);
            const isExternalRadial = !isInternalPart && (p.radialOnly || (!p.canStack && p.canRadial));
            return (
              <div
                key={p.id}
                onPointerDown={(e) => handleCatalogPointerDown(e, p.id)}
                className={`p-1.5 border-2 flex items-center gap-2 cursor-grab active:cursor-grabbing select-none transition-colors ${
                  inspectPartId === p.id
                    ? 'bg-[#dcd4c2] border-[#1f1c17] shadow-[2px_2px_0_0_#000]'
                    : 'bg-[#d6cebc] border-[#666666] hover:border-[#1f1c17] hover:bg-[#dcd4c2]'
                }`}
              >
                <div className="shrink-0 bg-[#1c1c1c] border-2 border-[#1f1c17] p-0.5 relative">
                  <PartThumbnail
                    partId={p.id}
                    variant={selectedVariant}
                    upgradeLv={prog?.upgradeLevel ?? 0}
                    size={40}
                  />
                  {(prog?.upgradeLevel ?? 0) > 0 && (
                    <span className="absolute -top-1 -right-1 px-1 bg-[#dcd4c2] border border-[#1f1c17] text-[7px] font-bold text-[#1a1713]">
                      L{prog?.upgradeLevel}
                    </span>
                  )}
                </div>
                <div className="flex-1 min-w-0 font-mono">
                  <div className="flex items-center justify-between text-[10px] font-bold gap-1">
                    <span className="text-[#1a1713] truncate">
                      {p.name}
                    </span>
                    <span className="text-[#1b5628] shrink-0">₭{st.costK}K</span>
                  </div>
                  <div className="text-[9px] text-[#383229] flex flex-wrap items-center gap-x-1.5">
                    <span>{st.wetMassKg < 1000 ? `${st.wetMassKg}kg` : `${(st.wetMassKg / 1000).toFixed(1)}t`}</span>
                    {st.thrustVacKn > 0 && <span>{Math.round(st.thrustSlKn || st.thrustVacKn)}kN</span>}
                    {st.ispVac > 0 && <span>{st.ispVac}s</span>}
                    <span className={st.reliability >= 85 ? 'text-[#1b5628] font-bold' : st.reliability < 72 ? 'text-[#8c1e1a] font-bold' : 'text-[#6e4400] font-bold'}>
                      {st.reliability}%Rel
                    </span>
                    {isInternalPart && (
                      <span className="px-1 bg-[#cbd5c2] border border-[#1f1c17] text-[#1b5628] text-[7px] font-bold">
                        INT BAY
                      </span>
                    )}
                    {baySlots > 0 && (
                      <span className="px-1 bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] text-[7px] font-bold">
                        {baySlots} SLOTS
                      </span>
                    )}
                    {isEngineShroudPart(p.id) && (
                      <span className="px-1 bg-[#cbd5c2] border border-[#1f1c17] text-[#1b5628] text-[7px] font-bold">
                        ENGINE WRAP
                      </span>
                    )}
                    {isExternalRadial && (
                      <span className="px-1 bg-[#d6cebc] border border-[#1f1c17] text-[#1a1713] text-[7px] font-bold">
                        RADIAL
                      </span>
                    )}
                  </div>
                  {/* Crisp Dual Mini Stat Bars */}
                  <div className="grid grid-cols-2 gap-1.5 mt-1">
                    <div className="h-1.5 bg-[#dcd4c2] border border-[#1f1c17]" title="Performance / Capacity">
                      <div className="h-full bg-[#333333]" style={{ width: `${pwrPct}%` }} />
                    </div>
                    <div className="h-1.5 bg-[#dcd4c2] border border-[#1f1c17]" title="Reliability">
                      <div
                        className="h-full"
                        style={{
                          width: `${relPct}%`,
                          backgroundColor: relPct >= 85 ? '#145c28' : relPct < 72 ? '#8c1414' : '#6e4400',
                        }}
                      />
                    </div>
                  </div>
                </div>
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspectPartId(p.id);
                    addPartToRocket(p.id);
                  }}
                  className="snes-btn snes-btn-gold px-2 py-1 font-mono text-[9px] font-bold cursor-pointer shrink-0"
                >
                  {isInternalPart ? '+BAY' : isEngineShroudPart(p.id) ? '+WRAP' : '+ADD'}
                </button>
              </div>
            );
          })}
          {lockedPartsCount > 0 && (
            <div className="p-2 text-center font-mono text-[9px] text-[#4a4338] border border-dashed border-[#1f1c17] bg-[#c3b9a4] flex items-center justify-center gap-1.5">
              <PixelSprite id="icon_lock" size={12} />
              +{lockedPartsCount} more {cat} parts unlock via Tech Tree
            </div>
          )}
        </div>
      </div>

      {/* CENTER COLUMN: Full-Bleed 16-Bit VAB Hangar Interior + Visual Stack Order */}
      <div className="flex-1 flex flex-col min-h-0 gap-2 overflow-hidden">
        <div className="snes-panel px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <PixelSprite id="nav_hangar" size={16} />
            <span className="font-mono text-[9px] text-[#1a1713] font-bold">VEHICLE:</span>
            <input
              value={blueprint.name}
              onChange={(e) => onChangeBlueprint({ ...blueprint, name: e.target.value })}
              className="bg-[#dcd4c2] border-2 border-[#1f1c17] px-2 py-0.5 font-mono text-xs text-[#1a1713] font-bold w-48"
            />
          </div>
          <div className="flex items-center gap-1.5">
            {campaign.isSandbox && (
              <button
                type="button"
                onClick={() => {
                  soundEngine.playClick(720);
                  setShowSandboxPresets((v) => !v);
                }}
                className={`snes-btn px-2 py-1 font-mono text-[9px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  showSandboxPresets ? 'snes-btn-active' : 'snes-btn-gold'
                }`}
              >
                {showSandboxPresets ? 'HIDE PRESETS ▲' : 'SANDBOX PRESETS ▼'}
              </button>
            )}
            <button
              onClick={() => {
                soundEngine.playClick(680);
                setSymmetry((s) => (s === 2 ? 1 : 2));
              }}
              title="Toggle Radial Mirror Symmetry (Shortcut: X)"
              className={`snes-btn px-2 py-1 font-mono text-[9px] font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                symmetry === 2 ? 'snes-btn-active' : ''
              }`}
            >
              SYMMETRY: {symmetry}× (X)
            </button>
            <button
              onClick={() => setShowMarkers((m) => !m)}
              className={`snes-btn px-2 py-1 font-mono text-[9px] cursor-pointer whitespace-nowrap shrink-0 ${
                showMarkers ? 'snes-btn-active' : ''
              }`}
            >
              CoM / CoL
            </button>
            <button
              onClick={() => {
                soundEngine.playClick();
                onChangeBlueprint({ name: 'Custom Vehicle', stack: [] });
              }}
              className="snes-btn snes-btn-danger px-2 py-1 font-mono text-[9px] cursor-pointer whitespace-nowrap shrink-0"
            >
              CLEAR PAD
            </button>
          </div>
        </div>

        {/* SANDBOX-ONLY PRESET MISSION ROCKETS DRAWER */}
        {campaign.isSandbox && showSandboxPresets && (
          <div className="snes-panel p-2 shrink-0 max-h-[210px] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#1f1c17]/30 pb-1 mb-1.5">
              <span className="font-mono text-[9px] font-bold text-[#1a1713] uppercase">
                SANDBOX MISSION PRESET ROCKETS — CLICK TO LOAD ON PAD
              </span>
              <button
                type="button"
                onClick={() => setShowSandboxPresets(false)}
                className="font-mono text-[9px] font-bold text-[#4a4338] hover:text-[#1a1713] cursor-pointer px-1"
              >
                [CLOSE]
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-1.5">
              {SANDBOX_PRESETS.map((preset) => {
                const previewBp = buildSandboxPresetBlueprint(preset, crewRoster);
                const stats = analyzeVehicle(previewBp.stack, campaign);
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      soundEngine.playOrbitFanfare();
                      const freshBp = buildSandboxPresetBlueprint(preset, crewRoster);
                      onChangeBlueprint(freshBp);
                      setSelectedStackUid(freshBp.stack[0]?.uid ?? null);
                      if (freshBp.stack[0]) setInspectPartId(freshBp.stack[0].partId);
                      setShowSandboxPresets(false);
                      setBayNotice(`LOADED PRESET: ${preset.name.toUpperCase()} (${preset.missionTag})`);
                    }}
                    className="text-left p-2 bg-[#dcd4c2] hover:bg-[#e5decb] border-2 border-[#1f1c17] cursor-pointer flex flex-col gap-1 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-mono text-[9px] font-bold text-[#1a1713] truncate">
                        {preset.name}
                      </span>
                      <span className="font-mono text-[7px] font-bold px-1 py-0.5 bg-[#1a1713] text-[#dcd4c2] shrink-0">
                        {preset.missionTag}
                      </span>
                    </div>
                    <p className="font-mono text-[8px] text-[#383229] leading-snug line-clamp-2">
                      {preset.description}
                    </p>
                    <div className="mt-auto pt-1 border-t border-[#1f1c17]/25 flex items-center justify-between font-mono text-[8px] font-bold">
                      <span className="text-[#1b5628]">
                        ΔV {stats.totalDeltaV.toLocaleString()} m/s
                      </span>
                      <span className="text-[#1a1713]">
                        TWR {stats.liftoffTwr.toFixed(2)}
                      </span>
                      <span className="text-[#4a4338]">{preset.category}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex-1 flex flex-col md:flex-row gap-2 min-h-0 overflow-hidden">
          {/* Interactive Full-Bleed KSP-Style VAB Assembly Canvas */}
          <div
            ref={bayRef}
            className="flex-1 snes-panel relative bg-[#0a1022] overflow-hidden min-h-[260px] select-none"
          >
            <canvas
              ref={canvasRef}
              onPointerMove={handleCanvasPointerMove}
              onPointerLeave={handleCanvasPointerLeave}
              onPointerDown={handleCanvasPointerDown}
              onContextMenu={handleCanvasContextMenu}
              className={`pixelated block w-full h-full touch-none ${
                activeDrag
                  ? 'cursor-grabbing'
                  : hoveredHit
                  ? 'cursor-grab'
                  : 'cursor-default'
              }`}
            />
            <div className="absolute bottom-1.5 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
              <div className="font-mono text-[8px] text-[#1a1713] font-bold bg-[#dad2bf]/95 px-2 py-0.5 border-2 border-[#1f1c17] truncate">
                {activeDrag
                  ? activeDrag.snap
                    ? activeDrag.snap.mode === 'shroud'
                      ? 'WRAP CYLINDRICAL AERO SHELL AROUND ENGINE (-10% DRAG) · RELEASE TO ATTACH'
                      : activeDrag.snap.mode === 'internal'
                      ? `STOW INSIDE CAPSULE BAY (${activeDrag.snap.slotsUsed ?? 0}/${activeDrag.snap.slotsMax ?? 0}) · ZERO EXTERNAL BULK · RELEASE TO INSTALL`
                      : activeDrag.snap.mode === 'stack'
                      ? `SNAP TO STACK NODE #${(activeDrag.snap.insertIndex ?? 0) + 1} · RELEASE TO ATTACH · ESC CANCEL`
                      : `SNAP RADIAL (${activeDrag.snap.side?.toUpperCase()} · ${symmetry}× SYM · PRESS X TO TOGGLE) · RELEASE TO ATTACH`
                    : activeDrag.source.kind !== 'catalog'
                    ? 'DRAG BACK ONTO ROCKET TO MOVE · RELEASE HERE TO REMOVE · ESC CANCEL'
                    : isEngineShroudPart(activeDrag.partId)
                    ? 'DROP ONTO ANY INLINE ROCKET ENGINE TO ATTACH CYLINDRICAL AERO SHELL · ESC CANCEL'
                    : canInstallInCapsule(activeDrag.partId)
                    ? 'DROP ONTO ANY NOSECONE / CAPSULE TO STOW INTERNALLY · ESC CANCEL'
                    : 'DRAG ONTO GREEN NODES OR HULL SIDES TO ATTACH · ESC CANCEL'
                  : hoveredHit
                  ? `${PART_MAP[hoveredHit.partId]?.name.toUpperCase() ?? ''} · DRAG TO MOVE · RIGHT-CLICK REMOVE`
                  : `DRAG PARTS ONTO BAY TO EXPERIMENT · STOW BATTERIES & COMPUTERS IN NOSECONE · STACK ${blueprint.stack.length}/${maxStackParts}`}
              </div>
            </div>
            {bayNotice && (
              <div className="absolute top-2 left-2 right-2 bg-[#dfc5be] border-2 border-[#8c1e1a] px-2 py-1 font-mono text-[9px] text-[#8c1e1a] font-bold flex items-center justify-between gap-2">
                <span>{bayNotice}</span>
                <button
                  onClick={() => setBayNotice(null)}
                  className="text-[#8c1e1a] font-bold cursor-pointer px-1"
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          {/* Vertical Stack Assembly Order with Internal Bays & Tank Fuel Fill Sliders */}
          <div className="w-full md:w-64 snes-panel flex flex-col min-h-0 overflow-hidden shrink-0">
            <div className="px-2 py-1.5 bg-[#c3b9a4] border-b-2 border-[#1f1c17] font-mono text-[9px] font-bold text-[#1a1713] flex items-center gap-1.5">
              <PixelSprite id="icon_rocket" size={13} />
              STACK &amp; INTERNAL BAYS
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-1.5 bg-[#cfc6b2]">
              {blueprint.stack.length === 0 ? (
                <div className="text-center font-mono text-[9px] text-[#4a4338] py-8 px-2 leading-relaxed">
                  Empty gantry! Drag a <b className="text-[#1a1713]">Nosecone</b>, <b className="text-[#1a1713]">Tank</b>, <b className="text-[#1a1713]">Engine</b> &amp; <b className="text-[#1a1713]">Fins</b> to test your own rocket designs.
                </div>
              ) : (
                blueprint.stack.map((item, idx) => {
                  const def = PART_MAP[item.partId];
                  if (!def) return null;
                  const isSel = selectedStackUid === item.uid;
                  const bayMax = getInternalBaySlots(item.partId);
                  const internals = item.internals ?? [];
                  const isBayDropHighlight =
                    Boolean(activeDrag && canInstallInCapsule(activeDrag.partId) && bayMax > 0);
                  const fuelPct = Math.round((item.fuelFill ?? 1) * 100);
                  return (
                    <div
                      key={item.uid}
                      data-bay-host-uid={bayMax > 0 ? item.uid : undefined}
                      onClick={() => {
                        setSelectedStackUid(item.uid);
                        setInspectPartId(item.partId);
                      }}
                      className={`p-1.5 border-2 font-mono text-[9px] cursor-pointer space-y-1.5 ${
                        isBayDropHighlight
                          ? 'bg-[#cbd5c2] border-[#1b5628]'
                          : isSel
                          ? 'bg-[#dcd4c2] border-[#1f1c17] shadow-[2px_2px_0_0_#000]'
                          : 'bg-[#d6cebc] border-[#666666]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <div className="w-7 h-7 bg-[#1c1c1c] border border-[#1f1c17] flex items-center justify-center shrink-0">
                          <PartThumbnail
                            partId={item.partId}
                            variant={item.variant}
                            upgradeLv={partUpgrades[item.partId] ?? 0}
                            size={24}
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-bold text-[#1a1713] truncate">
                              {idx + 1}. {def.shortName}
                            </span>
                            <div className="flex gap-0.5 shrink-0">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveStackPart(idx, -1);
                                }}
                                className="px-1 bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] hover:bg-[#c3b9a4] cursor-pointer"
                              >
                                ▲
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveStackPart(idx, 1);
                                }}
                                className="px-1 bg-[#dcd4c2] border border-[#1f1c17] text-[#1a1713] hover:bg-[#c3b9a4] cursor-pointer"
                              >
                                ▼
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  removeStackPart(item.uid);
                                }}
                                className="px-1 bg-[#dfc5be] border border-[#8c1e1a] text-[#8c1e1a] hover:bg-[#8c1e1a] hover:text-white cursor-pointer"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                          <div className="flex items-center justify-between mt-1">
                            <div className="flex gap-0.5">
                              {(['budget', 'standard', 'premium'] as PartVariant[]).map((v) => (
                                <button
                                  key={v}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setStackPartVariant(item.uid, v);
                                  }}
                                  className={`px-1 text-[8px] border border-[#1f1c17] cursor-pointer font-bold ${
                                    item.variant === v
                                      ? 'bg-[#231f1a] text-[#ebe4d3]'
                                      : 'bg-[#dcd4c2] text-[#1a1713] hover:bg-[#c3b9a4]'
                                  }`}
                                >
                                  {v[0].toUpperCase()}
                                </button>
                              ))}
                            </div>
                            {item.radials.length > 0 && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  clearRadials(item.uid);
                                }}
                                className="text-[8px] text-[#8c1e1a] font-bold underline cursor-pointer"
                              >
                                +{item.radials.length} rad
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Cylindrical Aerodynamic Engine Shell Toggle for Inline Engines */}
                      {def.category === 'engine' && !def.radialOnly && (
                        <div
                          data-engine-host-uid={item.uid}
                          onClick={(e) => e.stopPropagation()}
                          className="bg-[#dcd4c2] border border-[#1f1c17] px-1.5 py-1 flex items-center justify-between gap-1"
                        >
                          <span className="text-[8px] font-bold text-[#1a1713]">
                            AERO SHELL:{' '}
                            <b className={item.engineShroud ? 'text-[#1b5628]' : 'text-[#574f42]'}>
                              {item.engineShroud ? 'CYLINDER ON' : 'NONE'}
                            </b>
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleEngineShroud(item.uid)}
                            className={`px-1.5 py-0.5 text-[8px] font-bold border border-[#1f1c17] cursor-pointer ${
                              item.engineShroud
                                ? 'bg-[#dfc5be] text-[#8c1e1a] hover:bg-[#8c1e1a] hover:text-white'
                                : 'bg-[#cbd5c2] text-[#1b5628] hover:bg-[#1b5628] hover:text-white'
                            }`}
                          >
                            {item.engineShroud ? 'REMOVE' : '+ SHELL'}
                          </button>
                        </div>
                      )}

                      {/* Fuel Fill Slider for Tanks (Balance Fuel vs Weight / Liftoff TWR!) */}
                      {def.category === 'tank' && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="bg-[#dcd4c2] border border-[#1f1c17] px-1.5 py-1 space-y-0.5"
                        >
                          <div className="flex items-center justify-between text-[8px]">
                            <span className="text-[#4a4338] font-bold">FUEL LOAD</span>
                            <span className="text-[#1a1713] font-bold">
                              {fuelPct}% ({Math.round(((def.wetMassKg ?? def.dryMassKg) - def.dryMassKg) * (fuelPct / 100))}kg)
                            </span>
                          </div>
                          <input
                            type="range"
                            min={25}
                            max={100}
                            step={5}
                            value={fuelPct}
                            onChange={(e) => setTankFuelFill(item.uid, Number(e.target.value) / 100)}
                            className="w-full h-1.5 accent-black cursor-pointer"
                          />
                        </div>
                      )}

                      {/* Internal Avionics / Support Bay inside Capsules & Probes */}
                      {bayMax > 0 && (
                        <div className="bg-[#dcd4c2] border border-[#1f1c17] p-1 space-y-1">
                          <div className="flex items-center justify-between text-[8px]">
                            <span className="text-[#1a1713] font-bold">
                              INTERNAL BAY ({internals.length}/{bayMax})
                            </span>
                            {isBayDropHighlight && (
                              <span className="text-[#1b5628] font-bold">DROP HERE!</span>
                            )}
                          </div>
                          {internals.length === 0 ? (
                            <div className="text-[8px] text-[#574f42] italic">
                              Drop Battery, Computer or Radio here
                            </div>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {internals.map((ip) => {
                                const iDef = PART_MAP[ip.partId];
                                if (!iDef) return null;
                                return (
                                  <div
                                    key={ip.uid}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setInspectPartId(ip.partId);
                                    }}
                                    className="flex items-center gap-1 bg-[#d6cebc] border border-[#1f1c17] px-1 py-0.5 text-[8px] text-[#1a1713]"
                                  >
                                    <div className="bg-[#1c1c1c] p-0.5">
                                      <PartThumbnail
                                        partId={ip.partId}
                                        variant={ip.variant}
                                        upgradeLv={partUpgrades[ip.partId] ?? 0}
                                        size={14}
                                      />
                                    </div>
                                    <span className="truncate max-w-[74px] font-bold">{iDef.shortName}</span>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        removeInternalPart(item.uid, ip.uid);
                                      }}
                                      className="text-[#8c1e1a] hover:text-[#1a1713] cursor-pointer font-bold"
                                      title="Remove from internal bay"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Capsule Crew (Astronauts) & Bio-Pioneer Animal Assignment */}
                      {((def.crewCapacity ?? 0) > 0 || def.isAnimalPod) && (() => {
                        const isAnimalCap = Boolean(def.isAnimalPod);
                        const maxSeats = isAnimalCap ? 1 : def.crewCapacity ?? 0;
                        const pool = isAnimalCap ? readyAnimals : readyAstronauts;
                        const boardedIds = item.assignedCrewIds ?? [];
                        const boardedMembers = boardedIds
                          .map((cid) => crewById.get(cid))
                          .filter((m): m is NonNullable<typeof m> => Boolean(m && m.status === 'ready'));
                        return (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className={`border border-[#1f1c17] p-1.5 space-y-1.5 ${
                              isAnimalCap
                                ? 'bg-[#cbd5c2]'
                                : 'bg-[#d6cebc]'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[8px]">
                              <span className="font-bold text-[#1a1713]">
                                {isAnimalCap
                                  ? `BIO-PIONEER ANIMAL (${boardedMembers.length}/1)`
                                  : `ASTRONAUT CREW (${boardedMembers.length}/${maxSeats})`}
                              </span>
                              <span className="text-[#4a4338] font-bold">CLICK TO BOARD</span>
                            </div>

                            {boardedMembers.length > 0 ? (
                              <div className="space-y-1">
                                {boardedMembers.map((bm) => (
                                  <div
                                    key={bm.id}
                                    className="flex items-center justify-between gap-1.5 bg-[#dcd4c2] border border-[#1f1c17] px-1.5 py-0.5 text-[8px]"
                                  >
                                    <div className="flex items-center gap-1.5 min-w-0">
                                      <CrewPortraitCanvas member={bm} size={20} animate={false} />
                                      <div className="min-w-0">
                                        <div className="font-bold text-[#1a1713] truncate">{bm.name}</div>
                                        <div className="text-[7px] text-[#1b5628] font-bold truncate">
                                          {bm.kind === 'animal' ? getSpeciesLabel(bm.species) : bm.callsign} · {bm.bonusLabel}
                                        </div>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => toggleCrewInCapsule(item.uid, bm.id)}
                                      className="text-[#8c1e1a] hover:text-[#1a1713] font-bold px-1 cursor-pointer"
                                      title="Unboard from capsule"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="text-[8px] text-[#6e4400] font-bold italic">
                                {isAnimalCap
                                  ? 'Pod empty — pick an animal below to fly!'
                                  : 'Cabin empty — pick astronaut(s) below (or fly unmanned test)'}
                              </div>
                            )}

                            {/* Quick-Add Candidate Chips */}
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {pool.length === 0 ? (
                                <span className="text-[8px] text-[#8c1e1a] font-bold">
                                  No active {isAnimalCap ? 'animals' : 'astronauts'} ready — recruit in CREW &amp; BIO tab!
                                </span>
                              ) : (
                                pool.map((cand) => {
                                  const inHere = boardedIds.includes(cand.id);
                                  const inOther = !inHere && assignedCrewSet.has(cand.id);
                                  return (
                                    <button
                                      key={cand.id}
                                      type="button"
                                      onClick={() => toggleCrewInCapsule(item.uid, cand.id)}
                                      title={`${cand.name} (${cand.role}) · ${cand.bonusLabel}`}
                                      className={`px-1.5 py-0.5 border border-[#1f1c17] text-[8px] font-bold cursor-pointer flex items-center gap-1 rounded-[3px] ${
                                        inHere
                                          ? 'bg-[#231f1a] text-[#ebe4d3]'
                                          : inOther
                                          ? 'bg-[#c3b9a4] text-[#574f42]'
                                          : 'bg-[#dcd4c2] text-[#1a1713] hover:bg-[#c3b9a4]'
                                      }`}
                                    >
                                      <span>{inHere ? '✓' : '+'}</span>
                                      <span>
                                        {cand.kind === 'animal'
                                          ? `${cand.name} (${getSpeciesLabel(cand.species).slice(0, 3)})`
                                          : cand.callsign}
                                      </span>
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: Visual Part Upgrade Ladder (BEFORE -> AFTER) + Telemetry & Rollout */}
      <div className="w-full lg:w-82 snes-panel p-2.5 flex flex-col gap-2.5 shrink-0 overflow-y-auto">
        <div className="snes-inset p-2.5">
          <div className="flex items-center justify-between font-mono text-[10px]">
            <span className="font-bold text-[#1a1713] truncate">{inspectDef.name}</span>
            <span className="text-[#1b5628] font-bold shrink-0">LV {curLv}/3</span>
          </div>
          <p className="text-[10px] text-[#383229] mt-1 leading-snug">{inspectDef.lore}</p>
          {inspectDef.category === 'probe' && (
            <div className="mt-1.5 px-1.5 py-1 bg-[#d6cebc] border border-[#1f1c17] font-mono text-[8px] font-bold text-[#1a1713]">
              CYLINDRICAL PROBE SHELL: Launches sealed inside a payload fairing — burst open in space (&gt;100 km) with [F].
            </div>
          )}

          {/* BEFORE -> AFTER Sprite Upgrade Comparison! */}
          <div className="mt-2 bg-[#d8d0be] border border-[#1f1c17] p-2 flex items-center justify-center gap-3">
            <div className="flex flex-col items-center gap-0.5">
              <div className="w-12 h-12 bg-[#1c1c1c] border border-[#1f1c17] flex items-center justify-center">
                <PartThumbnail
                  partId={inspectDef.id}
                  variant={selectedVariant}
                  upgradeLv={curLv}
                  size={42}
                />
              </div>
              <span className="font-mono text-[8px] text-[#4a4338] font-bold">LV {curLv}</span>
            </div>
            {curLv < 3 ? (
              <>
                <span className="font-pixel text-xs text-[#1a1713]">»</span>
                <div className="flex flex-col items-center gap-0.5">
                  <div className="w-12 h-12 bg-[#1c1c1c] border-2 border-[#1f1c17] flex items-center justify-center">
                    <PartThumbnail
                      partId={inspectDef.id}
                      variant={selectedVariant}
                      upgradeLv={nextLv}
                      size={42}
                    />
                  </div>
                  <span className="font-mono text-[8px] text-[#1a1713] font-bold">LV {nextLv}</span>
                </div>
              </>
            ) : (
              <div className="flex items-center gap-1 text-[#1b5628] font-mono text-[9px] font-bold">
                <PixelSprite id="icon_check" size={16} />
                MAXED
              </div>
            )}
          </div>

          <div className="mt-1.5 grid grid-cols-2 gap-1 font-mono text-[9px] bg-[#d6cebc] p-1.5 border border-[#1f1c17] text-[#383229]">
            <div>FLIGHTS: <span className="text-[#1a1713] font-bold">{inspectProg?.flights ?? 0}</span></div>
            <div>
              HERITAGE:{' '}
              <span className="text-[#1b5628] font-bold">
                +{Math.min(8, (inspectProg?.successes ?? 0) * 0.5).toFixed(1)}%
              </span>
            </div>
            <div>DRY MASS: <span className="text-[#1a1713] font-bold">{curStats.dryMassKg} kg</span></div>
            <div>RELIABILITY: <span className="text-[#1a1713] font-bold">{curStats.reliability}%</span></div>
          </div>

          {nextStats && upCost ? (
            <div className="mt-1.5 bg-[#d6cebc] border border-[#1f1c17] p-1.5 font-mono text-[9px] text-[#1a1713]">
              <div className="text-[#1a1713] font-bold mb-1">UPGRADE TO LV {nextLv}:</div>
              <div className="flex justify-between">
                <span>MASS:</span>
                <span>
                  {curStats.dryMassKg}kg → <b className="text-[#1b5628]">{nextStats.dryMassKg}kg</b>
                </span>
              </div>
              {curStats.thrustVacKn > 0 && (
                <div className="flex justify-between">
                  <span>THRUST:</span>
                  <span>
                    {Math.round(curStats.thrustVacKn)}kN →{' '}
                    <b className="text-[#1b5628]">{Math.round(nextStats.thrustVacKn)}kN</b>
                  </span>
                </div>
              )}
              <div className="flex justify-between">
                <span>RELIABILITY:</span>
                <span>
                  {curStats.reliability}% →{' '}
                  <b className="text-[#1b5628]">{nextStats.reliability}%</b>
                </span>
              </div>
              {nextLv === 3 && (
                <div className="text-[#6e4400] font-bold mt-1">LV3 PERK: {inspectDef.lv3Perk}</div>
              )}
              <button
                disabled={!canAffordUpgrade}
                onClick={() => {
                  soundEngine.playOrbitFanfare();
                  onUpgradePart(inspectDef.id);
                }}
                className={`snes-btn w-full mt-1.5 py-1.5 text-[9px] font-bold cursor-pointer ${
                  canAffordUpgrade ? 'snes-btn-gold' : ''
                }`}
              >
                UPGRADE ({upCost.science} SCI + ₭{upCost.moneyK}K)
              </button>
            </div>
          ) : (
            <div className="mt-1.5 text-center font-mono text-[9px] text-[#1b5628] font-bold bg-[#cbd5c2] border border-[#1f1c17] py-1">
              MAX LEVEL · PERK: {inspectDef.lv3Perk}
            </div>
          )}
        </div>

        {/* Vehicle Readout & Per-Stage Delta-V Breakdown */}
        <div className="snes-inset p-2.5 font-mono text-[10px] space-y-1.5">
          <div className="font-bold text-[#1a1713] border-b border-[#1f1c17] pb-1 flex items-center gap-1.5">
            <PixelSprite id="icon_clipboard" size={14} />
            ENGINEER&apos;S FLIGHT READOUT
          </div>
          <div className="grid grid-cols-2 gap-1 text-[10px] text-[#383229]">
            <div>TOTAL ΔV: <b className="text-[#1b5628]">{analysis.totalDeltaV.toLocaleString()} m/s</b></div>
            <div>LIFTOFF TWR: <b className={analysis.liftoffTwr >= 1.1 ? 'text-[#1b5628]' : 'text-[#8c1e1a]'}>{analysis.liftoffTwr.toFixed(2)}</b></div>
            <div>WET MASS: <b className={underPadLimit ? 'text-[#1a1713]' : 'text-[#8c1e1a]'}>{(analysis.totalMassKg / 1000).toFixed(1)}t</b></div>
            <div>PAD CAP: <b className="text-[#1a1713]">{Math.round(padMaxKg / 1000)}t</b></div>
            <div>RELIABILITY: <b className="text-[#1a1713]">{analysis.overallReliability}%</b></div>
            <div>COST: <b className={canAffordLaunch ? 'text-[#1b5628]' : 'text-[#8c1e1a]'}>{campaign.isSandbox ? 'FREE (SANDBOX)' : `₭${analysis.totalCostK}K`}</b></div>
            <div>
              ABOARD:{' '}
              <b className="text-[#1a1713]">
                {(() => {
                  const boarded = blueprint.stack.flatMap((s) => s.assignedCrewIds ?? []);
                  if (boarded.length > 0) {
                    const names = boarded
                      .map((id) => crewById.get(id))
                      .filter((m): m is NonNullable<typeof m> => Boolean(m))
                      .map((m) => (m.kind === 'animal' ? m.name : m.callsign));
                    return names.join(', ');
                  }
                  return analysis.isCrewed
                    ? `0/${analysis.crewCapacity} Crew`
                    : analysis.hasAnimal
                    ? 'Empty Animal Pod'
                    : 'Unmanned';
                })()}
              </b>
            </div>
            <div>GUIDANCE: <b className="text-[#1a1713]">Tier {analysis.guidanceTier}</b></div>
          </div>

          {analysis.stages.length > 0 && (
            <div className="pt-1 border-t border-[#1f1c17]/30 space-y-1">
              <div className="text-[9px] text-[#4a4338] font-bold">STAGE BREAKDOWN:</div>
              {analysis.stages.map((st) => (
                <div
                  key={st.stageIndex}
                  className="flex justify-between text-[9px] bg-[#d6cebc] px-1.5 py-0.5 border border-[#1f1c17]"
                >
                  <span className="text-[#1a1713] font-bold">STG {st.stageIndex}</span>
                  <span className="text-[#1b5628] font-bold">{st.deltaV} m/s</span>
                  <span className="text-[#383229]">TWR {st.twr.toFixed(2)}</span>
                  <span className="text-[#1a1713]">{Math.round(st.burnTime)}s</span>
                </div>
              ))}
            </div>
          )}

          {analysis.warnings.length > 0 && (
            <div className="bg-[#dfc5be] border border-[#8c1e1a] p-1.5 space-y-1 text-[9px] text-[#8c1e1a] font-bold">
              {analysis.warnings.map((w, i) => (
                <div key={i} className="flex items-start gap-1.5">
                  <PixelSprite id="icon_warn" size={12} className="mt-0.5" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Rollout & Launch Button */}
        <button
          disabled={!canLaunch}
          onClick={() => {
            soundEngine.playOrbitFanfare();
            onLaunch(blueprint, analysis.totalCostK);
          }}
          className={`snes-btn mt-auto py-3 font-pixel text-[10px] tracking-wider cursor-pointer flex items-center justify-center gap-2 ${
            canLaunch ? 'snes-btn-green' : ''
          }`}
        >
          <PixelSprite id="icon_rocket" size={16} />
          {!canAffordLaunch
            ? `NEED ₭${analysis.totalCostK}K`
            : !underPadLimit
            ? 'OVER PAD LIMIT'
            : campaign.isSandbox
            ? 'ROLL OUT (FREE SANDBOX)'
            : `ROLL OUT (₭${analysis.totalCostK}K)`}
        </button>
      </div>

      {/* Floating Cursor Ghost while dragging between Catalog and VAB Bay */}
      {activeDrag && !activeDrag.isInsideBay && (
        <div
          className="fixed pointer-events-none z-50 flex items-center gap-2 px-2 py-1.5 border-2 bg-[#dad2bf]/95 shadow-[3px_3px_0_0_#000000]"
          style={{
            left: activeDrag.clientX + 14,
            top: activeDrag.clientY - 22,
            borderColor: activeDrag.source.kind !== 'catalog' ? '#8c1414' : '#000000',
          }}
        >
          <div className="bg-[#1c1c1c] p-0.5 border border-[#1f1c17]">
            <PartThumbnail
              partId={activeDrag.partId}
              variant={activeDrag.variant}
              upgradeLv={partUpgrades[activeDrag.partId] ?? 0}
              size={32}
            />
          </div>
          <div className="font-mono">
            <div className="text-[10px] font-bold text-[#1a1713] leading-tight">
              {PART_MAP[activeDrag.partId]?.shortName}
            </div>
            <div
              className={`text-[8px] font-bold ${
                activeDrag.source.kind !== 'catalog' ? 'text-[#8c1e1a]' : 'text-[#1b5628]'
              }`}
            >
              {activeDrag.source.kind !== 'catalog'
                ? 'RELEASE TO REMOVE'
                : canInstallInCapsule(activeDrag.partId)
                ? 'DROP INTO NOSECONE / CAPSULE BAY'
                : 'DRAG ONTO ROCKET BAY'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
