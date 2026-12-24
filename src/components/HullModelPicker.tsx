import React, { useEffect, useRef } from 'react';
import { Check, X } from 'lucide-react';
import { HullModelId, TANK_HULL_MODELS, getHullModelSpec } from '../game/hullModels';

export function HullPickerGlyph({ active }: { active: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className="w-5 h-5 shrink-0"
      aria-hidden="true"
    >
      <polygon
        points="4,12 7,7 17,7 21,12"
        fill={active ? '#0f172a' : '#94a3b8'}
      />
      <rect
        x="3"
        y="13"
        width="18"
        height="5"
        rx="2.5"
        fill={active ? '#041421' : '#0f172a'}
        stroke={active ? '#041421' : '#00B2E1'}
        strokeWidth="1.6"
      />
      <circle cx="7" cy="15.5" r="1.1" fill={active ? '#38bdf8' : '#e2e8f0'} />
      <circle cx="12" cy="15.5" r="1.1" fill={active ? '#38bdf8' : '#e2e8f0'} />
      <circle cx="17" cy="15.5" r="1.1" fill={active ? '#38bdf8' : '#e2e8f0'} />
    </svg>
  );
}

export function HullSideProfileSvg({ id, active }: { id: HullModelId; active: boolean }) {
  const hullFill = active ? '#475569' : '#334155';
  const secFill = active ? '#64748b' : '#475569';
  const trackStroke = active ? '#38bdf8' : '#94a3b8';
  const trackFill = '#0f172a';
  const accent = active ? '#00B2E1' : '#38bdf8';

  switch (id) {
    case 'bunker':
      return (
        <svg viewBox="0 0 88 38" className="w-full h-9" aria-hidden="true">
          <polygon points="10,24 14,12 68,12 74,24" fill={hullFill} />
          <rect x="6" y="7" width="4" height="10" fill={secFill} />
          <polygon points="71,19 82,25 80,32 70,29" fill={secFill} />
          <rect x="14" y="21" width="56" height="6" fill={secFill} />
          <rect x="16" y="25" width="52" height="9" rx="4" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          {[22, 32, 42, 52, 62].map((cx) => (
            <circle key={cx} cx={cx} cy="29.5" r="2.2" fill="#94a3b8" />
          ))}
        </svg>
      );
    case 'lynx':
      return (
        <svg viewBox="0 0 88 38" className="w-full h-9" aria-hidden="true">
          <polygon points="8,7 19,7 17,15 10,15" fill={secFill} />
          <polygon points="14,22 20,10 66,10 76,20 71,24" fill={hullFill} />
          <line x1="28" y1="22" x2="25" y2="28" stroke={secFill} strokeWidth="2.2" />
          <line x1="44" y1="22" x2="44" y2="28" stroke={secFill} strokeWidth="2.2" />
          <line x1="60" y1="22" x2="63" y2="28" stroke={secFill} strokeWidth="2.2" />
          <polygon points="14,26 22,22 66,22 75,26 70,34 18,34" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          {[24, 37, 51, 64].map((cx) => (
            <circle key={cx} cx={cx} cy="29.5" r="2.5" fill="#cbd5e1" />
          ))}
          <rect x="70" y="16" width="5" height="2" fill={accent} />
        </svg>
      );
    case 'mammoth':
      return (
        <svg viewBox="0 0 88 38" className="w-full h-9" aria-hidden="true">
          <polygon points="12,18 20,10 68,10 76,18 70,22 18,22" fill={hullFill} />
          <rect x="38" y="20" width="12" height="5" fill={secFill} />
          <rect x="11" y="24" width="29" height="10" rx="4" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          <rect x="48" y="24" width="29" height="10" rx="4" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          {[17, 25, 34, 54, 63, 71].map((cx) => (
            <circle key={cx} cx={cx} cy="29" r="2.3" fill="#94a3b8" />
          ))}
        </svg>
      );
    case 'rhino':
      return (
        <svg viewBox="0 0 88 38" className="w-full h-9" aria-hidden="true">
          <polygon points="12,24 18,11 66,11 72,22" fill={hullFill} />
          <polygon points="14,19 64,19 78,24 75,15 10,16" fill={secFill} />
          <rect x="6" y="18" width="6" height="5" fill={accent} />
          <rect x="14" y="24" width="60" height="10" rx="4" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          {[21, 32, 44, 56, 67].map((cx) => (
            <circle key={cx} cx={cx} cy="29" r="2.4" fill="#94a3b8" />
          ))}
        </svg>
      );
    case 'stryker':
      return (
        <svg viewBox="0 0 88 38" className="w-full h-9" aria-hidden="true">
          <polygon points="10,23 16,11 64,11 76,20 71,24" fill={hullFill} />
          <path d="M 52 24 Q 63 14 75 24" fill="none" stroke={secFill} strokeWidth="2.5" />
          <rect x="10" y="24" width="38" height="10" rx="4" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          {[16, 26, 36, 43].map((cx) => (
            <circle key={cx} cx={cx} cy="29" r="2.2" fill="#94a3b8" />
          ))}
          <circle cx="64" cy="27.5" r="6.5" fill="#1e293b" stroke={secFill} strokeWidth="2" />
          <circle cx="64" cy="27.5" r="2.5" fill="#94a3b8" />
        </svg>
      );
    case 'scorpion':
      return (
        <svg viewBox="0 0 88 38" className="w-full h-9" aria-hidden="true">
          <polygon points="10,20 14,10 62,10 76,25 18,24" fill={hullFill} />
          <polygon points="44,20 78,24 72,27 44,23" fill={secFill} />
          <polygon points="10,20 18,16 68,25 75,30 68,34 15,34 10,26" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          <circle cx="17" cy="23" r="4" fill="#94a3b8" />
          {[28, 41, 54, 67].map((cx) => (
            <circle key={cx} cx={cx} cy="29.5" r="2.4" fill="#94a3b8" />
          ))}
        </svg>
      );
    case 'aegis':
      return (
        <svg viewBox="0 0 88 38" className="w-full h-9" aria-hidden="true">
          <polygon points="8,24 18,10 70,10 80,24 74,28 14,28" fill={hullFill} />
          <polygon points="22,10 28,7 60,7 66,10" fill={secFill} />
          <rect x="6" y="24" width="76" height="3.5" fill={secFill} />
          <rect x="16" y="26" width="56" height="8" rx="4" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          {[23, 35, 49, 63].map((cx) => (
            <circle key={cx} cx={cx} cy="30" r="2" fill="#94a3b8" />
          ))}
        </svg>
      );
    case 'goliath':
      return (
        <svg viewBox="0 0 88 38" className="w-full h-9" aria-hidden="true">
          <polygon points="10,24 14,10 66,10 76,22 72,26 12,26" fill={hullFill} />
          <line x1="12" y1="21" x2="4" y2="33" stroke={secFill} strokeWidth="3" />
          <rect x="14" y="25" width="60" height="9" rx="3.5" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          {[19, 28, 37, 46, 55, 64, 70].map((cx) => (
            <circle key={cx} cx={cx} cy="29.5" r="1.9" fill="#94a3b8" />
          ))}
        </svg>
      );
    case 'vanguard':
      return (
        <svg viewBox="0 0 88 38" className="w-full h-9" aria-hidden="true">
          <polygon points="14,20 20,10 66,10 76,19 68,23 18,23" fill={hullFill} />
          <rect x="26" y="19" width="7" height="7" fill={secFill} />
          <rect x="55" y="19" width="7" height="7" fill={secFill} />
          <rect x="13" y="24" width="62" height="10" rx="4" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          {[20, 31, 44, 57, 68].map((cx) => (
            <circle key={cx} cx={cx} cy="29" r="2.3" fill="#94a3b8" />
          ))}
        </svg>
      );
    case 'warden':
    default:
      return (
        <svg viewBox="0 0 88 38" className="w-full h-9" aria-hidden="true">
          <polygon points="11,23 16,10 62,10 76,20 72,24 14,24" fill={hullFill} />
          <polygon points="62,11 76,20 74,22 60,13" fill={accent} opacity="0.8" />
          <rect x="13" y="24" width="62" height="10" rx="4.5" fill={trackFill} stroke={trackStroke} strokeWidth="1.8" strokeDasharray="3 1.5" />
          {[20, 31, 43, 55, 67].map((cx) => (
            <circle key={cx} cx={cx} cy="29" r="2.4" fill="#94a3b8" />
          ))}
        </svg>
      );
  }
}

interface HullModelPickerModalProps {
  hullModel: HullModelId;
  onSelectHullModel: (id: HullModelId) => void;
  onClose: () => void;
}

export const HullModelPickerModal: React.FC<HullModelPickerModalProps> = ({
  hullModel,
  onSelectHullModel,
  onClose,
}) => {
  const activeHullSpec = getHullModelSpec(hullModel);
  const openedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  return (
    <div
      data-testid="hull-model-picker-modal"
      className="fixed inset-0 z-50 pointer-events-auto bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 overflow-y-auto"
      onMouseDown={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget && Date.now() - openedAtRef.current > 250) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tank Alt Gövde Modelleri"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[700px] rounded-none bg-[#0a111d]/95 border border-white/15 shadow-2xl p-3 sm:p-4 text-white"
      >
        <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-white/10">
          <div>
            <h2 className="font-display text-sm font-bold tracking-wider text-white">
              TANK ALT GÖVDE MODELLERİ
            </h2>
            <p className="text-[11px] text-slate-300 mt-0.5">
              Seçili: <span className="text-[#38bdf8] font-semibold">{activeHullSpec.code} · {activeHullSpec.name}</span> — Yalnızca paletler dokulu ve hareketlidir, kalan tüm gövde dokusuzdur.
            </p>
          </div>
          <button
            type="button"
            aria-label="Model seçiciyi kapat"
            onClick={onClose}
            className="w-7 h-7 rounded-none bg-white/5 hover:bg-white/15 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 mt-3">
          {TANK_HULL_MODELS.map((item) => {
            const active = item.id === hullModel;
            return (
              <button
                key={item.id}
                type="button"
                data-hull-option={item.id}
                aria-pressed={active}
                onClick={() => onSelectHullModel(item.id)}
                className={`rounded-none p-2 text-left flex flex-col gap-1 transition-colors cursor-pointer border relative ${
                  active
                    ? 'bg-[#00B2E1]/20 border-[#00B2E1] text-white'
                    : 'bg-black/40 hover:bg-black/65 border-white/10 hover:border-white/25 text-slate-200'
                }`}
              >
                <div className="flex items-center justify-between text-[10px] font-mono-num">
                  <span className={active ? 'text-[#38bdf8] font-bold' : 'text-slate-400'}>
                    {item.code}
                  </span>
                  {active && <Check className="w-3 h-3 text-[#38bdf8]" aria-hidden="true" />}
                </div>

                <div className="w-full py-0.5">
                  <HullSideProfileSvg id={item.id} active={active} />
                </div>

                <div className="text-[11px] font-bold leading-tight text-white truncate">
                  {item.name}
                </div>
                <div className="text-[9.5px] leading-tight text-slate-400 truncate">
                  {item.tag}
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-white/10">
          <span className="text-[10.5px] text-slate-400">
            Seçim yapıldığında tank modeli anlık olarak güncellenir.
          </span>
          <button
            type="button"
            data-hull-picker-done="true"
            onClick={onClose}
            className="h-7 px-3 rounded-none bg-[#00B2E1] hover:bg-[#22c8f5] text-[#041421] font-display font-bold text-xs tracking-wider cursor-pointer transition-colors"
          >
            TAMAM
          </button>
        </div>
      </div>
    </div>
  );
};
