import { crateFootprint, footprintsOverlap } from './cratePlacement.js';
import { getEvaporatorSpec } from '../config/evaporators.js';

const EPSILON = 0.001;

export function volumesOverlap(first, firstSpec, second, secondSpec) {
  return first.position.y < second.position.y + secondSpec.t - EPSILON &&
    second.position.y < first.position.y + firstSpec.t - EPSILON &&
    footprintsOverlap(first.position, crateFootprint(firstSpec, first.rotation_y_deg),
      second.position, crateFootprint(secondSpec, second.rotation_y_deg));
}

export function evaporatorPlacement(point, normal, room, spec, evaporators, crates, crateSpecs) {
  // Bagian kipas (+Z pada model) selalu menghadap ke tengah ruangan.
  if (normal.z > 0.5) return null; // Lindungi akses pintu di dinding depan.

  const sideWall = Math.abs(normal.x) > 0.5;
  const wallLength = sideWall ? room.l : room.p;
  const wallDepth = sideWall ? room.p : room.l;
  const limit = (wallLength - spec.p) / 2;
  const coordinate = sideWall ? point.z : point.x;
  const aligned = Math.max(-limit, Math.min(limit, Math.round(coordinate / 0.05) * 0.05));
  const rotationY = sideWall ? (normal.x < 0 ? 90 : 270) : 0;
  const x = sideWall ? normal.x * (room.p - spec.l) / 2 : aligned;
  const z = sideWall ? aligned : -(room.l - spec.l) / 2;
  const y = +(room.t - spec.t).toFixed(3);

  const placement = {
    x, y, z, rotationY, topY: room.t,
    valid: wallLength >= spec.p && wallDepth >= spec.l && room.t >= spec.t,
  };
  if (!placement.valid) return { ...placement, reason: 'Dinding terlalu kecil untuk evaporator.' };

  const candidate = { position: { x, y, z }, rotation_y_deg: rotationY };
  if (
    evaporators.some((evaporator) => volumesOverlap(candidate, spec, evaporator, getEvaporatorSpec(evaporator.type))) ||
    crates.some((crate) => volumesOverlap(candidate, spec, crate, crateSpecs[crate.type]))
  ) {
    return { ...placement, valid: false, reason: 'Area evaporator bertabrakan dengan objek lain.' };
  }

  return placement;
}

export function crateHitsEvaporator(placement, crateSpec, evaporators) {
  const crate = { position: placement, rotation_y_deg: placement.rotationY };
  return evaporators.some((evaporator) => volumesOverlap(crate, crateSpec, evaporator, getEvaporatorSpec(evaporator.type)));
}

// Dinding pemasangan ditentukan oleh rotasi; sesuaikan kembali bila dimensi ABF berubah.
export function alignMountedEvaporator(unit, room) {
  const spec = getEvaporatorSpec(unit.type);
  const rotation = unit.rotation_y_deg;
  const side = rotation === 90 || rotation === 270;
  const limit = (side ? room.l : room.p) / 2 - spec.p / 2;
  const clamp = (value) => Math.max(-Math.max(0, limit), Math.min(Math.max(0, limit), value));
  const x = side ? (rotation === 90 ? -1 : 1) * (room.p - spec.l) / 2 : clamp(unit.position.x);
  const z = side ? clamp(unit.position.z) : -(room.l - spec.l) / 2;
  return { ...unit, position: { x: +x.toFixed(4), y: +(room.t - spec.t).toFixed(4), z: +z.toFixed(4) } };
}
