# Phase 1 — Source Verification

**Status: COMPLETED; source edition selected by the user.** This is a documentation-only comparison. No runtime source, mappings, or assessment code were changed.

## Files and runtime references inspected

- `src/lib/careerProfiles.ts`: the 60 career rows are hardcoded; the PDF is not loaded at runtime.
- `src/lib/careerPathwayData.ts`: `CAREER_CATALOGUE_SOURCE` names `Career Mapping for the 27-Vector Psychometric Assessment (1).pdf`; the pathway table says it was transcribed from page 5.
- `docs/career-mapping-verification-plan.md` and `docs/talenttrack-assessment-engine-audit.md`: both refer to the unnumbered `Career Mapping for the 27-Vector Psychometric Assessment.pdf`.
- The source copies were found in `C:\Users\govin\Downloads`, outside the project directory.

## Compared files

| Filename | Bytes | SHA-256 | PDF pages |
|---|---:|---|---:|
| `Career Mapping for the 27-Vector Psychometric Assessment (1).pdf` | 465,338 | `4ef7412c6c30a84b9178c40af0b20d4b14a62e3d5fd5a628382f821d0f780aac` | 13 |
| `Career Mapping for the 27-Vector Psychometric Assessment (2).pdf` | 465,338 | `4ef7412c6c30a84b9178c40af0b20d4b14a62e3d5fd5a628382f821d0f780aac` | 13 |
| `Career Mapping for the 27-Vector Psychometric Assessment.pdf` | 465,134 | `b992324177d62c3eb5ae86d164206cf81f2e01e1ecac7fbd60b6cd45de99264c` | 13 |

The user selected the revised edition. The later `(2)` copy is byte-identical to the implementation-named `(1)` copy (same size and SHA-256); the selected content is therefore the numbered edition. The unnumbered edition has a different hash. Local text extraction with `pypdf` compared the numbered and unnumbered content across all 13 pages; pages 1–7 and 10 had no extracted-text differences, while pages 8, 9, 11, 12, and 13 differed. The duplicate filename and filesystem timestamps identify copies, not a separate content revision.

## Material differences observed

| PDF page | Numbered file (the implementation-named file) | Unnumbered file | Implementation relationship |
|---:|---|---|---|
| 8 | Career #23 is Fintech and Quantitative Analyst; #24 is Space Scientist / Aerospace Researcher. | #23 is Statistician / Actuary; #24 is GIS, Geospatial and Earth Scientist. | The runtime uses the numbered file's #23/#24 identities, mappings and routes. |
| 9 | #37 is “Civil services officer (IAS, IPS, IFS).” | #37 is “Civil servant (IAS, IPS, IFS).” | Runtime uses the numbered file wording. |
| 11 | #54 is Drone Pilot and Drone Technician, with an ITI / technical / DGCA route. | #54 is Diploma Engineer (Polytechnic), with a polytechnic/lateral-entry route. | Runtime uses the numbered file's #54 identity/route. |
| 11–13 | The aptitude-gate handling note is on p.12; the eligibility-maintenance warning is on p.13. | The aptitude-gate note is on p.11; the eligibility-maintenance warning is on p.12. | These are substantively different versions, not just pagination or reflow. |

The page 5 pathway association table is text-identical in the extracted comparison. Text extraction can normalize layout and does not establish visual equality; page-level conclusions above are based on extracted text and were spot-checked in the PDF viewer.

## Source authority decision

**RESOLVED BY USER DIRECTION: use the revised edition.** The revised `(2)` copy is byte-identical to the implementation-named `(1)` PDF, so the numbered content is the selected source for future mapping review. The unnumbered PDF remains a materially different conflicting edition referenced by existing project documentation. The user's direction resolves which edition to use; it does not independently validate the occupational claims or the mappings.

For future mapping review:

- retain the current runtime's mappings unchanged;
- identify row evidence as transcribed from the user-selected revised/numbered edition, while retaining the `SOURCE_SUPPORTED_NOT_VALIDATED` caveat;
- preserve the unnumbered edition and its conflicts in audit records;
- do not reconcile the career #23, #24, #54 or wording/route differences by inference.

## Exact source locations used in the audit

- PDF page 1: document scope and author's stated limitations; the author calls the Holland codes their judgement and requests later O*NET verification.
- Pages 2–4: module evidence summaries, selection rules, rationale and stated limitations.
- Page 5: seven pathway profiles and career-number associations.
- Pages 6–11: career tables, grouped by cluster; #1–9 p.6, #10–21 p.7, #22–35 p.8, #36–48 p.9, #49–53 p.10, #54–60 p.11 in the numbered edition.
- Pages 11–13: scoring design, limitations, implementation/validation recommendations; some relevant material differs by edition as listed above.

These are references to the PDF's printed page numbering (13-page PDF). Career row references in the generated Phase 2 audit use the same printed pages.

## Recommended source-control correction (not applied)

Keep a versioned copy of the user-selected edition in the project or a governed source registry and record its SHA-256, revision date, provenance, and reviewer approval. Make the source constant and documentation link agree. A hash proves file identity, not scientific validity.
