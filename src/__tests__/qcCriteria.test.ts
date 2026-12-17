import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HTM0201_CRITERIA,
  buildVacPassTestResults,
  cloneQcCriteria,
  evaluateTestItem,
  formatCriterionLimit,
  formatCylinderResultsSummary,
  formatTestResultsSummary,
  getApplicableCriteria,
  getCylinderCriteria,
  getCylinderOverallStatus,
  getSuggestedOverallStatus,
  sanitizeQcCriteria,
  summarizeCylinderTests,
  summarizeItemTests,
} from '../utils/qcCriteria';

describe('qcCriteria (HTM 02-01 2006 QC(MGPS))', () => {
  it('separates base criteria (all TUs) from Full Test quality criteria per gas', () => {
    const oxyBase = getApplicableCriteria(DEFAULT_HTM0201_CRITERIA, 'OXY', false);
    const oxyFull = getApplicableCriteria(DEFAULT_HTM0201_CRITERIA, 'OXY', true);
    expect(oxyBase.map((c) => c.id)).toEqual(['oxy_conc', 'oxy_particulate', 'oxy_odour']);
    expect(oxyFull.map((c) => c.id)).toEqual([
      'oxy_conc',
      'oxy_particulate',
      'oxy_odour',
      'oxy_water',
      'oxy_co',
      'oxy_co2',
    ]);

    const ma4Full = getApplicableCriteria(DEFAULT_HTM0201_CRITERIA, 'MA4', true);
    expect(ma4Full.map((c) => c.id)).toContain('ma4_oil');
    expect(ma4Full.map((c) => c.id)).toContain('ma4_so2');
    expect(ma4Full.map((c) => c.id)).toContain('ma4_nox');

    // N2O, CO2, and Entonox should not include odour tests
    const n2oBase = getApplicableCriteria(DEFAULT_HTM0201_CRITERIA, 'N2O', false);
    expect(n2oBase.map((c) => c.id)).toEqual(['n2o_conc', 'n2o_particulate']);
    const co2Base = getApplicableCriteria(DEFAULT_HTM0201_CRITERIA, 'CO2', false);
    expect(co2Base.map((c) => c.id)).toEqual(['co2_conc', 'co2_particulate']);

    const entonoxBase = getApplicableCriteria(DEFAULT_HTM0201_CRITERIA, 'ENTONOX', false);
    const entonoxFull = getApplicableCriteria(DEFAULT_HTM0201_CRITERIA, 'ENTONOX', true);
    expect(entonoxBase.map((c) => c.id)).toEqual([
      'entonox_o2',
      'entonox_n2o',
      'entonox_particulate',
    ]);
    expect(entonoxFull.map((c) => c.id)).toEqual([
      'entonox_o2',
      'entonox_n2o',
      'entonox_particulate',
      'entonox_water',
      'entonox_co',
      'entonox_co2',
      'entonox_nox',
    ]);

    const vacBase = getApplicableCriteria(DEFAULT_HTM0201_CRITERIA, 'VAC', false);
    expect(vacBase).toHaveLength(1);
    expect(vacBase[0].id).toBe('vac_suction_identity');
  });

  it('evaluates numeric bounds, pass/fail, and text criteria accurately', () => {
    const oxyConc = DEFAULT_HTM0201_CRITERIA.OXY[0]; // 99.5 - 100
    expect(evaluateTestItem(oxyConc, { value: '99.8' })).toBe('pass');
    expect(evaluateTestItem(oxyConc, { value: '99.5' })).toBe('pass');
    expect(evaluateTestItem(oxyConc, { value: '99.4' })).toBe('fail');
    expect(evaluateTestItem(oxyConc, { value: '' })).toBe('untested');

    const ma4O2 = DEFAULT_HTM0201_CRITERIA.MA4[0]; // 20.4 - 21.4
    expect(evaluateTestItem(ma4O2, { value: '20.9' })).toBe('pass');
    expect(evaluateTestItem(ma4O2, { value: '20.3' })).toBe('fail');
    expect(evaluateTestItem(ma4O2, { value: '21.5' })).toBe('fail');

    const entonoxO2 = DEFAULT_HTM0201_CRITERIA.ENTONOX[0]; // 48 - 52
    expect(evaluateTestItem(entonoxO2, { value: '50.0' })).toBe('pass');
    expect(evaluateTestItem(entonoxO2, { value: '48' })).toBe('pass');
    expect(evaluateTestItem(entonoxO2, { value: '52' })).toBe('pass');
    expect(evaluateTestItem(entonoxO2, { value: '47.9' })).toBe('fail');
    expect(evaluateTestItem(entonoxO2, { value: '52.1' })).toBe('fail');

    const entonoxN2O = DEFAULT_HTM0201_CRITERIA.ENTONOX[1]; // 48 - 52
    expect(evaluateTestItem(entonoxN2O, { value: '50.0' })).toBe('pass');
    expect(evaluateTestItem(entonoxN2O, { value: '47.9' })).toBe('fail');
    expect(evaluateTestItem(entonoxN2O, { value: '52.1' })).toBe('fail');

    const ma4Oil = DEFAULT_HTM0201_CRITERIA.MA4.find((c) => c.id === 'ma4_oil')!; // 0 - 0.1
    expect(evaluateTestItem(ma4Oil, { value: '0.05' })).toBe('pass');
    expect(evaluateTestItem(ma4Oil, { value: '0.1' })).toBe('pass');
    expect(evaluateTestItem(ma4Oil, { value: '0.12' })).toBe('fail');

    const particulate = DEFAULT_HTM0201_CRITERIA.OXY[1];
    expect(evaluateTestItem(particulate, { value: 'pass' })).toBe('pass');
    expect(evaluateTestItem(particulate, { value: 'fail' })).toBe('fail');
    expect(evaluateTestItem(particulate, { value: '' })).toBe('untested');

    expect(
      evaluateTestItem(
        { id: 't1', name: '備註項', scope: 'all', inputType: 'text', enabled: true },
        { value: '正常', verdict: 'fail' },
      ),
    ).toBe('fail');
  });

  it('summarizes item tests and computes smart suggestedStatus (Completed / Defect / null)', () => {
    // All base OXY criteria pass -> Completed
    const allPass = summarizeItemTests(
      {
        gasType: 'OXY',
        isFullTest: false,
        testResults: {
          oxy_conc: { value: '99.8' },
          oxy_particulate: { value: 'pass' },
          oxy_odour: { value: 'pass' },
        },
      },
      DEFAULT_HTM0201_CRITERIA,
    );
    expect(allPass).toEqual({
      total: 3,
      tested: 3,
      passed: 3,
      failed: 0,
      suggestedStatus: 'Completed',
    });

    // Same results on a Full Test TU -> incomplete (3/6), so suggestedStatus is null
    const partialFull = summarizeItemTests(
      {
        gasType: 'OXY',
        isFullTest: true,
        testResults: {
          oxy_conc: { value: '99.8' },
          oxy_particulate: { value: 'pass' },
          oxy_odour: { value: 'pass' },
        },
      },
      DEFAULT_HTM0201_CRITERIA,
    );
    expect(partialFull).toEqual({
      total: 6,
      tested: 3,
      passed: 3,
      failed: 0,
      suggestedStatus: null,
    });

    // Any failed criterion -> Defect immediately
    const oneFail = summarizeItemTests(
      {
        gasType: 'OXY',
        isFullTest: true,
        testResults: {
          oxy_conc: { value: '99.8' },
          oxy_water: { value: '80' }, // > 67 ppm -> fail
        },
      },
      DEFAULT_HTM0201_CRITERIA,
    );
    expect(oneFail.failed).toBe(1);
    expect(oneFail.suggestedStatus).toBe('Defect');
  });

  it('sanitizes custom criteria and formats limits & CSV summaries cleanly', () => {
    const custom = cloneQcCriteria(DEFAULT_HTM0201_CRITERIA);
    custom.OXY.push({
      id: 'custom_dewpoint',
      name: '露點溫度',
      scope: 'full_test',
      inputType: 'number',
      max: -46,
      unit: '°C',
      enabled: true,
    });

    const sanitized = sanitizeQcCriteria({ OXY: custom.OXY });
    expect(sanitized.OXY.find((c) => c.id === 'custom_dewpoint')).toMatchObject({
      name: '露點溫度',
      max: -46,
      unit: '°C',
    });
    // Missing gases fall back to defaults
    expect(sanitized.MA4.length).toBe(DEFAULT_HTM0201_CRITERIA.MA4.length);

    expect(formatCriterionLimit(DEFAULT_HTM0201_CRITERIA.OXY[0])).toBe('≥ 99.5 % v/v');
    expect(formatCriterionLimit(DEFAULT_HTM0201_CRITERIA.MA4[0])).toBe('20.4–21.4 % v/v');
    expect(formatCriterionLimit(DEFAULT_HTM0201_CRITERIA.OXY[3])).toBe('≤ 67 ppm');

    const summaryStr = formatTestResultsSummary(
      {
        gasType: 'OXY',
        isFullTest: true,
        testResults: {
          oxy_conc: { value: '99.7' },
          oxy_particulate: { value: 'pass' },
          oxy_water: { value: '67', operator: '<=' },
          oxy_co: { value: '2', operator: '=' },
        },
      },
      DEFAULT_HTM0201_CRITERIA,
    );
    expect(summaryStr).toBe(
      'O₂ 濃度: 99.7 % v/v (合格); 微粒檢查: 合格; 水分 (H₂O): ≤ 67 ppm (合格); 一氧化碳 (CO): 2 ppm (合格)',
    );
  });

  it('supports independent Cylinder Test criteria, status suggestion rules, and legacy v1 migration', () => {
    expect(getCylinderCriteria(DEFAULT_HTM0201_CRITERIA, 'OXY').map((c) => c.id)).toEqual([
      'cyl_oxy_conc',
      'cyl_oxy_particulate',
    ]);
    expect(getCylinderCriteria(DEFAULT_HTM0201_CRITERIA, 'ENTONOX').map((c) => c.id)).toEqual([
      'cyl_entonox_o2',
      'cyl_entonox_n2o',
      'cyl_entonox_particulate',
    ]);
    expect(getCylinderCriteria(DEFAULT_HTM0201_CRITERIA, 'VAC')).toEqual([]);

    // Cylinder Test all-pass alone does NOT mark overall status as Completed
    const emptyMain = summarizeItemTests(
      { gasType: 'OXY', isFullTest: false, testResults: {} },
      DEFAULT_HTM0201_CRITERIA,
    );
    const passedCyl = summarizeCylinderTests(
      {
        gasType: 'OXY',
        isCylinderTest: true,
        cylinderTestResults: {
          cyl_oxy_conc: { value: '99.8' },
          cyl_oxy_particulate: { value: 'pass' },
        },
      },
      DEFAULT_HTM0201_CRITERIA,
    );
    expect(passedCyl).toEqual({
      total: 2,
      tested: 2,
      passed: 2,
      failed: 0,
      suggestedStatus: 'Completed',
    });
    expect(getSuggestedOverallStatus(emptyMain, passedCyl)).toBeNull();

    // Cylinder Test failure suggests Defect for Cylinder independently, without overriding formal status
    const failedCyl = summarizeCylinderTests(
      {
        gasType: 'OXY',
        isCylinderTest: true,
        cylinderTestResults: {
          cyl_oxy_conc: { value: '98.0' },
          cyl_oxy_particulate: { value: 'pass' },
        },
      },
      DEFAULT_HTM0201_CRITERIA,
    );
    expect(failedCyl.failed).toBe(1);
    expect(failedCyl.suggestedStatus).toBe('Defect');
    expect(getSuggestedOverallStatus(emptyMain, failedCyl)).toBeNull();

    // Explicit cylinderStatus takes precedence even without detailed numeric entries
    expect(
      getCylinderOverallStatus(
        { gasType: 'OXY', isCylinderTest: true, cylinderStatus: 'Completed' },
        DEFAULT_HTM0201_CRITERIA,
      ),
    ).toBe('Completed');
    // Legacy items without cylinderStatus fall back to inferring from cylinderTestResults
    expect(
      getCylinderOverallStatus(
        {
          gasType: 'OXY',
          isCylinderTest: true,
          cylinderTestResults: {
            cyl_oxy_conc: { value: '99.8' },
            cyl_oxy_particulate: { value: 'pass' },
          },
        },
        DEFAULT_HTM0201_CRITERIA,
      ),
    ).toBe('Completed');

    // CSV summary for Cylinder Test
    expect(
      formatCylinderResultsSummary(
        {
          gasType: 'OXY',
          isCylinderTest: true,
          cylinderTestResults: {
            cyl_oxy_conc: { value: '99.7' },
            cyl_oxy_particulate: { value: 'pass' },
          },
        },
        DEFAULT_HTM0201_CRITERIA,
      ),
    ).toBe('O₂ 濃度: 99.7 % v/v (合格); 微粒檢查: 合格');

    // Legacy v1 saved criteria (no cylinder_test items) migrates by appending defaults
    const legacyV1Oxy = DEFAULT_HTM0201_CRITERIA.OXY.filter((c) => c.scope !== 'cylinder_test');
    const migrated = sanitizeQcCriteria({ OXY: legacyV1Oxy }, 1);
    expect(migrated.OXY.filter((c) => c.scope === 'cylinder_test')).toHaveLength(2);

    // v2 saved criteria respects deliberate deletion of cylinder_test items
    const keptV2 = sanitizeQcCriteria({ OXY: legacyV1Oxy }, 2);
    expect(keptV2.OXY.filter((c) => c.scope === 'cylinder_test')).toHaveLength(0);
  });

  it('auto-populates passing detail criteria for VAC items only on batch completion', () => {
    const vacResults = buildVacPassTestResults(
      { gasType: 'VAC', isFullTest: false, testResults: {} },
      DEFAULT_HTM0201_CRITERIA,
    );
    expect(vacResults).toEqual({
      vac_suction_identity: { value: 'pass' },
    });
    expect(
      summarizeItemTests(
        { gasType: 'VAC', isFullTest: false, testResults: vacResults },
        DEFAULT_HTM0201_CRITERIA,
      ),
    ).toEqual({
      total: 1,
      tested: 1,
      passed: 1,
      failed: 0,
      suggestedStatus: 'Completed',
    });

    // Non-VAC gases must not be auto-populated
    expect(
      buildVacPassTestResults(
        { gasType: 'OXY', isFullTest: false, testResults: {} },
        DEFAULT_HTM0201_CRITERIA,
      ),
    ).toBeUndefined();
  });
});
