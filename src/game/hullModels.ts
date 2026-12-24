export type HullModelId =
  | 'warden'
  | 'bunker'
  | 'lynx'
  | 'mammoth'
  | 'rhino'
  | 'stryker'
  | 'scorpion'
  | 'aegis'
  | 'goliath'
  | 'vanguard';

export interface TankHullModelSpec {
  id: HullModelId;
  code: string;
  name: string;
  tag: string;
  defaultAccentHex: number;
}

export const DEFAULT_HULL_MODEL: HullModelId = 'warden';

export const TANK_HULL_MODELS: readonly TankHullModelSpec[] = [
  {
    id: 'warden',
    code: '01',
    name: 'Warden MBT',
    tag: 'Eğimli Kompozit',
    defaultAccentHex: 0x334155,
  },
  {
    id: 'bunker',
    code: '02',
    name: 'Bastion Siege',
    tag: 'Dozer & Ağır Etek',
    defaultAccentHex: 0x334155,
  },
  {
    id: 'lynx',
    code: '03',
    name: 'Lynx Recon',
    tag: 'Yüksek Şasi & Fin',
    defaultAccentHex: 0x334155,
  },
  {
    id: 'mammoth',
    code: '04',
    name: 'Mammoth Quad',
    tag: '4 Bağımsız Palet',
    defaultAccentHex: 0x334155,
  },
  {
    id: 'rhino',
    code: '05',
    name: 'Rhino Twin',
    tag: 'Çift Ön Ponton',
    defaultAccentHex: 0x334155,
  },
  {
    id: 'stryker',
    code: '06',
    name: 'Stryker Half',
    tag: 'Ön Teker + Arka Palet',
    defaultAccentHex: 0x334155,
  },
  {
    id: 'scorpion',
    code: '07',
    name: 'Scorpion Rake',
    tag: 'Yüksek Arka Kule',
    defaultAccentHex: 0x334155,
  },
  {
    id: 'aegis',
    code: '08',
    name: 'Aegis Shell',
    tag: 'Fasetli Kaplumbağa',
    defaultAccentHex: 0x334155,
  },
  {
    id: 'goliath',
    code: '09',
    name: 'Goliath Long',
    tag: '6 Teker & Arka Destek',
    defaultAccentHex: 0x334155,
  },
  {
    id: 'vanguard',
    code: '10',
    name: 'Vanguard Pod',
    tag: 'Açık Kol Outrigger',
    defaultAccentHex: 0x334155,
  },
] as const;

const HULL_MODEL_SET = new Set<string>(TANK_HULL_MODELS.map((m) => m.id));

export function isValidHullModelId(value: unknown): value is HullModelId {
  return typeof value === 'string' && HULL_MODEL_SET.has(value);
}

export function getHullModelSpec(id: HullModelId): TankHullModelSpec {
  return TANK_HULL_MODELS.find((m) => m.id === id) ?? TANK_HULL_MODELS[0];
}

export function pickBotHullModel(seed: number): HullModelId {
  const idx = Math.abs(Math.floor(seed)) % TANK_HULL_MODELS.length;
  return TANK_HULL_MODELS[idx].id;
}
