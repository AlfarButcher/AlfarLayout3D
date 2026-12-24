// Dimensi luar: lebar sepanjang dinding, kedalaman, dan tinggi (meter).
export const DEFAULT_EVAPORATOR_TYPE = 'EVAPORATOR';

export const EVAPORATOR_SPECS = {
  EVAPORATOR: { label: 'Evaporator 4 kipas', fans: 4, p: 2.230, l: 0.635, t: 0.740 },
  EVAPORATOR_2: { label: 'Evaporator 2 kipas', fans: 2, p: 1.135, l: 0.425, t: 0.740 },
};

export function getEvaporatorSpec(type) {
  return EVAPORATOR_SPECS[type] ?? EVAPORATOR_SPECS[DEFAULT_EVAPORATOR_TYPE];
}
