// --- KONFIGURASI DIMENSI RUANGAN (Meter) ---
export const ROOM_SPECS = {
  ABF1: {
    name: 'ABF 1',
    p: 3.0,
    l: 3.7,
    t: 2.4,
    door: { leftWall: 0.75, rightWall: 1.40, height: 2.0 },
  },
  ABF2: { name: 'ABF 2', p: 3.7, l: 3.7, t: 2.24 },
  ABF3: { name: 'ABF 3', p: 3.7, l: 2.75, t: 2.24 }
};

// --- KONFIGURASI DIMENSI KERANJANG (Meter) ---
export const CRATE_SPECS = {
  RABBIT_2003: { label: 'Rabbit 2003', p: 0.62, l: 0.43, t: 0.200, overlap: 0.015, glbPath: (import.meta.env?.BASE_URL ?? './') + 'models/rabbit_2003.glb' },
  RABBIT_2001: { label: 'Rabbit 2001', p: 0.62, l: 0.43, t: 0.095, overlap: 0.010, glbPath: (import.meta.env?.BASE_URL ?? './') + 'models/rabbit_2001.glb' }
};

export const crateColors = [
  { name: 'Kuning', hex: '#eab308' },
  { name: 'Biru', hex: '#2563eb' },
  { name: 'Merah', hex: '#dc2626' },
  { name: 'Hijau', hex: '#16a34a' }
];

