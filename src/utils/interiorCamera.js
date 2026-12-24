import { Vector3, MathUtils } from 'three';
import { getDoorLayout } from './roomLayout.js';
import { crateFootprint } from './cratePlacement.js';

const WALL_MARGIN = 0.2;
const WALK_SPEED = 2.2;

function cameraClearance(camera, room) {
  // Lindungi seluruh near plane, termasuk sudutnya pada viewport ultrawide.
  const nearPlaneRadius = camera.near * Math.tan(MathUtils.degToRad(camera.fov / 2)) *
    Math.hypot(camera.aspect, 1);
  return Math.min(Math.max(WALL_MARGIN, nearPlaneRadius + 0.035), Math.min(room.p, room.l, room.t) / 2 - 0.05);
}

function clampToRoom(position, room, margin) {
  position.x = MathUtils.clamp(position.x, -room.p / 2 + margin, room.p / 2 - margin);
  position.y = MathUtils.clamp(position.y, margin, room.t - margin);
  position.z = MathUtils.clamp(position.z, -room.l / 2 + margin, room.l / 2 - margin);
  return position;
}

export function cameraObstacle(item, spec) {
  const footprint = crateFootprint(spec, item.rotation_y_deg);
  return {
    min: new Vector3(item.position.x - footprint.width / 2, item.position.y, item.position.z - footprint.depth / 2),
    max: new Vector3(item.position.x + footprint.width / 2, item.position.y + spec.t, item.position.z + footprint.depth / 2),
  };
}

function intersectsObstacle(position, obstacle, margin) {
  const epsilon = 1e-7;
  return position.x > obstacle.min.x - margin + epsilon && position.x < obstacle.max.x + margin - epsilon &&
    position.y > obstacle.min.y - margin + epsilon && position.y < obstacle.max.y + margin - epsilon &&
    position.z > obstacle.min.z - margin + epsilon && position.z < obstacle.max.z + margin - epsilon;
}

function avoidObjects(position, previous, room, margin, obstacles) {
  const collisions = obstacles.filter((obstacle) => intersectsObstacle(position, obstacle, margin));
  if (collisions.length === 0) return position;

  const candidates = [
    new Vector3(position.x, position.y, previous.z),
    new Vector3(previous.x, position.y, position.z),
    previous.clone(),
  ];

  for (const obstacle of collisions) {
    candidates.push(
      new Vector3(obstacle.min.x - margin, position.y, position.z),
      new Vector3(obstacle.max.x + margin, position.y, position.z),
      new Vector3(position.x, position.y, obstacle.min.z - margin),
      new Vector3(position.x, position.y, obstacle.max.z + margin),
      new Vector3(position.x, obstacle.max.y + margin, position.z),
      new Vector3(position.x, obstacle.min.y - margin, position.z),
    );
  }

  let closest = null;
  for (const candidate of candidates) {
    clampToRoom(candidate, room, margin);
    if (obstacles.some((obstacle) => intersectsObstacle(candidate, obstacle, margin))) continue;
    if (!closest || candidate.distanceToSquared(position) < closest.distanceToSquared(position)) closest = candidate;
  }

  // Jika ruangan penuh, gerakan tetap dapat digunakan untuk keluar dari area bertumpuk.
  return closest ?? position;
}

export function setDoorView(camera, target, room) {
  const eyeHeight = Math.min(1.55, room.t * 0.65);
  const doorZ = room.l / 2 - cameraClearance(camera, room);
  const { centerX: doorX } = getDoorLayout(room);

  camera.position.set(doorX, eyeHeight, doorZ);
  target.set(doorX, eyeHeight - 0.04, doorZ - 0.1);
}

export function moveInteriorCamera(camera, target, room, keys, deltaSeconds, obstacles = [], previous = camera.position) {
  const forward = camera.getWorldDirection(new Vector3());
  forward.y = 0;
  forward.normalize();

  const right = new Vector3().crossVectors(forward, camera.up).normalize();
  const movement = new Vector3()
    .addScaledVector(forward, Number(keys.has('KeyW')) - Number(keys.has('KeyS')))
    .addScaledVector(right, Number(keys.has('KeyD')) - Number(keys.has('KeyA')));

  movement.normalize().multiplyScalar(WALK_SPEED * deltaSeconds);

  const margin = cameraClearance(camera, room);
  const nextPosition = clampToRoom(camera.position.clone().add(movement), room, margin);
  const freePosition = avoidObjects(nextPosition, previous, room, margin, obstacles);
  const translation = freePosition.sub(camera.position);
  if (translation.lengthSq() === 0) return false;

  camera.position.add(translation);
  target.add(translation);
  return true;
}

export function thirdPersonTarget(playerPosition, direction, room) {
  const forward = direction.clone();
  forward.y = 0;
  forward.normalize();
  const target = playerPosition.clone().addScaledVector(forward, 1.0);
  target.y = 0.72;
  target.x = MathUtils.clamp(target.x, -room.p / 2 + 0.05, room.p / 2 - 0.05);
  target.z = MathUtils.clamp(target.z, -room.l / 2 + 0.05, room.l / 2 - 0.05);
  return target;
}

export function setThirdPersonView(camera, target, playerPosition, direction, room) {
  const forward = direction.clone();
  forward.y = 0;
  forward.normalize();
  target.copy(thirdPersonTarget(playerPosition, forward, room));
  camera.position.copy(playerPosition).addScaledVector(forward, -0.90);
  camera.position.y = room.t + 0.45;
  camera.lookAt(target);
}

export function setFirstPersonView(camera, target, playerPosition, direction) {
  camera.position.copy(playerPosition);
  camera.position.y += 1.58;
  target.copy(camera.position).addScaledVector(direction.clone().normalize(), 0.10);
  camera.lookAt(target);
}

// TPP memakai cutaway plafon: kamera virtual dapat berada lebih tinggi dari atap,
// dengan batas horizontal tetap mengikuti ruang agar dinding tidak menutupi pandangan.
export function constrainThirdPersonCamera(camera, target, room, obstacles, previous) {
  const overheadRoom = { ...room, t: room.t + 1.0 };
  const margin = cameraClearance(camera, overheadRoom);
  const position = clampToRoom(camera.position.clone(), overheadRoom, margin);
  position.y = Math.max(position.y, room.t + 0.15);
  const safe = avoidObjects(position, previous, overheadRoom, margin, obstacles);
  safe.y = Math.max(safe.y, room.t + 0.15);
  const changed = safe.distanceToSquared(camera.position) > 1e-9;
  camera.position.copy(safe);
  camera.lookAt(target);
  return changed;
}
