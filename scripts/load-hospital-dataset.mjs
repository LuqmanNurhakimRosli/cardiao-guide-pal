// Loads the HASA cohort into the patient registry for local testing (spec S-02 / D-02).
// Source: data/hasa/hasa_cohort_deidentified.json, produced by scripts/import-hasa-excel.py from the
// HASA research extract. data/ is gitignored and never bundled; the file is already de-identified
// (study codes, random IDs). Run `npm run reset:default` before deploying.
import fs from "fs";
import path from "path";

const hospitalPath = path.resolve("data/hasa/hasa_cohort_deidentified.json");
const benchmarkPath = path.resolve("src/shared/data/benchmark_patients.json");
const targetPath = path.resolve("src/shared/data/patients.json");

if (!fs.existsSync(hospitalPath)) {
  console.error(`❌ ${hospitalPath} not found. Create it first:`);
  console.error(
    '   python -I scripts/import-hasa-excel.py "data/hasa/AF 202404.xlsx" data/hasa/hasa_cohort_deidentified.json',
  );
  process.exit(1);
}

const benchmark = JSON.parse(fs.readFileSync(benchmarkPath, "utf8"));
const hospital = JSON.parse(fs.readFileSync(hospitalPath, "utf8"));
if (
  hospital.some(
    (p) => !String(p.name).startsWith("HASA Study ") || !String(p.mrn).startsWith("STUDY-"),
  )
) {
  console.error(
    "❌ HASA file is not de-identified (expected study names and STUDY- IDs). Aborting.",
  );
  process.exit(1);
}

const combined = [...benchmark, ...hospital];
fs.writeFileSync(targetPath, JSON.stringify(combined, null, 2), "utf8");

console.log(`✅ Benchmark cohort: ${benchmark.length} patients`);
console.log(`✅ HASA cohort (de-identified): ${hospital.length} encounters`);
console.log(`✅ Registry: ${combined.length} records → ${targetPath}`);
console.log(
  "⚠️  Do not commit or deploy this registry. Run `npm run reset:default` before deploying.",
);
