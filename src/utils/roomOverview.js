import * as THREE from 'three';
import { createRoomModel } from './roomGeometry.js';

const WALL_THICKNESS = 0.12;
export const OVERVIEW_ROOM_GAP = 3.0;

export function overviewRoomPositions(specs, gap = OVERVIEW_ROOM_GAP) {
  const entries = Object.entries(specs);
  const width = entries.reduce((sum, [, room]) => sum + room.p + WALL_THICKNESS * 2, 0) +
    Math.max(0, entries.length - 1) * gap;
  let edge = -width / 2;
  const positions = entries.map(([key, room]) => {
    const outer = room.p + WALL_THICKNESS * 2;
    const x = edge + outer / 2;
    edge += outer + gap;
    return { key, x, room };
  });
  return { width, positions };
}

function roomLabel(room) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  context.fillStyle = '#142238';
  context.beginPath();
  context.roundRect(6, 6, 500, 148, 24);
  context.fill();
  context.strokeStyle = '#38bdf8';
  context.lineWidth = 4;
  context.stroke();
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillStyle = '#f8fafc';
  context.font = 'bold 52px system-ui, sans-serif';
  context.fillText(room.name, 256, 55);
  context.fillStyle = '#bacadd';
  context.font = '30px system-ui, sans-serif';
  context.fillText(`${room.p} × ${room.l} × ${room.t} m`, 256, 113);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  }));
  label.scale.set(2.8, 0.875, 1);
  label.position.set(0, room.t + 0.65, 0);
  label.renderOrder = 5;
  return label;
}

export function createRoomOverview(specs) {
  const layout = overviewRoomPositions(specs);
  const group = new THREE.Group();
  const depth = Math.max(...Object.values(specs).map((room) => room.l + WALL_THICKNESS * 2));
  const height = Math.max(...Object.values(specs).map((room) => room.t));
  const gridSize = Math.ceil(layout.width + 8);
  const grid = new THREE.GridHelper(gridSize, gridSize, 0x334155, 0x1e293b);
  grid.position.y = -WALL_THICKNESS - 0.005;
  group.add(grid);

  const rooms = layout.positions.map(({key, x, room}) => {
    const root = new THREE.Group();
    root.userData.roomKey = key;
    root.position.x = x;
    const model = createRoomModel(room, true);
    root.add(model.group, roomLabel(room));
    group.add(root);
    return root;
  });

  group.updateMatrixWorld(true);
  return { group, rooms, width: layout.width, depth, height };
}

export function overviewCameraDistance(overview, camera) {
  const verticalFov = THREE.MathUtils.degToRad(camera.fov) / 2;
  const horizontalTangent = Math.tan(verticalFov) * Math.max(camera.aspect, 0.15);
  const horizontalDistance = overview.width / 2 / horizontalTangent + overview.depth / 2;
  const verticalDistance = (overview.height + overview.depth / 2) / Math.tan(verticalFov);
  return Math.min(70, Math.max(horizontalDistance, verticalDistance) * 1.3);
}
