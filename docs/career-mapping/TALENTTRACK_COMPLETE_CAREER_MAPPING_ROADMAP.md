# TalentTrack — Complete Career Mapping Roadmap

**Audit and documentation phase: completed. Runtime implementation: not started.** No career, question, score, mapping, API, or UI was changed. Do not interpret software checks as scientific validation.

## Executive decision

The 60-profile matcher is a deterministic implementation prototype, not an evidence-ready recommendation engine. The current profiles contain source-transcribed codes but have sparse module coverage, no external career-specific mapping validation, no career-specific numerical targets, and 17 route-table conflicts plus one module-classification conflict. The match formula renormalizes across mapped modules, so career scores can represent different evidence mixes.

**Recommendation: correct/verify career data and resolve source authority before changing the algorithm.** Preserve all 60 careers and the 27 dimensions. Do not fill missing mappings to improve apparent completeness. Keep the current weights provisional unless separately approved.

## Progress

| Area | Status | Evidence | Next action |
|---|---|---|---|
| Runtime architecture inspection | COMPLETED | Current scorer, API, result/report UI and tests inspected | Preserve assessment and existing contracts |
| PDF comparison | COMPLETED | Three local copies: revised `(2)` is byte-identical to numbered `(1)`; unnumbered edition differs on pp. 8, 9, 11–13 | Preserve the user-selected edition and the unnumbered conflict |
| Source authority | RESOLVED BY USER DIRECTION | User selected the revised edition; `(2)` and implementation-named `(1)` have the same SHA-256 | Use the numbered content for future review; retain independent-validation caveat |
| 60-profile mapping transcription audit | COMPLETED | Phase 2 table covers every profile and its mapped modules | Preserve status labels; seek reviewers |
| External occupational evidence | PARTIALLY COMPLETED | O*NET framework, one software-development occupation, NTA/NEET, NCS and NCVET reviewed | Map each of 60 titles and validate in-scope features |
| Pathway conflicts and #9 Dec | COMPLETED (documented only) | 17 route conflicts and duplicated `Dec` source code recorded | Obtain explicit decisions; do not infer resolutions |
| Algorithm review | COMPLETED | Formula, missingness, renormalization, ranking, gap behavior recorded | Approve data/policy before any redesign |
| Report/UI review | COMPLETED | Generic cluster copy, score interpretation and inert Download button identified | Decide content and download scope |
| Tests and TypeScript check | COMPLETED | `npm test`: 70 passed; `npm run lint`: passed | Add proposed behavior tests after approval |
| Runtime changes | PENDING | None made | Wait for explicit approval |

## 1. Existing implementation

The current path is `Assessment.tsx` → `Processing.tsx` → `POST /api/predict` → `scoreAssessmentAnswers` → `getCareerRecommendations` → `Results.tsx` / `Report.tsx`. The 60 inline profiles are in `careerProfiles.ts`; matching logic is in `careerRecommendations.ts`. The matcher uses all six RIASEC features, averages profile-mapped dimensions within modules, applies 40/30/10/10/10 weights, renormalizes over modules present on a profile, and returns five sorted recommendations when enough profiles have complete mapped student data.

Existing matching is deterministic. A low aptitude score does not disqualify; missing/invalid mapped student values can exclude a profile. Class 12 context can sort route statuses ahead of match score. A separate school-pathway feature is present, despite the requested career-only scope.

## 2. Source verification

See [Phase 1](./PHASE_1_SOURCE_VERIFICATION.md). The user selected the revised edition. Its `(2)` copy is 465,338 bytes and has the same SHA-256 (`4ef7412c…780aac`) as the implementation-named `(1)` copy. The unnumbered PDF is 465,134 bytes with SHA-256 `b9923241…99264c`; it is a materially different 13-page edition. Runtime IDs and routes for #23, #24, #54 align with the selected numbered content, while project documentation references the unnumbered version.

**Source selection is resolved by user direction.** This selects the source edition for future review; it does not validate mappings or independently substantiate occupational claims. The current runtime data was not switched.

## 3. All 60 careers and data quality

The full per-profile mapping table is in [Phase 2](./PHASE_2_60_CAREER_AUDIT.md). All 60 source numbers are present in code and have RIASEC, at least one aptitude mapping, a route string, and a provisional status. They do **not** each have all five module mappings.

- No personality mapping: #9, #32, #34.
- No adaptability mapping: 23 profiles.
- No soft-skill mapping: 16 profiles.
- One aptitude mapping: #33, #47, #57.
- 26 profiles map only 7–8 of the 27 dimensions.
- All 60 Holland codes and driver associations are **source-transcribed, not externally validated**.
- No career-specific numeric target levels or documented minimum gates exist.
- All 17 route conflicts: #3, #6, #9, #10, #12, #23, #28, #31, #33, #34, #35, #36, #38, #48, #52, #56, #57.
- #9 Hospital Administrator: source lists `Dec` under both aptitude and soft drivers; the 27-vector schema has no decision-making aptitude feature. Runtime preserves it only under soft decision-making and notes the issue; the classification remains unresolved.

## 4. External evidence coverage

See [Phase 3](./PHASE_3_EVIDENCE_REGISTER.md). Reviewed official/occupational references provide a suitable starting framework but have not established the 60 career mappings. One O*NET Software Developer description offers limited contextual corroboration for broad activities; NTA's NEET information supports limited MBBS route context. **Zero feature mappings and zero career targets were externally verified.** O*NET occupational descriptions must not be mistaken for an Indian qualification source or a numeric scoring model.

## 5. Algorithm and reporting limitations

See [Phase 5](./PHASE_5_ALGORITHM_REVIEW.md) and [Phase 6](./PHASE_6_REPORT_REVIEW.md):

- Module weights remain hypotheses; Holland adjacency scaling is explicitly provisional.
- Different profiles activate different module combinations. Renormalization can change ranking based on missing profile mappings and prevents strict cross-profile score comparison.
- Catalogue validation checks aggregate feature coverage, not per-career coverage or evidence quality.
- “Aptitude gate” is only an averaged listed dimension; no threshold is applied.
- Development comparisons use the student's own module median, not occupational targets.
- Top 5 has no occupational diversity mechanism.
- Role descriptions/projects are generic cluster templates; not evidence-based individualized career explanations.
- The displayed percentage is not probability or validated suitability.
- Report printing uses `window.print()`; the Download button is not wired.
- Current education/pathway code is outside the user's stated career-only scope and needs a separate approved scope decision before being altered.

## 6. Proposed data and implementation sequence

Profile structure proposal: [Phase 4](./PHASE_4_PROFILE_DESIGN.md). Suggested order:

1. **Owner decision:** confirm PDF authority and project scope for existing pathway functionality.
2. **Evidence governance:** establish source register, occupation crosswalks, reviewer roles, review dates, and statuses.
3. **Data review:** reconcile 17 route conflicts and #9 classification with documented decisions; verify each existing mapping. Do not manufacture missing dimensions or target values.
4. **Profile versioning:** introduce a parallel reviewed schema only after approval; preserve compatibility until reviewed data is ready.
5. **Matching policy:** approve missing-data/coverage semantics and score meaning before choosing comparable scoring mechanics. Keep weights unchanged absent explicit approval.
6. **Explanations:** distinguish measured scores, mapping coverage, evidence status, and personal-relative development prompts.
7. **Validation:** add deterministic edge-case tests, then independent human content review and prospective, consented validation.
8. **Report download:** treat as separate feature; approve its functional/privacy requirements before implementing.

## 7. Files inspected and documents created

Runtime/source and tests inspected include:

- `src/lib/careerProfiles.ts`, `careerRecommendations.ts`, `careerPathwayData.ts`, `careerPathwayMatcher.ts`, `assessmentScoring.ts`
- `src/types.ts`, `src/server/apiRoutes.ts`, `src/services/apiService.ts`
- `src/pages/Assessment.tsx`, `Processing.tsx`, `Results.tsx`, `Report.tsx`, `SkillGap.tsx`, `Instructions.tsx`
- `src/components/CareerRecommendationCard.tsx`, `CareerPathwaySummary.tsx`
- `tests/careerRecommendations.test.ts`, `careerApiIntegration.test.ts`, `reportData.test.ts`, and package test suite
- Career mapping, scoring specification, mapping proposal, audit, remediation and recommendation architecture documentation

Audit deliverables:

- [Phase 1 — Source Verification](./PHASE_1_SOURCE_VERIFICATION.md)
- [Phase 2 — 60-Career Audit](./PHASE_2_60_CAREER_AUDIT.md)
- [Phase 3 — Evidence Register](./PHASE_3_EVIDENCE_REGISTER.md)
- [Phase 4 — Profile Design](./PHASE_4_PROFILE_DESIGN.md)
- [Phase 5 — Algorithm Review](./PHASE_5_ALGORITHM_REVIEW.md)
- [Phase 6 — Report Review](./PHASE_6_REPORT_REVIEW.md)
- [Phase 7 — Validation Plan](./PHASE_7_VALIDATION_PLAN.md)
- [Complete Career Mapping Roadmap](./TALENTTRACK_COMPLETE_CAREER_MAPPING_ROADMAP.md)

## 8. Test results

- `npm test`: **70 passed, 0 failed**.
- `npm run lint`: **TypeScript check passed**.
- Tests establish software behavior for the tested cases only. They do not establish occupational truth, psychometric reliability/validity, fairness, or predictive utility.

## 9. Remaining risks and required decisions

- **Resolved by user direction:** use the revised edition; the latest `(2)` copy is byte-identical to the numbered `(1)` content. Keep the unnumbered edition's conflicts documented.
- **Requires user confirmation:** Should the existing school-pathway feature remain in scope, despite the explicit career-only restriction?
- **Requires human review:** occupational relevance and quality of every mapping; #9 `Dec`; all source route conflicts; qualification claims.
- **Pending:** career-specific evidence and reviewed target levels (no targets should be invented).
- **Pending:** approved missing-mapping/comparability policy, recommendation diversity policy, and any weight changes.
- **Pending separate approval:** implementing the report download button.

No runtime implementation will proceed until the user explicitly approves the scope and the requested decisions.
