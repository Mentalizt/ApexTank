import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Play,
  Shield,
  Compass,
  Wrench,
  Users,
  Crown,
  Tag,
} from 'lucide-react';
import { GameMode } from '../game/rules';
import { HullModelId, getHullModelSpec } from '../game/hullModels';
import { HullModelPickerModal, HullPickerGlyph } from './HullModelPicker';

interface EntryScreenProps {
  mode: GameMode;
  onModeChange: (mode: GameMode) => void;
  hullModel: HullModelId;
  onHullModelChange: (id: HullModelId) => void;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  bestScore: number;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onStart: () => void;
}

const MODES: { id: GameMode; label: string; desc: string; icon: React.ReactNode }[] = [
  {
    id: 'ffa',
    label: 'FFA',
    desc: 'Free-for-all 3D tank arena with bots and Bosses',
    icon: <Shield className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: '2tdm',
    label: '2 Teams',
    desc: 'Blue vs Red team battle with protected base spawn zones',
    icon: <Users className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: '4tdm',
    label: '4 Teams',
    desc: 'Four-corner base battle with Blue, Red, Purple, Green',
    icon: <Users className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'domination',
    label: 'Domination',
    desc: 'Capture all 4 giant Dominators to win the arena',
    icon: <Crown className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'tag',
    label: 'Tag',
    desc: 'Destroy enemies to convert them to your team',
    icon: <Tag className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'maze',
    label: 'Maze',
    desc: 'Tactical arena combat through wall cover corridors',
    icon: <Compass className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'mothership',
    label: 'Mothership',
    desc: 'Escort your team level 140 Mothership and destroy the enemy Mothership',
    icon: <Crown className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'survival',
    label: 'Survival',
    desc: '12 tanks, no respawns, 3x shape XP & shrinking arena',
    icon: <Shield className="w-3.5 h-3.5 shrink-0" />,
  },
  {
    id: 'sandbox',
    label: 'Sandbox',
    desc: 'Sandbox arena with instant upgrades and tank selector',
    icon: <Wrench className="w-3.5 h-3.5 shrink-0" />,
  },
];

export const EntryScreen: React.FC<EntryScreenProps> = ({
  mode,
  onModeChange,
  hullModel,
  onHullModelChange,
  playerName,
  onPlayerNameChange,
  bestScore,
  isFullscreen,
  onToggleFullscreen,
  onStart,
}) => {
  const [isIdle, setIsIdle] = useState(false);
  const [hullMenuOpen, setHullMenuOpen] = useState(false);
  const idleTimerRef = useRef<number | null>(null);
  const activeHullSpec = getHullModelSpec(hullModel);

  // Reset 10s idle timer on any user touch/press/move (paused while hull picker is open)
  const resetIdleTimer = useCallback(() => {
    setIsIdle(false);
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
    if (hullMenuOpen) return;
    idleTimerRef.current = window.setTimeout(() => {
      setIsIdle(true);
    }, 10000);
  }, [hullMenuOpen]);

  useEffect(() => {
    resetIdleTimer();

    const handleUserActivity = () => {
      resetIdleTimer();
    };

    const events = ['pointerdown', 'touchstart', 'keydown', 'mousemove', 'wheel', 'click'];
    for (const e of events) {
      window.addEventListener(e, handleUserActivity, { passive: true });
    }

    return () => {
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      for (const e of events) {
        window.removeEventListener(e, handleUserActivity);
      }
    };
  }, [resetIdleTimer]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (hullMenuOpen) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setHullMenuOpen(false);
        }
        return;
      }
      // If idle, waking up is priority without swallowing browser keys
      if (isIdle) {
        resetIdleTimer();
        if (!e.code.startsWith('F') && e.code !== 'Tab') {
          e.preventDefault();
        }
        return;
      }
      resetIdleTimer();
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' && e.code !== 'Enter') return;
      if (e.code === 'Enter' || (e.code === 'Space' && tag !== 'INPUT')) {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [hullMenuOpen, isIdle, onStart, resetIdleTimer]);

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-2 sm:p-3 overflow-y-auto pointer-events-none select-none">
      {/* Top Bar: Best Score (Sol Üst - Fades out on idle) & Fullscreen Button (Sağ Üst - ALWAYS VISIBLE) */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div
          className={`pointer-events-auto h-7 px-2.5 rounded-none bg-black/40 backdrop-blur-sm text-[11px] text-slate-200 flex items-center gap-1.5 shadow-sm transition-opacity duration-500 ${
            isIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
          }`}
        >
          <span className="text-slate-400">Best</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span className="font-mono-num font-bold text-[#38bdf8]">
            {Math.floor(bestScore)}
          </span>
        </div>

        {/* Fullscreen stays visible at all times */}
        <button
          type="button"
          onClick={() => {
            resetIdleTimer();
            onToggleFullscreen();
          }}
          aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
          className="pointer-events-auto h-7 px-2.5 rounded-none bg-black/40 hover:bg-black/60 active:scale-95 text-white text-[11px] font-semibold flex items-center gap-1.5 transition-transform whitespace-nowrap shrink-0 cursor-pointer shadow-sm backdrop-blur-sm"
        >
          {isFullscreen ? (
            <>
              <Minimize2 className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Exit Fullscreen</span>
            </>
          ) : (
            <>
              <Maximize2 className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Fullscreen</span>
            </>
          )}
        </button>
      </div>

      {/* Main Center Floating Controls (Fades out after 10s idle, reappears on any touch/press) */}
      <div
        className={`my-auto mx-auto flex flex-col items-center gap-[4px] pointer-events-auto transition-opacity duration-500 ${
          isIdle ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      >
        {/* Row 1: Title Badge + Square Hull Model Selector Button directly to its right */}
        <div className="flex items-center gap-[4px]">
          <div className="h-8 rounded-none bg-black/40 backdrop-blur-sm px-3 flex items-center gap-2 shadow-sm">
            <svg
              viewBox="0 0 48 48"
              className="w-5 h-5 shrink-0"
              aria-hidden="true"
            >
              <rect x="6" y="28" width="36" height="12" rx="2" fill="#334155" stroke="#0f172a" strokeWidth="2" />
              <rect x="4" y="32" width="40" height="8" rx="1" fill="#1e293b" stroke="#0f172a" strokeWidth="1.5" />
              <circle cx="13" cy="36" r="2.5" fill="#64748b" />
              <circle cx="24" cy="36" r="2.5" fill="#64748b" />
              <circle cx="35" cy="36" r="2.5" fill="#64748b" />
              <rect x="26" y="15" width="17" height="7" rx="1" fill="#94a3b8" stroke="#0f172a" strokeWidth="2" />
              <circle cx="22" cy="19" r="10" fill="#00B2E1" stroke="#0f172a" strokeWidth="2" />
              <circle cx="22" cy="19" r="4" fill="#e0f2fe" opacity="0.85" />
            </svg>
            <h1 className="font-display text-sm sm:text-base font-bold tracking-wider text-white leading-none">
              APEX TANK
            </h1>
            <span className="text-[10px] text-slate-400 font-medium hidden sm:inline">
              · Arena TPS
            </span>
          </div>

          {/* Square Hull Model Selection Icon Button (directly right of APEX TANK) */}
          <button
            type="button"
            data-hull-picker-trigger="true"
            aria-label={`Tank Alt Modeli Seç (${activeHullSpec.name})`}
            aria-expanded={hullMenuOpen}
            title={`Tank Alt Gövde: ${activeHullSpec.code} ${activeHullSpec.name}`}
            onClick={() => {
              resetIdleTimer();
              setHullMenuOpen((prev) => !prev);
            }}
            className={`w-8 h-8 rounded-none backdrop-blur-sm flex items-center justify-center shrink-0 cursor-pointer shadow-sm transition-colors relative border ${
              hullMenuOpen
                ? 'bg-[#00B2E1] text-[#041421] border-[#38bdf8]'
                : 'bg-black/40 hover:bg-black/60 text-white border-white/15 hover:border-[#00B2E1]/80'
            }`}
          >
            <HullPickerGlyph active={hullMenuOpen} />
            <span
              aria-hidden="true"
              className={`absolute bottom-[2px] right-[2px] text-[7px] font-mono-num font-bold leading-none ${
                hullMenuOpen ? 'text-[#041421]' : 'text-[#38bdf8]'
              }`}
            >
              {activeHullSpec.code}
            </span>
          </button>
        </div>

        {/* Row 2: Name Input + Enter Arena on the SAME ROW, tight, sharp-cornered */}
        <div className="flex items-center gap-[4px]">
          {/* Tank Name Ground */}
          <div className="h-8 p-[4px] px-2 rounded-none bg-black/40 backdrop-blur-sm flex items-center gap-1.5 shadow-sm">
            <label
              htmlFor="player-callsign"
              className="text-[10.5px] font-semibold text-slate-300 shrink-0"
            >
              Name
            </label>
            <input
              id="player-callsign"
              type="text"
              maxLength={16}
              value={playerName}
              onChange={(e) => onPlayerNameChange(e.target.value)}
              placeholder="Commander"
              className="h-6 px-1.5 rounded-none bg-black/40 text-white placeholder-slate-400 text-xs focus:outline-none focus:bg-black/60 transition-colors w-28 sm:w-32"
            />
          </div>

          {/* Enter Arena Button (Same row, tight, sharp ground) */}
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="h-8 px-3 rounded-none bg-[#00B2E1] hover:bg-[#22c8f5] active:scale-[0.98] text-[#041421] font-display font-bold text-xs tracking-wider flex items-center justify-center gap-1.5 transition-transform cursor-pointer shadow-sm whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>ENTER ARENA</span>
          </button>
        </div>

        {/* Row 3: Mode Buttons Grid (exact uniform sizes based on longest text, 4px gap, sharp grounds) */}
        <div className="grid grid-cols-3 gap-[4px]">
          {MODES.map((m) => {
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                data-mode={m.id}
                onClick={() => onModeChange(m.id)}
                aria-pressed={active}
                className={`w-[96px] sm:w-[102px] h-[36px] p-[4px] rounded-none text-[10.5px] font-semibold flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap shadow-sm ${
                  active
                    ? 'bg-[#00B2E1] text-[#07131f] font-bold'
                    : 'bg-black/40 hover:bg-black/60 text-slate-200'
                }`}
              >
                {m.icon}
                <span className="leading-none">{m.label}</span>
              </button>
            );
          })}
        </div>

        {/* Active Mode Description: Sharp ground, 4px padding */}
        <div className="w-[296px] sm:w-[314px] p-[4px] px-2 rounded-none bg-black/40 backdrop-blur-sm text-[10px] text-slate-300 text-center shadow-sm leading-tight">
          {MODES.find((m) => m.id === mode)?.desc}
        </div>
      </div>

      <div className="shrink-0 h-4" />

      {/* 10 Unique Tank Lower Hull Model Selector Overlay */}
      {hullMenuOpen && (
        <HullModelPickerModal
          hullModel={hullModel}
          onSelectHullModel={onHullModelChange}
          onClose={() => setHullMenuOpen(false)}
        />
      )}
    </div>
  );
};
