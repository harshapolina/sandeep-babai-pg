/** Default monthly rent by flat / unit type (apartment model). */
const DEFAULT_UNIT_PRICES = {
  studio: 12000,
  '1bhk': 18000,
  '2bhk': 25000,
  '3bhk': 35000,
  '4bhk': 45000,
  penthouse: 60000,
  other: 20000,
};

/** @deprecated alias — kept so older callers still resolve */
const DEFAULT_SHARING_PRICES = DEFAULT_UNIT_PRICES;

const FLAT_TYPES = Object.keys(DEFAULT_UNIT_PRICES);

/** Map legacy PG sharing keys → closest flat type */
const LEGACY_SHARING_TO_FLAT = {
  single: 'studio',
  double: '1bhk',
  triple: '2bhk',
  quad: '3bhk',
  dorm: 'other',
};

function normalizeUnitPrices(raw = {}) {
  const out = { ...DEFAULT_UNIT_PRICES };
  for (const key of FLAT_TYPES) {
    if (raw[key] !== undefined && raw[key] !== null && raw[key] !== '') {
      const n = Number(raw[key]);
      if (Number.isFinite(n) && n >= 0) out[key] = n;
    }
  }
  // Accept legacy sharingPrices payloads if someone still posts them
  if (raw.single != null && raw.studio == null) {
    const n = Number(raw.single);
    if (Number.isFinite(n) && n >= 0) out.studio = n;
  }
  if (raw.double != null && raw['1bhk'] == null) {
    const n = Number(raw.double);
    if (Number.isFinite(n) && n >= 0) out['1bhk'] = n;
  }
  if (raw.triple != null && raw['2bhk'] == null) {
    const n = Number(raw.triple);
    if (Number.isFinite(n) && n >= 0) out['2bhk'] = n;
  }
  if (raw.quad != null && raw['3bhk'] == null) {
    const n = Number(raw.quad);
    if (Number.isFinite(n) && n >= 0) out['3bhk'] = n;
  }
  if (raw.dorm != null && raw.other == null) {
    const n = Number(raw.dorm);
    if (Number.isFinite(n) && n >= 0) out.other = n;
  }
  return out;
}

const normalizeSharingPrices = normalizeUnitPrices;

/** Map roomType / capacity → flat type key */
function unitKeyFromRoom({ roomType, capacity } = {}) {
  let type = String(roomType || '').toLowerCase().trim();
  if (LEGACY_SHARING_TO_FLAT[type]) type = LEGACY_SHARING_TO_FLAT[type];
  if (FLAT_TYPES.includes(type)) return type;
  const cap = Number(capacity) || 0;
  if (cap <= 1) return 'studio';
  if (cap === 2) return '1bhk';
  if (cap === 3) return '2bhk';
  if (cap === 4) return '3bhk';
  return 'other';
}

const sharingKeyFromRoom = unitKeyFromRoom;

function rentForUnit(orgOrPrices, roomLike = {}) {
  const prices =
    orgOrPrices?.settings?.unitPrices != null
      ? normalizeUnitPrices(orgOrPrices.settings.unitPrices)
      : orgOrPrices?.settings?.sharingPrices != null
        ? normalizeUnitPrices(orgOrPrices.settings.sharingPrices)
        : normalizeUnitPrices(orgOrPrices);
  const key = unitKeyFromRoom(roomLike);
  return prices[key] ?? prices.other ?? 0;
}

const rentForSharing = rentForUnit;

module.exports = {
  DEFAULT_UNIT_PRICES,
  DEFAULT_SHARING_PRICES,
  FLAT_TYPES,
  normalizeUnitPrices,
  normalizeSharingPrices,
  unitKeyFromRoom,
  sharingKeyFromRoom,
  rentForUnit,
  rentForSharing,
};
