# What happens when resting heart rate is set to 130

**This is a simulation using benchmark data (patient P005, Aisyah). No real patient was used. No saved data was changed.**

## What we tried
P005 has no resting heart rate recorded. We set it to 130 bpm for the clinic date (2026-08-26), then looked at the dashboard and the combined review.

## What changes on screen

**Vitals tile.** The "Resting HR" tile changes from "Not recorded" to "130 bpm" with "▲ High" in amber text and the date.

**Rate-control card.** It shows "Resting HR 130 bpm", "Rate-control drugs: None", and the target "<110 bpm".

**Alert panel (dashboard and combined review).** A new alert appears:
- "Ventricular rate not controlled (HR 130 bpm)"
- Detail: "Resting HR 130 bpm (target <110)."
- Advice: start or adjust rate control, and check LVEF first.
- It is listed second, right after "Reduce rivaroxaban to 15 mg OD".

**Reminder list.** The reminder "Resting heart rate not recorded" disappears. The reminders left are the OAC reminder, "No echocardiogram on record", and "Reevaluation and Reassessment".

**Where "Reevaluation and Reassessment" appears.** The dashboard lists it as a reminder, while the /alerts review page lists it among the actionable alerts. At HR 130 on P005 that is 5 actionable alerts versus 2 reminders on the review page. Below 50 bpm on a rate-control drug, the bradycardia rule becomes an alert (not applicable to P005).

**Alert count.** On the dashboard the panel goes from 3 alerts to 4 alerts. Reminders go from 4 to 3.

**Unchanged.** The rivaroxaban dose alert, the blood pressure alert and the HbA1c alert stay exactly as before.

## Thresholds
- **110 bpm or higher** is treated as "not controlled" (109 is not flagged; 110 is flagged).
- **Below 60 bpm** only raises a slow-heart-rate warning if the patient takes a rate-control drug. P005 takes none. So at 55 bpm nothing new appears, and the "not recorded" reminder still goes away.
- Between 60 and 109 there is no heart-rate alert.

## Reminder
The screen order is fixed: confirm CHA₂DS₂-VASc, then HAS-BLED, then open the combined review. The HR alert shows in the review after both are confirmed.
