"""
HASA cohort import (amendment v2, D-02 / D-03).

Reads the HASA research extract (e.g. "AF 202404.xlsx": sheets INR, Cardiology, PCM) and writes a
de-identified patient file for the EMR adapter:

    python -I scripts/import-hasa-excel.py "data/hasa/AF 202404.xlsx" data/hasa/hasa_cohort_deidentified.json

The extract was collected for another project, so several CDSS variables are absent. Nothing is
invented: a missing value stays empty and the CDSS shows a missing-data reminder instead.

Mapping (one output record = one patient at one clinic, i.e. one encounter):
- clinic_location     sheet name -> "INR Clinic" / "Cardiology Clinic" / "PCM Clinic"
- encounter date      date of the latest anticoagulant prescription (else latest prescription)
- age_at_encounter    Age column, assumed to be age at extraction (file date 2024-04-24),
                      shifted back to the encounter date
- sex                 Gender column as given (NOTE: the extract reads "Female" for every row)
- weight, BP, eGFR,   as given; BP "/" is dropped; eGFR ">90" is stored as 90.
  HbA1c (%)           These have no measurement date in the extract: the encounter date is used.
- anticoagulant       drug + strength of the latest prescription (standard frequency: dabigatran BD,
                      rivaroxaban OD, edoxaban OD, apixaban BD); warfarin lists the tablet strengths
- other medicines     systemic medicines prescribed within 12 months up to the encounter
                      (topical / eye / ear preparations are skipped)
- diagnoses           free text kept as PMH; recognised terms add ICD-10 codes:
                      AF I48.0, HTN I10, DM E11, HF I50, IHD/CAD I25, stroke I63,
                      mitral stenosis I05.0 (possible valvular AF), prosthetic / MVR Z95.2
- comorbidities       true when the diagnosis text, stroke column or medicines show it, else false
                      (the diagnosis list is treated as complete)
- NOT in the extract  serum creatinine (so no CrCl), dated INR results (so no TTR), resting heart
                      rate, echo date, ECG, real visit dates, DOB
- de-identification   name -> "HASA Study NNNN", MRN -> random ID; the MRN is never written out
"""

import json
import re
import secrets
import sys
from collections import defaultdict
from datetime import date

import openpyxl

EXTRACTION_DATE = date(2024, 4, 24)
CLINICS = {"INR": "INR Clinic", "Cardiology": "Cardiology Clinic", "PCM": "PCM Clinic"}
C = dict(no=1, mrn=2, age=3, gender=4, race=5, weight=6, dx=8, warfarin=9, dabigatran=10,
         apixaban=11, rivaroxaban=12, other=13, stroke=14, thrombo=15, bleeding=16,
         bp=18, egfr=21, hba1c=23)
ANTICOAG = {"warfarin": "Warfarin", "dabigatran": "Dabigatran", "apixaban": "Apixaban",
            "rivaroxaban": "Rivaroxaban", "edoxaban": "Edoxaban"}
FREQ = {"Dabigatran": "BD", "Apixaban": "BD", "Rivaroxaban": "OD", "Edoxaban": "OD"}
DATE_RE = re.compile(r"\((\d{4}-\d{2}-\d{2})\)\s*$")
TOPICAL = re.compile(r"gel|cream|ointment|opth|ophth|eye|ear drop|drop|spray|lotion|patch|"
                     r"mouthwash|gargle|suppositor|enema|inhal|shampoo|lozenge", re.I)

DX_CODES = [
    (re.compile(r"\bAF\b|atrial\s*fib|\bPAF\b|atrial\s*flutter", re.I), "I48.0"),
    (re.compile(r"\bHPT\b|\bHTN\b|hypertension", re.I), "I10"),
    (re.compile(r"\bT?2?DM\b|diabet|\bNIDDM\b|\bIDDM\b", re.I), "E11"),
    (re.compile(r"\bHF\b|\bCCF\b|\bCHF\b|heart\s*failure|HFrEF|HFpEF|HFmrEF", re.I), "I50"),
    (re.compile(r"\bIHD\b|\bCAD\b|coronary|\bN?STEMI\b|\bACS\b|myocardial\s*infarct|\bPAD\b|"
                r"peripheral\s*arter", re.I), "I25"),
    (re.compile(r"stroke|\bCVA\b|\bTIA\b|cerebral\s*infarct|\bMCA\b", re.I), "I63"),
    (re.compile(r"\bMS\b|mitral\s*stenosis", re.I), "I05.0"),
    (re.compile(r"\bMVR\b|\bAVR\b|prosthetic\s*valve|mechanical\s*valve|valve\s*replacement", re.I), "Z95.2"),
]
ANTIHYPERTENSIVES = ("amlodipine", "nifedipine", "felodipine", "perindopril", "enalapril", "ramipril",
                     "lisinopril", "captopril", "losartan", "valsartan", "telmisartan", "irbesartan",
                     "candesartan", "hydrochlorothiazide", "indapamide", "prazosin", "methyldopa")
DIABETES_DRUGS = ("metformin", "gliclazide", "glibenclamide", "insulin", "sitagliptin", "linagliptin",
                  "vildagliptin", "dapagliflozin", "empagliflozin", "acarbose", "repaglinide")


def cell(row, key):
    j = C[key]
    v = row[j] if j < len(row) else None
    return None if v in (None, "", "-") else v


def num(v):
    if v is None:
        return None
    s = str(v).strip().lstrip(">").lstrip("<")
    try:
        return float(s)
    except ValueError:
        return None


def prescription(text):
    """'Bisoprolol Fumarate 5mg Tablet (CONCOR) (2020-12-29)' -> ('Bisoprolol Fumarate', '5 mg', '2020-12-29')"""
    s = str(text).strip()
    m = DATE_RE.search(s)
    if not m:
        return None
    when = m.group(1)
    body = s[: m.start()].strip()
    mg = re.search(r"(\d+(?:\.\d+)?)\s*mg\b", body, re.I)
    name = re.split(r"\s*\d", body, maxsplit=1)[0].strip() or body.split(" (")[0]
    return name, (f"{mg.group(1)} mg" if mg else None), when, body


def years_between(a, b):
    return (b - a).days / 365.25


def build_encounter(sheet, rows, study_no):
    first = rows[0]
    texts = defaultdict(list)
    for r in rows:
        for key in ("dx", "warfarin", "dabigatran", "apixaban", "rivaroxaban", "other", "stroke", "thrombo", "bleeding"):
            v = cell(r, key)
            if v is not None:
                texts[key].append(str(v).strip())

    # Anticoagulant prescriptions
    oac = []
    for key in ("warfarin", "dabigatran", "apixaban", "rivaroxaban"):
        for t in texts[key]:
            p = prescription(t)
            if p:
                oac.append((p[2], ANTICOAG[key], p[1]))
    others = [p for p in (prescription(t) for t in texts["other"]) if p]

    if oac:
        enc_date = max(d for d, _, _ in oac)
    elif others:
        enc_date = max(p[2] for p in others)
    else:
        enc_date = "2022-12-31"
    enc = date.fromisoformat(enc_date)

    meds = []
    if oac:
        latest_drug = max(oac)[1]
        on_day = sorted({mg for d, drug, mg in oac if drug == latest_drug and d == enc_date and mg})
        if latest_drug == "Warfarin":
            dose = "per INR (" + ", ".join(on_day) + " tablets)" if on_day else "per INR"
        else:
            dose = f"{on_day[-1]} {FREQ[latest_drug]}" if on_day else None
        meds.append({"name": latest_drug, "dose": dose, "order_date": enc_date})

    seen = {m["name"].lower() for m in meds}
    for name, dose, when, body in sorted(others, key=lambda p: p[2], reverse=True):
        d = date.fromisoformat(when)
        if d > enc or (enc - d).days > 365 or TOPICAL.search(body):
            continue
        if name.lower() in seen or any(a in name.lower() for a in ANTICOAG):
            continue
        seen.add(name.lower())
        meds.append({"name": name, "dose": dose, "order_date": when})

    # Diagnoses: free text (PMH) + recognised ICD-10 codes
    dx_text = list(dict.fromkeys(t for t in texts["dx"] if t not in ("-", ".", "as above")))
    events = [f"Stroke: {t}" for t in texts["stroke"]] + [f"Thromboembolic event: {t}" for t in texts["thrombo"]]
    bleeding = [f"Bleeding event: {t}" for t in texts["bleeding"]]
    corpus = " | ".join(dx_text + texts["stroke"] + texts["thrombo"])
    codes = [code for rx, code in DX_CODES if rx.search(corpus)]

    med_names = " ".join(m["name"].lower() for m in meds)
    comorbidities = {
        "chf": "I50" in codes,
        "hypertension": "I10" in codes or any(d in med_names for d in ANTIHYPERTENSIVES),
        "diabetes": "E11" in codes or any(d in med_names for d in DIABETES_DRUGS),
        "stroke": "I63" in codes,
        "vascular": "I25" in codes,
    }

    age_extract = num(cell(first, "age"))
    age_enc = int(age_extract - years_between(enc, EXTRACTION_DATE)) if age_extract is not None else None
    sex = str(cell(first, "gender") or "").strip().lower()
    bp = str(cell(first, "bp") or "").strip()
    bp_valid = re.fullmatch(r"\d{2,3}\s*/\s*\d{2,3}", bp) is not None
    weight = num(cell(first, "weight"))
    egfr = num(cell(first, "egfr"))
    hba1c = num(cell(first, "hba1c"))

    notes = [
        "HASA research extract: sex is recorded as Female for every patient in the source; verify sex.",
        "No serum creatinine, dated INR, heart rate or echo date in the source extract.",
        "Weight, BP, eGFR and HbA1c have no measurement date in the source; encounter date shown.",
    ]

    vitals = {}
    if weight is not None:
        vitals["weight"] = weight
        vitals["weight_record"] = {"value": weight, "date": enc_date}
    if bp_valid:
        vitals["bp_latest"] = bp
        vitals["bp_readings"] = [{"value": bp, "date": enc_date}]
    else:
        vitals["bp_readings"] = []

    labs = {"inr_results": []}
    if egfr is not None:
        labs["egfr"] = egfr
        labs["egfr_record"] = {"value": egfr, "unit": "mL/min/1.73m²", "date": enc_date}
    if hba1c is not None:
        labs["hba1c"] = hba1c
        labs["hba1c_record"] = {"value": hba1c, "date": enc_date}

    return {
        "patient_id": study_no,
        "mrn": f"STUDY-{secrets.token_hex(4).upper()}",
        "name": f"HASA Study {study_no.split('-')[1]}",
        "age": int(age_extract) if age_extract is not None else age_enc,
        "age_at_encounter": age_enc,
        "sex": "male" if sex == "male" else "female",
        "ethnicity": str(cell(first, "race") or "").strip() or None,
        "nationality": None,
        "clinic_location": CLINICS[sheet],
        "cohort": "hospital",
        "encounter": {
            "visit_id": f"{study_no}-{enc_date}",
            "clinic_date": enc_date,
            "encounter_type": CLINICS[sheet],
            "patient_record_opened": True,
        },
        "diagnoses": codes + dx_text + events + bleeding,
        "ecg_results": [],
        "medications": meds,
        "vitals": vitals,
        "labs": labs,
        "comorbidities": comorbidities,
        "data_notes": notes,
    }


def main(src, out):
    wb = openpyxl.load_workbook(src, read_only=True, data_only=True)
    by_patient = defaultdict(lambda: defaultdict(list))  # mrn -> sheet -> rows
    for ws in wb.worksheets:
        if ws.title not in CLINICS:
            continue
        current = None
        for r in list(ws.iter_rows(values_only=True))[11:]:
            if len(r) > C["mrn"] and r[C["no"]] not in (None, ""):
                current = str(r[C["mrn"]]).strip()
            if current:
                by_patient[current][ws.title].append(r)

    records = []
    for i, (_, sheets) in enumerate(sorted(by_patient.items(), key=lambda kv: secrets.token_hex(8)), start=1):
        base = f"HASA-{i:04d}"
        multi = len(sheets) > 1
        for sheet, rows in sheets.items():
            sid = f"{base}-{sheet[:3].upper()}" if multi else base
            records.append(build_encounter(sheet, rows, sid))

    with open(out, "w", encoding="utf-8") as f:
        json.dump(records, f, ensure_ascii=False, indent=2)
    print(f"patients: {len(by_patient)}  encounters written: {len(records)} -> {out}")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
