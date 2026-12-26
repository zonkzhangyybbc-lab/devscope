import { kineticEnergy, formatEnergy } from "./energy";
export function simulate(mass: number, velocity: number) {
  return {
    energy: kineticEnergy(mass, velocity),
    label: formatEnergy(kineticEnergy(mass, velocity)),
  };
}
