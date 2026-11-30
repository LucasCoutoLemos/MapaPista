import type { FuelType } from '../types/station';

export const DEFAULT_FUELS: FuelType[] = [
  { id: 'fuel-gc', code: 'GC', name: 'Gasolina Comum', color: '#EF4444' },
  { id: 'fuel-ga', code: 'GA', name: 'Gasolina Aditivada', color: '#3B82F6' },
  { id: 'fuel-et', code: 'ET', name: 'Etanol', color: '#22C55E' },
  { id: 'fuel-ds10', code: 'DS10', name: 'Diesel S10', color: '#4B5563' },
  { id: 'fuel-ds500', code: 'DS500', name: 'Diesel S500', color: '#F59E0B' },
  { id: 'fuel-gnv', code: 'GNV', name: 'Gás Natural', color: '#EAB308' },
  { id: 'fuel-arla', code: 'ARLA', name: 'Arla 32', color: '#06B6D4' },
];

export function cloneDefaultFuels(): FuelType[] {
  return DEFAULT_FUELS.map((f) => ({ ...f }));
}
