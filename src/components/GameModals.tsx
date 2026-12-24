import React from 'react';
import { Home, Play, RotateCcw } from 'lucide-react';
import { HudSnapshot } from '../game/engine';

interface GameModalsProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const GameModals: React.FC<GameModalsProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  if (hud.phase !== 'paused' && hud.phase !== 'gameover') return null;

  const isGameOver = hud.phase === 'gameover';
  const isVictory = isGameOver && hud.outcome === 'victory';

  return (
    <div className="fixed inset-0 z-30 bg-[#050910]/80 flex items-center justify-center p-3 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className={`w-full max-w-sm rounded-xl bg-[#0e1726]/96 border p-4 sm:p-5 shadow-2xl ${
          isVictory ? 'border-[#38bdf8]/60' : 'border-white/20'
        }`}
      >
        <h2
          id="modal-title"
          className={`font-display text-xl sm:text-2xl font-bold text-center leading-tight ${
            isVictory ? 'text-[#38bdf8]' : 'text-white'
          }`}
        >
          {isVictory
            ? 'VICTORY! ARENA DOMINATED'
            : isGameOver
              ? 'TANK DESTROYED'
              : 'GAME PAUSED'}
        </h2>
        <p className="text-[11px] text-slate-400 text-center mt-0.5">
          {hud.tankName} · Level {hud.level}
        </p>

        {/* Stat tiles */}
        <div className="grid grid-cols-2 gap-1.5 my-3.5">
          <div className="rounded-lg bg-[#162235] border border-white/10 p-2">
            <div className="text-[10px] text-slate-400">Score</div>
            <div className="font-mono-num text-base font-bold text-white mt-0.5">
              {Math.floor(hud.score)}
            </div>
          </div>
          <div className="rounded-lg bg-[#162235] border border-white/10 p-2">
            <div className="text-[10px] text-slate-400">Best</div>
            <div className="font-mono-num text-base font-bold text-[#38bdf8] mt-0.5">
              {Math.floor(hud.bestScore)}
            </div>
          </div>
          <div className="rounded-lg bg-[#162235] border border-white/10 p-2">
            <div className="text-[10px] text-slate-400">Kills</div>
            <div className="font-mono-num text-base font-bold text-white mt-0.5">
              {hud.kills}
            </div>
          </div>
          <div className="rounded-lg bg-[#162235] border border-white/10 p-2">
            <div className="text-[10px] text-slate-400">Time</div>
            <div className="font-mono-num text-base font-bold text-white mt-0.5">
              {hud.survivalSeconds}s
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-1.5">
          {!isGameOver && (
            <button
              type="button"
              onClick={onResume}
              className="w-full min-h-[42px] px-3 py-2 rounded-lg bg-[#00B2E1] hover:bg-[#22c8f5] text-[#041421] font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>RESUME</span>
            </button>
          )}
          <button
            type="button"
            data-start={isGameOver ? 'true' : undefined}
            onClick={onRestart}
            className={`w-full min-h-[42px] px-3 py-2 rounded-lg font-display font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer shadow-md ${
              isGameOver
                ? 'bg-[#00B2E1] hover:bg-[#22c8f5] text-[#041421]'
                : 'bg-[#17253b] hover:bg-[#1e314e] text-white border border-white/15'
            }`}
          >
            <RotateCcw className="w-4 h-4" />
            <span>PLAY AGAIN</span>
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg bg-transparent hover:bg-white/5 text-slate-300 border border-white/10 text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Main Menu</span>
          </button>
        </div>
      </div>
    </div>
  );
};
