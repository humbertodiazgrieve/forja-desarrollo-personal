import { useId } from 'react';
import { addDays, cumulativeFatEstimate, formatDate, type AppState, weekStart, weeklyFatBreakdown } from './domain';

const number = (value: number) => value.toLocaleString('es-PE', { maximumFractionDigits: 2 });
const weekLabel = (start: string, end: string) => `${formatDate(start, { day: 'numeric', month: 'short' })}–${formatDate(end, { day: 'numeric', month: 'short', year: 'numeric' })}`;
const flameShape = 'M90 8 C88 40 42 54 31 94 C14 151 41 192 90 192 C141 192 166 151 149 106 C143 87 130 74 120 65 C124 93 109 99 105 83 C99 61 111 37 90 8 Z';

function FlameIllustration({ fraction, id, label }: { fraction: number; id: string; label: string }) {
  const bounded = Math.max(0, Math.min(1, fraction));
  return <div className="fat-progress-art" aria-hidden="true">
    <svg viewBox="0 0 180 204" focusable="false">
      <defs>
        <clipPath id={`${id}-shape`}><path d={flameShape} /></clipPath>
        <linearGradient id={`${id}-gold`} x1="0" y1="1" x2="0.7" y2="0"><stop stopColor="#aa752f" /><stop offset="1" stopColor="#f4d79a" /></linearGradient>
      </defs>
      <path d={flameShape} fill="#111513" stroke="#6d715d" strokeWidth="2" />
      <g clipPath={`url(#${id}-shape)`}>
        <rect x="0" y={192 - bounded * 184} width="180" height={bounded * 184} fill={`url(#${id}-gold)`} />
        <path d="M48 134 Q65 107 88 129 T138 131 M47 163 Q72 144 94 162 T139 159 M72 99 Q87 86 103 103" fill="none" stroke="#d7b77c" strokeOpacity=".3" strokeWidth="2" />
      </g>
    </svg>
    <span>{label}</span>
  </div>;
}

/** The illustration represents only the current kilogram; completed ones remain in the tally. */
export function FatProgress({ state, date }: { state: AppState; date: string }) {
  const progress = cumulativeFatEstimate(state, date);
  const weekly = weeklyFatBreakdown(state, date);
  const id = useId();
  const weeklyId = useId();
  const currentWeekStart = weekStart(date);
  const currentWeek = weekly.weeks.find((week) => week.start === currentWeekStart);
  const selectedWeek = currentWeek ?? { start: currentWeekStart, end: addDays(currentWeekStart, 6), recordedDays: 0, consumptionKcal: 0, expenditureKcal: 0, netKcal: 0, estimatedKg: 0, partial: addDays(currentWeekStart, 6) > date };
  return (
    <section className="panel fat-progress" aria-labelledby={`${id}-title`}>
      <FlameIllustration fraction={progress.fraction} id={id} label="1 kg estimado" />
      <div className="fat-progress-copy">
        <span className="eyebrow">TU AVANCE, KILO A KILO</span>
        <h2 id={`${id}-title`}>Grasa quemada estimada</h2>
        <p className="fat-progress-total">
          <strong>{number(progress.estimatedKg)} kg</strong> de grasa quemada estimada
        </p>
        <p>
          <strong>
            {progress.completedKg} kg {progress.completedKg === 1 ? 'completo' : 'completos'}
          </strong>{' '}
          · Próximo hito: {progress.completedKg + 1} kg
        </p>
        <div
          role="progressbar"
          aria-label="Avance del siguiente kilogramo estimado"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.fraction * 10000) / 100}
          aria-valuetext={`${number(progress.currentKcal)} de 7700 kcal; ${progress.completedKg} kg ${progress.completedKg === 1 ? 'completo' : 'completos'}`}
          className="progress-track fat-progress-track"
        >
          <span style={{ width: `${progress.fraction * 100}%` }} />
        </div>
        <p className="fat-progress-caption">
          {number(progress.currentKcal)} / 7.700 kcal · {number(progress.fraction * 100)}% del
          siguiente kg
        </p>
        <p className="fat-progress-message">
          {!progress.recordedDays
            ? 'Tu primer paso: registra consumo y gasto total de un mismo día.'
            : progress.netKcal < 0
              ? `Superávit neto acumulado: ${number(-progress.netKcal)} kcal. Se descontará de futuros déficits.`
              : progress.completedKg > 0
                ? 'Cada kilo completo queda en tu contador; la figura empieza a colorear el siguiente.'
                : 'Cada paso cuenta. El color crece con tu déficit neto registrado.'}
        </p>
        <p className="notice">
          Estimación orientativa: 7.700 kcal ≈ 1 kg de grasa; no mide pérdida real. Balance neto:{' '}
          {number(progress.netKcal)} kcal en {progress.recordedDays} días completos hasta {date}.
          Los superávits restan; los días incompletos no cuentan.
        </p>
      </div>
        <div className="fat-progress-weekly" aria-labelledby={`${id}-weekly-title`}>
          <h3 id={`${id}-weekly-title`}>Déficit calórico y grasa estimada por semana</h3>
          <p className="muted">
            Semanas de lunes a domingo. El déficit registrado dividido entre 7.700 kcal estima grasa; solo se cuentan días completos y la semana en curso puede estar parcial.
          </p>
          <div className="fat-progress-weekly-layout">
            <div className="fat-progress-weekly-flame">
              <FlameIllustration fraction={selectedWeek.estimatedKg} id={weeklyId} label="Referencia visual: 1 kg" />
              <h4>Grasa estimada semanal</h4>
              <strong>{number(selectedWeek.estimatedKg)} kg</strong>
              <p className="mini muted">{weekLabel(selectedWeek.start, selectedWeek.end)} · {selectedWeek.recordedDays ? `${number(selectedWeek.netKcal)} kcal netas · ${selectedWeek.recordedDays} días completos` : 'Sin registros completos'}</p>
              {selectedWeek.netKcal < 0 && <p className="mini muted">Superávit neto: {number(-selectedWeek.netKcal)} kcal · 0 kg estimados</p>}
            </div>
            <div className="fat-progress-weekly-table">
          {!weekly.weeks.length ? (
            <p className="muted">Todavía no hay balances diarios completos.</p>
          ) : (
            <>
              {weekly.bestNetKcal === null ? <p className="muted">Sin semanas con déficit neto registrado.</p> : <p className="fat-progress-best">Mayor déficit semanal: {weekly.weeks.filter((week) => week.netKcal === weekly.bestNetKcal).map((week) => weekLabel(week.start, week.end)).join(' · ')} · {number(weekly.bestNetKcal)} kcal ≈ {number(weekly.bestNetKcal / 7700)} kg{weekly.tiedBest ? ' (empate)' : ''}</p>}
              <div className="table-wrap" tabIndex={0} role="region" aria-label="Desglose semanal de grasa estimada">
                <table>
                  <thead>
                    <tr><th scope="col">Semana</th><th scope="col">Días completos</th><th scope="col">Consumo (kcal)</th><th scope="col">Gasto total (kcal)</th><th scope="col">Déficit calórico (kcal)</th><th scope="col">Grasa estimada (kg)</th><th scope="col">Nota</th></tr>
                  </thead>
                  <tbody>
                    {weekly.weeks.map((week) => {
                      const isBest = weekly.bestNetKcal !== null && week.netKcal === weekly.bestNetKcal;
                      const notes = [isBest ? (weekly.tiedBest ? 'Empate: mayor balance positivo' : 'Semana que más quemó') : '', week.partial ? 'Semana actual parcial' : ''].filter(Boolean).join(' · ');
                      const calorieLabel = week.netKcal < 0 ? `Superávit ${number(-week.netKcal)} kcal` : `${number(week.netKcal)} kcal`;
                      return <tr key={week.start} className={isBest ? 'fat-progress-best-row' : undefined}><th scope="row">{weekLabel(week.start, week.end)}</th><td>{week.recordedDays}</td><td>{number(week.consumptionKcal)} kcal</td><td>{number(week.expenditureKcal)} kcal</td><td>{calorieLabel}</td><td>{number(week.estimatedKg)} kg</td><td>{notes}</td></tr>;
                    })}
                  </tbody>
                </table>
              </div>
              <p className="muted">Consumo y gasto total suman únicamente los mismos días completos usados para el déficit. Los kg semanales son una referencia de cada déficit positivo y no se proyectan a siete días cuando la semana está parcial; los superávits muestran 0 kg y siguen restando del acumulado global.</p>
            </>
          )}
            </div>
          </div>
        </div>
    </section>
  );
}
