# Farm advisory table

The starter entries in `advisories.js` are unverified and intentionally contain no active ingredients, products, or doses. The app may use their symptom notes and non-chemical checks as context, but must not turn them into chemical recommendations.

## How to fill the table from an official source

1. Find a current crop protection recommendation from a KVK, a Maharashtra State Agricultural University, ICAR, or another responsible government agricultural authority.
2. Confirm that the crop, pest, crop stage, product formulation, active ingredient, dose unit, pre-harvest interval, and safety notes all match the official document exactly. Do not infer a missing value or copy a seller page.
3. Record the source name, publication year, page or section, and a direct URL. Keep a copy or citation that lets another reviewer locate the original recommendation.
4. Have a qualified agronomist or agriculture officer review the entry. Record the reviewer and the date checked.
5. Only then set `verified: true` and populate `actives`. If any field is unclear, leave `actives` empty and `verified: false`.
6. Add a mocked test that proves the exact stored active ingredient, dose, interval, source, and safety notes are used. Also keep tests proving unverified entries produce no products or doses.

Never store a brand name, suggest mixing products, or use an AI model as a source for a dose.
