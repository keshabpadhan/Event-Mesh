import { describe, expect, it } from 'vitest';
import {
  computeOccupancyBand,
  computeOccupancyPct,
  detectRapidBuildup,
  evaluateCrowdAlerts,
  isSuspectReading,
  isZoneStale,
} from '../../src/lib/rules/occupancy';

describe('Occupancy Band, Boundaries, Hysteresis & Rapid Build-up', () => {
  it('classifies exact band boundaries (79.9, 80, 94.9, 95)', () => {
    expect(
      computeOccupancyBand({ occupancyPct: 79.9, previousBand: 'NORMAL' })
    ).toBe('NORMAL');
    expect(
      computeOccupancyBand({ occupancyPct: 80, previousBand: 'NORMAL' })
    ).toBe('WARN');
    expect(
      computeOccupancyBand({ occupancyPct: 94.9, previousBand: 'WARN' })
    ).toBe('WARN');
    expect(
      computeOccupancyBand({ occupancyPct: 95, previousBand: 'WARN' })
    ).toBe('CRITICAL');
  });

  it('enforces CRITICAL hysteresis until strictly below 75%', () => {
    expect(
      computeOccupancyBand({ occupancyPct: 75, previousBand: 'CRITICAL' })
    ).toBe('CRITICAL');
    expect(
      computeOccupancyBand({ occupancyPct: 74.9, previousBand: 'CRITICAL' })
    ).toBe('NORMAL');
  });

  it('enforces WARN hysteresis until strictly below 70%', () => {
    expect(
      computeOccupancyBand({ occupancyPct: 70, previousBand: 'WARN' })
    ).toBe('WARN');
    expect(
      computeOccupancyBand({ occupancyPct: 69.9, previousBand: 'WARN' })
    ).toBe('NORMAL');
  });

  it('detects rapid build-up >= 15 percentage points in 5 minutes', () => {
    const now = new Date('2025-11-29T12:10:00.000Z');
    const readings = [
      { count: 600, recordedAt: new Date('2025-11-29T12:06:00.000Z') }, // 60%
      { count: 680, recordedAt: new Date('2025-11-29T12:08:00.000Z') }, // 68%
    ];
    expect(detectRapidBuildup(74.9, readings, 1000, now)).toBe(false);
    expect(detectRapidBuildup(75.0, readings, 1000, now)).toBe(true);
  });

  it('flags suspect readings above 1.5x capacity and stale zones after 10 minutes', () => {
    expect(isSuspectReading(1500, 1000)).toBe(false);
    expect(isSuspectReading(1501, 1000)).toBe(true);
    expect(computeOccupancyPct(970, 1000)).toBe(97);

    const now = new Date('2025-11-29T12:20:00.000Z');
    expect(isZoneStale(new Date('2025-11-29T12:10:01.000Z'), now)).toBe(false);
    expect(isZoneStale(new Date('2025-11-29T12:10:00.000Z'), now)).toBe(true);
    expect(isZoneStale(null, now)).toBe(true);
  });

  it('emits CAPACITY_CRITICAL on entry and suppresses repeated alerts while remaining CRITICAL', () => {
    const first = evaluateCrowdAlerts({
      zoneName: 'Main Gate B',
      count: 1455,
      capacity: 1500,
      occupancyPct: 97,
      previousBand: 'WARN',
      nextBand: 'CRITICAL',
      rapidBuildup: false,
      suspect: false,
    });
    expect(first).toHaveLength(1);
    expect(first[0].kind).toBe('CAPACITY_CRITICAL');

    const second = evaluateCrowdAlerts({
      zoneName: 'Main Gate B',
      count: 1470,
      capacity: 1500,
      occupancyPct: 98,
      previousBand: 'CRITICAL',
      nextBand: 'CRITICAL',
      rapidBuildup: false,
      suspect: false,
    });
    expect(second).toHaveLength(0);

    const rapid = evaluateCrowdAlerts({
      zoneName: 'Main Gate B',
      count: 1455,
      capacity: 1500,
      occupancyPct: 97,
      previousBand: 'NORMAL',
      nextBand: 'CRITICAL',
      rapidBuildup: true,
      suspect: false,
    });
    expect(rapid[0].kind).toBe('CAPACITY_CRITICAL');
    expect(rapid[0].message).toContain('Rapid build-up');
  });
});
