import React, { useEffect, useRef, useState } from 'react';
import {
  Hexagon,
  Maximize2,
  Minimize2,
  Pause,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SandboxTankHexPicker } from './SandboxTankHexPicker';
import { HullModelPickerModal, HullPickerGlyph } from './HullModelPicker';
import { getHullModelSpec } from '../game/hullModels';
import { DiepSettings, HudSnapshot } from '../game/engine';
import {
  STAT_COLORS,
  STAT_DISPLAY_ORDER,
  STAT_LABELS_EN,
  TEAM_COLOR_MAP,
  TEAM_LABEL_EN,
} from '../game/rules';

interface GameHudProps {
  hud: HudSnapshot;
  muted: boolean;
  isFullscreen: boolean;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onToggleAutoAim: () => void;
  onToggleAutoFire: () => void;
  onToggleAutoSpin: () => void;
  onUpdateSettings: (partial: Partial<DiepSettings>) => void;
  onPause: () => void;
  onUpgradeStat: (idx: number) => void;
  onUpgradeTank: (tankId: number) => void;
  onSandboxLevelUp?: () => void;
  onSandboxCycleTank?: () => void;
  onSandboxSelectTank?: (tankId: number) => void;
  onSandboxToggleGodMode?: () => void;
  onSandboxSuicide?: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  muted,
  isFullscreen,
  onToggleMute,
  onToggleFullscreen,
  onToggleAutoAim,
  onToggleAutoFire,
  onToggleAutoSpin,
  onUpdateSettings,
  onPause,
  onUpgradeStat,
  onUpgradeTank,
  onSandboxLevelUp,
  onSandboxCycleTank,
  onSandboxSelectTank,
  onSandboxToggleGodMode,
  onSandboxSuicide,
}) => {
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [hexPickerOpen, setHexPickerOpen] = useState(false);
  const [hullPickerOpen, setHullPickerOpen] = useState(false);
  const activeHullSpec = getHullModelSpec(hud.settings.hullModel);
  const lastTouchAtRef = useRef<number>(0);
  const scrollTapRef = useRef<{ id: number; x: number; y: number } | null>(null);

  const instantTap = (action: () => void) => ({
    onTouchStart: (e: React.TouchEvent) => {
      e.stopPropagation();
      lastTouchAtRef.current = Date.now();
      action();
    },
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.blur();
      if (Date.now() - lastTouchAtRef.current < 500) return;
      action();
    },
  });

  const scrollTap = (action: () => void) => ({
    onTouchStart: (e: React.TouchEvent) => {
      e.stopPropagation();
      const t = e.changedTouches[0];
      if (t) scrollTapRef.current = { id: t.identifier, x: t.clientX, y: t.clientY };
    },
    onTouchEnd: (e: React.TouchEvent) => {
      e.stopPropagation();
      const start = scrollTapRef.current;
      if (!start) return;
      for (let i = 0; i < e.changedTouches.length; i++) {
        const t = e.changedTouches[i];
        if (t.identifier === start.id) {
          scrollTapRef.current = null;
          if (Math.hypot(t.clientX - start.x, t.clientY - start.y) < 12) {
            lastTouchAtRef.current = Date.now();
            action();
          }
        }
      }
    },
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.currentTarget.blur();
      if (Date.now() - lastTouchAtRef.current < 500) return;
      action();
    },
  });

  const hpPct = hud.maxHp > 0 ? Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100)) : 0;
  const expPct = Math.max(0, Math.min(100, hud.levelProgress * 100));

  // Render live tactical minimap
  useEffect(() => {
    if (!hud.settings.showMinimap) return;
    const canvas = minimapRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const {
      arenaHalf,
      playerX,
      playerZ,
      playerYaw,
      playerTeam,
      bots,
      boss,
      alphas,
      blocks,
      bases,
      dominators,
      motherships = [],
    } = hud.minimapEntities;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(13, 21, 34, 0.86)';
    ctx.fillRect(0, 0, w, h);

    const mapX = (wx: number) => ((wx + arenaHalf) / (arenaHalf * 2)) * w;
    const mapY = (wz: number) => ((wz + arenaHalf) / (arenaHalf * 2)) * h;

    // Draw protected Team Bases
    for (const base of bases) {
      const bw = (base.w / (arenaHalf * 2)) * w;
      const bh = (base.d / (arenaHalf * 2)) * h;
      const bx = mapX(base.x) - bw / 2;
      const by = mapY(base.z) - bh / 2;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = base.color;
      ctx.fillRect(bx, by, bw, bh);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = base.color;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
    for (const b of blocks) {
      const bw = Math.max(2, (b.w / (arenaHalf * 2)) * w);
      const bh = Math.max(2, (b.d / (arenaHalf * 2)) * h);
      ctx.fillRect(mapX(b.x) - bw / 2, mapY(b.z) - bh / 2, bw, bh);
    }

    ctx.fillStyle = '#768dfc';
    for (const a of alphas) {
      ctx.beginPath();
      ctx.arc(mapX(a.x), mapY(a.z), 3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const b of bots) {
      if (!b.visible) continue;
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(mapX(b.x), mapY(b.z), 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Dominators as crisp diamonds
    for (const dom of dominators) {
      const dx = mapX(dom.x);
      const dy = mapY(dom.z);
      ctx.fillStyle = dom.color;
      ctx.beginPath();
      ctx.moveTo(dx, dy - 5.5);
      ctx.lineTo(dx + 5.5, dy);
      ctx.lineTo(dx, dy + 5.5);
      ctx.lineTo(dx - 5.5, dy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    if (boss) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(mapX(boss.x), mapY(boss.z), 5.5, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const ms of motherships) {
      const mx = mapX(ms.x);
      const my = mapY(ms.z);
      ctx.fillStyle = ms.color;
      ctx.beginPath();
      ctx.arc(mx, my, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    const px = mapX(playerX);
    const py = mapY(playerZ);
    const pColor = `#${TEAM_COLOR_MAP[playerTeam].toString(16).padStart(6, '0')}`;
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + Math.sin(playerYaw) * 14, py + Math.cos(playerYaw) * 14);
    ctx.stroke();

    ctx.fillStyle = pColor;
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }, [hud.minimapEntities, hud.settings.showMinimap]);

  const hasUpgrades = hud.availableUpgrades.length > 0;
  const rawScoreInt = Math.floor(hud.score);
  const rawExpText =
    hud.level >= 45
      ? `${rawScoreInt}/MAX`
      : `${Math.floor(hud.levelExp)}/${Math.floor(hud.levelExpMax)}`;

  return (
    <div className="fixed inset-0 z-15 pointer-events-none select-none">
      {/* Top-Left: 96x96 Minimap, 8px from top & left edges */}
      {hud.settings.showMinimap && (
        <div
          data-testid="minimap-container"
          className="fixed top-[8px] left-[8px] w-[96px] h-[96px] rounded overflow-hidden shadow-md"
        >
          <canvas
            ref={minimapRef}
            width={192}
            height={192}
            className="w-[96px] h-[96px] block"
          />
        </div>
      )}

      {/* Top-Left Tank Type & Level (4px below minimap, 8px from left edge, 12px font size, no Sv.) */}
      <div
        data-testid="tank-level-label"
        className={`fixed left-[8px] flex items-center gap-1.5 text-[12px] leading-none font-display font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] whitespace-nowrap ${
          hud.settings.showMinimap ? 'top-[108px]' : 'top-[8px]'
        }`}
      >
        <span>{hud.tankName}</span>
        <span className="font-mono-num text-[#38bdf8]">{hud.level}</span>
        {hud.godMode && (
          <span className="px-1 py-0.5 rounded bg-amber-500/25 text-amber-300 border border-amber-500/40 text-[9px] font-mono-num font-bold">
            GOD
          </span>
        )}
        {hud.playerTeam !== 'none' && (
          <span
            className="font-sans text-[10px]"
            style={{ color: `#${TEAM_COLOR_MAP[hud.playerTeam].toString(16).padStart(6, '0')}` }}
          >
            {TEAM_LABEL_EN[hud.playerTeam]}
          </span>
        )}
      </div>

      {/* Top-Center: Notifications / Boss Bar / Dominators / Tag / Survival / Mothership */}
      <div className="fixed top-[8px] left-1/2 -translate-x-1/2 flex flex-col items-center gap-[4px] pointer-events-none">
        {hud.notifications && hud.notifications.length > 0 && (
          <div className="flex flex-col items-center gap-[3px]" data-testid="game-notifications">
            {hud.notifications.map((n) => (
              <div
                key={n.id}
                className="px-3 py-0.5 rounded shadow-md text-[11px] font-display font-bold tracking-wide text-white whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]"
                style={{
                  backgroundColor:
                    n.colorHex === '#000000' ? 'rgba(15, 23, 42, 0.88)' : n.colorHex,
                  color: n.colorHex.toLowerCase() === '#ffe869' ? '#1e293b' : '#ffffff',
                }}
              >
                {n.text}
              </div>
            ))}
          </div>
        )}

        {hud.bossActive && (
          <div
            data-testid="boss-hud"
            className="flex flex-col items-center gap-[4px]"
          >
            <span
              data-testid="boss-name"
              className="font-display text-[11px] leading-none font-bold text-amber-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)] whitespace-nowrap"
            >
              {hud.bossActive.name}
            </span>
            <div
              data-testid="boss-health-bar"
              className="w-[128px] h-[8px] rounded-full bg-slate-900/85 overflow-hidden shadow-md"
            >
              <div
                className="h-full bg-amber-400 transition-[width] duration-150"
                style={{
                  width: `${Math.max(0, Math.min(100, (hud.bossActive.hp / hud.bossActive.maxHp) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        {hud.mode === 'domination' && hud.dominators.length > 0 && (
          <div className="flex items-center gap-1 bg-[#0d1522]/85 rounded px-2 py-1 shadow-md">
            {hud.dominators.map((d) => {
              const col =
                d.team === 'neutral'
                  ? '#cbd5e1'
                  : `#${TEAM_COLOR_MAP[d.team].toString(16).padStart(6, '0')}`;
              return (
                <div
                  key={d.id}
                  className="flex flex-col items-center gap-0.5 px-1.5 py-0.5 rounded bg-[#162235] min-w-[36px]"
                >
                  <span className="font-mono-num text-[9px] font-bold" style={{ color: col }}>
                    D{d.id + 1}
                  </span>
                  <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full transition-[width] duration-150"
                      style={{ width: `${Math.round(d.hpRatio * 100)}%`, backgroundColor: col }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {hud.mode === 'tag' && hud.teamCounts.length > 0 && (
          <div className="flex items-center gap-1.5 bg-[#0d1522]/85 rounded px-2.5 py-1 shadow-md">
            {hud.teamCounts.map((tc) => (
              <div key={tc.team} className="flex items-center gap-1 text-[10px] font-mono-num font-bold">
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tc.color }} />
                <span style={{ color: tc.color }}>{tc.count}</span>
              </div>
            ))}
          </div>
        )}

        {hud.mode === 'survival' && typeof hud.aliveCount === 'number' && (
          <div className="flex items-center gap-1.5 bg-[#0d1522]/85 rounded px-2.5 py-1 shadow-md text-[10px] font-mono-num font-bold text-slate-200">
            <span className="text-amber-400">ALIVE</span>
            <span>{hud.aliveCount} / 12</span>
          </div>
        )}

        {hud.mode === 'mothership' && hud.motherships && hud.motherships.length > 0 && (
          <div className="flex items-center gap-2 bg-[#0d1522]/85 rounded px-2.5 py-1 shadow-md">
            {hud.motherships.map((ms) => (
              <div key={ms.team} className="flex flex-col gap-0.5 min-w-[74px]">
                <div className="flex items-center justify-between gap-1.5 text-[9px] font-mono-num font-bold">
                  <span style={{ color: ms.color }}>{ms.team.toUpperCase()}</span>
                  <span className="text-slate-300">{Math.round(ms.hpRatio * 100)}%</span>
                </div>
                <div className="w-full h-1 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full transition-[width] duration-150"
                    style={{ width: `${Math.round(ms.hpRatio * 100)}%`, backgroundColor: ms.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Top-Right: In Sandbox -> [Hex Tank Selector] [Settings] [Model Selector to the right of Settings] */}
      {hud.mode === 'sandbox' && (
        <button
          type="button"
          tabIndex={-1}
          data-testid="sandbox-hex-picker-button"
          aria-label="Tank Selector"
          aria-expanded={hexPickerOpen}
          {...scrollTap(() => {
            setSettingsOpen(false);
            setHullPickerOpen(false);
            setHexPickerOpen((v) => !v);
          })}
          className="pointer-events-auto fixed top-[8px] right-[80px] z-30 w-[32px] h-[32px] min-w-[32px] min-h-[32px] p-0 border-0 bg-transparent text-white hover:text-[#38bdf8] flex items-center justify-center cursor-pointer"
        >
          <Hexagon className="w-5 h-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]" />
        </button>
      )}

      {/* Top-Right: Sandbox Hull Model Selector Icon directly to the left of Settings */}
      {hud.mode === 'sandbox' && (
        <button
          type="button"
          tabIndex={-1}
          data-testid="sandbox-hull-picker-button"
          aria-label={`Tank Alt Modeli Seç (${activeHullSpec.name})`}
          aria-expanded={hullPickerOpen}
          title={`Model: ${activeHullSpec.code} ${activeHullSpec.name}`}
          {...instantTap(() => {
            setSettingsOpen(false);
            setHexPickerOpen(false);
            setHullPickerOpen((v) => !v);
          })}
          className={`pointer-events-auto fixed top-[8px] right-[44px] z-30 w-[32px] h-[32px] min-w-[32px] min-h-[32px] p-0 border-0 rounded-none flex items-center justify-center cursor-pointer transition-colors drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)] ${
            hullPickerOpen
              ? 'bg-[#00B2E1] text-[#041421]'
              : 'bg-transparent text-white hover:text-[#38bdf8]'
          }`}
        >
          <HullPickerGlyph active={hullPickerOpen} />
          <span
            aria-hidden="true"
            className={`absolute bottom-[1px] right-[1px] text-[7px] font-mono-num font-bold leading-none ${
              hullPickerOpen ? 'text-[#041421]' : 'text-[#38bdf8]'
            }`}
          >
            {activeHullSpec.code}
          </span>
        </button>
      )}

      {/* Top-Right: 32x32 Borderless Settings Icon */}
      <button
        type="button"
        tabIndex={-1}
        data-testid="hud-settings-button"
        aria-label="Settings"
        aria-expanded={settingsOpen}
        {...instantTap(() => {
          setHexPickerOpen(false);
          setHullPickerOpen(false);
          setSettingsOpen((v) => !v);
        })}
        className="pointer-events-auto fixed top-[8px] right-[8px] z-30 w-[32px] h-[32px] min-w-[32px] min-h-[32px] p-0 border-0 bg-transparent text-white hover:text-[#38bdf8] flex items-center justify-center cursor-pointer"
      >
        <Settings className="w-5 h-5 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]" />
      </button>

      {hud.mode === 'sandbox' && hexPickerOpen && (
        <SandboxTankHexPicker
          currentTankId={hud.tankId}
          onSelectTank={(id) => onSandboxSelectTank?.(id)}
          onClose={() => setHexPickerOpen(false)}
        />
      )}

      {hud.mode === 'sandbox' && hullPickerOpen && (
        <HullModelPickerModal
          hullModel={hud.settings.hullModel}
          onSelectHullModel={(hullModel) => onUpdateSettings({ hullModel })}
          onClose={() => setHullPickerOpen(false)}
        />
      )}

      {/* Full-Height Sharp-Cornered Scrollable Right-Side Settings Drawer */}
      {settingsOpen && (
        <div
          role="dialog"
          data-testid="settings-drawer"
          aria-label="Game Settings"
          className="pointer-events-auto fixed inset-y-0 right-0 z-40 w-[232px] max-w-[85vw] h-full rounded-none bg-[#0d1522]/96 border-l border-white/15 p-3 shadow-2xl text-white flex flex-col gap-1 overflow-y-auto animate-slide-in-right"
        >
          <div className="flex items-center justify-between pb-1.5 border-b border-white/10 shrink-0">
            <span className="font-display text-xs font-bold text-[#38bdf8]">SETTINGS</span>
            <button
              type="button"
              aria-label="Close settings"
              {...instantTap(() => setSettingsOpen(false))}
              className="p-0.5 border-0 bg-transparent text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            {...scrollTap(onToggleFullscreen)}
            className="w-full min-h-[26px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-semibold flex items-center justify-between cursor-pointer shrink-0"
          >
            <span className="flex items-center gap-1.5">
              {isFullscreen ? <Minimize2 className="w-3 h-3 text-[#38bdf8]" /> : <Maximize2 className="w-3 h-3 text-[#38bdf8]" />}
              <span>Fullscreen</span>
            </span>
            <span className={isFullscreen ? 'text-[#22c55e]' : 'text-slate-400'}>
              {isFullscreen ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            {...scrollTap(onToggleMute)}
            className="w-full min-h-[26px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-semibold flex items-center justify-between cursor-pointer shrink-0"
          >
            <span className="flex items-center gap-1.5">
              {muted ? <VolumeX className="w-3 h-3 text-slate-400" /> : <Volume2 className="w-3 h-3 text-[#38bdf8]" />}
              <span>Sound</span>
            </span>
            <span className={muted ? 'text-slate-400' : 'text-[#22c55e]'}>
              {muted ? 'Off' : 'On'}
            </span>
          </button>

          {/* Single-row Camera Distance Slider (0.5x - 2.0x) */}
          <div className="w-full min-h-[26px] px-3.5 py-1 rounded-none bg-[#162235] text-[10.5px] font-medium flex items-center justify-between gap-2 shrink-0">
            <label htmlFor="camera-distance-slider" className="shrink-0">
              Camera
            </label>
            <input
              id="camera-distance-slider"
              data-testid="camera-distance-slider"
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={hud.settings.cameraDistance}
              onChange={(e) =>
                onUpdateSettings({ cameraDistance: parseFloat(e.target.value) || 1 })
              }
              className="flex-1 min-w-0 h-1 accent-[#38bdf8] cursor-pointer"
            />
            <span className="font-mono-num text-[9.5px] text-[#38bdf8] shrink-0 w-[26px] text-right">
              {hud.settings.cameraDistance.toFixed(1)}x
            </span>
          </div>

          <button
            type="button"
            data-testid="auto-aim-toggle"
            {...scrollTap(onToggleAutoAim)}
            className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-medium flex items-center justify-between cursor-pointer shrink-0"
          >
            <span>Auto Aim</span>
            <span className={hud.autoAim ? 'text-[#22c55e] font-bold' : 'text-slate-400'}>
              {hud.autoAim ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            {...scrollTap(onToggleAutoFire)}
            className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-medium flex items-center justify-between cursor-pointer shrink-0"
          >
            <span>Auto Fire</span>
            <span className={hud.autoFire ? 'text-[#22c55e] font-bold' : 'text-slate-400'}>
              {hud.autoFire ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            {...scrollTap(onToggleAutoSpin)}
            className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-medium flex items-center justify-between cursor-pointer shrink-0"
          >
            <span>Auto Spin</span>
            <span className={hud.autoSpin ? 'text-[#22c55e] font-bold' : 'text-slate-400'}>
              {hud.autoSpin ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            {...scrollTap(() => onUpdateSettings({ showGrid: !hud.settings.showGrid }))}
            className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-medium flex items-center justify-between cursor-pointer shrink-0"
          >
            <span>Floor Grid</span>
            <span className={hud.settings.showGrid ? 'text-[#22c55e] font-bold' : 'text-slate-400'}>
              {hud.settings.showGrid ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            {...scrollTap(() => onUpdateSettings({ darkMode: !hud.settings.darkMode }))}
            className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-medium flex items-center justify-between cursor-pointer shrink-0"
          >
            <span>Dark Theme</span>
            <span className={hud.settings.darkMode ? 'text-[#22c55e] font-bold' : 'text-slate-400'}>
              {hud.settings.darkMode ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            {...scrollTap(() => onUpdateSettings({ rawValues: !hud.settings.rawValues }))}
            className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-medium flex items-center justify-between cursor-pointer shrink-0"
          >
            <span>Raw Values</span>
            <span className={hud.settings.rawValues ? 'text-[#22c55e] font-bold' : 'text-slate-400'}>
              {hud.settings.rawValues ? 'On' : 'Off'}
            </span>
          </button>

          <button
            type="button"
            {...scrollTap(() => onUpdateSettings({ showMinimap: !hud.settings.showMinimap }))}
            className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-medium flex items-center justify-between cursor-pointer shrink-0"
          >
            <span>Minimap</span>
            <span className={hud.settings.showMinimap ? 'text-[#22c55e] font-bold' : 'text-slate-400'}>
              {hud.settings.showMinimap ? 'On' : 'Off'}
            </span>
          </button>

          {/* 3D Scale Profile Selector: Spherical (default) vs Proportional */}
          <div
            data-testid="scale-profile-setting"
            className="w-full px-3.5 py-1.5 rounded-none bg-[#162235] text-[10.5px] font-medium flex flex-col gap-1 shrink-0"
          >
            <span className="text-slate-300 text-[9.5px] font-semibold">3D Scale</span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="scale-option-unified"
                aria-pressed={hud.settings.scaleProfile === 'unified'}
                {...scrollTap(() => onUpdateSettings({ scaleProfile: 'unified' }))}
                className={`h-[22px] px-3 rounded-none text-[10px] font-semibold transition-colors cursor-pointer ${
                  hud.settings.scaleProfile === 'unified'
                    ? 'bg-[#38bdf8] text-slate-950'
                    : 'bg-[#0e1726] text-slate-300 hover:bg-[#1d2e47] hover:text-white'
                }`}
              >
                Spherical
              </button>
              <button
                type="button"
                data-testid="scale-option-proportional"
                aria-pressed={hud.settings.scaleProfile === 'proportional'}
                {...scrollTap(() => onUpdateSettings({ scaleProfile: 'proportional' }))}
                className={`h-[22px] px-3 rounded-none text-[10px] font-semibold transition-colors cursor-pointer ${
                  hud.settings.scaleProfile === 'proportional'
                    ? 'bg-[#38bdf8] text-slate-950'
                    : 'bg-[#0e1726] text-slate-300 hover:bg-[#1d2e47] hover:text-white'
                }`}
              >
                Proportional
              </button>
            </div>
          </div>

          {/* Aim Camera Mode: 2 options (Classic, Modern) */}
          <div
            data-testid="aim-camera-setting"
            className="w-full px-3.5 py-1.5 rounded-none bg-[#162235] text-[10.5px] font-medium flex flex-col gap-1 shrink-0"
          >
            <div className="flex items-center justify-between">
              <span className="text-slate-300 text-[9.5px] font-semibold">Aim Camera Mode</span>
              <span className="font-mono-num text-[9.5px] text-[#38bdf8]">
                {hud.settings.aimCameraMode === 'sync' ? 'Modern' : 'Classic'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                data-testid="aim-cam-option-fixed"
                aria-pressed={hud.settings.aimCameraMode === 'fixed'}
                {...scrollTap(() => onUpdateSettings({ aimCameraMode: 'fixed' }))}
                className={`h-[22px] px-3 rounded-none text-[10px] font-semibold transition-colors cursor-pointer flex items-center justify-center ${
                  hud.settings.aimCameraMode === 'fixed'
                    ? 'bg-[#38bdf8] text-slate-950 font-bold shadow-sm'
                    : 'bg-[#0e1726] text-slate-300 hover:bg-[#1d2e47] hover:text-white'
                }`}
              >
                Classic
              </button>
              <button
                type="button"
                data-testid="aim-cam-option-sync"
                aria-pressed={hud.settings.aimCameraMode === 'sync'}
                {...scrollTap(() => onUpdateSettings({ aimCameraMode: 'sync' }))}
                className={`h-[22px] px-3 rounded-none text-[10px] font-semibold transition-colors cursor-pointer flex items-center justify-center ${
                  hud.settings.aimCameraMode === 'sync'
                    ? 'bg-[#38bdf8] text-slate-950 font-bold shadow-sm'
                    : 'bg-[#0e1726] text-slate-300 hover:bg-[#1d2e47] hover:text-white'
                }`}
              >
                Modern
              </button>
            </div>
          </div>

          {hud.mode === 'sandbox' && (
            <div className="flex flex-col gap-1 pt-1.5 border-t border-white/10 shrink-0">
              <span className="text-[9.5px] font-bold text-amber-300 px-1">SANDBOX COMMANDS</span>
              <button
                type="button"
                {...scrollTap(() => onSandboxLevelUp?.())}
                className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-medium flex items-center justify-between cursor-pointer"
              >
                <span>Level Up</span>
              </button>
              <button
                type="button"
                {...scrollTap(() => onSandboxCycleTank?.())}
                className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-medium flex items-center justify-between cursor-pointer"
              >
                <span>Next Tank</span>
              </button>
              <button
                type="button"
                {...scrollTap(() => onSandboxToggleGodMode?.())}
                className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#1d2e47] text-[10.5px] font-medium flex items-center justify-between cursor-pointer"
              >
                <span>God Mode</span>
                <span className={hud.godMode ? 'text-[#22c55e] font-bold' : 'text-slate-400'}>
                  {hud.godMode ? 'On' : 'Off'}
                </span>
              </button>
              <button
                type="button"
                {...scrollTap(() => onSandboxSuicide?.())}
                className="w-full min-h-[25px] px-3.5 py-1 rounded-none bg-[#162235] hover:bg-[#ef4444]/20 text-[10.5px] font-medium flex items-center justify-between cursor-pointer"
              >
                <span>Suicide</span>
              </button>
            </div>
          )}

          <button
            type="button"
            {...scrollTap(() => {
              setSettingsOpen(false);
              onPause();
            })}
            className="w-full min-h-[27px] mt-auto px-3.5 py-1 rounded-none bg-[#1d2e47] hover:bg-[#273d5e] text-[10.5px] font-bold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
          >
            <Pause className="w-3 h-3" />
            <span>Pause Game</span>
          </button>
        </div>
      )}

      {/* Right Side: Borderless Vertical Tank Selection Column starting 32px above the Fire button (48+64+32 = 144px from bottom) */}
      {hasUpgrades && (
        <div
          data-testid="tank-selector-column"
          className="pointer-events-auto fixed bottom-[144px] right-[8px] flex flex-col items-end gap-[4px] max-h-[calc(100vh-192px)] overflow-y-auto"
        >
          {hud.availableUpgrades.map((t) => (
            <button
              key={t.id}
              type="button"
              {...scrollTap(() => onUpgradeTank(t.id))}
              className="border-0 px-2.5 py-1 rounded bg-[#0d1522]/78 hover:bg-[#00B2E1] hover:text-[#041421] text-white text-[11px] font-semibold text-right whitespace-nowrap transition-colors cursor-pointer shrink-0"
            >
              {t.name}
            </button>
          ))}
        </div>
      )}

      {/* Auto-opening 2x4 Skill Upgrade Window: 8px above Health Bar (bottom: 32px), 4px padding around 8 uniform squares */}
      {hud.skillPoints > 0 && (
        <div
          data-testid="skill-upgrade-window"
          className="pointer-events-auto fixed bottom-[32px] left-1/2 -translate-x-1/2 bg-[#0d1522]/90 rounded p-[4px] shadow-xl flex"
        >
          <div className="grid grid-cols-4 gap-[4px]">
            {STAT_DISPLAY_ORDER.map((idx) => {
              const fallbackLabel = STAT_LABELS_EN[idx];
              const label = hud.statNames[idx] ?? fallbackLabel;
              const val = hud.stats[idx] ?? 0;
              const max = hud.statMaxes[idx] ?? 7;
              const canBuy = val < max;
              const [topWord, bottomWord] = label.split(' ');
              const fillPct = max > 0 ? Math.min(100, (val / max) * 100) : 0;
              return (
                <button
                  key={`${idx}-${label}`}
                  type="button"
                  disabled={!canBuy}
                  {...instantTap(() => {
                    if (canBuy) onUpgradeStat(idx);
                  })}
                  aria-label={`${label} (${val}/${max})`}
                  className={`relative h-[20px] min-h-[20px] px-[2px] py-0 border-0 rounded-[2px] flex flex-col items-center justify-center text-center overflow-hidden transition-colors ${
                    canBuy
                      ? 'bg-[#17253b] hover:bg-[#213554] text-white cursor-pointer'
                      : 'bg-[#0b111b]/80 text-slate-400 opacity-60 cursor-default'
                  }`}
                >
                  <span className="text-[8px] leading-[9px] font-semibold whitespace-nowrap">
                    {topWord}
                  </span>
                  {bottomWord && (
                    <span className="text-[8px] leading-[9px] font-semibold whitespace-nowrap">
                      {bottomWord}
                    </span>
                  )}
                  <span
                    aria-hidden="true"
                    className="absolute left-0 bottom-0 h-[2px] transition-[width] duration-150"
                    style={{
                      width: `${fillPct}%`,
                      backgroundColor: STAT_COLORS[idx],
                    }}
                  />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Bottom-Center Health Bar (bottom: 16px, 128x8) + Raw Values: HP left, Score right (4px gap, 8px font) */}
      <div
        data-testid="health-bar-row"
        className="fixed bottom-[16px] left-1/2 -translate-x-1/2 w-[128px] h-[8px] pointer-events-none"
      >
        {hud.settings.rawValues && (
          <div
            data-testid="health-bar-left-text"
            className="absolute right-[132px] top-1/2 -translate-y-1/2 text-[8px] leading-none font-mono-num font-bold text-white whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
          >
            {hud.hp}/{hud.maxHp}
          </div>
        )}
        <div
          data-testid="health-bar"
          className="w-[128px] h-[8px] rounded-full bg-slate-900/85 overflow-hidden shadow-md"
        >
          <div
            className="h-full transition-[width] duration-100"
            style={{
              width: `${hpPct}%`,
              backgroundColor: hpPct > 35 ? '#22c55e' : '#ef4444',
            }}
          />
        </div>
        {hud.settings.rawValues && (
          <div
            data-testid="health-bar-right-text"
            className="absolute left-[132px] top-1/2 -translate-y-1/2 text-[8px] leading-none font-mono-num font-bold text-white whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
          >
            Score: {rawScoreInt}
          </div>
        )}
      </div>

      {/* Bottom-Center EXP Bar (bottom: 4px, 4px gap below Health Bar, 128x8) + Raw Values: EXP left, Kills right (4px gap, 8px font) */}
      <div
        data-testid="exp-bar-row"
        className="fixed bottom-[4px] left-1/2 -translate-x-1/2 w-[128px] h-[8px] pointer-events-none"
      >
        {hud.settings.rawValues && (
          <div
            data-testid="exp-bar-left-text"
            className="absolute right-[132px] top-1/2 -translate-y-1/2 text-[8px] leading-none font-mono-num font-bold text-white whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
          >
            {rawExpText}
          </div>
        )}
        <div
          data-testid="exp-bar"
          className="w-[128px] h-[8px] rounded-full bg-slate-900/85 overflow-hidden shadow-md"
        >
          <div
            className="h-full bg-[#facc15] transition-[width] duration-150"
            style={{ width: `${expPct}%` }}
          />
        </div>
        {hud.settings.rawValues && (
          <div
            data-testid="exp-bar-right-text"
            className="absolute left-[132px] top-1/2 -translate-y-1/2 text-[8px] leading-none font-mono-num font-bold text-white whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]"
          >
            Kills: {hud.kills}
          </div>
        )}
      </div>
    </div>
  );
};
