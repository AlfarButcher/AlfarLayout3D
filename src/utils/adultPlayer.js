import { Vector3 } from 'three';
import { getDoorLayout } from './roomLayout.js';

export const PLAYER_SIZE = { height: 1.70, width: 0.50, depth: 0.30 };
const CONTACT_TOLERANCE = 0.001;

// Separating axis test: persegi panjang tubuh yang berotasi melawan AABB objek.
export function playerIntersectsObstacle(position, yaw, obstacle) {
  if (obstacle.min.y >= PLAYER_SIZE.height - CONTACT_TOLERANCE || obstacle.max.y <= 0) return false;
  const halfWidth = PLAYER_SIZE.width / 2;
  const halfDepth = PLAYER_SIZE.depth / 2;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const ac = Math.abs(c), as = Math.abs(s);
  const bx = (obstacle.max.x - obstacle.min.x) / 2;
  const bz = (obstacle.max.z - obstacle.min.z) / 2;
  const dx = (obstacle.max.x + obstacle.min.x) / 2 - position.x;
  const dz = (obstacle.max.z + obstacle.min.z) / 2 - position.z;

  return Math.abs(dx) < bx + halfWidth * ac + halfDepth * as - CONTACT_TOLERANCE &&
    Math.abs(dz) < bz + halfWidth * as + halfDepth * ac - CONTACT_TOLERANCE &&
    Math.abs(dx * c - dz * s) < halfWidth + bx * ac + bz * as - CONTACT_TOLERANCE &&
    Math.abs(dx * s + dz * c) < halfDepth + bx * as + bz * ac - CONTACT_TOLERANCE;
}

function bodyExtents(yaw) {
  const c = Math.abs(Math.cos(yaw)), s = Math.abs(Math.sin(yaw));
  return {
    x: PLAYER_SIZE.width / 2 * c + PLAYER_SIZE.depth / 2 * s,
    z: PLAYER_SIZE.width / 2 * s + PLAYER_SIZE.depth / 2 * c,
  };
}

export function canStand(position, yaw, room, obstacles) {
  const extent = bodyExtents(yaw);
  return PLAYER_SIZE.height <= room.t &&
    Math.abs(position.x) + extent.x <= room.p / 2 + CONTACT_TOLERANCE &&
    Math.abs(position.z) + extent.z <= room.l / 2 + CONTACT_TOLERANCE &&
    !obstacles.some((obstacle) => playerIntersectsObstacle(position, yaw, obstacle));
}

export function playerCameraObstacle(position, yaw) {
  const extent = bodyExtents(yaw);
  return {
    min: new Vector3(position.x - extent.x, 0, position.z - extent.z),
    max: new Vector3(position.x + extent.x, PLAYER_SIZE.height, position.z + extent.z),
  };
}

export function entranceSpawn(room, obstacles) {
  const { centerX, width: doorWidth } = getDoorLayout(room);
  const facing = Math.PI;

  // Mulai dari ambang pintu, berjalan ke dalam hingga posisi yang cukup untuk kamera TPP.
  for (const sideways of [false, true]) {
    const yaw = facing + (sideways ? Math.PI / 2 : 0);
    const extent = bodyExtents(yaw);
    if (extent.x * 2 > doorWidth) continue;

    const available = doorWidth / 2 - extent.x;
    for (const offset of [0, -available / 2, available / 2]) {
      let spawn = null;
      for (let inside = extent.z + 0.015; inside <= 0.95; inside += 0.05) {
        const position = new Vector3(centerX + offset, 0, room.l / 2 - inside);
        if (!canStand(position, yaw, room, obstacles)) break;
        spawn = position;
      }
      if (spawn) return { position: spawn, yaw, facing, sideways };
    }
  }

  return null;
}

export function walkAdult(position, yaw, facing, sideways, cameraForward, keys, seconds, room, obstacles, stand = canStand) {
  const forward = cameraForward.clone();
  forward.y = 0;
  if (forward.lengthSq() < 1e-8) forward.set(Math.sin(facing), 0, Math.cos(facing));
  forward.normalize();
  const right = new Vector3(-forward.z, 0, forward.x);
  const delta = new Vector3()
    .addScaledVector(forward, Number(keys.has('KeyW')) - Number(keys.has('KeyS')))
    .addScaledVector(right, Number(keys.has('KeyD')) - Number(keys.has('KeyA')));

  if (delta.lengthSq() === 0) return { position, yaw, facing, moved: false, blocked: false };

  const desiredFacing = Math.atan2(forward.x, forward.z);
  const desiredYaw = desiredFacing + (sideways ? Math.PI / 2 : 0);
  if (stand(position, desiredYaw, room, obstacles)) {
    yaw = desiredYaw;
    facing = desiredFacing;
  }

  const speed = sideways ? 1.4 : 2.2;
  delta.normalize().multiplyScalar(speed * Math.min(seconds, 0.05));
  const next = position.clone().add(delta);

  if (stand(next, yaw, room, obstacles)) {
    return { position: next, yaw, facing, moved: next.distanceToSquared(position) > 1e-9, blocked: false };
  }

  // Slide di sepanjang batas keranjang atau tembok jika arah diagonal terhalang.
  const slideX = new Vector3(next.x, 0, position.z);
  const slideZ = new Vector3(position.x, 0, next.z);
  const candidates = [slideX, slideZ].filter((candidate) => stand(candidate, yaw, room, obstacles));
  const slide = candidates.sort((a, b) => b.distanceToSquared(position) - a.distanceToSquared(position))[0] ?? position;
  return { position: slide, yaw, facing, moved: slide.distanceToSquared(position) > 1e-9, blocked: true };
}
