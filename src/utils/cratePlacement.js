export function crateFootprint(spec, rotationY = 0) {
  const rotated = rotationY % 180 !== 0;
  return {
    width: rotated ? spec.l : spec.p,
    depth: rotated ? spec.p : spec.l,
  };
}

export function footprintsOverlap(firstPosition, firstFootprint, secondPosition, secondFootprint) {
  const tolerance = 0.001;
  return Math.abs(firstPosition.x - secondPosition.x) < (firstFootprint.width + secondFootprint.width) / 2 - tolerance &&
    Math.abs(firstPosition.z - secondPosition.z) < (firstFootprint.depth + secondFootprint.depth) / 2 - tolerance;
}

const SNAP_STEP = 0.05;
const EDGE_SNAP_DISTANCE = 0.075;

function snapCoordinate(coordinate, limit, edges) {
  const clamped = Math.max(-limit, Math.min(limit, coordinate));
  let closestEdge = null;

  for (const edge of [-limit, limit, ...edges]) {
    if (edge < -limit - 1e-9 || edge > limit + 1e-9) continue;
    if (Math.abs(edge - clamped) > EDGE_SNAP_DISTANCE) continue;
    if (closestEdge === null || Math.abs(edge - clamped) < Math.abs(closestEdge - clamped)) {
      closestEdge = edge;
    }
  }

  if (closestEdge !== null) return Math.max(-limit, Math.min(limit, closestEdge));
  return Math.max(-limit, Math.min(limit, Math.round(clamped / SNAP_STEP) * SNAP_STEP));
}

export function floorPlacement(point, room, spec, rotationY, neighbors = []) {
  const footprint = crateFootprint(spec, rotationY);
  // Batas ruangan memakai ukuran luar keranjang, tanpa jarak tambahan.
  const halfWidth = room.p / 2 - footprint.width / 2;
  const halfDepth = room.l / 2 - footprint.depth / 2;
  const xEdges = [];
  const zEdges = [];

  for (const { position, footprint: neighbor } of neighbors) {
    const widthSum = (footprint.width + neighbor.width) / 2;
    const depthSum = (footprint.depth + neighbor.depth) / 2;

    if (Math.abs(position.z - point.z) <= depthSum + EDGE_SNAP_DISTANCE) {
      xEdges.push(position.x - widthSum, position.x + widthSum);
    }
    if (Math.abs(position.x - point.x) <= widthSum + EDGE_SNAP_DISTANCE) {
      zEdges.push(position.z - depthSum, position.z + depthSum);
    }

    // Sejajarkan bibir luar ketika keranjang berada di samping tetangganya.
    if (Math.abs(Math.abs(position.x - point.x) - widthSum) <= EDGE_SNAP_DISTANCE) {
      const offset = (neighbor.depth - footprint.depth) / 2;
      zEdges.push(position.z, position.z - offset, position.z + offset);
    }
    if (Math.abs(Math.abs(position.z - point.z) - depthSum) <= EDGE_SNAP_DISTANCE) {
      const offset = (neighbor.width - footprint.width) / 2;
      xEdges.push(position.x, position.x - offset, position.x + offset);
    }
  }

  return {
    x: snapCoordinate(point.x, halfWidth, xEdges),
    y: 0,
    z: snapCoordinate(point.z, halfDepth, zEdges),
    topY: spec.t,
    rotationY,
    valid: halfWidth >= 0 && halfDepth >= 0 && spec.t <= room.t - 0.30,
  };
}

export function sameStackPosition(first, second) {
  return Math.abs(first.x - second.x) < 0.02 && Math.abs(first.z - second.z) < 0.02;
}

export function removeCrateAndReflow(crates, id, specs) {
  const removed = crates.find((crate) => crate.id === id);
  if (!removed) return crates;

  const remaining = crates.filter((crate) => crate.id !== id);
  const stack = remaining
    .filter((crate) => sameStackPosition(crate.position, removed.position))
    .sort((first, second) => first.position.y - second.position.y);

  const updated = new Map();
  let previousTop = 0;

  stack.forEach((crate, index) => {
    const spec = specs[crate.type];
    const y = index === 0 ? 0 : +(previousTop - spec.overlap).toFixed(3);
    const topY = +(y + spec.t).toFixed(3);
    updated.set(crate.id, {
      ...crate,
      layer: index + 1,
      position: { ...crate.position, y },
      topY,
    });
    previousTop = topY;
  });

  return remaining.map((crate) => updated.get(crate.id) ?? crate);
}

export function stackPlacement(topCrate, spec, roomHeight) {
  const y = topCrate.topY - spec.overlap;
  const topY = y + spec.t;

  return {
    x: topCrate.position.x,
    y,
    z: topCrate.position.z,
    topY,
    rotationY: topCrate.rotation_y_deg ?? 0,
    valid: topY <= roomHeight - 0.30,
  };
}
