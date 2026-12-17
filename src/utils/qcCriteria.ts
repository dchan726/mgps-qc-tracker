import { GAS_KEYS } from '../config/constants';
import type {
  KnownGasType,
  QcStatus,
  QcTestCriteriaByGas,
  QcTestCriterion,
  QcTestInputType,
  QcTestItemResult,
  QcTestResultsMap,
  QcTestScope,
  QcTestVerdict,
  TuItem,
} from '../types/qc';

/**
 * Built-in HTM 02-01 (2006) Quality Controller (QC(MGPS)) test criteria.
 * Covers gas identity, particulate/odour checks (all TUs) and full pharmacopoeial
 * gas quality & impurity checks (Full Test TUs). Excludes engineering/mechanical/pressure/flow tests.
 */
export const DEFAULT_HTM0201_CRITERIA: Record<KnownGasType, QcTestCriterion[]> = {
  OXY: [
    {
      id: 'oxy_conc',
      name: 'O₂ 濃度',
      scope: 'all',
      inputType: 'number',
      unit: '% v/v',
      min: 99.5,
      max: 100,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'oxy_particulate',
      name: '微粒檢查',
      scope: 'all',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
    {
      id: 'oxy_odour',
      name: '異味檢查',
      scope: 'all',
      inputType: 'pass_fail',
      criteriaText: '無異味',
      enabled: true,
      isDefault: true,
    },
    {
      id: 'oxy_water',
      name: '水分 (H₂O)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 67,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'oxy_co',
      name: '一氧化碳 (CO)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 5,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'oxy_co2',
      name: '二氧化碳 (CO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 300,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_oxy_conc',
      name: 'O₂ 濃度',
      scope: 'cylinder_test',
      inputType: 'number',
      unit: '% v/v',
      min: 99.5,
      max: 100,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_oxy_particulate',
      name: '微粒檢查',
      scope: 'cylinder_test',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
  ],

  MA4: [
    {
      id: 'ma4_o2',
      name: 'O₂ 濃度',
      scope: 'all',
      inputType: 'number',
      unit: '% v/v',
      min: 20.4,
      max: 21.4,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'ma4_particulate',
      name: '微粒檢查',
      scope: 'all',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
    {
      id: 'ma4_odour',
      name: '異味檢查',
      scope: 'all',
      inputType: 'pass_fail',
      criteriaText: '無異味',
      enabled: true,
      isDefault: true,
    },
    {
      id: 'ma4_water',
      name: '水分 (H₂O)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 67,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'ma4_oil',
      name: '油分 (Oil)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'mg/m³',
      min: 0,
      max: 0.1,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'ma4_co',
      name: '一氧化碳 (CO)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 5,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'ma4_co2',
      name: '二氧化碳 (CO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 500,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'ma4_so2',
      name: '二氧化硫 (SO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 1,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'ma4_nox',
      name: '氮氧化物 (NO / NO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 2,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_ma4_o2',
      name: 'O₂ 濃度',
      scope: 'cylinder_test',
      inputType: 'number',
      unit: '% v/v',
      min: 20.4,
      max: 21.4,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_ma4_particulate',
      name: '微粒檢查',
      scope: 'cylinder_test',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
  ],

  SA7: [
    {
      id: 'sa7_o2',
      name: 'O₂ 濃度',
      scope: 'all',
      inputType: 'number',
      unit: '% v/v',
      min: 20.4,
      max: 21.4,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'sa7_particulate',
      name: '微粒檢查',
      scope: 'all',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
    {
      id: 'sa7_odour',
      name: '異味檢查',
      scope: 'all',
      inputType: 'pass_fail',
      criteriaText: '無異味',
      enabled: true,
      isDefault: true,
    },
    {
      id: 'sa7_water',
      name: '水分 (H₂O)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 67,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'sa7_oil',
      name: '油分 (Oil)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'mg/m³',
      min: 0,
      max: 0.1,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'sa7_co',
      name: '一氧化碳 (CO)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 5,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'sa7_co2',
      name: '二氧化碳 (CO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 500,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'sa7_so2',
      name: '二氧化硫 (SO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 1,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'sa7_nox',
      name: '氮氧化物 (NO / NO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 2,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_sa7_o2',
      name: 'O₂ 濃度',
      scope: 'cylinder_test',
      inputType: 'number',
      unit: '% v/v',
      min: 20.4,
      max: 21.4,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_sa7_particulate',
      name: '微粒檢查',
      scope: 'cylinder_test',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
  ],

  N2O: [
    {
      id: 'n2o_conc',
      name: 'N₂O 濃度',
      scope: 'all',
      inputType: 'number',
      unit: '% v/v',
      min: 98.0,
      max: 100,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'n2o_particulate',
      name: '微粒檢查',
      scope: 'all',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
    {
      id: 'n2o_water',
      name: '水分 (H₂O)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 67,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'n2o_co',
      name: '一氧化碳 (CO)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 5,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'n2o_co2',
      name: '二氧化碳 (CO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 300,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'n2o_nox',
      name: '氮氧化物 (NO / NO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 2,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_n2o_conc',
      name: 'N₂O 濃度',
      scope: 'cylinder_test',
      inputType: 'number',
      unit: '% v/v',
      min: 98.0,
      max: 100,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_n2o_particulate',
      name: '微粒檢查',
      scope: 'cylinder_test',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
  ],

  ENTONOX: [
    {
      id: 'entonox_o2',
      name: 'O₂ 濃度',
      scope: 'all',
      inputType: 'number',
      unit: '% v/v',
      min: 48,
      max: 52,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'entonox_n2o',
      name: 'N₂O 濃度',
      scope: 'all',
      inputType: 'number',
      unit: '% v/v',
      min: 48,
      max: 52,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'entonox_particulate',
      name: '微粒檢查',
      scope: 'all',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
    {
      id: 'entonox_water',
      name: '水分 (H₂O)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 67,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'entonox_co',
      name: '一氧化碳 (CO)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 5,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'entonox_co2',
      name: '二氧化碳 (CO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 300,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'entonox_nox',
      name: '氮氧化物 (NO / NO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 2,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_entonox_o2',
      name: 'O₂ 濃度',
      scope: 'cylinder_test',
      inputType: 'number',
      unit: '% v/v',
      min: 48,
      max: 52,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_entonox_n2o',
      name: 'N₂O 濃度',
      scope: 'cylinder_test',
      inputType: 'number',
      unit: '% v/v',
      min: 48,
      max: 52,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_entonox_particulate',
      name: '微粒檢查',
      scope: 'cylinder_test',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
  ],

  CO2: [
    {
      id: 'co2_conc',
      name: 'CO₂ 濃度',
      scope: 'all',
      inputType: 'number',
      unit: '% v/v',
      min: 99.5,
      max: 100,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'co2_particulate',
      name: '微粒檢查',
      scope: 'all',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
    {
      id: 'co2_water',
      name: '水分 (H₂O)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 67,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'co2_co',
      name: '一氧化碳 (CO)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 5,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'co2_so2',
      name: '二氧化硫 (SO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 2,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'co2_nox',
      name: '氮氧化物 (NO / NO₂)',
      scope: 'full_test',
      inputType: 'number',
      unit: 'ppm',
      min: 0,
      max: 2,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_co2_conc',
      name: 'CO₂ 濃度',
      scope: 'cylinder_test',
      inputType: 'number',
      unit: '% v/v',
      min: 99.5,
      max: 100,
      enabled: true,
      isDefault: true,
    },
    {
      id: 'cyl_co2_particulate',
      name: '微粒檢查',
      scope: 'cylinder_test',
      inputType: 'pass_fail',
      criteriaText: '無可見微粒',
      enabled: true,
      isDefault: true,
    },
  ],

  VAC: [
    {
      id: 'vac_suction_identity',
      name: '負壓吸力辨識',
      scope: 'all',
      inputType: 'pass_fail',
      criteriaText: '確認為負壓且無正壓氣體串接',
      enabled: true,
      isDefault: true,
    },
  ],
};

export const QC_CRITERIA_SCHEMA_VERSION = 2;

const VALID_SCOPES = new Set<string>(['all', 'full_test', 'cylinder_test']);
const VALID_INPUT_TYPES = new Set<string>(['number', 'pass_fail', 'text']);

const toOptionalFiniteNumber = (val: unknown): number | undefined => {
  if (val === '' || val === null || val === undefined) return undefined;
  const num = Number(val);
  return Number.isFinite(num) ? num : undefined;
};

export const cloneQcCriteria = (criteria: QcTestCriteriaByGas): QcTestCriteriaByGas => {
  const out: QcTestCriteriaByGas = {};
  Object.entries(criteria).forEach(([gas, list]) => {
    out[gas] = list.map((c) => ({ ...c }));
  });
  return out;
};

export const getDefaultCriteriaForGas = (gasType: string): QcTestCriterion[] => {
  const code = String(gasType || '').toUpperCase() as KnownGasType;
  const list = DEFAULT_HTM0201_CRITERIA[code];
  return list ? list.map((c) => ({ ...c })) : [];
};

export const sanitizeCriterion = (raw: unknown): QcTestCriterion | null => {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const id = String(r.id || '').trim();
  const name = String(r.name || '').trim();
  if (!id || !name) return null;

  const scope: QcTestScope = VALID_SCOPES.has(String(r.scope))
    ? (r.scope as QcTestScope)
    : 'all';
  const inputType: QcTestInputType = VALID_INPUT_TYPES.has(String(r.inputType))
    ? (r.inputType as QcTestInputType)
    : 'pass_fail';

  const min = toOptionalFiniteNumber(r.min);
  const max = toOptionalFiniteNumber(r.max);
  const unit = String(r.unit || '').trim();
  const criteriaText = String(r.criteriaText || '').trim();

  return {
    id,
    name,
    scope,
    inputType,
    ...(unit ? { unit } : {}),
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    ...(criteriaText ? { criteriaText } : {}),
    enabled: r.enabled !== false,
    ...(r.isDefault ? { isDefault: true } : {}),
  };
};

/**
 * Sanitizes custom QC criteria loaded from Firestore / localStorage.
 * Ensures all known gas keys exist and migrates legacy v1 configs by appending
 * default cylinder_test criteria once if none are present.
 */
export const sanitizeQcCriteria = (
  raw: unknown,
  schemaVersion?: number,
): QcTestCriteriaByGas => {
  const defaults = cloneQcCriteria(DEFAULT_HTM0201_CRITERIA);
  if (!raw || typeof raw !== 'object') return defaults;

  const r = raw as Record<string, unknown>;
  const isLegacyV1 = schemaVersion !== undefined ? schemaVersion < 2 : false;
  const out: QcTestCriteriaByGas = {};

  const allGasKeys = Array.from(new Set([...GAS_KEYS, ...Object.keys(r)]));
  for (const gas of allGasKeys) {
    const key = gas.toUpperCase();
    const rawList = r[key] ?? r[gas];
    if (Array.isArray(rawList)) {
      const seen = new Set<string>();
      const cleaned: QcTestCriterion[] = [];
      for (const entry of rawList) {
        const item = sanitizeCriterion(entry);
        if (item && !seen.has(item.id)) {
          seen.add(item.id);
          cleaned.push(item);
        }
      }
      if (isLegacyV1 && defaults[key]) {
        const hasAnyCylinder = cleaned.some((c) => c.scope === 'cylinder_test');
        if (!hasAnyCylinder) {
          defaults[key]
            .filter((c) => c.scope === 'cylinder_test')
            .forEach((c) => {
              if (!seen.has(c.id)) {
                seen.add(c.id);
                cleaned.push({ ...c });
              }
            });
        }
      }
      out[key] = cleaned;
    } else if (defaults[key]) {
      out[key] = defaults[key];
    }
  }

  return out;
};

export const sanitizeTestResultsMap = (raw: unknown): QcTestResultsMap | undefined => {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const cleaned: QcTestResultsMap = {};
  let hasEntries = false;

  for (const [criterionId, rawEntry] of Object.entries(r)) {
    const id = String(criterionId || '').trim();
    if (!id || !rawEntry || typeof rawEntry !== 'object') continue;
    const e = rawEntry as Record<string, unknown>;
    const value = String(e.value ?? '').trim();
    const note = String(e.note ?? '').trim();
    const operator = e.operator === '<=' || e.operator === '=' ? e.operator : undefined;
    const verdict = e.verdict === 'pass' || e.verdict === 'fail' ? e.verdict : undefined;
    const inspectedBy = String(e.inspectedBy ?? '').trim();
    const inspectedAt = String(e.inspectedAt ?? '').trim();
    if (!value && !note && !verdict) continue;
    cleaned[id] = {
      value,
      ...(operator && value ? { operator } : {}),
      ...(verdict ? { verdict } : {}),
      ...(note ? { note } : {}),
      ...(inspectedBy ? { inspectedBy } : {}),
      ...(inspectedAt ? { inspectedAt } : {}),
    };
    hasEntries = true;
  }

  return hasEntries ? cleaned : undefined;
};

/**
 * Returns enabled criteria applicable to a specific gas and Full Test flag.
 */
export const getApplicableCriteria = (
  criteriaByGas: QcTestCriteriaByGas,
  gasType: string,
  isFullTest = false,
): QcTestCriterion[] => {
  const code = String(gasType || '').toUpperCase();
  const list = criteriaByGas[code] ?? DEFAULT_HTM0201_CRITERIA[code as KnownGasType] ?? [];
  return list.filter((c) => c.enabled && (c.scope === 'all' || (c.scope === 'full_test' && isFullTest)));
};

/**
 * Returns enabled Cylinder Test criteria for a specific gas.
 */
export const getCylinderCriteria = (
  criteriaByGas: QcTestCriteriaByGas,
  gasType: string,
): QcTestCriterion[] => {
  const code = String(gasType || '').toUpperCase();
  const list = criteriaByGas[code] ?? DEFAULT_HTM0201_CRITERIA[code as KnownGasType] ?? [];
  return list.filter((c) => c.enabled && c.scope === 'cylinder_test');
};

/**
 * Evaluates a single test item against its criterion.
 */
export const evaluateTestItem = (
  criterion: QcTestCriterion,
  result?: QcTestItemResult,
): QcTestVerdict => {
  if (!result) return 'untested';
  const rawVal = String(result.value ?? '').trim();

  if (criterion.inputType === 'pass_fail') {
    if (rawVal === 'pass') return 'pass';
    if (rawVal === 'fail') return 'fail';
    return 'untested';
  }

  if (criterion.inputType === 'number') {
    if (!rawVal) return 'untested';
    const numericStr = rawVal.replace(/^(?:≤|<=|<)\s*/, '');
    const num = Number(numericStr);
    if (!Number.isFinite(num)) return 'fail';
    if (criterion.min !== undefined && num < criterion.min) return 'fail';
    if (criterion.max !== undefined && num > criterion.max) return 'fail';
    return 'pass';
  }

  // Free text criterion: uses explicit pass/fail verdict if chosen, else passes if non-empty text
  if (result.verdict === 'pass' || result.verdict === 'fail') return result.verdict;
  return rawVal ? 'pass' : 'untested';
};

export interface ItemTestSummary {
  total: number;
  tested: number;
  passed: number;
  failed: number;
  suggestedStatus: QcStatus | null;
}

/**
 * Summarizes test progress and computes smart suggested overall QC status:
 * - Any failed item -> 'Defect'
 * - All applicable items passed (total > 0) -> 'Completed'
 * - Otherwise -> null
 */
export const summarizeItemTests = (
  item: Pick<TuItem, 'gasType' | 'isFullTest' | 'testResults'>,
  criteriaByGas: QcTestCriteriaByGas,
): ItemTestSummary => {
  const applicable = getApplicableCriteria(criteriaByGas, item.gasType, Boolean(item.isFullTest));
  const results = item.testResults || {};

  let tested = 0;
  let passed = 0;
  let failed = 0;

  for (const c of applicable) {
    const verdict = evaluateTestItem(c, results[c.id]);
    if (verdict === 'pass') {
      tested += 1;
      passed += 1;
    } else if (verdict === 'fail') {
      tested += 1;
      failed += 1;
    }
  }

  const total = applicable.length;
  let suggestedStatus: QcStatus | null = null;
  if (failed > 0) {
    suggestedStatus = 'Defect';
  } else if (total > 0 && passed === total) {
    suggestedStatus = 'Completed';
  }

  return { total, tested, passed, failed, suggestedStatus };
};

export interface CylinderTestSummary {
  total: number;
  tested: number;
  passed: number;
  failed: number;
  suggestedStatus: QcStatus | null;
}

/**
 * Summarizes independent Cylinder Test progress for an item.
 */
export const summarizeCylinderTests = (
  item: Pick<TuItem, 'gasType' | 'isCylinderTest' | 'cylinderTestResults'>,
  criteriaByGas: QcTestCriteriaByGas,
): CylinderTestSummary => {
  if (!item.isCylinderTest) {
    return { total: 0, tested: 0, passed: 0, failed: 0, suggestedStatus: null };
  }
  const applicable = getCylinderCriteria(criteriaByGas, item.gasType);
  const results = item.cylinderTestResults || {};

  let tested = 0;
  let passed = 0;
  let failed = 0;

  for (const c of applicable) {
    const verdict = evaluateTestItem(c, results[c.id]);
    if (verdict === 'pass') {
      tested += 1;
      passed += 1;
    } else if (verdict === 'fail') {
      tested += 1;
      failed += 1;
    }
  }

  const total = applicable.length;
  let suggestedStatus: QcStatus | null = null;
  if (failed > 0) {
    suggestedStatus = 'Defect';
  } else if (total > 0 && passed === total) {
    suggestedStatus = 'Completed';
  }

  return { total, tested, passed, failed, suggestedStatus };
};

/**
 * Resolves the independent overall status of a TU's Cylinder Test slot.
 * Prefers explicit item.cylinderStatus when set; otherwise infers from cylinderTestResults
 * for backward compatibility with legacy records.
 * Returns null if the item is not flagged for Cylinder Test.
 */
export const getCylinderOverallStatus = (
  item: Pick<TuItem, 'gasType' | 'isCylinderTest' | 'cylinderStatus' | 'cylinderTestResults'>,
  criteriaByGas: QcTestCriteriaByGas,
): QcStatus | null => {
  if (!item.isCylinderTest) return null;
  if (
    item.cylinderStatus === 'Completed' ||
    item.cylinderStatus === 'Defect' ||
    item.cylinderStatus === 'Pending'
  ) {
    return item.cylinderStatus;
  }
  const cyl = summarizeCylinderTests(item, criteriaByGas);
  if (cyl.failed > 0) return 'Defect';
  if (cyl.total > 0 && cyl.passed === cyl.total) return 'Completed';
  return 'Pending';
};

export interface ItemTestSlotCounts {
  total: number;
  completed: number;
  defect: number;
  pending: number;
  cylinderStatus: QcStatus | null;
}

/**
 * Computes weighted test counts for a TU item:
 * - Standard / Full Test TU = 1 test slot (formal status)
 * - Cylinder Test TU = 2 test slots (1 formal + 1 independent Cylinder Test)
 */
export const getItemTestCounts = (
  item: Pick<
    TuItem,
    'status' | 'gasType' | 'isCylinderTest' | 'cylinderStatus' | 'cylinderTestResults'
  >,
  criteriaByGas: QcTestCriteriaByGas,
): ItemTestSlotCounts => {
  let total = 1;
  let completed = item.status === 'Completed' ? 1 : 0;
  let defect = item.status === 'Defect' ? 1 : 0;
  let pending = item.status !== 'Completed' && item.status !== 'Defect' ? 1 : 0;

  const cylinderStatus = getCylinderOverallStatus(item, criteriaByGas);
  if (cylinderStatus !== null) {
    total += 1;
    if (cylinderStatus === 'Completed') completed += 1;
    else if (cylinderStatus === 'Defect') defect += 1;
    else pending += 1;
  }

  return { total, completed, defect, pending, cylinderStatus };
};

/**
 * Computes smart suggested overall formal QC status from formal test entries.
 * Cylinder Test has its own independent status and does not override formal status.
 */
export const getSuggestedOverallStatus = (
  mainSummary: ItemTestSummary,
  _cylinderSummary?: CylinderTestSummary,
): QcStatus | null => {
  if (mainSummary.failed > 0) {
    return 'Defect';
  }
  if (mainSummary.total > 0 && mainSummary.passed === mainSummary.total) {
    return 'Completed';
  }
  return null;
};

/**
 * Formats a human-readable acceptance criterion label (e.g. "≥ 99.5 % v/v", "20.4–21.4 % v/v", "≤ 67 ppm").
 */
export const formatCriterionLimit = (c: QcTestCriterion): string => {
  if (c.inputType === 'number') {
    const unitSuffix = c.unit ? ` ${c.unit}` : '';
    if (c.min !== undefined && c.max !== undefined) {
      if (c.min === 0) return `≤ ${c.max}${unitSuffix}`;
      if (c.max === 100 && c.unit?.includes('%')) return `≥ ${c.min}${unitSuffix}`;
      return `${c.min}–${c.max}${unitSuffix}`;
    }
    if (c.min !== undefined) return `≥ ${c.min}${unitSuffix}`;
    if (c.max !== undefined) return `≤ ${c.max}${unitSuffix}`;
    return c.criteriaText || (c.unit ? `數值 (${c.unit})` : '數值紀錄');
  }
  return c.criteriaText || (c.inputType === 'pass_fail' ? '合格 / 不合格' : '文字紀錄');
};

const formatCriteriaEntries = (
  criteria: QcTestCriterion[],
  results: QcTestResultsMap,
): string => {
  const parts: string[] = [];

  for (const c of criteria) {
    const res = results[c.id];
    const verdict = evaluateTestItem(c, res);
    if (verdict === 'untested' || !res) continue;

    const verdictLabel = verdict === 'pass' ? '合格' : '不合格';
    if (c.inputType === 'pass_fail') {
      parts.push(`${c.name}: ${verdictLabel}`);
    } else if (c.inputType === 'number') {
      const unitStr = c.unit ? ` ${c.unit}` : '';
      const useLte =
        res.operator === '<=' || (res.operator === undefined && c.scope === 'full_test');
      const prefix = useLte && !/^(?:≤|<=|<)/.test(res.value) ? '≤ ' : '';
      parts.push(`${c.name}: ${prefix}${res.value}${unitStr} (${verdictLabel})`);
    } else {
      parts.push(`${c.name}: ${res.value} (${verdictLabel})`);
    }
  }

  return parts.join('; ');
};

/**
 * Builds passing detail testResults for a VAC item when batch-marked as Completed.
 * Returns undefined for non-VAC items or if no applicable pass_fail/text criteria exist.
 */
export const buildVacPassTestResults = (
  item: Pick<TuItem, 'gasType' | 'isFullTest' | 'testResults'>,
  criteriaByGas: QcTestCriteriaByGas,
): QcTestResultsMap | undefined => {
  if (String(item.gasType || '').trim().toUpperCase() !== 'VAC') return undefined;
  const applicable = getApplicableCriteria(criteriaByGas, item.gasType, Boolean(item.isFullTest));
  const next: QcTestResultsMap = { ...(item.testResults || {}) };
  let touched = false;

  for (const c of applicable) {
    if (c.inputType === 'pass_fail') {
      next[c.id] = { ...(next[c.id] || {}), value: 'pass' };
      touched = true;
    } else if (c.inputType === 'text') {
      next[c.id] = {
        ...(next[c.id] || {}),
        value: next[c.id]?.value || '合格',
        verdict: 'pass',
      };
      touched = true;
    }
  }

  return touched ? next : undefined;
};

/**
 * Builds passing Cylinder Test results for a VAC item (if custom VAC cylinder criteria are configured).
 */
export const buildVacPassCylinderResults = (
  item: Pick<TuItem, 'gasType' | 'isCylinderTest' | 'cylinderTestResults'>,
  criteriaByGas: QcTestCriteriaByGas,
  stamp: { inspectedBy: string; inspectedAt: string },
): QcTestResultsMap | undefined => {
  if (!item.isCylinderTest || String(item.gasType || '').trim().toUpperCase() !== 'VAC') {
    return undefined;
  }
  const applicable = getCylinderCriteria(criteriaByGas, item.gasType);
  if (applicable.length === 0) return undefined;
  const next: QcTestResultsMap = { ...(item.cylinderTestResults || {}) };
  let touched = false;

  for (const c of applicable) {
    if (c.inputType === 'pass_fail') {
      next[c.id] = {
        ...(next[c.id] || {}),
        value: 'pass',
        inspectedBy: stamp.inspectedBy,
        inspectedAt: stamp.inspectedAt,
      };
      touched = true;
    } else if (c.inputType === 'text') {
      next[c.id] = {
        ...(next[c.id] || {}),
        value: next[c.id]?.value || '合格',
        verdict: 'pass',
        inspectedBy: stamp.inspectedBy,
        inspectedAt: stamp.inspectedAt,
      };
      touched = true;
    }
  }

  return touched ? next : undefined;
};

/**
 * Formats recorded formal test results for CSV export and change logs.
 */
export const formatTestResultsSummary = (
  item: Pick<TuItem, 'gasType' | 'isFullTest' | 'testResults'>,
  criteriaByGas: QcTestCriteriaByGas,
): string => {
  const applicable = getApplicableCriteria(criteriaByGas, item.gasType, Boolean(item.isFullTest));
  return formatCriteriaEntries(applicable, item.testResults || {});
};

/**
 * Formats recorded Cylinder Test results for CSV export and change logs.
 */
export const formatCylinderResultsSummary = (
  item: Pick<TuItem, 'gasType' | 'isCylinderTest' | 'cylinderTestResults'>,
  criteriaByGas: QcTestCriteriaByGas,
): string => {
  if (!item.isCylinderTest) return '';
  const applicable = getCylinderCriteria(criteriaByGas, item.gasType);
  return formatCriteriaEntries(applicable, item.cylinderTestResults || {});
};
