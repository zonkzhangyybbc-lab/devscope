export function kineticEnergy(mass: number, velocity: number): number {
  if (mass < 0) throw new Error("Mass must be non-negative");
  return 0.5 * mass * velocity ** 2;
}
export const formatEnergy = (value: number) => `${value.toFixed(2)} J`;
