// Conversions between a rifle profile's units and the SI the solver integrates in.
import type { UnitSystem } from '../sim/types';

export const YD_TO_M = 0.9144;
export const IN_TO_M = 0.0254;
export const FT_TO_M = 0.3048;
export const MPH_TO_MS = 0.44704;
export const INHG_TO_PA = 3386.389;
export const HPA_TO_PA = 100;
export const GRAIN_TO_KG = 0.00006479891;
export const J_TO_FTLB = 0.7375621;
/** Ballistic coefficients are lb/in²; this makes them kg/m². */
export const LB_IN2_TO_KG_M2 = 703.0696;
export const G = 9.80665;

/** Multipliers that take each of a profile's quantities to SI. Temperature has its own function. */
export interface UnitScale {
  /** Range: yards or metres. */
  range: number;
  /** Drop, drift, sight height: inches or cm. */
  small: number;
  /** Velocity: fps or m/s. */
  vel: number;
  /** Wind speed: mph or m/s. */
  wind: number;
  /** Station pressure: inHg or hPa, to pascals. */
  pressure: number;
  /** Altitude: feet or metres. */
  altitude: number;
  /** Joules to the profile's energy unit (ft·lb or J). */
  energyFromJ: number;
}

const SCALES: Record<UnitSystem, UnitScale> = {
  imperial: {
    range: YD_TO_M,
    small: IN_TO_M,
    vel: FT_TO_M,
    wind: MPH_TO_MS,
    pressure: INHG_TO_PA,
    altitude: FT_TO_M,
    energyFromJ: J_TO_FTLB,
  },
  metric: {
    range: 1,
    small: 0.01,
    vel: 1,
    wind: 1,
    pressure: HPA_TO_PA,
    altitude: 1,
    energyFromJ: 1,
  },
};

export function unitScale(system: UnitSystem): UnitScale {
  return SCALES[system];
}

/** A profile's temperature (°F or °C) in °C. */
export function toCelsius(system: UnitSystem, temp: number): number {
  return system === 'imperial' ? ((temp - 32) * 5) / 9 : temp;
}
