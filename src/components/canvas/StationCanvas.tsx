import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceAround,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceAround,
  ClipboardCheck,
  Lock,
  RotateCw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  EQUIPMENT_CATALOG,
  isEquipmentReferenceKind,
} from '../../data/equipmentCatalog';
import { isEntityLocked, useStationStore } from '../../store/useStationStore';
import type {
  EntityType,
  HoveredTankTarget,
  Island,
  PaletteDragItem,
  Pump,
  ReferenceElement,
  SelectedEntity,
  Tank,
} from '../../types/station';
import {
  computeRotatedResize,
  computeStationBounds,
  getEntityBounds,
  GRID_SIZE,
  rectsIntersect,
  snapValue,
} from '../../utils/geometry';
import {
  buildFuelMap,
  buildTankMap,
  formatLiters,
  getCompartmentTankLabel,
  resolveNozzleFuel,
} from '../../utils/summary';
import { IslandNode } from './IslandNode';
import { LayerControls } from './LayerControls';
import { PipeConnections } from './PipeConnections';
import { PumpNode } from './PumpNode';
import { ReferenceNode } from './ReferenceNode';
import { TankNode } from './TankNode';

interface StationCanvasProps {
  onOpenShortcuts: () => void;
}

const EMPTY_NOZZLE_SET = new Set<string>();

type DragPreview =
  | {
      mode: 'batch-drag';
      dx: number;
      dy: number;
      items: Array<{ type: EntityType; id: string; origX: number; origY: number }>;
    }
  | {
      mode: 'resize';
      type: 'island' | 'reference';
      id: string;
      x: number;
      y: number;
      width: number;
      height: number;
    };

type MarqueeBox = {
  startX: number;
  startY: number;
  endX: number;
  endY: number;
};

type FieldFocus =
  | { type: 'tank'; tankId: string; compartmentId?: string }
  | { type: 'nozzle'; pumpId: string; nozzleId: string }
  | { type: 'equipment'; referenceId: string }
  | null;

type InteractionState =
  | {
      mode: 'pan';
      startClientX: number;
      startClientY: number;
      startVpX: number;
      startVpY: number;
    }
  | {
      mode: 'marquee';
      startWorldX: number;
      startWorldY: number;
    }
  | {
      mode: 'drag';
      startWorldX: number;
      startWorldY: number;
      items: Array<{ type: EntityType; id: string; origX: number; origY: number }>;
      hasMoved: boolean;
    }
  | {
      mode: 'resize';
      entityType: 'island' | 'reference';
      id: string;
      startWorldX: number;
      startWorldY: number;
      origX: number;
      origY: number;
      origW: number;
      origH: number;
      rotation: number;
      hasMoved: boolean;
    };

export const StationCanvas: React.FC<StationCanvasProps> = ({
  onOpenShortcuts,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const interactionRef = useRef<InteractionState | null>(null);
  const dragPreviewRef = useRef<DragPreview | null>(null);
  const marqueeRef = useRef<MarqueeBox | null>(null);

  // Local transient UI states (never trigger sidebar or inspector re-renders)
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [hoveredTank, setHoveredTank] = useState<HoveredTankTarget | null>(null);
  const [hoveredNozzleId, setHoveredNozzleId] = useState<string | null>(null);
  const [dragPreview, setDragPreview] = useState<DragPreview | null>(null);
  const [marqueeBox, setMarqueeBox] = useState<MarqueeBox | null>(null);
  const [fieldFocus, setFieldFocus] = useState<FieldFocus>(null);

  const station = useStationStore((s) => s.station);
  const tanks = station.tanks;
  const islands = station.islands;
  const pumps = station.pumps;
  const references = station.references;
  const fuels = station.fuels;

  const selected = useStationStore((s) => s.selected);
  const selectedItems = useStationStore((s) => s.selectedItems);
  const canvasTool = useStationStore((s) => s.canvasTool);
  const fieldMode = useStationStore((s) => s.fieldMode);
  const focusTarget = useStationStore((s) => s.focusTarget);
  const layers = useStationStore((s) => s.layers);
  const viewport = useStationStore((s) => s.viewport);
  const darkMode = useStationStore((s) => s.darkMode);
  const fitRequestCounter = useStationStore((s) => s.fitRequestCounter);

  const selectEntity = useStationStore((s) => s.selectEntity);
  const toggleSelectEntity = useStationStore((s) => s.toggleSelectEntity);
  const setSelectedItems = useStationStore((s) => s.setSelectedItems);
  const setViewport = useStationStore((s) => s.setViewport);
  const commitBatchPositions = useStationStore((s) => s.commitBatchPositions);
  const commitElementSize = useStationStore((s) => s.commitElementSize);
  const addTank = useStationStore((s) => s.addTank);
  const addIsland = useStationStore((s) => s.addIsland);
  const addPump = useStationStore((s) => s.addPump);
  const addReference = useStationStore((s) => s.addReference);
  const rotateSelected = useStationStore((s) => s.rotateSelected);
  const alignSelected = useStationStore((s) => s.alignSelected);
  const toggleLockSelected = useStationStore((s) => s.toggleLockSelected);
  const deleteSelected = useStationStore((s) => s.deleteSelected);

  // Refs for stable event listeners
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  const snapRef = useRef(layers.snapToGrid);
  snapRef.current = layers.snapToGrid;
  const spacePressedRef = useRef(spacePressed);
  spacePressedRef.current = spacePressed;
  const fieldModeRef = useRef(fieldMode);
  fieldModeRef.current = fieldMode;
  const canvasToolRef = useRef(canvasTool);
  canvasToolRef.current = canvasTool;
  const selectedItemsRef = useRef(selectedItems);
  selectedItemsRef.current = selectedItems;
  const stationRef = useRef(station);
  stationRef.current = station;

  // Clear fieldFocus when leaving fieldMode
  useEffect(() => {
    if (!fieldMode) setFieldFocus(null);
  }, [fieldMode]);

  const clientToWorld = useCallback((clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const vp = viewportRef.current;
    return {
      x: (clientX - rect.left - vp.x) / vp.zoom,
      y: (clientY - rect.top - vp.y) / vp.zoom,
    };
  }, []);

  // Non-passive wheel zoom
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const factor = e.deltaY < 0 ? 1.1 : 0.9;

      setViewport((prev) => {
        const nextZoom = Math.min(3, Math.max(0.25, prev.zoom * factor));
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        const worldX = (mouseX - prev.x) / prev.zoom;
        const worldY = (mouseY - prev.y) / prev.zoom;
        return {
          zoom: nextZoom,
          x: mouseX - worldX * nextZoom,
          y: mouseY - worldY * nextZoom,
        };
      });
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [setViewport]);

  // Fit diagram to viewport whenever fitRequestCounter increments
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const bounds = computeStationBounds(useStationStore.getState().station, 70);
    const scaleX = rect.width / bounds.width;
    const scaleY = rect.height / bounds.height;
    const nextZoom = Math.min(1.25, Math.max(0.3, Math.min(scaleX, scaleY)));
    const nextX = (rect.width - bounds.width * nextZoom) / 2 - bounds.minX * nextZoom;
    const nextY = (rect.height - bounds.height * nextZoom) / 2 - bounds.minY * nextZoom;

    setViewport({ x: nextX, y: nextY, zoom: nextZoom });
  }, [fitRequestCounter, setViewport]);

  // Focus camera on a specific world point (e.g. from AuditModal)
  useEffect(() => {
    if (!focusTarget) return;
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const targetZoom = focusTarget.zoom ?? Math.max(viewportRef.current.zoom, 1.05);
    setViewport({
      zoom: targetZoom,
      x: rect.width / 2 - focusTarget.x * targetZoom,
      y: rect.height / 2 - focusTarget.y * targetZoom,
    });
  }, [focusTarget, setViewport]);

  // Track Spacebar for panning mode
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.code === 'Space' && !e.repeat) {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  // Build O(1) override lookup for local dragPreview
  const previewOffsets = useMemo(() => {
    if (!dragPreview || dragPreview.mode !== 'batch-drag') return null;
    const map = new Map<string, { x: number; y: number }>();
    for (const item of dragPreview.items) {
      map.set(`${item.type}::${item.id}`, {
        x: item.origX + dragPreview.dx,
        y: item.origY + dragPreview.dy,
      });
    }
    return map;
  }, [dragPreview]);

  const displayTanks = useMemo(() => {
    if (!previewOffsets) return tanks;
    return tanks.map((t) => {
      const pos = previewOffsets.get(`tank::${t.id}`);
      return pos ? { ...t, x: pos.x, y: pos.y } : t;
    });
  }, [tanks, previewOffsets]);

  const displayIslands = useMemo(() => {
    if (!dragPreview) return islands;
    if (dragPreview.mode === 'resize' && dragPreview.type === 'island') {
      return islands.map((isl) =>
        isl.id === dragPreview.id
          ? {
              ...isl,
              x: dragPreview.x,
              y: dragPreview.y,
              width: dragPreview.width,
              height: dragPreview.height,
            }
          : isl
      );
    }
    if (!previewOffsets) return islands;
    return islands.map((isl) => {
      const pos = previewOffsets.get(`island::${isl.id}`);
      return pos ? { ...isl, x: pos.x, y: pos.y } : isl;
    });
  }, [islands, dragPreview, previewOffsets]);

  const displayPumps = useMemo(() => {
    if (!previewOffsets) return pumps;
    return pumps.map((p) => {
      const pos = previewOffsets.get(`pump::${p.id}`);
      return pos ? { ...p, x: pos.x, y: pos.y } : p;
    });
  }, [pumps, previewOffsets]);

  const displayReferences = useMemo(() => {
    if (!dragPreview) return references;
    if (dragPreview.mode === 'resize' && dragPreview.type === 'reference') {
      return references.map((r) =>
        r.id === dragPreview.id
          ? {
              ...r,
              x: dragPreview.x,
              y: dragPreview.y,
              width: dragPreview.width,
              height: dragPreview.height,
            }
          : r
      );
    }
    if (!previewOffsets) return references;
    return references.map((r) => {
      const pos = previewOffsets.get(`reference::${r.id}`);
      return pos ? { ...r, x: pos.x, y: pos.y } : r;
    });
  }, [references, dragPreview, previewOffsets]);

  const fuelMap = useMemo(() => buildFuelMap(fuels), [fuels]);
  const tankMap = useMemo(() => buildTankMap(displayTanks), [displayTanks]);

  const selectedKeySet = useMemo(
    () => new Set(selectedItems.map((item) => `${item.type}::${item.id}`)),
    [selectedItems]
  );

  // Focus Mode highlight state (hover, fieldMode selection, or selected tank)
  const focusState = useMemo(() => {
    if (fieldMode && fieldFocus) {
      if (fieldFocus.type === 'tank') {
        const ids = new Set<string>();
        for (const pump of displayPumps) {
          for (const noz of pump.nozzles) {
            if (noz.tanqueId !== fieldFocus.tankId) continue;
            if (
              !fieldFocus.compartmentId ||
              noz.compartimentoId === fieldFocus.compartmentId ||
              !noz.compartimentoId
            ) {
              ids.add(noz.id);
            }
          }
        }
        return {
          active: true,
          tankId: fieldFocus.tankId,
          compartmentId: fieldFocus.compartmentId ?? null,
          highlightedNozzleIds: ids,
        };
      }
      if (fieldFocus.type === 'equipment') {
        return {
          active: false,
          tankId: null as string | null,
          compartmentId: null as string | null,
          highlightedNozzleIds: EMPTY_NOZZLE_SET,
        };
      }
      const pump = displayPumps.find((p) => p.id === fieldFocus.pumpId);
      const noz = pump?.nozzles.find((n) => n.id === fieldFocus.nozzleId);
      return {
        active: true,
        tankId: noz?.tanqueId ?? null,
        compartmentId: noz?.compartimentoId ?? null,
        highlightedNozzleIds: new Set([fieldFocus.nozzleId]),
      };
    }

    if (!layers.focusModeEnabled) {
      return {
        active: false,
        tankId: null as string | null,
        compartmentId: null as string | null,
        highlightedNozzleIds: EMPTY_NOZZLE_SET,
      };
    }

    if (hoveredTank) {
      const ids = new Set<string>();
      for (const pump of displayPumps) {
        for (const noz of pump.nozzles) {
          if (noz.tanqueId !== hoveredTank.tankId) continue;
          if (
            !hoveredTank.compartmentId ||
            noz.compartimentoId === hoveredTank.compartmentId ||
            !noz.compartimentoId
          ) {
            ids.add(noz.id);
          }
        }
      }
      return {
        active: true,
        tankId: hoveredTank.tankId,
        compartmentId: hoveredTank.compartmentId ?? null,
        highlightedNozzleIds: ids,
      };
    }

    if (hoveredNozzleId) {
      for (const pump of displayPumps) {
        const noz = pump.nozzles.find((n) => n.id === hoveredNozzleId);
        if (noz && noz.tanqueId) {
          return {
            active: true,
            tankId: noz.tanqueId,
            compartmentId: noz.compartimentoId,
            highlightedNozzleIds: new Set([noz.id]),
          };
        }
      }
    }

    if (selected?.type === 'tank' && selectedItems.length === 1) {
      const ids = new Set<string>();
      for (const pump of displayPumps) {
        for (const noz of pump.nozzles) {
          if (noz.tanqueId === selected.id) {
            ids.add(noz.id);
          }
        }
      }
      return {
        active: true,
        tankId: selected.id,
        compartmentId: null,
        highlightedNozzleIds: ids,
      };
    }

    return {
      active: false,
      tankId: null as string | null,
      compartmentId: null as string | null,
      highlightedNozzleIds: EMPTY_NOZZLE_SET,
    };
  }, [
    fieldMode,
    fieldFocus,
    layers.focusModeEnabled,
    hoveredTank,
    hoveredNozzleId,
    selected,
    selectedItems.length,
    displayPumps,
  ]);

  const nozzleCountByTankComp = useMemo(() => {
    const map = new Map<string, number>();
    for (const pump of pumps) {
      for (const noz of pump.nozzles) {
        if (!noz.tanqueId) continue;
        const tank = tankMap.get(noz.tanqueId);
        if (!tank) continue;
        const compId = noz.compartimentoId ?? tank.compartments[0]?.id;
        if (!compId) continue;
        map.set(compId, (map.get(compId) ?? 0) + 1);
      }
    }
    return map;
  }, [pumps, tankMap]);

  const bgReferences = useMemo(
    () =>
      displayReferences.filter(
        (r) => r.kind === 'street' || r.kind === 'store'
      ),
    [displayReferences]
  );
  const fgReferences = useMemo(
    () =>
      displayReferences.filter(
        (r) => r.kind !== 'street' && r.kind !== 'store'
      ),
    [displayReferences]
  );

  // Background pointer down: Pan OR Marquee selection
  const handleBackgroundPointerDown = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (e.button !== 0 && e.button !== 1) return;

      if (fieldModeRef.current) {
        setFieldFocus(null);
        const vp = viewportRef.current;
        interactionRef.current = {
          mode: 'pan',
          startClientX: e.clientX,
          startClientY: e.clientY,
          startVpX: vp.x,
          startVpY: vp.y,
        };
        setIsPanning(true);
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
        return;
      }

      const useMarquee =
        e.button === 0 &&
        !spacePressedRef.current &&
        (canvasToolRef.current === 'select' || e.shiftKey);

      if (useMarquee) {
        const world = clientToWorld(e.clientX, e.clientY);
        interactionRef.current = {
          mode: 'marquee',
          startWorldX: world.x,
          startWorldY: world.y,
        };
        const box = {
          startX: world.x,
          startY: world.y,
          endX: world.x,
          endY: world.y,
        };
        marqueeRef.current = box;
        setMarqueeBox(box);
        (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
        return;
      }

      if (e.button === 0 && !spacePressedRef.current) {
        selectEntity(null);
      }
      const vp = viewportRef.current;
      interactionRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startVpX: vp.x,
        startVpY: vp.y,
      };
      setIsPanning(true);
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    },
    [clientToWorld, selectEntity]
  );

  const getOriginForEntity = (
    st: typeof station,
    item: SelectedEntity
  ): { x: number; y: number } | null => {
    if (item.type === 'tank') {
      const t = st.tanks.find((x) => x.id === item.id);
      return t ? { x: t.x, y: t.y } : null;
    }
    if (item.type === 'island') {
      const i = st.islands.find((x) => x.id === item.id);
      return i ? { x: i.x, y: i.y } : null;
    }
    if (item.type === 'pump') {
      const p = st.pumps.find((x) => x.id === item.id);
      return p ? { x: p.x, y: p.y } : null;
    }
    const r = st.references.find((x) => x.id === item.id);
    return r ? { x: r.x, y: r.y } : null;
  };

  const beginDrag = useCallback(
    (
      e: React.PointerEvent<SVGGElement>,
      entityType: EntityType,
      id: string,
      nozzleId?: string
    ) => {
      if (e.button === 1 || spacePressedRef.current) return;
      e.stopPropagation();

      if (fieldModeRef.current) {
        if (entityType === 'tank') {
          setFieldFocus({ type: 'tank', tankId: id });
        } else if (entityType === 'pump' && nozzleId) {
          setFieldFocus({ type: 'nozzle', pumpId: id, nozzleId });
        } else if (entityType === 'reference') {
          const ref = stationRef.current.references.find((r) => r.id === id);
          if (ref && isEquipmentReferenceKind(ref.kind)) {
            setFieldFocus({ type: 'equipment', referenceId: id });
          }
        }
        return;
      }

      const clicked: SelectedEntity = { type: entityType, id, nozzleId };

      if (e.shiftKey) {
        toggleSelectEntity(clicked);
        return;
      }

      const st = stationRef.current;
      const currentSelected = selectedItemsRef.current;
      const isPartOfMulti =
        currentSelected.length > 1 &&
        currentSelected.some((s) => s.type === entityType && s.id === id);

      if (!isPartOfMulti) {
        selectEntity(clicked);
      }

      // If clicked item itself is locked and not part of unlocked group, don't start drag
      if (!isPartOfMulti && isEntityLocked(st, clicked)) {
        return;
      }

      const itemsToMove = isPartOfMulti ? currentSelected : [clicked];
      const dragItems = itemsToMove
        .filter((item) => !isEntityLocked(st, item))
        .map((item) => {
          const origin = getOriginForEntity(st, item);
          return origin
            ? { type: item.type, id: item.id, origX: origin.x, origY: origin.y }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (dragItems.length === 0) return;

      const world = clientToWorld(e.clientX, e.clientY);
      interactionRef.current = {
        mode: 'drag',
        startWorldX: world.x,
        startWorldY: world.y,
        items: dragItems,
        hasMoved: false,
      };
    },
    [selectEntity, toggleSelectEntity, clientToWorld]
  );

  const handleTankPointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>, tank: Tank) => {
      beginDrag(e, 'tank', tank.id);
    },
    [beginDrag]
  );

  const handleFieldCompartmentSelect = useCallback(
    (tank: Tank, compartmentId: string) => {
      setFieldFocus({ type: 'tank', tankId: tank.id, compartmentId });
    },
    []
  );

  const handleIslandPointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>, island: Island) => {
      beginDrag(e, 'island', island.id);
    },
    [beginDrag]
  );

  const handlePumpPointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>, pump: Pump) => {
      beginDrag(e, 'pump', pump.id);
    },
    [beginDrag]
  );

  const handleSelectNozzle = useCallback(
    (e: React.PointerEvent<SVGGElement>, pump: Pump, nozzleId: string) => {
      beginDrag(e, 'pump', pump.id, nozzleId);
    },
    [beginDrag]
  );

  const handleRefPointerDown = useCallback(
    (e: React.PointerEvent<SVGGElement>, item: ReferenceElement) => {
      beginDrag(e, 'reference', item.id);
    },
    [beginDrag]
  );

  const handleIslandResizeDown = useCallback(
    (e: React.PointerEvent<SVGRectElement>, island: Island) => {
      if (fieldModeRef.current || island.locked) return;
      e.stopPropagation();
      const world = clientToWorld(e.clientX, e.clientY);
      interactionRef.current = {
        mode: 'resize',
        entityType: 'island',
        id: island.id,
        startWorldX: world.x,
        startWorldY: world.y,
        origX: island.x,
        origY: island.y,
        origW: island.width,
        origH: island.height,
        rotation: island.rotation,
        hasMoved: false,
      };
    },
    [clientToWorld]
  );

  const handleRefResizeDown = useCallback(
    (e: React.PointerEvent<SVGRectElement>, item: ReferenceElement) => {
      if (fieldModeRef.current || item.locked) return;
      e.stopPropagation();
      const world = clientToWorld(e.clientX, e.clientY);
      interactionRef.current = {
        mode: 'resize',
        entityType: 'reference',
        id: item.id,
        startWorldX: world.x,
        startWorldY: world.y,
        origX: item.x,
        origY: item.y,
        origW: item.width,
        origH: item.height,
        rotation: item.rotation,
        hasMoved: false,
      };
    },
    [clientToWorld]
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const active = interactionRef.current;
      if (!active) return;

      if (active.mode === 'pan') {
        const dx = e.clientX - active.startClientX;
        const dy = e.clientY - active.startClientY;
        setViewport({
          x: active.startVpX + dx,
          y: active.startVpY + dy,
        });
        return;
      }

      const world = clientToWorld(e.clientX, e.clientY);

      if (active.mode === 'marquee') {
        const box: MarqueeBox = {
          startX: active.startWorldX,
          startY: active.startWorldY,
          endX: world.x,
          endY: world.y,
        };
        marqueeRef.current = box;
        setMarqueeBox(box);
        return;
      }

      const dx = world.x - active.startWorldX;
      const dy = world.y - active.startWorldY;

      if (!active.hasMoved && Math.hypot(dx, dy) < 2) {
        return;
      }
      active.hasMoved = true;

      if (active.mode === 'drag') {
        const anchor = active.items[0];
        const snappedX = snapValue(anchor.origX + dx, snapRef.current);
        const snappedY = snapValue(anchor.origY + dy, snapRef.current);
        const preview: DragPreview = {
          mode: 'batch-drag',
          dx: snappedX - anchor.origX,
          dy: snappedY - anchor.origY,
          items: active.items,
        };
        dragPreviewRef.current = preview;
        setDragPreview(preview);
      } else {
        const minW = active.entityType === 'island' ? 140 : 60;
        const minH = active.entityType === 'island' ? 100 : 32;
        const resized = computeRotatedResize(
          active.origX,
          active.origY,
          active.origW,
          active.origH,
          active.rotation,
          dx,
          dy,
          minW,
          minH,
          snapRef.current
        );
        const preview: DragPreview = {
          mode: 'resize',
          type: active.entityType,
          id: active.id,
          x: resized.x,
          y: resized.y,
          width: resized.width,
          height: resized.height,
        };
        dragPreviewRef.current = preview;
        setDragPreview(preview);
      }
    },
    [clientToWorld, setViewport]
  );

  const handlePointerUp = useCallback(() => {
    const active = interactionRef.current;
    const preview = dragPreviewRef.current;
    const mBox = marqueeRef.current;

    interactionRef.current = null;
    dragPreviewRef.current = null;
    marqueeRef.current = null;
    setIsPanning(false);
    setMarqueeBox(null);

    if (active?.mode === 'marquee' && mBox) {
      const rx = Math.min(mBox.startX, mBox.endX);
      const ry = Math.min(mBox.startY, mBox.endY);
      const rw = Math.abs(mBox.endX - mBox.startX);
      const rh = Math.abs(mBox.endY - mBox.startY);

      if (rw < 4 && rh < 4) {
        selectEntity(null);
        return;
      }

      const st = stationRef.current;
      const selectionRect = { x: rx, y: ry, width: rw, height: rh };
      const hits: SelectedEntity[] = [];

      const candidates: SelectedEntity[] = [
        ...st.tanks.map((t) => ({ type: 'tank' as const, id: t.id })),
        ...st.islands.map((i) => ({ type: 'island' as const, id: i.id })),
        ...st.pumps.map((p) => ({ type: 'pump' as const, id: p.id })),
        ...st.references.map((r) => ({ type: 'reference' as const, id: r.id })),
      ];

      for (const cand of candidates) {
        const b = getEntityBounds(st, cand);
        if (b && rectsIntersect(selectionRect, b)) {
          hits.push(cand);
        }
      }
      setSelectedItems(hits);
      return;
    }

    if (active && (active.mode === 'drag' || active.mode === 'resize') && active.hasMoved && preview) {
      if (preview.mode === 'batch-drag') {
        commitBatchPositions(
          preview.items.map((item) => ({
            type: item.type,
            id: item.id,
            x: item.origX + preview.dx,
            y: item.origY + preview.dy,
          }))
        );
      } else {
        commitElementSize(
          preview.type,
          preview.id,
          preview.x,
          preview.y,
          preview.width,
          preview.height
        );
      }
    }
    setDragPreview(null);
  }, [commitBatchPositions, commitElementSize, selectEntity, setSelectedItems]);

  // Drag & Drop from Block Palette
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (fieldMode) return;
    if (e.dataTransfer.types.includes('application/x-mapapista-block')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    if (fieldMode) return;
    const raw = e.dataTransfer.getData('application/x-mapapista-block');
    if (!raw) return;
    e.preventDefault();
    try {
      const payload = JSON.parse(raw) as PaletteDragItem;
      const world = clientToWorld(e.clientX, e.clientY);
      const pos = {
        x: snapValue(world.x, layers.snapToGrid),
        y: snapValue(world.y, layers.snapToGrid),
      };
      if (payload.kind === 'tank') addTank(payload.compartments, pos);
      else if (payload.kind === 'island') addIsland(pos);
      else if (payload.kind === 'pump') addPump(payload.preset, pos);
      else if (payload.kind === 'reference') addReference(payload.refKind, pos);
    } catch {
      // Ignore invalid payload
    }
  };

  // Field Mode inspection card data
  const fieldCard = useMemo(() => {
    if (!fieldMode || !fieldFocus) return null;
    if (fieldFocus.type === 'tank') {
      const tank = tankMap.get(fieldFocus.tankId);
      if (!tank) return null;
      const comp =
        (fieldFocus.compartmentId
          ? tank.compartments.find((c) => c.id === fieldFocus.compartmentId)
          : undefined) ?? tank.compartments[0];
      const fuel = comp ? fuelMap.get(comp.combustivelId) : undefined;
      const linked: Array<{ pump: string; lado: string; numeroFisico: string; end: string }> = [];
      for (const p of pumps) {
        for (const n of p.nozzles) {
          if (
            n.tanqueId === tank.id &&
            (!fieldFocus.compartmentId ||
              n.compartimentoId === fieldFocus.compartmentId ||
              !n.compartimentoId)
          ) {
            linked.push({
              pump: p.numero,
              lado: n.lado,
              numeroFisico: n.numeroFisico || '--',
              end: n.enderecoLogico.toUpperCase(),
            });
          }
        }
      }
      return {
        kind: 'tank' as const,
        title: getCompartmentTankLabel(tank, comp),
        fuelCode: fuel?.code ?? 'N/D',
        fuelName: fuel?.name ?? 'Não definido',
        fuelColor: fuel?.color ?? '#64748B',
        capacity: comp ? formatLiters(comp.capacidadeLitros) : '',
        linked,
      };
    }

    if (fieldFocus.type === 'equipment') {
      const ref = references.find((r) => r.id === fieldFocus.referenceId);
      if (!ref || !isEquipmentReferenceKind(ref.kind)) return null;
      const spec = EQUIPMENT_CATALOG[ref.kind];
      const rows = spec.fields
        .map((f) => ({
          label: f.label,
          value: (ref.metadata?.[f.key] ?? '').trim(),
          mono: Boolean(f.mono),
        }))
        .filter((r) => r.value.length > 0);
      return {
        kind: 'equipment' as const,
        title: ref.label,
        categoryLabel: spec.categoryLabel,
        fuelCode: spec.shortBadge,
        fuelColor: spec.accentColor,
        rows,
      };
    }

    const pump = pumps.find((p) => p.id === fieldFocus.pumpId);
    const noz = pump?.nozzles.find((n) => n.id === fieldFocus.nozzleId);
    if (!pump || !noz) return null;
    const resolved = resolveNozzleFuel(noz, tankMap, fuelMap);
    return {
      kind: 'nozzle' as const,
      title: `Bico ${noz.numeroFisico || '--'}`,
      pumpLabel: `${pump.numero} • Lado ${noz.lado}`,
      logicalCode: noz.enderecoLogico ? noz.enderecoLogico.toUpperCase() : '—',
      tankLabel: resolved.tankLabel,
      fuelCode: resolved.fuel?.code ?? '—',
      fuelName: resolved.fuel?.name ?? 'Sem vínculo',
      fuelColor: resolved.fuel?.color ?? '#94A3B8',
    };
  }, [fieldMode, fieldFocus, tankMap, fuelMap, pumps, references]);

  const gridDotColor = darkMode ? '#334155' : '#CBD5E1';
  const gridMajorColor = darkMode ? '#1E293B' : '#E2E8F0';
  const minorWorldStep = viewport.zoom >= 1.2 ? GRID_SIZE : GRID_SIZE * 2;
  const gridStep = minorWorldStep * viewport.zoom;
  const majorStep = GRID_SIZE * 10 * viewport.zoom;
  const gridOffsetX = ((viewport.x % gridStep) + gridStep) % gridStep;
  const gridOffsetY = ((viewport.y % gridStep) + gridStep) % gridStep;
  const majorOffsetX = ((viewport.x % majorStep) + majorStep) % majorStep;
  const majorOffsetY = ((viewport.y % majorStep) + majorStep) % majorStep;

  const isEmpty =
    tanks.length === 0 &&
    islands.length === 0 &&
    pumps.length === 0 &&
    references.length === 0;

  const anySelectedLocked = selectedItems.some((item) =>
    isEntityLocked(station, item)
  );

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className={`select-none-canvas relative h-full w-full overflow-hidden bg-slate-50 dark:bg-slate-950 ${
        spacePressed || isPanning
          ? 'cursor-grabbing'
          : !fieldMode && canvasTool === 'select'
            ? 'cursor-crosshair'
            : 'cursor-default'
      }`}
    >
      <svg
        className="h-full w-full touch-none"
        onPointerDown={handleBackgroundPointerDown}
      >
        <defs>
          {layers.showGrid && (
            <>
              <pattern
                id="canvas-dot-grid"
                x={gridOffsetX}
                y={gridOffsetY}
                width={gridStep}
                height={gridStep}
                patternUnits="userSpaceOnUse"
              >
                <circle
                  cx={1}
                  cy={1}
                  r={Math.max(0.85, Math.min(1.4, viewport.zoom))}
                  fill={gridDotColor}
                />
              </pattern>
              <pattern
                id="canvas-major-grid"
                x={majorOffsetX}
                y={majorOffsetY}
                width={majorStep}
                height={majorStep}
                patternUnits="userSpaceOnUse"
              >
                <path
                  d={`M ${majorStep} 0 L 0 0 0 ${majorStep}`}
                  fill="none"
                  stroke={gridMajorColor}
                  strokeWidth={0.8}
                  strokeOpacity={0.55}
                />
              </pattern>
            </>
          )}
        </defs>

        {layers.showGrid && (
          <>
            <rect width="100%" height="100%" fill="url(#canvas-major-grid)" />
            <rect width="100%" height="100%" fill="url(#canvas-dot-grid)" />
          </>
        )}

        <g transform={`translate(${viewport.x}, ${viewport.y}) scale(${viewport.zoom})`}>
          {bgReferences.map((ref) => (
            <ReferenceNode
              key={ref.id}
              item={ref}
              selected={selectedKeySet.has(`reference::${ref.id}`)}
              darkMode={darkMode}
              fieldMode={fieldMode}
              dimmed={focusState.active}
              onPointerDown={handleRefPointerDown}
              onResizePointerDown={handleRefResizeDown}
            />
          ))}

          {displayIslands.map((island) => (
            <IslandNode
              key={island.id}
              island={island}
              selected={selectedKeySet.has(`island::${island.id}`)}
              darkMode={darkMode}
              fieldMode={fieldMode}
              dimmed={focusState.active}
              onPointerDown={handleIslandPointerDown}
              onResizePointerDown={handleIslandResizeDown}
            />
          ))}

          <PipeConnections
            tankMap={tankMap}
            pumps={displayPumps}
            fuelMap={fuelMap}
            pipeStyle={layers.pipeStyle}
            showAllConnections={layers.showConnections}
            focusActive={focusState.active}
            highlightedNozzleIds={focusState.highlightedNozzleIds}
            darkMode={darkMode}
          />

          {displayTanks.map((tank) => {
            const isTankFocused = focusState.tankId === tank.id;
            return (
              <TankNode
                key={tank.id}
                tank={tank}
                fuelMap={fuelMap}
                selected={selectedKeySet.has(`tank::${tank.id}`)}
                darkMode={darkMode}
                fieldMode={fieldMode}
                dimmed={focusState.active && !isTankFocused}
                focusedCompartmentId={
                  isTankFocused ? focusState.compartmentId : null
                }
                nozzleCountByComp={nozzleCountByTankComp}
                onPointerDown={handleTankPointerDown}
                onSelectCompartment={handleFieldCompartmentSelect}
                onHoverTank={setHoveredTank}
              />
            );
          })}

          {displayPumps.map((pump) => (
            <PumpNode
              key={pump.id}
              pump={pump}
              tankMap={tankMap}
              fuelMap={fuelMap}
              selected={selectedKeySet.has(`pump::${pump.id}`)}
              selectedNozzleId={
                fieldMode && fieldFocus?.type === 'nozzle' && fieldFocus.pumpId === pump.id
                  ? fieldFocus.nozzleId
                  : selected?.type === 'pump' && selected.id === pump.id
                    ? selected.nozzleId
                    : undefined
              }
              darkMode={darkMode}
              fieldMode={fieldMode}
              showLogicalAddresses={layers.showLogicalAddresses}
              focusActive={focusState.active}
              highlightedNozzleIds={focusState.highlightedNozzleIds}
              onPointerDown={handlePumpPointerDown}
              onSelectNozzle={handleSelectNozzle}
              onHoverNozzle={setHoveredNozzleId}
            />
          ))}

          {fgReferences.map((ref) => (
            <ReferenceNode
              key={ref.id}
              item={ref}
              selected={selectedKeySet.has(`reference::${ref.id}`)}
              darkMode={darkMode}
              fieldMode={fieldMode}
              dimmed={focusState.active}
              onPointerDown={handleRefPointerDown}
              onResizePointerDown={handleRefResizeDown}
            />
          ))}

          {/* Marquee selection rectangle */}
          {marqueeBox && (
            <rect
              x={Math.min(marqueeBox.startX, marqueeBox.endX)}
              y={Math.min(marqueeBox.startY, marqueeBox.endY)}
              width={Math.abs(marqueeBox.endX - marqueeBox.startX)}
              height={Math.abs(marqueeBox.endY - marqueeBox.startY)}
              fill="rgba(59, 130, 246, 0.12)"
              stroke="#3B82F6"
              strokeWidth={1.5 / viewport.zoom}
              strokeDasharray={`${5 / viewport.zoom} ${3 / viewport.zoom}`}
            />
          )}
        </g>
      </svg>

      {isEmpty && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="max-w-sm rounded-2xl border border-dashed border-slate-300 bg-white/90 p-6 text-center shadow-sm backdrop-blur-sm dark:border-slate-700 dark:bg-slate-900/90">
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
              Pista em branco
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Clique ou arraste Tanques, Ilhas, Bombas e Referências da barra
              lateral esquerda para montar o mapa do posto.
            </p>
          </div>
        </div>
      )}

      {/* Field Mode banner */}
      {fieldMode && (
        <div className="pointer-events-none absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50/95 px-3.5 py-1 text-xs font-semibold text-emerald-800 shadow-md backdrop-blur-md dark:border-emerald-800 dark:bg-emerald-950/90 dark:text-emerald-200">
          <ClipboardCheck className="h-3.5 w-3.5" />
          <span>Modo Campo (Somente Leitura) — Toque em tanques, bicos ou equipamentos para conferir</span>
        </div>
      )}

      {/* Field Mode detail card */}
      {fieldCard && (
        <div className="pointer-events-auto absolute bottom-16 left-4 z-30 w-72 rounded-2xl border border-slate-200 bg-white/95 p-3.5 shadow-xl backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className="h-3 w-3 rounded-full"
                style={{ backgroundColor: fieldCard.fuelColor }}
              />
              <span className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                {fieldCard.title}
              </span>
              <span
                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-bold text-white"
                style={{ backgroundColor: fieldCard.fuelColor }}
              >
                {fieldCard.fuelCode}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setFieldFocus(null)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {fieldCard.kind === 'tank' ? (
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-300">
                <span>{fieldCard.fuelName}</span>
                <span className="font-mono font-semibold">{fieldCard.capacity}</span>
              </div>
              <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
                <div className="mb-1 text-[11px] font-semibold text-slate-500">
                  Bicos ligados ({fieldCard.linked.length})
                </div>
                {fieldCard.linked.length === 0 ? (
                  <p className="text-[11px] text-slate-400">Nenhum bico vinculado.</p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {fieldCard.linked.map((b, idx) => (
                      <span
                        key={idx}
                        className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {b.numeroFisico}
                        {b.end ? ` [${b.end}]` : ''} · {b.pump} L.{b.lado}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : fieldCard.kind === 'equipment' ? (
            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {fieldCard.categoryLabel}
              </div>
              {fieldCard.rows.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Sem parâmetros técnicos preenchidos.
                </p>
              ) : (
                fieldCard.rows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-start justify-between gap-2"
                  >
                    <span className="shrink-0">{row.label}:</span>
                    <span
                      className={`text-right text-slate-900 dark:text-white ${
                        row.mono ? 'font-mono font-bold' : 'font-semibold'
                      }`}
                    >
                      {row.value}
                    </span>
                  </div>
                ))
              )}
            </div>
          ) : (
            <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
              <div className="flex justify-between">
                <span>Local:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {fieldCard.pumpLabel}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Código (End. Lógico):</span>
                <span className="font-mono font-bold text-slate-900 dark:text-white">
                  {fieldCard.logicalCode}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Tanque:</span>
                <span className="font-mono font-semibold text-slate-900 dark:text-white">
                  {fieldCard.tankLabel}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Combustível:</span>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {fieldCard.fuelName}
                </span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Single selection quick action pill */}
      {!fieldMode && selectedItems.length === 1 && (
        <div className="pointer-events-auto absolute top-3 left-3 flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white/92 px-2.5 py-1.5 text-xs shadow-md backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/92">
          <button
            type="button"
            onClick={() => rotateSelected(90)}
            className="flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-semibold text-slate-800 transition hover:bg-blue-50 hover:text-blue-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-blue-950 dark:hover:text-blue-300"
            title="Rotacionar 90° (R)"
          >
            <RotateCw className="h-3.5 w-3.5" />
            <span>Girar 90° (R)</span>
          </button>
          <button
            type="button"
            onClick={toggleLockSelected}
            className={`flex items-center gap-1 rounded-lg px-2 py-1 font-semibold transition ${
              anySelectedLocked
                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200'
            }`}
            title="Travar / Destravar elemento (L)"
          >
            {anySelectedLocked ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Unlock className="h-3.5 w-3.5" />
            )}
            <span>{anySelectedLocked ? 'Destravar' : 'Travar'}</span>
          </button>
        </div>
      )}

      {/* Multi-selection floating alignment toolbar */}
      {!fieldMode && selectedItems.length >= 2 && (
        <div className="pointer-events-auto absolute top-3 left-1/2 flex -translate-x-1/2 flex-wrap items-center gap-1 rounded-2xl border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs shadow-lg backdrop-blur-md dark:border-slate-700 dark:bg-slate-900/95">
          <span className="px-1.5 font-mono text-[11px] font-bold text-blue-600 dark:text-blue-400">
            {selectedItems.length} itens
          </span>
          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
          <button
            type="button"
            onClick={() => alignSelected('left')}
            className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Alinhar à esquerda"
          >
            <AlignStartVertical className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => alignSelected('center-x')}
            className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Centralizar horizontalmente"
          >
            <AlignCenterVertical className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => alignSelected('right')}
            className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Alinhar à direita"
          >
            <AlignEndVertical className="h-3.5 w-3.5" />
          </button>
          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
          <button
            type="button"
            onClick={() => alignSelected('top')}
            className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Alinhar ao topo"
          >
            <AlignStartHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => alignSelected('center-y')}
            className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Centralizar verticalmente"
          >
            <AlignCenterHorizontal className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => alignSelected('bottom')}
            className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Alinhar à base"
          >
            <AlignEndHorizontal className="h-3.5 w-3.5" />
          </button>
          {selectedItems.length >= 3 && (
            <>
              <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
              <button
                type="button"
                onClick={() => alignSelected('distribute-x')}
                className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                title="Distribuir horizontalmente"
              >
                <AlignHorizontalSpaceAround className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => alignSelected('distribute-y')}
                className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                title="Distribuir verticalmente"
              >
                <AlignVerticalSpaceAround className="h-3.5 w-3.5" />
              </button>
            </>
          )}
          <div className="h-4 w-px bg-slate-200 dark:bg-slate-700" />
          <button
            type="button"
            onClick={toggleLockSelected}
            className={`rounded-lg p-1.5 transition ${
              anySelectedLocked
                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'
                : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
            }`}
            title="Travar / Destravar selecionados (L)"
          >
            {anySelectedLocked ? (
              <Lock className="h-3.5 w-3.5" />
            ) : (
              <Unlock className="h-3.5 w-3.5" />
            )}
          </button>
          <button
            type="button"
            onClick={deleteSelected}
            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/60"
            title="Excluir selecionados (Delete)"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="pointer-events-none absolute right-4 bottom-4 left-4 flex items-center justify-center">
        <LayerControls onOpenShortcuts={onOpenShortcuts} />
      </div>

      <div className="pointer-events-none absolute right-3 bottom-4 hidden rounded-lg border border-slate-200/80 bg-white/85 px-2 py-1 font-mono text-[11px] font-semibold text-slate-600 backdrop-blur-sm sm:block dark:border-slate-700/80 dark:bg-slate-900/85 dark:text-slate-300">
        {Math.round(viewport.zoom * 100)}%
      </div>
    </div>
  );
};
