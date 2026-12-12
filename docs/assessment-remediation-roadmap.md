# TalentTrack Assessment Engine Remediation Roadmap

**Status:** implementation plan only. This document does not implement, approve, modify or deploy any scoring content.

**Primary evidence:** [assessment audit](./talenttrack-assessment-engine-audit.md), [Stage 2 mapping proposal](./assessment-scoring-mapping-proposal.md), [question bank](../data/questions.csv), [feature schema](../src/lib/assessmentFeatureSchema.ts), [scoring-key validator](../src/lib/assessmentScoringKey.ts), the two assessment notebooks in the download root, and the Career-Mapping PDF in the download root.

## 1. Remediation principles

1. Preserve the existing 150-question inventory and canonical 27-feature vector.
2. Do not alter question wording, answer choices or scoring values without separate approved content review.
3. Separate software correctness, psychometric validity and career-guidance eligibility.
4. Use immutable versions for question banks, scoring keys, feature schemas and career engines.
5. Never infer a missing response or use option zero as an answer.
6. Treat every 0-100 result as a clearly named module-specific normalized quantity until norms are approved.
7. Keep scoring independent from career matching.

## 2. Phase 1 - assessment scoring

### 2.1 Reusable components

| Component | Existing evidence | Reuse decision | Severity | Acceptance |
|---|---|---|---|---|
| RIASEC count-to-percentage function | `TalentTrack_Assessment_engine.ipynb`, executed first notebook | Reuse only after replacing dictionary/letter assumptions with versioned stable option IDs and approved RIASEC contributions. | High | Complete approved responses reproduce the same 6 values; missing/unanswered responses produce status, never zero. |
| Aptitude correct-count formula | Both notebooks | Reuse the proportion-correct formula after the complete answer key is expert-approved. | Critical | Correct/incorrect remains exact; blocked items are not counted. |
| Personality 1-5 mean normalization | Both notebooks | Reuse only after item direction and question construct review. | High | Mean formula is calculated from explicit approved Likert values, not raw option indexes. |
| Adaptability rubric mean normalization | Both notebooks | Reuse as a numeric framework only after every A-D rubric is reviewed against wording. | High | 120 option scores are approved and tested. |
| Soft-skills rubric mean normalization | Both notebooks | Reuse as a numeric framework only after expert review of every 120 option scores. | High | 120 option scores are approved and tested. |
| 27-feature ordering/field validation | `src/types.ts`, `src/lib/assessmentFeatureSchema.ts`, `tests/assessmentFeatureSchema.test.ts` | Reuse and extend for missing statuses and missing/invalid submissions. | Medium | Existing tests pass and new status tests pass. |
| Scoring-key structural validation | `src/lib/assessmentScoringKey.ts`, `tests/assessmentScoringKey.test.ts` | Reuse with approved evidence and status metadata. It must not be used as evidence of psychometric validity. | High | Draft/provisional/blocked/approved transitions are explicit. |

### 2.2 Scoring mappings requiring content verification

- **Critical:** Interest Explorer Q1-Q30. The notebook provides A-D-to-RIASEC mappings, but the audit and mapping proposal mark option mappings as unverified. Each option contribution needs review or revision.
- **Critical:** Aptitude Q1, Q3, Q12 and Q17 are blocked because stems/visual patterns are missing or placeholders.
- **High:** Aptitude Q16, Q18, Q19 and Q20 require independent verification of visual/geometry assumptions.
- **High:** all remaining aptitude content-derived answers are provisional until independently solved.
- **High:** Personality 30 item directions, especially because no explicit reverse list exists.
- **High:** all 120 adaptability and soft-skills option scores are authored/derived candidate rubrics and need expert review.
- **Medium:** category-to-feature assignments should be checked by a psychometric/subject expert even where category text appears clear.

No existing mapping is to be silently promoted to verified.

### 2.3 Personality reverse scoring

No notebook or mapping proposal found a reverse-coded item or reverse-scoring list.

Implementation rule:

- **Do not infer or add reverse coding now.**
- Add an explicit per-item field such as `direction: direct|reverse` to an approved scoring-key version.
- Until reviewed, use `direction: unresolved` for every personality item and do not calculate an approved personality result.
- If an item is later approved as reverse, use the approved transformation `(6 - LikertValue)` only with the exact scale definition and evidence.
- Preserve the item and submitted response unchanged; never overwrite the original answer.

### 2.4 Adaptability and soft-skills wording

The notebooks currently assign:

- adaptability: A-D to 1-5;
- soft skills: A-D to 1-5.

This is a rule rubric, not proof that the scores correctly represent question wording. Before implementation:

- review every question and option against its named feature;
- remove or block contradictory/ambiguous mappings;
- ensure option 5 consistently means the strongest positive representation for the feature;
- decide whether any item is reverse/direct and encode that explicitly;
- retain an evidence/reference field and expert review status.

The same concern applies to the 27-category direct mapping of adaptability/soft-skill modules.

### 2.5 Response state contract

Use separate states:

| State | Selected option | Meaning | Scoring behavior |
|---|---|---|---|
| `answered` | Required, valid option | Student supplied an allowed answer | Eligible for module scoring |
| `unanswered` | Null | Answer absent at submission or response array gap | Do not assign option zero or feature zero |
| `not_presented` | Null | Question was skipped due to flow/branching | Do not infer an answer |
| `invalid` | Null or rejected | Option/response failed validation | Exclude and record reason code |

Additional rules:

- Missing one item in a feature does not create 0.
- Return `measured | missing | unknown | not_applicable | invalid` per feature.
- Mark a module incomplete until its scoring policy and minimum coverage are approved.
- Invalid submissions may be rejected or recorded explicitly, never silently stored as index zero.
- Never calculate a feature vector when required version/key identity is missing.

### 2.6 Stable IDs and versions

Do not rely on a module-local 1-30 ID alone. The implementation contract should include:

- stable global `question_id`;
- `test_id/module_code`;
- reconstruct persisted responses by the composite `(module_code, question_id)` identity; treat duplicate rows for that identity as an integrity error;
- `assessment_version_id`;
- `question_bank_version`;
- stable `option_id`;
- stable `scoring_key_version`;
- stable `feature_schema_version`;
- stable `engine_version`;
- response status and answered timestamp.

Unique and foreign-keyed identity should follow `(assessment_version_id, test_id, question_id, option_id)`. Existing versioned contracts in `src/types.ts` should be treated as structural scaffolding, not approved content.

## 3. Priority and dependencies

### P0 - no student use

1. Q1/Q3/Q12/Q17 aptitude stem/visual repair or explicit retirement.
2. Independent aptitude answer-key review.
3. Stable question/option identity and response-state design.
4. Replace live array/modulo-six/option-index processing.

### P1 - before scoring pilot

5. Review personality direction and adapt/soft-skill rubrics.
6. Approve RIASEC option contributions.
7. Extend scoring-key validators for evidence and blocked item semantics.
8. Implement pure, versioned scoring functions.

### P2 - before recommendations

9. Complete the 27-vector contract.
10. Define and approve vector status/missingness rules.
11. Define career profile evidence and eligibility versions.

## 4. Acceptance criteria

- 150 questions can be identified and replayed after a bank revision.
- Every option belongs to exactly one question and one bank version.
- Aptitude blocked items cannot execute scoring.
- Personality direction cannot be inferred at runtime.
- Missing/unpresented/invalid items cannot produce numeric zero.
- Identical complete valid inputs produce identical output and checksum.
- Existing structural tests plus new response-state tests pass.
- The system records versions and an audit trail for every published scoring result.

