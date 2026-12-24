import { DEFAULT_EVAPORATOR_TYPE, EVAPORATOR_SPECS } from '../config/evaporators.js';

const STORAGE_PREFIX = 'alfar-layout:v1:';
const VIEW_KEY = STORAGE_PREFIX + 'view';

function readJson(key, storage) {
  try {
    const value = (storage ?? globalThis.localStorage).getItem(key);
    return value ? JSON.parse(value) : null;
  } catch (error) {
    console.warn('Layout lokal tidak dapat dibaca.', error);
    return null;
  }
}

function writeJson(key, value, storage) {
  try {
    (storage ?? globalThis.localStorage).setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn('Layout lokal tidak dapat disimpan.', error);
    return false;
  }
}

export function saveRoomLayout(roomKey, items, nextId, storage, evaporators = []) {
  return writeJson(STORAGE_PREFIX + roomKey, { items, nextId, evaporators }, storage);
}

export function loadRoomLayout(roomKey, specs, storage) {
  const saved = readJson(STORAGE_PREFIX + roomKey, storage);
  if (!Array.isArray(saved?.items)) return { items: [], nextId: 1, saved: false, evaporators: null };

  const ids = new Set();
  const items = [];

  for (const crate of saved.items) {
    if (
      !crate || !Object.hasOwn(specs, crate.type) ||
      !Number.isSafeInteger(crate.id) || crate.id < 1 || ids.has(crate.id) ||
      !crate.position || ![crate.position.x, crate.position.y, crate.position.z, crate.topY].every(Number.isFinite) ||
      !Number.isSafeInteger(crate.layer) || crate.layer < 1 ||
      !/^#[0-9a-f]{6}$/i.test(crate.color) ||
      ![0, 90, 180, 270].includes(crate.rotation_y_deg ?? 0)
    ) continue;

    ids.add(crate.id);
    items.push({ ...crate, rotation_y_deg: crate.rotation_y_deg ?? 0 });
  }

  const nextAvailableId = items.reduce((next, crate) => Math.max(next, crate.id + 1), 1);
  // null membedakan layout lama (masih memakai evaporator tetap) dari layout yang sengaja kosong.
  const evaporatorIds = new Set();
  const evaporators = Array.isArray(saved.evaporators) ? saved.evaporators.filter((unit) => {
    if (!unit || !Number.isSafeInteger(unit.id) || unit.id < 1 || evaporatorIds.has(unit.id) ||
      !unit.position || ![unit.position.x, unit.position.y, unit.position.z].every(Number.isFinite) ||
      ![0, 90, 270].includes(unit.rotation_y_deg) ||
      !Object.hasOwn(EVAPORATOR_SPECS, unit.type ?? DEFAULT_EVAPORATOR_TYPE)) return false;
    evaporatorIds.add(unit.id);
    return true;
  }).map((unit) => ({ ...unit, type: unit.type ?? DEFAULT_EVAPORATOR_TYPE })) : null;

  return {
    items,
    evaporators,
    nextId: Number.isSafeInteger(saved.nextId) ? Math.max(saved.nextId, nextAvailableId) : nextAvailableId,
    saved: true,
  };
}

export function saveView(roomKey, step, storage) {
  return writeJson(VIEW_KEY, { roomKey, step }, storage);
}

export function loadView(storage) {
  return readJson(VIEW_KEY, storage);
}
