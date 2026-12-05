import { describe, expect, it } from 'vitest';
import { DEFAULT_RIFLE } from '../content/loads';
import {
  airDensity,
  airFor,
  ICAO_DENSITY,
  ICAO_PRESSURE,
  saturationPressure,
  speedOfSound,
  standardPressure,
} from './air';

describe('air', () => {
  it('dry ICAO sea-level air is 1.225 kg/m³', () => {
    expect(airDensity(15, ICAO_PRESSURE, 0)).toBeCloseTo(ICAO_DENSITY, 3);
  });

  it('the speed of sound is 340.3 m/s at 15 °C and rises with temperature', () => {
    expect(speedOfSound(15)).toBeCloseTo(340.3, 1);
    expect(speedOfSound(0)).toBeCloseTo(331.3, 1);
    expect(speedOfSound(30)).toBeGreaterThan(speedOfSound(15));
  });

  it('saturation pressure matches the steam tables', () => {
    expect(saturationPressure(0)).toBeCloseTo(611, -1);
    expect(saturationPressure(15) / 1705).toBeCloseTo(1, 2);
    expect(saturationPressure(30) / 4246).toBeCloseTo(1, 2);
  });

  it('standard pressure matches the ICAO table', () => {
    expect(standardPressure(0)).toBe(ICAO_PRESSURE);
    expect(standardPressure(1000) / 89875).toBeCloseTo(1, 3);
    expect(standardPressure(3000) / 70109).toBeCloseTo(1, 3);
  });

  it('humid air is lighter, cold air and high pressure heavier', () => {
    expect(airDensity(15, ICAO_PRESSURE, 100)).toBeLessThan(airDensity(15, ICAO_PRESSURE, 0));
    expect(airDensity(-10, ICAO_PRESSURE, 0)).toBeGreaterThan(airDensity(15, ICAO_PRESSURE, 0));
    expect(airDensity(15, 90000, 0)).toBeLessThan(airDensity(15, ICAO_PRESSURE, 0));
  });

  it('reads a profile in either unit system and either air mode', () => {
    const imperial = airFor(DEFAULT_RIFLE);
    const metric = airFor({ ...DEFAULT_RIFLE, system: 'metric', temp: 15, pressure: 1013.2 });
    expect(metric.density / imperial.density).toBeCloseTo(1, 3);
    expect(metric.sound).toBeCloseTo(imperial.sound, 6);
    // 29.92 inHg is the sea-level standard, so altitude 0 is the same air.
    const byAltitude = airFor({ ...DEFAULT_RIFLE, airBy: 'altitude', altitude: 0 });
    expect(byAltitude.density / imperial.density).toBeCloseTo(1, 3);
    const high = airFor({ ...DEFAULT_RIFLE, airBy: 'altitude', altitude: 5000, pressure: 29.92 });
    // 5000 ft standard pressure is 843 hPa.
    expect(high.density / imperial.density).toBeCloseTo(843.1 / 1013.25, 2);
    const highMetric = airFor({
      ...DEFAULT_RIFLE,
      system: 'metric',
      temp: 15,
      airBy: 'altitude',
      altitude: 1524,
    });
    expect(highMetric.density / high.density).toBeCloseTo(1, 4);
  });
});
