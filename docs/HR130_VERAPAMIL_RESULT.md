# HR 130 + verapamil 80 mg TDS: scenario patients P013 to P015

These three patients are fictional and tagged "Scenario Case" in the Patients list. They are not part
of the spec's 10-case table (P001 to P012). Each has a resting heart rate of 130 bpm and takes
verapamil 80 mg three times a day. All are in the Cardiology clinic, with AF confirmed.

## What the system shows

| Patient | Drugs | Alerts | Notes |
|---|---|---|---|
| P013 | Dabigatran 150 mg BD, verapamil. Age 70, CrCl about 65 mL/min | "Reduce dabigatran to 110 mg BD" (verapamil rule R9), "Ventricular rate not controlled (HR 130 bpm)" | Reminders: continue OAC, echo due, AF re-evaluation |
| P014 | Apixaban 5 mg BD (no dose-reduction criteria), verapamil | "Ventricular rate not controlled (HR 130 bpm)" | No verapamil dose alert. Same reminders as P013 |
| P015 | Warfarin, bisoprolol 5 mg OD, verapamil | "Ventricular rate not controlled (HR 130 bpm)" | Extra reminder: warfarin INR insufficient. Nothing flags beta-blocker plus verapamil |

## What the researcher should check

- P013: the dabigatran reduction is caused only by verapamil (age under 75, CrCl at least 30).
- P013 to P015: the rate alert fires at HR 110 or higher, whatever rate-control drugs are taken.
- P015: confirm whether the team expects a warning for a beta-blocker together with verapamil.

## Open questions

1. The rate alert text does not take existing verapamil into account (it does not say "already on verapamil").
2. LVEF is not recorded, so the system cannot tell whether verapamil is suitable (it is usually avoided in heart failure with reduced EF).
3. No rule warns about beta-blocker plus verapamil (risk of slow heart rate and heart block).
4. There are no verapamil dose limits (for example 80 mg TDS versus higher doses) in the rules.
