import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { DIEP_TANK_DEFINITIONS, type DiepTankDef } from '../game/tankDefinitions';

export interface HexTankNode {
  id: number;
  name: string;
  q: number;
  r: number;
  x: number;
  y: number;
  ring: number;
  parents: number[];
  children: number[];
}

interface SandboxTankHexPickerProps {
  currentTankId: number;
  onSelectTank: (tankId: number) => void;
  onClose: () => void;
}

const SQRT3 = Math.sqrt(3);
const HEX_RADIUS_GRID = 4; // 1 + 6 + 12 + 18 + 24 = 61 cells for 53 non-devOnly tanks

const hexDist = (aq: number, ar: number, bq: number, br: number): number => {
  const dq = aq - bq;
  const dr = ar - br;
  return (Math.abs(dq) + Math.abs(dq + dr) + Math.abs(dr)) / 2;
};

const axialToUnit = (q: number, r: number): { x: number; y: number } => ({
  x: SQRT3 * (q + r / 2),
  y: 1.5 * r,
});

const cellKey = (q: number, r: number): string => `${q},${r}`;

function buildHexTankLayout(): {
  nodes: HexTankNode[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
} {
  const byId = new Map<number, DiepTankDef>();
  const childrenMap = new Map<number, number[]>();
  const parentsMap = new Map<number, number[]>();

  for (const def of DIEP_TANK_DEFINITIONS) {
    if (!def || def.flags.devOnly || !def.name.trim()) continue;
    byId.set(def.id, def);
    childrenMap.set(def.id, []);
    parentsMap.set(def.id, []);
  }

  for (const [id, def] of byId) {
    const seen = new Set<number>();
    for (const u of def.upgrades || []) {
      if (u === id || !byId.has(u) || seen.has(u)) continue;
      seen.add(u);
      childrenMap.get(id)!.push(u);
      parentsMap.get(u)!.push(id);
    }
  }

  const cells: Array<[number, number]> = [];
  for (let q = -HEX_RADIUS_GRID; q <= HEX_RADIUS_GRID; q++) {
    for (
      let r = Math.max(-HEX_RADIUS_GRID, -q - HEX_RADIUS_GRID);
      r <= Math.min(HEX_RADIUS_GRID, -q + HEX_RADIUS_GRID);
      r++
    ) {
      cells.push([q, r]);
    }
  }

  const used = new Set<string>();
  const coords = new Map<number, [number, number]>();

  const place = (id: number, q: number, r: number): void => {
    if (!byId.has(id) || coords.has(id) || used.has(cellKey(q, r))) return;
    used.add(cellKey(q, r));
    coords.set(id, [q, r]);
  };

  // Center: Basic Tank (0)
  // Ring 1: Tank's 5 direct upgrades + Trapper (31, adjacent to Sniper 6) completing the inner hexagon
  place(0, 0, 0);
  const ring1: Array<[number, number, number]> = [
    [1, 1, 0],   // Twin (E)
    [8, 1, -1],  // Flank Guard (NE)
    [6, 0, -1],  // Sniper (NW)
    [31, -1, 0], // Trapper (W, child of Sniper)
    [7, -1, 1],  // Machine Gun (SW)
    [36, 0, 1],  // Smasher (SE)
  ];
  for (const [id, q, r] of ring1) {
    place(id, q, r);
  }

  const pickBestCell = (parentIds: number[], preferOuter = false): [number, number] => {
    const pCoords = parentIds
      .map((pid) => coords.get(pid))
      .filter((c): c is [number, number] => Boolean(c));

    let best: [number, number] = cells[0];
    let bestScore = Infinity;

    for (const [q, r] of cells) {
      if (used.has(cellKey(q, r))) continue;
      const rad = hexDist(q, r, 0, 0);
      let score: number;
      if (pCoords.length > 0) {
        let maxD = 0;
        let sumD = 0;
        let cx = 0;
        let cy = 0;
        for (const [pq, pr] of pCoords) {
          const d = hexDist(q, r, pq, pr);
          sumD += d;
          if (d > maxD) maxD = d;
          const pu = axialToUnit(pq, pr);
          cx += pu.x;
          cy += pu.y;
        }
        cx /= pCoords.length;
        cy /= pCoords.length;
        const cu = axialToUnit(q, r);
        const euclid = Math.hypot(cu.x - cx, cu.y - cy);
        score = rad * 55 + maxD * 40 + sumD * 18 + euclid * 2;
      } else {
        // Place standalone special tanks cleanly on the outer rim
        score = preferOuter ? Math.abs(rad - HEX_RADIUS_GRID) * 100 - rad : rad * 100;
      }
      if (score < bestScore) {
        bestScore = score;
        best = [q, r];
      }
    }
    return best;
  };

  // Tier 2: direct upgrades of Ring 1 parents (except already-placed Trapper 31)
  const tier2Order = [
    4,  // Quad Tank (Twin + Flank Guard)
    13, // Twin Flank (Twin + Flank Guard)
    3,  // Triple Shot (Twin)
    9,  // Tri-Angle (Flank Guard)
    41, // Auto 3 (Flank Guard)
    11, // Overseer (Sniper)
    15, // Assassin (Sniper)
    19, // Hunter (Sniper)
    32, // Gunner Trapper (Trapper + Gunner)
    33, // Overtrapper (Trapper + Overseer)
    34, // Mega Trapper (Trapper)
    35, // Tri-Trapper (Trapper)
    44, // Auto Trapper (Trapper)
    10, // Destroyer (Machine Gun)
    20, // Gunner (Machine Gun)
    29, // Sprayer (Machine Gun)
    38, // Landmine (Smasher)
    50, // Auto Smasher (Smasher)
    51, // Spike (Smasher)
  ];
  for (const id of tier2Order) {
    if (!byId.has(id) || coords.has(id)) continue;
    const placedParents = (parentsMap.get(id) ?? []).filter((pid) => coords.has(pid));
    const [q, r] = pickBestCell(placedParents);
    place(id, q, r);
  }

  // Remaining reachable tanks clustered directly around their parent(s)
  let progress = true;
  while (progress) {
    progress = false;
    const pending = [...byId.keys()]
      .filter((id) => !coords.has(id))
      .sort((a, b) => (parentsMap.get(b)?.length ?? 0) - (parentsMap.get(a)?.length ?? 0) || a - b);
    for (const id of pending) {
      const placedParents = (parentsMap.get(id) ?? []).filter((pid) => coords.has(pid));
      if (placedParents.length > 0) {
        const [q, r] = pickBestCell(placedParents);
        place(id, q, r);
        progress = true;
      }
    }
  }

  // Standalone special tanks (Arena Closer, Mothership, Dominators) along outer rim
  const standalone = [...byId.keys()].filter((id) => !coords.has(id)).sort((a, b) => a - b);
  for (const id of standalone) {
    const [q, r] = pickBestCell([], true);
    place(id, q, r);
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  const nodes: HexTankNode[] = [];
  for (const [id, [q, r]] of coords) {
    const def = byId.get(id);
    if (!def) continue;
    const u = axialToUnit(q, r);
    minX = Math.min(minX, u.x - SQRT3 / 2);
    maxX = Math.max(maxX, u.x + SQRT3 / 2);
    minY = Math.min(minY, u.y - 1);
    maxY = Math.max(maxY, u.y + 1);
    nodes.push({
      id,
      name: def.name,
      q,
      r,
      x: u.x,
      y: u.y,
      ring: hexDist(q, r, 0, 0),
      parents: parentsMap.get(id) ?? [],
      children: childrenMap.get(id) ?? [],
    });
  }

  return { nodes, minX, maxX, minY, maxY };
}

const HEX_CLIP = 'polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)';

export const SandboxTankHexPicker: React.FC<SandboxTankHexPickerProps> = ({
  currentTankId,
  onSelectTank,
  onClose,
}) => {
  const layout = useMemo(() => buildHexTankLayout(), []);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const openedAtRef = useRef<number>(Date.now());
  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [onClose]);

  const spanX = layout.maxX - layout.minX;
  const spanY = layout.maxY - layout.minY;
  const padX = viewport.w < 500 ? 12 : 24;
  const padY = viewport.h < 500 ? 20 : 44;
  const fitR = Math.min((viewport.w - padX) / spanX, (viewport.h - padY) / spanY);
  const hexR = Math.max(22, Math.min(48, fitR));
  const gap = hexR < 28 ? 1.5 : 2;
  const outerW = SQRT3 * hexR;
  const outerH = 2 * hexR;
  const innerW = Math.max(18, outerW - gap);
  const innerH = Math.max(18, outerH - gap);
  const totalW = Math.ceil(spanX * hexR);
  const totalH = Math.ceil(spanY * hexR);
  const fontSize = Math.max(6.2, Math.min(10.5, hexR * 0.225));

  const focusNode = useMemo(() => {
    const activeId = hoveredId ?? currentTankId;
    return layout.nodes.find((n) => n.id === activeId) ?? null;
  }, [hoveredId, currentTankId, layout.nodes]);

  const relatedChildren = useMemo(
    () => new Set(focusNode?.children ?? []),
    [focusNode]
  );
  const relatedParents = useMemo(
    () => new Set(focusNode?.parents ?? []),
    [focusNode]
  );

  return (
    <div
      role="dialog"
      aria-label="Tank Selector"
      data-testid="sandbox-hex-picker"
      className="pointer-events-auto fixed inset-0 z-50 bg-[#050a12]/80 backdrop-blur-[2px] flex overflow-auto p-1"
      onMouseDown={(e) => {
        e.stopPropagation();
      }}
      onTouchStart={(e) => {
        e.stopPropagation();
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget && Date.now() - openedAtRef.current > 350) {
          onClose();
        }
      }}
    >
      <button
        type="button"
        aria-label="Close tank selector"
        data-testid="sandbox-hex-close"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="fixed top-[10px] right-[10px] z-50 w-[32px] h-[32px] p-0 border-0 bg-[#0d1522]/90 hover:bg-[#1a2840] text-slate-200 hover:text-white flex items-center justify-center cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      <div
        className="relative shrink-0 m-auto"
        style={{ width: totalW, height: totalH }}
        onClick={(e) => e.stopPropagation()}
      >
        {layout.nodes.map((node) => {
          const isCurrent = node.id === currentTankId;
          const isRoot = node.id === 0;
          const isHovered = node.id === hoveredId;
          const isChild = relatedChildren.has(node.id);
          const isParent = relatedParents.has(node.id);

          let outerBg = '#060c15';
          let innerBg = '#101a2b';
          let textColor = '#e2e8f0';

          if (isCurrent) {
            outerBg = '#7ee7ff';
            innerBg = '#00B2E1';
            textColor = '#041421';
          } else if (isHovered) {
            outerBg = '#38bdf8';
            innerBg = '#1b3150';
            textColor = '#ffffff';
          } else if (isChild) {
            outerBg = '#22d3ee';
            innerBg = '#152d47';
            textColor = '#ffffff';
          } else if (isParent) {
            outerBg = '#facc15';
            innerBg = '#232830';
            textColor = '#fef08a';
          } else if (isRoot) {
            outerBg = '#38bdf8';
            innerBg = '#162840';
            textColor = '#f8fafc';
          } else if (node.ring === 1) {
            innerBg = '#142136';
          }

          const left = (node.x - layout.minX) * hexR - outerW / 2;
          const top = (node.y - layout.minY) * hexR - outerH / 2;

          return (
            <button
              key={node.id}
              type="button"
              data-testid={`sandbox-hex-tank-${node.id}`}
              onMouseEnter={() => setHoveredId(node.id)}
              onMouseLeave={() => setHoveredId((prev) => (prev === node.id ? null : prev))}
              onFocus={() => setHoveredId(node.id)}
              onBlur={() => setHoveredId((prev) => (prev === node.id ? null : prev))}
              onClick={(e) => {
                e.stopPropagation();
                onSelectTank(node.id);
                onClose();
              }}
              className="absolute p-0 border-0 bg-transparent flex items-center justify-center cursor-pointer transition-transform duration-100 hover:scale-[1.06] hover:z-20 focus:z-20 focus:outline-none"
              style={{
                left,
                top,
                width: outerW,
                height: outerH,
                clipPath: HEX_CLIP,
                backgroundColor: outerBg,
              }}
            >
              <span
                className="flex items-center justify-center text-center leading-[1.05] font-semibold px-[3px] select-none break-words"
                style={{
                  width: innerW,
                  height: innerH,
                  clipPath: HEX_CLIP,
                  backgroundColor: innerBg,
                  color: textColor,
                  fontSize,
                }}
              >
                {node.name}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
