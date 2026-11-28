import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { cumulativeFatEstimate, initialState, weeklyFatBreakdown } from './domain';
import { FatProgress } from './FatProgress';
import { Calories } from './Calories';
import { Home } from './Home';

const date = '2026-10-28';
function fixture(balances: number[]) {
  const state = initialState(date);
  balances.forEach((balance, index) => {
    const day = `2026-09-${String(index + 1).padStart(2, '0')}`;
    state.records[day] = { calories: 20000 };
    state.calorieExpenditure ??= {};
    state.calorieExpenditure[day] = 20000 + balance;
  });
  return state;
}
describe('Cumulative estimated fat progress', () => {
  it.each([
    [[], 0, 0, 0],
    [[-1000], -1000, 0, 0],
    [[3850], 3850, 0, 3850],
    [[7700], 7700, 1, 0],
    [[7700, 7700, 3850], 19250, 2, 3850],
    [[-1000, 7700], 6700, 0, 6700],
    [[7700, -1000], 6700, 0, 6700],
    [[7699.99, 0.01], 7700, 1, 0],
  ])('computes net balance %j', (balances, netKcal, completedKg, currentKcal) => {
    const result = cumulativeFatEstimate(fixture(balances as number[]), date);
    expect(result).toMatchObject({
      netKcal,
      completedKg,
      currentKcal,
      recordedDays: (balances as number[]).length,
    });
    expect(result.fraction).toBe(Number(currentKcal) / 7700);
  });
  it('ignores incomplete entries, maintenance references and future days; includes old recorded days', () => {
    const state = fixture([3850]);
    state.records['2026-10-01'] = { calories: 1000 };
    state.calorieMaintenance = { '2026-10-01': 9000 };
    state.calorieExpenditure!['2026-10-02'] = 9000;
    state.records['2026-10-29'] = { calories: 0 };
    state.calorieExpenditure!['2026-10-29'] = 7700;
    expect(cumulativeFatEstimate(state, date)).toMatchObject({
      netKcal: 3850,
      recordedDays: 1,
      fraction: 0.5,
    });
  });
  it('renders empty and surplus explanations and exact kilogram milestone', () => {
    expect(renderToStaticMarkup(<FatProgress state={fixture([])} date={date} />)).toContain(
      'Tu primer paso',
    );
    expect(renderToStaticMarkup(<FatProgress state={fixture([-1000])} date={date} />)).toContain(
      'Superávit neto acumulado',
    );
    const markup = renderToStaticMarkup(<FatProgress state={fixture([7700])} date={date} />);
    expect(markup).toContain('aria-valuenow="0"');
    expect(markup).toContain('1 kg completo');
    expect(markup).toContain('Próximo hito: 2 kg');
  });
  it('labels weekly deficit and estimated fat, showing surplus without negative fat', () => {
    const deficitMarkup = renderToStaticMarkup(<FatProgress state={fixture([3850])} date={date} />);
    expect(deficitMarkup).toContain('Déficit calórico y grasa estimada por semana');
    expect(deficitMarkup).toContain('Déficit calórico (kcal)');
    expect(deficitMarkup).toContain('Consumo (kcal)');
    expect(deficitMarkup).toContain('Gasto total (kcal)');
    expect(deficitMarkup).toContain('Grasa estimada (kg)');
    expect(deficitMarkup).toContain('0.5 kg');
    const flameIds = [...deficitMarkup.matchAll(/id="([^"]+-shape)"/g)].map((match) => match[1]);
    expect(new Set(flameIds).size).toBe(2);
    const surplusMarkup = renderToStaticMarkup(<FatProgress state={fixture([-1000])} date={date} />);
    expect(surplusMarkup).toContain('Superávit');
    expect(surplusMarkup).toContain('0 kg');
    expect(renderToStaticMarkup(<FatProgress state={fixture([])} date={date} />)).toContain('Sin registros completos');
    const overOne = initialState('2026-09-03');
    overOne.records['2026-09-01'] = { calories: 20000 };
    overOne.calorieExpenditure = { '2026-09-01': 35400 };
    const overOneMarkup = renderToStaticMarkup(<FatProgress state={overOne} date="2026-09-03" />);
    const overOneFlame = overOneMarkup.split('<div class="fat-progress-weekly-flame">')[1].split('<div class="fat-progress-weekly-table">')[0];
    expect(overOneFlame).toContain('<strong>2 kg</strong>');
    expect(overOneFlame).toContain('height="184"');

    const priorWeek = initialState('2026-09-07');
    priorWeek.records['2026-09-01'] = { calories: 20000 };
    priorWeek.calorieExpenditure = { '2026-09-01': 27700 };
    const priorMarkup = renderToStaticMarkup(<FatProgress state={priorWeek} date="2026-09-07" />);
    const priorFlame = priorMarkup.split('<div class="fat-progress-weekly-flame">')[1].split('<div class="fat-progress-weekly-table">')[0];
    expect(priorFlame).toContain('<strong>0 kg</strong>');
    expect(priorFlame).toContain('Sin registros completos');

    const weeklySurplus = initialState('2026-09-03');
    weeklySurplus.records['2026-09-01'] = { calories: 20000 };
    weeklySurplus.calorieExpenditure = { '2026-09-01': 19000 };
    const surplusWeekMarkup = renderToStaticMarkup(<FatProgress state={weeklySurplus} date="2026-09-03" />);
    const surplusFlame = surplusWeekMarkup.split('<div class="fat-progress-weekly-flame">')[1].split('<div class="fat-progress-weekly-table">')[0];
    expect(surplusFlame).toContain('<strong>0 kg</strong>');
    expect(surplusFlame).toContain('Superávit neto');
  });
  it('shows the shared visual on both pages', () => {
    const props = {
      state: fixture([3850]),
      date,
      update: () => {},
      go: () => {},
      notify: () => {},
    };
    for (const Page of [Home, Calories]) {
      const markup = renderToStaticMarkup(<Page {...props} />);
      expect(markup).toContain('Grasa quemada estimada');
      expect(markup).toContain('aria-valuenow="50"');
    }
  });

  it('groups complete balances Monday through Sunday and marks partial weeks', () => {
    const state = initialState('2026-09-08');
    const set = (day: string, balance: number) => {
      state.records[day] = { calories: 20000 };
      state.calorieExpenditure ??= {};
      state.calorieExpenditure[day] = 20000 + balance;
    };
    set('2026-09-06', 7700); // Sunday belongs to the week starting Sep 1.
    set('2026-09-07', 3850); // Monday starts a new week.
    set('2026-09-10', 5000); // Future relative to throughDate; excluded.
    const result = weeklyFatBreakdown(state, '2026-09-08');
    expect(result.weeks).toMatchObject([
      { start: '2026-08-31', end: '2026-09-06', recordedDays: 1, consumptionKcal: 20000, expenditureKcal: 27700, netKcal: 7700, partial: false },
      { start: '2026-09-07', end: '2026-09-13', recordedDays: 1, consumptionKcal: 20000, expenditureKcal: 23850, netKcal: 3850, partial: true },
    ]);
  });

  it('handles year boundaries, negative weeks and incomplete days', () => {
    const state = initialState('2027-01-04');
    const set = (day: string, balance: number, complete = true) => {
      state.records[day] = complete ? { calories: 20000 } : { calories: 20000 };
      if (complete) { state.calorieExpenditure ??= {}; state.calorieExpenditure[day] = 20000 + balance; }
    };
    set('2026-12-31', 3850); set('2027-01-01', 3850); // one cross-year week
    set('2027-01-03', -1000); set('2027-01-04', -2000); set('2027-01-02', 0, false);
    const tied = weeklyFatBreakdown(state, '2027-01-04');
    expect(tied.weeks[0]).toMatchObject({ start: '2026-12-28', end: '2027-01-03', recordedDays: 3, netKcal: 6700 });
    expect(tied.weeks[1]).toMatchObject({ start: '2027-01-04', recordedDays: 1, netKcal: -2000 });
    expect(tied.bestWeekStart).toBe('2026-12-28');
    expect(tied.weeks[0].estimatedKg).toBeCloseTo(6700 / 7700);
    expect(tied.weeks.some((week) => week.netKcal <= 0)).toBe(true);
  });

  it('documents tied best weeks and no winner when all balances are non-positive', () => {
    const state = initialState('2026-12-31');
    const set = (day: string, balance: number) => { state.records[day] = { calories: 20000 }; state.calorieExpenditure ??= {}; state.calorieExpenditure[day] = 20000 + balance; };
    set('2026-12-14', 3850); set('2026-12-15', 3850); set('2026-12-21', 3850); set('2026-12-22', 3850);
    const tied = weeklyFatBreakdown(state, '2026-12-31');
    expect(tied.bestNetKcal).toBe(7700);
    expect(tied.tiedBest).toBe(true);
    const negative = initialState('2026-12-31');
    negative.records['2026-12-21'] = { calories: 20000 };
    negative.calorieExpenditure = { '2026-12-21': 19000 };
    expect(weeklyFatBreakdown(negative, '2026-12-31').bestNetKcal).toBeNull();
  });
});
