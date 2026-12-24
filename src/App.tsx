/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Diep3DEngine, GameStatePhase, HudSnapshot } from './game/engine';
import { GameMode, STAT_LABELS_EN } from './game/rules';
import { DEFAULT_HULL_MODEL } from './game/hullModels';
import { soundEngine } from './game/audio';
import { EntryScreen } from './components/EntryScreen';
import { GameHud } from './components/GameHud';
import { MobileControls } from './components/MobileControls';
import { GameModals } from './components/GameModals';

const INITIAL_HUD: HudSnapshot = {
  phase: 'title',
  mode: 'ffa',
  outcome: 'none',
  playerName: 'Commander',
  playerTeam: 'none',
  score: 0,
  bestScore: 0,
  level: 1,
  levelExp: 0,
  levelExpMax: 4,
  levelProgress: 0,
  hp: 50,
  maxHp: 50,
  kills: 0,
  tankId: 0,
  tankName: 'Tank',
  stats: [0, 0, 0, 0, 0, 0, 0, 0],
  statNames: [...STAT_LABELS_EN],
  statMaxes: [7, 7, 7, 7, 7, 7, 7, 7],
  skillPoints: 0,
  availableUpgrades: [],
  autoAim: false,
  autoFire: false,
  autoSpin: false,
  godMode: false,
  settings: {
    showGrid: true,
    darkMode: false,
    rawValues: false,
    showMinimap: true,
    cameraDistance: 1,
    scaleProfile: 'unified',
    aimCameraMode: 'fixed',
    hullModel: DEFAULT_HULL_MODEL,
  },
  bossActive: null,
  dominators: [],
  motherships: [],
  teamCounts: [],
  aliveCount: 0,
  arenaState: 'open',
  notifications: [],
  survivalSeconds: 0,
  minimapEntities: {
    playerX: 0,
    playerZ: 0,
    playerYaw: 0,
    playerTeam: 'none',
    arenaHalf: 184,
    bots: [],
    boss: null,
    alphas: [],
    blocks: [],
    bases: [],
    dominators: [],
  },
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Diep3DEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [phase, setPhase] = useState<GameStatePhase>('title');
  const [mode, setMode] = useState<GameMode>('ffa');
  const [playerName, setPlayerName] = useState('Commander');
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showMobileControls, setShowMobileControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.innerWidth < 900 ||
      window.matchMedia?.('(pointer: coarse)').matches ||
      'ontouchstart' in window
    );
  });

  // Track responsive touch/mobile layout
  useEffect(() => {
    const updateMobileFlag = () => {
      const mobile =
        window.innerWidth < 900 ||
        window.matchMedia?.('(pointer: coarse)').matches ||
        'ontouchstart' in window;
      setShowMobileControls(mobile);
    };
    window.addEventListener('resize', updateMobileFlag);
    window.addEventListener('orientationchange', updateMobileFlag);
    return () => {
      window.removeEventListener('resize', updateMobileFlag);
      window.removeEventListener('orientationchange', updateMobileFlag);
    };
  }, []);

  // Track browser fullscreen state
  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        const el = document.documentElement;
        if (el.requestFullscreen) {
          await el.requestFullscreen();
          setIsFullscreen(true);
        }
      } else if (document.exitFullscreen) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Fallback if iframe/browser blocks Fullscreen API
      setIsFullscreen((prev) => !prev);
    }
  }, []);

  // Mount Three.js engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new Diep3DEngine(
      container,
      (snapshot) => setHud(snapshot),
      (nextPhase) => setPhase(nextPhase)
    );
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    const paramMode = params.get('mode');
    const validModes: GameMode[] = ['ffa', '2tdm', '4tdm', 'domination', 'tag', 'maze', 'sandbox', 'mothership', 'survival'];
    const resolvedMode: GameMode = validModes.includes(paramMode as GameMode)
      ? (paramMode as GameMode)
      : 'ffa';
    if (paramMode && validModes.includes(paramMode as GameMode)) {
      setMode(resolvedMode);
    }
    if (params.get('autostart') === '1') {
      setMode(resolvedMode);
      engine.startGame(resolvedMode, 'Commander');
    } else {
      document.body.dataset.state = 'title';
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    engineRef.current?.startGame(mode, playerName);
  }, [mode, playerName]);

  const handleToggleMute = useCallback(() => {
    soundEngine.unlock();
    const m = soundEngine.toggleMute();
    setMuted(m);
  }, []);

  // Keyboard shortcut [M] for mute
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyM') {
        handleToggleMute();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleToggleMute]);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#111824] touch-surface">
      {/* Isolated WebGL canvas container */}
      <div ref={mountRef} className="fixed inset-0 z-0 touch-surface" />

      {phase === 'title' && (
        <EntryScreen
          mode={mode}
          onModeChange={setMode}
          hullModel={hud.settings.hullModel}
          onHullModelChange={(hullModel) => engineRef.current?.updateSettings({ hullModel })}
          playerName={playerName}
          onPlayerNameChange={setPlayerName}
          bestScore={hud.bestScore}
          isFullscreen={isFullscreen}
          onToggleFullscreen={handleToggleFullscreen}
          onStart={handleStart}
        />
      )}

      {phase === 'playing' && (
        <>
          {showMobileControls && (
            <MobileControls
              onJoystickMove={(x, y) => engineRef.current?.setTouchJoystick(x, y)}
              onAimDelta={(dx, dy) => engineRef.current?.triggerTouchAimDelta(dx, dy)}
              onFireChange={(f) => engineRef.current?.setTouchFiring(f)}
              onAimJoystick={(x, y, active) => engineRef.current?.setTouchAimJoystick(x, y, active)}
            />
          )}
          <GameHud
            hud={hud}
            muted={muted}
            isFullscreen={isFullscreen}
            onToggleMute={handleToggleMute}
            onToggleFullscreen={handleToggleFullscreen}
            onToggleAutoAim={() => engineRef.current?.toggleAutoAim()}
            onToggleAutoFire={() => engineRef.current?.toggleAutoFire()}
            onToggleAutoSpin={() => engineRef.current?.toggleAutoSpin()}
            onUpdateSettings={(partial) => engineRef.current?.updateSettings(partial)}
            onPause={() => engineRef.current?.togglePause()}
            onUpgradeStat={(idx) => engineRef.current?.upgradeStat(idx)}
            onUpgradeTank={(id) => engineRef.current?.upgradeTank(id)}
            onSandboxLevelUp={() => engineRef.current?.sandboxLevelUp()}
            onSandboxCycleTank={() => engineRef.current?.sandboxCycleTank(-1)}
            onSandboxSelectTank={(id) => engineRef.current?.sandboxSelectTank(id)}
            onSandboxToggleGodMode={() => engineRef.current?.sandboxToggleGodMode()}
            onSandboxSuicide={() => engineRef.current?.sandboxSuicide()}
          />
        </>
      )}

      <GameModals
        hud={hud}
        onResume={() => engineRef.current?.togglePause()}
        onRestart={handleStart}
        onReturnTitle={() => engineRef.current?.returnToTitle()}
      />
    </main>
  );
}
