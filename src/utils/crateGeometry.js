import { BoxGeometry, ExtrudeGeometry, Mesh, MeshStandardMaterial, Path, Shape } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const PATTERNS = {
  RABBIT_2003: { rows: 3, longColumns: 14, shortColumns: 9 },
  RABBIT_2001: { rows: 1, longColumns: 14, shortColumns: 9 },
};

const geometryCache = new Map();
const materialCache = new Map();

function roundedRectangle(path, x, y, width, height, radius) {
  const left = x - width / 2;
  const right = x + width / 2;
  const bottom = y - height / 2;
  const top = y + height / 2;
  const r = Math.min(radius, width / 2, height / 2);

  path.moveTo(left + r, bottom);
  path.lineTo(right - r, bottom);
  path.quadraticCurveTo(right, bottom, right, bottom + r);
  path.lineTo(right, top - r);
  path.quadraticCurveTo(right, top, right - r, top);
  path.lineTo(left + r, top);
  path.quadraticCurveTo(left, top, left, top - r);
  path.lineTo(left, bottom + r);
  path.quadraticCurveTo(left, bottom, left + r, bottom);
  path.closePath();
  return path;
}

function addHole(shape, x, y, width, height, radius = 0) {
  shape.holes.push(roundedRectangle(new Path(), x, y, width, height, radius));
}

function extrude(shape, depth, curveSegments = 2) {
  return new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments,
    steps: 1,
  });
}

function createRing(width, depth, innerWidth, innerDepth, height, y) {
  const shape = roundedRectangle(new Shape(), 0, 0, width, depth, 0.018);
  addHole(shape, 0, 0, innerWidth, innerDepth, 0.01);
  return extrude(shape, height, 3)
    .rotateX(-Math.PI / 2)
    .translate(0, y, 0);
}

function createVentilatedWall(width, bottom, top, columns, rows, hasHandle) {
  const height = top - bottom;
  const centerY = bottom + height / 2;
  const shape = roundedRectangle(new Shape(), 0, centerY, width, height, 0.003);
  const areaWidth = width - 0.034;
  const areaHeight = height - 0.016;
  const pitchX = areaWidth / columns;
  const pitchY = areaHeight / rows;
  const holeWidth = pitchX - 0.008;
  const holeHeight = pitchY - 0.007;
  const handleStart = (columns - 3) / 2;

  for (let row = 0; row < rows; row += 1) {
    const y = bottom + 0.008 + (row + 0.5) * pitchY;
    const handleRow = hasHandle && row === rows - 1;

    for (let column = 0; column < columns; column += 1) {
      const x = -areaWidth / 2 + (column + 0.5) * pitchX;

      if (handleRow && column === handleStart) {
        // Tiga lubang digabung menjadi satu bukaan pegangan di sisi pendek.
        addHole(shape, x + pitchX, y, pitchX * 3 - 0.008, holeHeight, 0.008);
        column += 2;
      } else {
        addHole(shape, x, y, holeWidth, holeHeight, 0.003);
      }
    }
  }

  return extrude(shape, 0.005);
}

function createVentilatedBase(width, depth) {
  const shape = roundedRectangle(new Shape(), 0, 0, width, depth, 0.009);
  const columns = 13;
  const rows = 8;
  const areaWidth = width - 0.024;
  const areaDepth = depth - 0.024;
  const pitchX = areaWidth / columns;
  const pitchZ = areaDepth / rows;

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x = -areaWidth / 2 + (column + 0.5) * pitchX;
      const z = -areaDepth / 2 + (row + 0.5) * pitchZ;
      addHole(shape, x, z, pitchX - 0.009, pitchZ - 0.009, 0);
    }
  }

  return extrude(shape, 0.006, 1)
    .rotateX(-Math.PI / 2)
    .translate(0, 0.009, 0);
}

function buildGeometry(type, spec) {
  const { p: width, l: depth, t: height } = spec;
  const pattern = PATTERNS[type];
  const innerWidth = width - 0.05;
  const innerDepth = depth - 0.06;
  const wallBottom = 0.015;
  const wallTop = height - 0.015;
  const geometries = [];

  // Bibir atas tebal dan kaki bawah menyempit agar keranjang dapat ditumpuk.
  geometries.push(
    createRing(width, depth, innerWidth, innerDepth, 0.015, wallTop),
    createRing(innerWidth - 0.005, innerDepth - 0.005, innerWidth - 0.035, innerDepth - 0.035, 0.01, 0),
    createVentilatedBase(innerWidth + 0.01, innerDepth + 0.01),
  );

  const longWall = createVentilatedWall(innerWidth + 0.01, wallBottom, wallTop, pattern.longColumns, pattern.rows, false);
  const shortWall = createVentilatedWall(innerDepth + 0.01, wallBottom, wallTop, pattern.shortColumns, pattern.rows, true);

  geometries.push(
    longWall.clone().translate(0, 0, innerDepth / 2),
    longWall.rotateY(Math.PI).translate(0, 0, -innerDepth / 2),
    shortWall.clone().rotateY(Math.PI / 2).translate(innerWidth / 2, 0, 0),
    shortWall.rotateY(-Math.PI / 2).translate(-innerWidth / 2, 0, 0),
  );

  // Sudut dan rusuk luar meniru penguat pada keranjang plastik cetak.
  const wallHeight = wallTop - wallBottom;
  const centerY = wallBottom + wallHeight / 2;

  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      geometries.push(
        new BoxGeometry(0.018, wallHeight, 0.018).toNonIndexed()
          .translate(x * innerWidth / 2, centerY, z * innerDepth / 2),
      );
    }
  }

  const ventPitch = (innerWidth + 0.01 - 0.034) / pattern.longColumns;
  for (const z of [-1, 1]) {
    for (const divider of [-4, 0, 4]) {
      geometries.push(
        new BoxGeometry(0.007, wallHeight, 0.014).toNonIndexed()
          .translate(divider * ventPitch, centerY, z * (innerDepth / 2 + 0.007)),
      );
    }
  }

  // Satu mesh per keranjang menjaga jumlah draw call rendah pada tumpukan besar.
  const geometry = mergeGeometries(geometries);
  geometries.forEach((part) => part.dispose());
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

export function createVentilatedCrate(type, spec, color, isGhost = false) {
  if (!geometryCache.has(type)) geometryCache.set(type, buildGeometry(type, spec));

  const materialKey = color + (isGhost ? '-ghost' : '');
  if (!materialCache.has(materialKey)) {
    materialCache.set(materialKey, new MeshStandardMaterial({
      color,
      roughness: 0.43,
      metalness: 0,
      transparent: isGhost,
      opacity: isGhost ? 0.45 : 1,
      depthWrite: !isGhost,
    }));
  }

  return new Mesh(geometryCache.get(type), materialCache.get(materialKey));
}
