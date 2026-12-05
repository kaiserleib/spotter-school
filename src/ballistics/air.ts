// The air a bullet flies through: density and the speed of sound.
import type { Rifle } from '../sim/types';
import { toCelsius, unitScale } from './units';

/** ICAO standard atmosphere at sea level: what ballistic coefficients are referenced to. */
export const ICAO_DENSITY = 1.225;
export const ICAO_TEMP_C = 15;
export const ICAO_PRESSURE = 101325;

const KELVIN = 273.15;
const R_DRY = 287.058;
const R_VAPOUR = 461.495;

export interface Air {
  /** kg/m³ */
  density: number;
  /** m/s */
  sound: number;
}

/** Saturation vapour pressure of water over a flat surface, Pa (Buck 1981). */
export function saturationPressure(tempC: number): number {
  return 611.21 * Math.exp((18.678 - tempC / 234.5) * (tempC / (257.14 + tempC)));
}

/** ICAO standard pressure at a height in the troposphere, Pa. */
export function standardPressure(altitudeM: number): number {
  return ICAO_PRESSURE * Math.pow(1 - (0.0065 * altitudeM) / 288.15, 5.25588);
}

/** Moist air as two ideal gases: dry air and water vapour, each at its partial pressure. */
export function airDensity(tempC: number, pressurePa: number, humidityPct: number): number {
  const t = tempC + KELVIN;
  const vapour = Math.min(
    pressurePa,
    (Math.max(0, Math.min(100, humidityPct)) / 100) * saturationPressure(tempC),
  );
  return (pressurePa - vapour) / (R_DRY * t) + vapour / (R_VAPOUR * t);
}

/** From temperature alone; humidity moves it by a fraction of a percent, which is left out. */
export function speedOfSound(tempC: number): number {
  return 331.3 * Math.sqrt(1 + tempC / KELVIN);
}

export function airFor(rifle: Rifle): Air {
  const u = unitScale(rifle.system);
  const tempC = toCelsius(rifle.system, rifle.temp);
  const pressure =
    rifle.airBy === 'altitude'
      ? standardPressure(rifle.altitude * u.altitude)
      : rifle.pressure * u.pressure;
  return {
    density: airDensity(tempC, pressure, rifle.humidity),
    sound: speedOfSound(tempC),
  };
}
