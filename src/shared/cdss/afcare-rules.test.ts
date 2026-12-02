/**
 * Acceptance tests for afcare-rules.ts (run: npx vitest run afcare-rules.test.ts).
 * Benchmark inputs P001–P012 copied from the benchmark dataset (encounter 2026-08-26).
 * Expected values were calculated by hand from the rules in the specification.
 */
import { describe, it, expect } from 'vitest';
import {
  runCorrectedRules, cha2ds2vasc, hasBled, clcrCockcroftGault, oacDecision, ttrRosendaal, sortAlerts, fromEmrPatient, clinicType,
  type PatientInput, type CdssAlert,
} from './afcare-rules';

const D = '2026-08-26';
const bp = (...v: string[]) => v.map(value => ({ value, date: D }));
const inr = (...pairs: [number, string][]) => pairs.map(([value, date]) => ({ value, date }));
const med = (name: string, dose: string) => ({ name, dose });
const none = { chf: false, hypertension: false, diabetes: false, stroke: false, vascular: false };

function pt(over: Partial<PatientInput> & Pick<PatientInput, 'patient_id' | 'sex' | 'age_at_encounter'>): PatientInput {
  return {
    clinic_location: 'Cardiology Clinic', encounter_date: D, weight_kg: 70, bp_readings: bp('130/80', '128/78'), creatinine_umol_l: 90,
    inr_results: [], comorbidities: { ...none }, medications: [], is_valvular: false,
    heart_rate_bpm: null, af_symptoms_persistent: null, latest_echo_date: null, ...over,
  };
}

// ───────────── Benchmark cases (AF confirmed) ─────────────
const B: Record<string, PatientInput> = {
  P001: pt({ patient_id: 'P001', sex: 'female', age_at_encounter: 78, weight_kg: 55, creatinine_umol_l: 140,
    bp_readings: bp('150/95', '148/92'), comorbidities: { ...none, hypertension: true, diabetes: true, vascular: true },
    medications: [med('Apixaban', '5 mg BD'), med('Metformin', '1 g BD'), med('Amlodipine', '10 mg OD')] }),
  P002: pt({ patient_id: 'P002', sex: 'male', age_at_encounter: 82, weight_kg: 70, creatinine_umol_l: 110,
    bp_readings: bp('138/82', '135/80'), comorbidities: { ...none, chf: true, hypertension: true, stroke: true },
    medications: [med('Warfarin', '3 mg OD'), med('Bisoprolol', '5 mg OD')],
    inr_results: inr([1.4, '2025-10-12'], [3.6, '2025-12-05'], [2.1, '2026-02-18'], [1.7, '2026-05-10'], [3.8, '2026-08-20']) }),
  P003: pt({ patient_id: 'P003', sex: 'female', age_at_encounter: 68, weight_kg: 62, creatinine_umol_l: 180,
    bp_readings: bp('128/78', '130/80'), comorbidities: { ...none, hypertension: true },
    medications: [med('Dabigatran', '150 mg BD')] }),
  P005: pt({ patient_id: 'P005', sex: 'female', age_at_encounter: 75, weight_kg: 58, creatinine_umol_l: 165,
    bp_readings: bp('152/94', '150/96'), comorbidities: { ...none, chf: true, hypertension: true, diabetes: true },
    medications: [med('Rivaroxaban', '20 mg OD')] }),
  P006: pt({ patient_id: 'P006', clinic_location: 'INR Clinic', sex: 'female', age_at_encounter: 69, weight_kg: 65, creatinine_umol_l: 90,
    bp_readings: bp('130/80', '128/78'), comorbidities: { ...none, hypertension: true },
    medications: [med('Warfarin', '2 mg OD')], inr_results: inr([2.4, '2026-08-10']) }),
  P007: pt({ patient_id: 'P007', sex: 'male', age_at_encounter: 71, weight_kg: 72, creatinine_umol_l: 105,
    bp_readings: bp('138/85'), comorbidities: { hypertension: true, stroke: false },
    medications: [med('Apixaban', '5 mg BD')] }),
  P008: pt({ patient_id: 'P008', clinic_location: 'INR Clinic', sex: 'female', age_at_encounter: 74, weight_kg: 68, creatinine_umol_l: 115,
    bp_readings: bp('146/92', '148/94'), comorbidities: { ...none, hypertension: true },
    medications: [med('Warfarin', '3 mg OD')],
    inr_results: inr([1.6, '2025-09-10'], [3.4, '2025-11-15'], [1.8, '2026-01-20'], [3.7, '2026-03-25'], [1.9, '2026-06-10'], [2.1, '2026-08-22']) }),
  P010: pt({ patient_id: 'P010', sex: 'female', age_at_encounter: 81, weight_kg: 64, creatinine_umol_l: 85,
    bp_readings: bp('134/82', '130/80'), comorbidities: { ...none, hypertension: true },
    medications: [med('Dabigatran', '150 mg BD')] }),
  P011: pt({ patient_id: 'P011', sex: 'male', age_at_encounter: 77, weight_kg: 70, creatinine_umol_l: 92,
    bp_readings: bp('128/78', '126/76'), medications: [med('Dabigatran', '150 mg BD')] }),
  P012: pt({ patient_id: 'P012', sex: 'male', age_at_encounter: 64, weight_kg: 58, creatinine_umol_l: 100,
    bp_readings: bp('136/84', '134/82'), comorbidities: { ...none, hypertension: true },
    medications: [med('Edoxaban', '60 mg OD')] }),
};

// id: [CHA2DS2-VASc, HAS-BLED, CrCl, OAC decision, dose/INR alert ids, has_dose_alert]
const EXPECTED: Record<string, [number, number, number, string, string[], boolean]> = {
  P001: [6, 1, 25.3, 'recommended', ['apixaban-reduce'], true],
  P002: [6, 3, 45.4, 'recommended', ['warfarin-inr-out', 'warfarin-ttr-low'], true],
  P003: [3, 1, 25.8, 'recommended', ['dabigatran-avoid'], true],
  P005: [6, 1, 23.8, 'recommended', ['rivaroxaban-reduce'], true],
  P006: [3, 1, 53.3, 'recommended', [], false],
  P007: [2, 1, 58.2, 'recommended', [], false],
  P008: [3, 2, 40.6, 'recommended', ['warfarin-ttr-low'], true],
  P010: [4, 1, 46.2, 'recommended', ['dabigatran-dose'], true],
  P011: [2, 1, 59.0, 'recommended', ['dabigatran-dose'], true],
  P012: [1, 0, 54.2, 'consider', ['edoxaban-reduce'], true],
};

const ids = (a: CdssAlert[]) => a.map(x => x.id);

describe('Benchmark P001–P012 (AF cases)', () => {
  for (const [id, [vasc, hb, clcr, oac, doseIds, flag]] of Object.entries(EXPECTED)) {
    it(id, () => {
      const out = runCorrectedRules(B[id]);
      expect(out.scores.cha2ds2vasc.total).toBe(vasc);
      expect(out.scores.hasbled.total).toBe(hb);
      expect(out.scores.clcr).toBe(clcr);
      expect(out.oac).toBe(oac);
      const dose = out.alerts.filter(a => a.category === 'drug-dose').map(a => a.id).sort();
      expect(dose).toEqual([...doseIds].sort());
      expect(out.has_dose_alert).toBe(flag);
    });
  }

  it('CHA2DS2-VA unchanged (female sex point only in VASc)', () => {
    expect(runCorrectedRules(B.P001).scores.cha2ds2va.total).toBe(5);
    expect(cha2ds2vasc(B.P001).breakdown['Sex category (female)']).toBe(1);
  });

  it('HAS-BLED components: P002 = S, L, E (no H at SBP 138)', () => {
    const b = hasBled(B.P002).breakdown;
    expect(b['Hypertension (SBP >160)']).toBe(0);
    expect(b['Stroke']).toBe(1);
    expect(b['Labile INR (TTR <60%)']).toBe(1);
    expect(b['Elderly >65']).toBe(1);
  });

  it('TTR (Rosendaal) P002 = 44.9 %, P008 = 55.2 % and alert text uses 60 %', () => {
    expect(ttrRosendaal(B.P002.inr_results, D)?.percent).toBe(44.9);
    expect(ttrRosendaal(B.P008.inr_results, D)?.percent).toBe(55.2);
    const a = runCorrectedRules(B.P008).alerts.find(x => x.id === 'warfarin-ttr-low')!;
    expect(a.title).toContain('target ≥60%');
    expect(a.detail).toContain('≥60%');
  });

  it('TTR ignores INR readings older than 12 months', () => {
    const extra = [{ value: 2.5, date: '2024-01-01' }, ...B.P002.inr_results];
    expect(ttrRosendaal(extra, D)?.percent).toBe(44.9);
  });

  it('P006: warfarin with 1 INR → reminder, no TTR alert', () => {
    const out = runCorrectedRules(B.P006);
    expect(ids(out.reminders)).toContain('warfarin-inr-insufficient');
    expect(ids(out.alerts)).not.toContain('warfarin-ttr-low');
  });

  it('P007: reminders for CHF, diabetes, vascular and second BP', () => {
    const r = ids(runCorrectedRules(B.P007).reminders);
    expect(r).toEqual(expect.arrayContaining(['chf-unknown', 'diabetes-unknown', 'vascular-unknown', 'bp-missing-second']));
  });

  it('P001: apixaban alert lists both the 2-of-3 rule and CrCl 15–29', () => {
    const a = runCorrectedRules(B.P001).alerts.find(x => x.id === 'apixaban-reduce')!;
    expect(a.detail).toContain('2 of 3 criteria met');
    expect(a.detail).toContain('CrCl 25.3');
  });

  it('P010: dabigatran "Reduce" (age ≥80), P011: "Consider" (75–79)', () => {
    expect(runCorrectedRules(B.P010).alerts.find(a => a.id === 'dabigatran-dose')!.title).toBe('Reduce dabigatran to 110 mg BD');
    expect(runCorrectedRules(B.P011).alerts.find(a => a.id === 'dabigatran-dose')!.title).toBe('Consider dabigatran 110 mg BD');
  });

  it('Patients already on OAC get "continue", not "initiate"', () => {
    const out = runCorrectedRules(B.P001);
    expect(ids(out.reminders)).toContain('stroke-oac-continue');
    expect(ids(out.alerts)).not.toContain('stroke-oac-initiate');
  });
});

describe('CHA2DS2-VASc sex-specific thresholds (B13–B15)', () => {
  it('B13 female 60, no risk factor → VASc 1, not indicated', () => {
    const p = pt({ patient_id: 'B13', sex: 'female', age_at_encounter: 60 });
    expect(cha2ds2vasc(p).total).toBe(1);
    expect(runCorrectedRules(p).oac).toBe('not_indicated');
  });
  it('B14 female 60 + HTN → VASc 2, consider (not recommended)', () => {
    const p = pt({ patient_id: 'B14', sex: 'female', age_at_encounter: 60, comorbidities: { ...none, hypertension: true } });
    const out = runCorrectedRules(p);
    expect(out.scores.cha2ds2vasc.total).toBe(2);
    expect(out.oac).toBe('consider');
    expect(ids(out.reminders)).toContain('stroke-oac-consider');
  });
  it('B15 male 60, no risk factor → VASc 0', () => {
    expect(oacDecision(0, 'male')).toBe('not_indicated');
  });
  it('Female VASc 1 already on OAC → review-indication reminder', () => {
    const p = pt({ patient_id: 'F1', sex: 'female', age_at_encounter: 60, medications: [med('Apixaban', '5 mg BD')] });
    expect(ids(runCorrectedRules(p).reminders)).toContain('stroke-oac-not-indicated');
  });
});

describe('Other drug-safety cases', () => {
  it('B16 valvular AF on apixaban → contraindicated', () => {
    const p = pt({ patient_id: 'B16', sex: 'male', age_at_encounter: 70, is_valvular: true, medications: [med('Apixaban', '5 mg BD')] });
    expect(ids(runCorrectedRules(p).alerts)).toContain('valvular-doac-contraindicated');
  });
  it('B19 apixaban: age 82 + 58 kg (no creatinine criterion) → 2.5 mg', () => {
    const p = pt({ patient_id: 'B19', sex: 'female', age_at_encounter: 82, weight_kg: 58, creatinine_umol_l: 100,
      medications: [med('Apixaban', '5 mg BD')] });
    expect(ids(runCorrectedRules(p).alerts)).toContain('apixaban-reduce');
  });
  it('B20 CrCl <15 → avoid for apixaban, rivaroxaban, edoxaban', () => {
    for (const [drug, dose, id] of [['Apixaban', '5 mg BD', 'apixaban-avoid'], ['Rivaroxaban', '20 mg OD', 'rivaroxaban-avoid'],
      ['Edoxaban', '60 mg OD', 'edoxaban-avoid']] as const) {
      const p = pt({ patient_id: 'B20', sex: 'male', age_at_encounter: 80, weight_kg: 50, creatinine_umol_l: 400,
        medications: [med(drug, dose)] });
      expect(ids(runCorrectedRules(p).alerts)).toContain(id);
    }
  });
  it('B21 warfarin + SBP 170 + Cr 220 + aspirin → HAS-BLED ≥3 (H, A, D, E)', () => {
    const p = pt({ patient_id: 'B21', sex: 'male', age_at_encounter: 70, creatinine_umol_l: 220,
      bp_readings: bp('170/95', '168/92'), medications: [med('Warfarin', '3 mg OD'), med('Aspirin', '100 mg OD')],
      inr_results: inr([2.5, '2026-06-01'], [2.6, '2026-08-01']) });
    const hb = hasBled(p);
    expect(hb.total).toBe(4);
    expect(ids(runCorrectedRules(p).alerts)).toContain('hasbled-high-risk');
  });
  it('B22 warfarin: latest INR 2.5 but TTR <60 % → TTR alert only', () => {
    const p = pt({ patient_id: 'B22', sex: 'male', age_at_encounter: 70, medications: [med('Warfarin', '3 mg OD')],
      inr_results: inr([1.5, '2026-01-01'], [1.6, '2026-03-01'], [3.5, '2026-05-01'], [2.2, '2026-07-01'], [2.5, '2026-08-20']) });
    const a = ids(runCorrectedRules(p).alerts);
    expect(a).toContain('warfarin-ttr-low');
    expect(a).not.toContain('warfarin-inr-out');
  });
  it('TTR 64.1 % (≥60): no TTR alert and no HAS-BLED L point', () => {
    const p = pt({ patient_id: 'TX', sex: 'male', age_at_encounter: 70, medications: [med('Warfarin', '3 mg OD')],
      inr_results: inr([2.5, '2026-01-01'], [2.5, '2026-04-11'], [1.0, '2026-08-09']) });
    const out = runCorrectedRules(p);
    expect(out.scores.ttr?.percent).toBe(64.1);
    expect(out.alerts.map(a => a.id)).not.toContain('warfarin-ttr-low');
    expect(out.scores.hasbled.breakdown['Labile INR (TTR <60%)']).toBe(0);
  });
  it('TTR alert and HAS-BLED L use the same 60 % cut-off (P002, P008 get both)', () => {
    for (const id of ['P002', 'P008']) {
      const out = runCorrectedRules(B[id]);
      expect(out.alerts.map(a => a.id)).toContain('warfarin-ttr-low');
      expect(out.scores.hasbled.breakdown['Labile INR (TTR <60%)']).toBe(1);
    }
  });
  it('Apixaban 2.5 mg with no criteria → under-dosing alert', () => {
    const p = pt({ patient_id: 'UD', sex: 'male', age_at_encounter: 65, weight_kg: 80, creatinine_umol_l: 90,
      medications: [med('Apixaban', '2.5 mg BD')] });
    expect(ids(runCorrectedRules(p).alerts)).toContain('apixaban-underdose');
  });
  it('Weight 130 kg on dabigatran near CrCl 50 → obesity reminder + dose rule', () => {
    const p = pt({ patient_id: 'OB', sex: 'male', age_at_encounter: 70, weight_kg: 130, creatinine_umol_l: 220,
      medications: [med('Dabigatran', '150 mg BD')] });
    const out = runCorrectedRules(p);
    expect(out.scores.clcr).toBe(50.9);
    expect(ids(out.reminders)).toContain('weight-over-120');
  });
});

describe('Rate-control module (R-B1 – R-B16)', () => {
  const base = (over: Partial<PatientInput>) => pt({ patient_id: 'R', sex: 'male', age_at_encounter: 70, weight_kg: 75,
    creatinine_umol_l: 90, medications: [med('Apixaban', '5 mg BD')], latest_echo_date: '2026-03-01', ...over });
  const all = (p: PatientInput) => { const o = runCorrectedRules(p); return { ...o, ids: [...ids(o.alerts), ...ids(o.reminders)] }; };

  it('R-B1 HR 120 → R1', () => expect(all(base({ heart_rate_bpm: 120 })).ids).toContain('R1-rate-uncontrolled'));
  it('R-B2 HR 110 → R1 (boundary)', () => expect(all(base({ heart_rate_bpm: 110 })).ids).toContain('R1-rate-uncontrolled'));
  it('R-B3 HR 109, symptoms No → no R1/R2', () => {
    const o = all(base({ heart_rate_bpm: 109, af_symptoms_persistent: false }));
    expect(o.ids).not.toContain('R1-rate-uncontrolled');
    expect(o.ids).not.toContain('R2-symptoms-persist');
  });
  it('R-B4 HR 95, symptoms Yes → R2', () => expect(all(base({ heart_rate_bpm: 95, af_symptoms_persistent: true })).ids).toContain('R2-symptoms-persist'));
  it('R-B5 HR 95, symptoms not asked → question', () => expect(all(base({ heart_rate_bpm: 95 })).questions).toContain('af_symptoms_persistent'));
  it('R-B6 no echo → R4', () => expect(all(base({ heart_rate_bpm: 80, latest_echo_date: null })).ids).toContain('R4-echo-due'));
  it('R-B7 echo 24 months ago → R4', () => expect(all(base({ heart_rate_bpm: 80, latest_echo_date: '2024-08-26' })).ids).toContain('R4-echo-due'));
  it('R-B8 echo 6 months ago → no R4', () => expect(all(base({ heart_rate_bpm: 80, latest_echo_date: '2026-02-26' })).ids).not.toContain('R4-echo-due'));
  it('R-B9 HR 55 + bisoprolol → R8 reminder', () => {
    const o = runCorrectedRules(base({ heart_rate_bpm: 55, af_symptoms_persistent: false,
      medications: [med('Apixaban', '5 mg BD'), med('Bisoprolol', '5 mg OD')] }));
    expect(ids(o.reminders)).toContain('R8-bradycardia');
  });
  it('R-B10 HR 45 + digoxin → R8 alert with digoxin advice', () => {
    const o = runCorrectedRules(base({ heart_rate_bpm: 45, af_symptoms_persistent: false,
      medications: [med('Apixaban', '5 mg BD'), med('Digoxin', '0.125 mg OD')] }));
    const a = o.alerts.find(x => x.id === 'R8-bradycardia')!;
    expect(a.recommendation).toContain('digoxin level');
  });
  it('R-B11 HR 55, no rate-control drug → no R8', () => expect(all(base({ heart_rate_bpm: 55, af_symptoms_persistent: false })).ids).not.toContain('R8-bradycardia'));
  it('R-B12 HR 60 + bisoprolol → no R8 (boundary)', () => expect(all(base({ heart_rate_bpm: 60, af_symptoms_persistent: false,
    medications: [med('Apixaban', '5 mg BD'), med('Bisoprolol', '5 mg OD')] })).ids).not.toContain('R8-bradycardia'));
  it('R-B13 dabigatran 150 + verapamil → Reduce (R9)', () => {
    const a = runCorrectedRules(base({ heart_rate_bpm: 80, medications: [med('Dabigatran', '150 mg BD'), med('Verapamil', '80 mg TDS')] }))
      .alerts.find(x => x.id === 'dabigatran-dose')!;
    expect(a.title).toBe('Reduce dabigatran to 110 mg BD');
    expect(a.detail).toContain('verapamil');
  });
  it('R-B14 dabigatran 110 + verapamil → no alert', () => expect(all(base({ heart_rate_bpm: 80,
    medications: [med('Dabigatran', '110 mg BD'), med('Verapamil', '80 mg TDS')] })).ids).not.toContain('dabigatran-dose'));
  it('R-B15 age 82 + verapamil → ONE merged dabigatran alert', () => {
    const o = runCorrectedRules(base({ age_at_encounter: 82, heart_rate_bpm: 80, medications: [med('Dabigatran', '150 mg BD'), med('Verapamil', '80 mg TDS')] }));
    const dab = o.alerts.filter(a => a.id.startsWith('dabigatran'));
    expect(dab).toHaveLength(1);
    expect(dab[0].rationale).toHaveLength(2);
  });
  it('R-B16 verapamil + CrCl 25 → contraindication only', () => {
    const o = runCorrectedRules(base({ heart_rate_bpm: 80, creatinine_umol_l: 230, medications: [med('Dabigatran', '150 mg BD'), med('Verapamil', '80 mg TDS')] }));
    expect(o.alerts.filter(a => a.id.startsWith('dabigatran')).map(a => a.id)).toEqual(['dabigatran-avoid']);
  });
});

describe('Ordering', () => {
  it('contraindication first, reassessment last', () => {
    const mkA = (id: string, severity: 'alert' | 'reminder', priority: number) =>
      ({ id, severity, priority, category: '', title: '', detail: '', rationale: [], group: '', guideline: '', recommendation: '' });
    const s = sortAlerts([mkA('af-reevaluation-reassessment', 'alert', 300), mkA('bp', 'alert', 150), mkA('dabigatran-avoid', 'alert', 500)]);
    expect(s.map(x => x.id)).toEqual(['dabigatran-avoid', 'bp', 'af-reevaluation-reassessment']);
  });
});

describe('CrCl reference (unchanged formula)', () => {
  it('Cockcroft-Gault, actual body weight', () => expect(clcrCockcroftGault(B.P001)).toBe(25.3));
});

describe('EMR adapter', () => {
  it('I05.0 from the EMR → confirmation request, not a contraindication; uses age at encounter', () => {
    const emr = { patient_id: 'V1', clinic_location: 'Cardiology Clinic', sex: 'female', age: 70, age_at_encounter: 68,
      diagnoses: ['I48.0', 'I05.0'], is_valvular: true, encounter: { clinic_date: D },
      vitals: { weight: 60, bp_readings: bp('130/80', '128/78') }, labs: { creatinine: 90, inr_results: [] },
      comorbidities: { ...none }, medications: [med('Dabigatran', '150 mg BD')] };
    const out = runCorrectedRules(fromEmrPatient(emr));
    expect(out.oac).not.toBe('valvular');
    expect(ids(out.alerts)).toContain('valvular-confirm');
    expect(ids(out.alerts)).not.toContain('valvular-doac-contraindicated');
    expect(out.questions).toContain('valve_confirmation');
    expect(out.scores.cha2ds2vasc.total).toBe(2);
  });
  it('blank BP value "/" is ignored, not parsed as a reading', () => {
    const p = pt({ patient_id: 'BPX', sex: 'female', age_at_encounter: 70, bp_readings: bp('/', '/'), medications: [med('Rivaroxaban', '20 mg OD')] });
    expect(ids(runCorrectedRules(p).reminders)).toContain('hasbled-sbp-missing');
  });
});

describe('Clinic scope: Cardiology Clinic and INR Clinic only', () => {
  it('recognises clinic names (case-insensitive, EN/BM)', () => {
    expect(clinicType('Cardiology Clinic')).toBe('cardiology');
    expect(clinicType('Klinik Kardiologi')).toBe('cardiology');
    expect(clinicType('INR Clinic')).toBe('inr');
    expect(clinicType('inr clinic')).toBe('inr');
    expect(clinicType('Family Medicine Clinic')).toBeNull();
    expect(clinicType('PCM Clinic')).toBeNull();
    expect(clinicType(null)).toBeNull();
  });
  it('P006 and P008 (warfarin) run as INR Clinic encounters', () => {
    expect(runCorrectedRules(B.P006).clinic).toBe('inr');
    expect(runCorrectedRules(B.P008).clinic).toBe('inr');
  });
  it('encounter at another clinic: CDSS not run, no alerts, no dose flag', () => {
    const p = { ...B.P003, clinic_location: 'Family Medicine Clinic' };
    const out = runCorrectedRules(p);
    expect(out.clinic_eligible).toBe(false);
    expect(out.alerts).toHaveLength(0);
    expect(out.reminders).toHaveLength(0);
    expect(out.has_dose_alert).toBe(false);
  });
  it('missing clinic location: CDSS not run', () => {
    expect(runCorrectedRules({ ...B.P001, clinic_location: null }).clinic_eligible).toBe(false);
  });
});

describe('Valvular AF: confirm severity / valve type before contraindicating', () => {
  const v = (over: Partial<PatientInput>) => pt({ patient_id: 'V', sex: 'male', age_at_encounter: 70,
    comorbidities: { ...none, hypertension: true }, medications: [med('Apixaban', '5 mg BD')], ...over });
  const all = (p: PatientInput) => { const o = runCorrectedRules(p); return { ...o, ids: [...ids(o.alerts), ...ids(o.reminders)] }; };

  it('I05.0 + DOAC, not yet confirmed → valvular-confirm ALERT (dose/safety flag on)', () => {
    const o = runCorrectedRules(v({ diagnoses: ['I48.0', 'I05.0'] }));
    const a = o.alerts.find(x => x.id === 'valvular-confirm')!;
    expect(a.recommendation).toContain('moderate–severe');
    expect(o.has_dose_alert).toBe(true);
    expect(o.oac).toBe('recommended');
  });
  it('moderate–severe MS confirmed + DOAC → contraindicated', () => {
    const o = all(v({ diagnoses: ['I05.0'], valve_confirmation: 'moderate_severe_ms' }));
    expect(o.ids).toContain('valvular-doac-contraindicated');
    expect(o.ids).not.toContain('valvular-confirm');
    expect(o.oac).toBe('valvular');
    expect(o.questions).not.toContain('valve_confirmation');
  });
  it('mild MS (not significant) + DOAC → no valvular alert, normal stroke rules', () => {
    const o = all(v({ diagnoses: ['I05.0'], valve_confirmation: 'not_significant' }));
    expect(o.ids.filter(x => x.startsWith('valvular'))).toHaveLength(0);
    expect(o.ids).toContain('stroke-oac-continue');
  });
  it('Z95.2 + DOAC → confirm valve type (mechanical vs bioprosthetic)', () => {
    const a = runCorrectedRules(v({ diagnoses: ['Z95.2'] })).alerts.find(x => x.id === 'valvular-confirm')!;
    expect(a.recommendation).toContain('mechanical');
  });
  it('I05.0 on warfarin → reminder only (no DOAC risk)', () => {
    const o = runCorrectedRules(v({ diagnoses: ['I05.0'], medications: [med('Warfarin', '3 mg OD')],
      inr_results: inr([2.5, '2026-06-01'], [2.6, '2026-08-01']) }));
    expect(ids(o.reminders)).toContain('valvular-confirm');
    expect(ids(o.alerts)).not.toContain('valvular-confirm');
  });
  it('confirmed valvular AF, no OAC → initiate warfarin', () => {
    expect(all(v({ medications: [], valve_confirmation: 'mechanical_valve' })).ids).toContain('valvular-oac-initiate');
  });
  it('I34.2 and I05.2 are recognised; other I05 codes are not', () => {
    expect(all(v({ diagnoses: ['I34.2'] })).ids).toContain('valvular-confirm');
    expect(all(v({ diagnoses: ['I05.2'] })).ids).toContain('valvular-confirm');
    expect(all(v({ diagnoses: ['I05.1'] })).ids).not.toContain('valvular-confirm');
  });
});
