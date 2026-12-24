export function getDoorLayout(room) {
  // Posisi kiri dan kanan dilihat dari luar, menghadap sisi depan +Z.
  const leftWall = room.door?.leftWall ?? (room.p - 1.1) / 2;
  const rightWall = room.door?.rightWall ?? (room.p - 1.1) / 2;
  const width = room.p - leftWall - rightWall;
  const height = room.door?.height ?? 2.0;
  const centerX = -room.p / 2 + leftWall + width / 2;

  return { leftWall, rightWall, width, height, centerX };
}
