import { describe, expect, it } from 'vitest';
import { initialState, validateState } from '../domain';
import { isTrustedFitnessMessage, validateFitnessData, type FitnessData } from './protocol';
import { applyPerformanceMeasurements } from './data';

const emptyFitness = () => ({
  schemaVersion: 1,
  profile: { heightCm: null, ageAtCutoff: null, vo2max: null, fatGoalPct: null },
  bio: [],
  octDetail: { bmi: null, reportedFatFreeMass: null, visceralIndex: null, bmrKcal: null },
  runs: [],
  activity: { month: '', days: null, steps: null, km: null, activeKcal: null },
  nutrition: { kcal: null, proteinG: null, carbsG: null, fatG: null, tdeeLow: null, tdeeHigh: null, logs: [] },
  week: [],
  core: [],
  notes: [],
  checks: {},
});

describe('integración Fitness OS', () => {
  it('solo confía en mensajes del iframe local esperado', () => {
    const frame = {} as MessageEventSource;
    expect(isTrustedFitnessMessage('https://forja.test', frame, 'https://forja.test', frame)).toBe(true);
    expect(isTrustedFitnessMessage('https://attacker.test', frame, 'https://forja.test', frame)).toBe(false);
    expect(isTrustedFitnessMessage('https://forja.test', {} as MessageEventSource, 'https://forja.test', frame)).toBe(false);
  });
  it('acepta un estado vacío sin transformar valores desconocidos en cero', () => {
    expect(validateFitnessData(emptyFitness()).bio).toEqual([]);
    expect((validateFitnessData(emptyFitness()).activity as { steps: unknown }).steps).toBeNull();
  });

  it('rechaza copias incompletas, fechas imposibles y valores físicos fuera de rango', () => {
    expect(() => validateFitnessData({ schemaVersion: 1 })).toThrow('Falta el bloque profile');
    const invalidDate = emptyFitness();
    (invalidDate.bio as unknown[]).push({ date: '2026-02-30', weight: 80, source: 'sintético', fat: null, muscle: null, water: null, fatPct: null });
    expect(() => validateFitnessData(invalidDate)).toThrow('fecha válida');
    const invalidBody = emptyFitness();
    (invalidBody.bio as unknown[]).push({ date: '2026-02-28', weight: 0, source: 'sintético', fat: null, muscle: null, water: null, fatPct: null });
    expect(() => validateFitnessData(invalidBody)).toThrow('peso');
  });

  it('mantiene la compatibilidad de respaldos Forja antiguos y persiste Performance en el estado', () => {
    const legacy = initialState('2026-11-04');
    expect(validateState(legacy)).toEqual(legacy);
    const current = { ...legacy, performanceData: emptyFitness() };
    expect(validateState(current).performanceData).toEqual(emptyFitness());
    expect(() => validateState({ ...legacy, performanceData: { schemaVersion: 1 } })).toThrow();
  });

  it('valida campos nuevos opcionales y conserva músculo legado separado', () => {
    const legacy = emptyFitness();
    (legacy.bio as unknown[]).push({ date: '2026-11-24', weight: 83, muscle: 60.3, fat: 17.9, water: 44.1, fatPct: 21.6, source: 'legado' });
    expect((validateFitnessData(legacy) as FitnessData & { bio: unknown[] }).bio[0]).toMatchObject({ muscle: 60.3 });
    const current = emptyFitness();
    (current.bio as unknown[]).push({ date: '2026-11-24', weight: 83, leanMass: 60.3, fat: 17.9, water: 44.1, fatPct: 21.6, visceralIndex: 8, bmi: 28.4, bmrKcal: 1845.3, source: 'nuevo' });
    expect((validateFitnessData(current) as FitnessData & { bio: unknown[] }).bio[0]).toMatchObject({ leanMass: 60.3, bmrKcal: 1845.3 });
  });

  it('actualiza indicadores Forja una vez y no resucita una edición eliminada', () => {
    const data = { ...emptyFitness(), bio: [{ date: '2026-11-24', weight: 83, fat: 17.9, visceralIndex: 8, source: 'x' }] } as FitnessData;
    const state = { measurements: [{ id: 'other', date: '2020-01-01', goalId: 'weight', value: 80 }] };
    const migrated = applyPerformanceMeasurements(state, data);
    expect(migrated.measurements).toHaveLength(4);
    expect(migrated.measurements.find((m) => m.goalId === 'weight' && m.date === '2026-11-24')?.value).toBe(83);
    const edited = { measurements: migrated.measurements.filter((m) => !m.id.startsWith('performance-')) };
    expect(applyPerformanceMeasurements(edited, { ...data, bio: [] }).measurements).toEqual([{ id: 'other', date: '2020-01-01', goalId: 'weight', value: 80 }]);
  });
});
