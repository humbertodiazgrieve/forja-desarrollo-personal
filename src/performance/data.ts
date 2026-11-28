import type { FitnessData } from './protocol';

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

const measurementKey: Record<string, string> = {
  weight: 'weight',
  fat: 'fat',
  visceralIndex: 'visceral',
};
export const PERFORMANCE_MEASUREMENT_VERSION = 'composition-2026-11-24-v2';
const authorizedMeasurementDates = new Set(['2026-06-17', '2026-09-28', '2026-10-28', '2026-11-24']);

/**
 * Seeds the three existing Forja indicators from the dated Performance rows.
 * Stable ids make the operation idempotent and protect later manual edits.
 */
export function applyPerformanceMeasurements<T extends { measurements: Array<{ id: string; date: string; goalId: string; value: number }> }>(state: T, data: FitnessData): T {
  const rows = Array.isArray(data.bio) ? data.bio : [];
  const measurements = [...state.measurements];
  for (const row of rows) {
    if (!isObject(row) || typeof row.date !== 'string' || !authorizedMeasurementDates.has(row.date)) continue;
    for (const [field, goalId] of Object.entries(measurementKey)) {
      const value = row[field];
      if (typeof value !== 'number' || !Number.isFinite(value)) continue;
      const stableId = `performance-${row.date}-${goalId}`;
      if (measurements.some((m) => m.id === stableId)) continue;
      const existing = measurements.find((m) => m.date === row.date && m.goalId === goalId);
      if (existing) {
        measurements[measurements.indexOf(existing)] = { ...existing, id: stableId, value };
      } else measurements.push({ id: stableId, date: row.date, goalId, value });
    }
  }
  return { ...state, measurements };
}

