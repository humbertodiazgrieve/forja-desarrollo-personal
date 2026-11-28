import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { describe, expect, it } from 'vitest';

const html = readFileSync(new URL('../../public/performance/index.html', import.meta.url), 'utf8');
const script = readFileSync(new URL('../../public/performance/app.js', import.meta.url), 'utf8');

function mount() {
  const dom = new JSDOM(html, { runScripts: 'outside-only', url: 'https://forja.test/performance/index.html' });
  dom.window.structuredClone = globalThis.structuredClone;
  dom.window.eval(script);
  return dom;
}

describe('Fitness OS composition update in the real iframe script', () => {
  it('migrates parent data without duplicates and keeps legacy/custom fields', () => {
    const dom = mount();
    const sent = [];
    dom.window.postMessage = (message) => sent.push(message);
    const legacy = { schemaVersion: 1, profile: { heightCm: null, ageAtCutoff: null, vo2max: null, fatGoalPct: null }, bio: [{ date: '2026-10-28', weight: 85, muscle: 38, custom: 'keep', source: 'old import' }], octDetail: { bmi: null, reportedFatFreeMass: null, visceralIndex: null, bmrKcal: null }, runs: [], activity: { month: '', days: null, steps: null, km: null, activeKcal: null }, nutrition: { kcal: null, proteinG: null, carbsG: null, fatG: null, tdeeLow: null, tdeeHigh: null, logs: [] }, week: [], core: [], notes: [], checks: {} };
    dom.window.dispatchEvent(new dom.window.MessageEvent('message', { origin: 'https://forja.test', source: dom.window, data: { channel: 'forja-fitness-os', type: 'forja:sync', data: legacy } }));
    const migrated = sent.at(-1).data;
    expect(migrated.bio).toHaveLength(4);
    expect(migrated.bio.find((row) => row.date === '2026-10-28')).toMatchObject({ muscle: 38, custom: 'keep', leanMass: 60.7, bmrKcal: 1872.8 });
    expect(migrated.bio.find((row) => row.date === '2026-11-24')).toMatchObject({ weight: 83, leanMass: 60.3, fat: 17.9, bmrKcal: 1845.3 });
    expect(migrated.bio.map((row) => row.date)).toEqual(['2026-06-17', '2026-09-28', '2026-10-28', '2026-11-24']);
    const sentCount = sent.length;
    const marked = { ...migrated, measurementSyncVersion: 'composition-2026-11-24-v2' };
    dom.window.dispatchEvent(new dom.window.MessageEvent('message', { origin: 'https://forja.test', source: dom.window, data: { channel: 'forja-fitness-os', type: 'forja:sync', data: marked } }));
    expect(sent).toHaveLength(sentCount);
    expect(dom.window.document.body.textContent).toContain('83');
    expect(dom.window.document.body.textContent).toContain('60.7');
    dom.window.close();
  });

  it('renders eight selectable history metrics and keyboard-scrollable tables', () => {
    const dom = mount();
    expect(dom.window.document.querySelector('#metric')?.querySelectorAll('option')).toHaveLength(8);
    expect(dom.window.document.querySelectorAll('.scroll[tabindex="0"][role="region"]').length).toBeGreaterThan(2);
    expect(dom.window.document.querySelectorAll('th[scope="col"]').length).toBeGreaterThan(8);
    dom.window.close();
  });
});
