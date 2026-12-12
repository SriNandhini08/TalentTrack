# TalentTrack Assessment Engine Audit and Integration Readiness Review

**Audit status:** review only; no implementation or model/data changes were made.

**Overall readiness verdict: NOT READY for student assessment or career recommendation.**

The existing work is useful as a deterministic scoring prototype and as a versioned-schema foundation, but it is not an approved psychometric instrument or a deployable career engine. The main blockers are:

- no independently approved aptitude answer key or validated interest/adaptability/soft-skills option rubric;
- no evidence that self-report modules measure the intended constructs or support reverse scoring or norms;
- the live application does not implement the notebook scoring contracts and can silently treat ordered indexes, missing answers, and hard-coded values as valid;
- the live Express `/api/predict` route is a small randomised RIASEC-distance mock, not a reproducible 27-feature career engine;
- the Career-Mapping PDF describes indicative mappings and explicitly requires O*NET-linked verification and local Class 10/Class 12 norms;
- no saved model, fitted model, real training dataset, or genuine evaluation has been found.

## Evidence inspected

- `TalentTrack_Assessment_Engine1.ipynb`: 65 code cells; every code cell has an execution count and stored outputs.
- `TalentTrack_Assessment_engine.ipynb`: 56 code cells; no code-cell execution counts or executed-output evidence are stored.
- `data/questions.csv`: 150 rows, exactly 30 for each of the five modules.
- Career mapping: `Career Mapping for the 27-Vector Psychometric Assessment.pdf`, 13 pages.
- Application: React/TypeScript UI, Express server, question loading, processing, career report and the structural schema/scoring-key proposal/tests.

No `.joblib`, `.pkl`, `.pickle`, `.onnx`, `.h5`, `.pt`, or `.sav` model artifact was found. The notebooks do not contain a real student training dataset.

## 1. Five-module audit

| Module | Questions/features | Assignment | Option scoring | Reverse scoring | Formula correctness | 0-100 meaning | Independent verification | Existing tests/missing tests | Integration verdict |
|---|---:|---|---|---|---|---|---|---|---|
| Interest Explorer / RIASEC | 30 / 6 | Six category-aligned RIASEC items are not used as a reliable construct split: each selected option maps to R, I, A, S, E or C. The notebook provides a 30x? option map. | Each option adds one count to one RIASEC dimension. | None explicit. | Count/30*100 is arithmetically correct for complete data. | Relative distribution of choices across the 30 items, not a percentile or a probability. | **UNRESOLVED.** The PDF notes Holland/O*NET evidence but its 60-career codes and item mappings remain indicative; no item evidence or O*NET profile review is present. | Structural map/range assertions and sample values pass in the executed first notebook. No independent item/construct review, missing-answer test, real response test or inter-rater rubric review. | **Requires correction/validation.** Reuse only as a draft option map, not as a psychometric score. |
| Skills & Aptitude | 30 / 6 | 5 items per Logical, Numerical, Verbal, Spatial, Mechanical and Problem Solving. | The notebook defines `correctOptionIndex` by A-D answer key; each domain is correct_count/5*100. | Not applicable to standard accuracy scoring. | The formula is mathematically correct for a complete, valid five-item domain and a complete answer key. | A raw proportion correct, not a percentile. | **UNRESOLVED/critical.** The key is described as verified/provisional, and visual/diagram items or missing stems cannot support several answers. | Structural completeness/range assertions and a 29/30 synthetic response pass. No real test, expert answer-key verification, item review, missing-answer handling or differential analysis. | **Critical correction.** Do not deploy the notebook key. |
| Personality Explorer | 30 / 5 | Six items per Big-Five-style feature: Openness, Conscientiousness, Extraversion, Agreeableness, Emotional Stability. | Notebook expects 1-5 Likert values and normalizes mean to 0-100. | No explicit reverse-key list or reverse transformation was found. The proposal similarly finds no apparent reverse-coded wording. | Formula ((mean-1)/4)*100 is mathematically correct, conditional on valid 1-5 direct-keyed responses. | Raw normalized rubric mean, not a percentile or established clinical/psychometric score. | **UNRESOLVED.** No standard instrument validation, test-retest evidence or independent construct review. The career PDF explicitly requires a gamified personality module to be validated against a standard Big Five instrument. | Structural count/range assertions on synthetic data. No reliability, validity, reverse-coding, response-style, missing-answer or bias testing. | **Further validation.** Suitable for a draft self-report vector only after review. |
| Adaptability Explorer | 30 / 5 | Six items per Change, Learning Agility, Resilience, Uncertainty, Initiative. | Notebook maps A-D to 1-5 for every item, then averages and normalizes each domain. | No explicit positive/negative item-direction metadata. Individual option scores act as a rubrics map. | Formula is arithmetically correct for complete data and each 1-5 rubric. | Raw normalized rubric mean, not a percentile. | **UNRESOLVED.** Option mappings are an authored draft with no cited evidence or independent psychometric review. | Structural 120-option/range/boundary assertions and synthetic maximum/minimum tests. No real data, item review, consistency, reliability or missing-answer tests. | **Requires correction/validation.** |
| Soft Skills Explorer | 30 / 5 | 6 Communication, 7 Teamwork, 6 Decision-making, 6 Responsibility and 5 Leadership. | A-D are mapped to 1-5; each domain averages and normalizes. | No explicit reverse-key metadata. | Formula is arithmetically correct for complete data and each 1-5 rubric. | Raw normalized rubric mean, not a percentile. | **UNRESOLVED.** No performance evidence, cited rubric validation or independent expert review. | Structural 120-option/range/boundary assertions and synthetic maximum/minimum tests. No real data, observer correlation, test-retest or missing-answer tests. | **Requires correction/validation.** |

### Module-level conclusions

- **Critical:** the application and notebooks are not using the same response representation.
- **Critical:** the aptitude key contains provisional and blocked items and must not be promoted to an approved key.
- **High:** missing responses are rejected inside notebook functions only when all keys are present; the current application arrays can contain sparse/undefined values and the live UI does not preserve statuses.
- **High:** no module has established reliability, construct validity, differential validity or local norms.
- **Medium:** structural test assertions should remain useful as implementation safeguards, but they do not establish psychometric validity.

## 2. Question-bank and scoring-mapping reconciliation

The actual CSV is 150 rows: 30 per module, with the same 27 category groups/counts described in the existing mapping proposal. No duplicate `(testId, id)` pair was found.

| Area/question IDs | Current mapping/evidence | Proposed correction | Reason/severity |
|---|---|---|---|
| All modules | Notebook and CSV use module-local IDs 1-30. | Persist `(assessment_version_id, testId, questionId, optionId/index)` and never assume module-local ID is globally unique. | **Critical.** Stable identity and answer replay require versioned composite identity. |
| Application response arrays | `Assessment.tsx` stores arrays by index and `App.tsx` stores `Record<TestId, any[]>`; no question ID, option ID or bank version is retained. | Replace arrays with 150 versioned response objects or equivalent status-bearing rows; carry status `answered/unanswered/not_presented/invalid`. | **Critical.** Ordered arrays cannot prove which question or option was answered. |
| Interest 1-30 | Notebook option map provides A-D to RIASEC dimensions. CSV prompts and options exist. | Preserve as draft `option_contributions` only; require expert/O*NET review for every option. | **High.** Structural coverage does not verify construct alignment. |
| Skills 1 | `"Find the next number in the sequence."` has no sequence. Notebook key Q1=C [index 2]. Existing proposal marks it `BLOCKED`. | Remove/not deploy the key until stem or diagram is restored and independently solved. | **Critical.** Candidate key is unsupported. |
| Skills 3 | `"Find the next symbol in the sequence."` has no sequence. Notebook key Q3=B [index 1]. Existing proposal marks it `BLOCKED`. | Remove/not deploy the key until a diagram/sequence is restored and verified. | **Critical.** |
| Skills 12 | `"Complete the analogy."` has no analogy stem or relationship. Notebook key Q12=B [index 1]. Existing proposal marks it `BLOCKED`. | Remove/not deploy the key until the missing analogy is restored and verified. | **Critical.** |
| Skills 17 | `"Which shape completes the pattern?"` has placeholder choices. Notebook key Q17=C [index 2]. Existing proposal marks it `BLOCKED`. | Remove/not deploy the key; restore actual pattern/shape assets and independent key review. | **Critical.** |
| Skills 16 | Notebook key Q16=B [index 1], provisional horizontal-mirror answer. | Retain only as `UNRESOLVED/PROVISIONAL` until the visual is independently checked. | **High.** |
| Skills 18 | Notebook key Q18=C [index 2]. | Independently verify the 3D cube rotation before approval. | **High.** |
| Skills 19 | Notebook key Q19=A [index 0]. | Independently verify the folding/cut geometry and item ambiguity before approval. | **High.** |
| Skills 20 | Notebook key Q20=C [index 2]. | Independently verify the net-opposite-face interpretation before approval. | **High.** |
| Skills 2,4-11,13-15,21-30 | The notebook key and the proposal's provisional content-derived answers are consistent, but neither is independently validated. | Mark all 26 scored items provisional; conduct expert solution review and item analysis. | **High.** Q1,3,12,17 are additionally blocked. |
| Personality 1-30 | Notebook expects numeric 1-5; CSV stores five text options and the app stores option index 0-4. | Convert index 0-4 to 5,4,3,2,1, respectively, but only after direct/reverse-direction metadata is approved. | **Critical.** Passing raw indexes makes A=1 and E=5 in the notebook and reverses the intended scale. |
| Personality 1-30 | No reverse-keyed list was found in notebook or proposal. | Do not invent reverse items. Add an explicit item-direction field to the approved key and preserve whether no item reverses. | **High.** |
| Adaptability 1-30 | Notebook uses A-D -> authored 1-5 rubric values. The app stores option index 0-3. | Convert indexes to option letters or store stable option IDs, then apply the approved item rubric. | **Critical.** Raw indexes are not rubric scores. |
| Soft Skills 1-30 | Notebook uses A-D -> authored 1-5 rubric values. The app stores option index 0-3. | Convert indexes to option letters/IDs and apply the versioned rubric. | **Critical.** Raw indexes are not rubric scores. |
| Interest 1-30 | Notebook uses A-D -> RIASEC. The app stores option index 0-3. | Convert to stable option IDs and apply `option_contributions`. Do not use modulo-six or `(index+1)*5`. | **Critical.** Current Processing logic incorrectly assigns features by array position. |
| Stale display metadata | `src/constants.ts` lists only four aptitude labels, Neuroticism instead of Emotional Stability, and incomplete adaptability/soft-skill labels. | Align display labels with the canonical 27-feature names, or classify as non-scoring presentation labels. | **Medium.** It is misleading and can cause route/report mismatches. |

No actual 150-row textual discrepancy was found between the CSV and category proposals. The mismatch is primarily representation, missing visual stems, and unapproved keys/rubrics, not duplicate/missing module inventory.

## 3. Unified 27-feature vector audit

The canonical notebook and application schema agree on these 27 names and order:

- Interest: 6
- Aptitude: 6
- Personality: 5
- Adaptability: 5
- Soft skills: 5

The vector has the correct structural name set and 0-100 range in notebook assertions and repository validators. This is structural validation only.

| Check | Result |
|---|---|
| Exact feature count/order | **Pass structurally** in the first notebook and TypeScript schema tests. |
| Numeric range | **Pass structurally** for finite 0-100 values. |
| Missing/unanswered handling | **Not satisfied.** Notebook functions require exactly 30 answers and reject an incomplete dictionary; this is safer than zero imputation but the application still stores sparse arrays and no status. |
| Invalid option handling | Notebook checks valid A-D or 1-5 values and raises errors for invalid complete modules. The application validator checks bounds but does not calculate missing feature status. |
| Aggregation | Interest is choice distribution; aptitude is proportion correct; personality/adaptability/soft skills use mean normalization. These are valid arithmetic operations but different constructions. |
| Percentile claim | **Not supported.** No Indian reference norms exist. 0-100 values are rubric percentages/raw proportions, not percentiles. |
| Raw vs normalized | Interest/aptitude are raw ratios normalized to 100. Likert/rubric domains use 1-5 means normalized from 1 to 100. No common latent scale or calibration is established. |

Missing or unknown feature values must remain `null` plus a distinct status. They must never be coerced to option index 0 or numeric 0.

## 4. Actual machine-learning status

| Item | Status |
|---|---|
| Implemented algorithms | Deterministic RIASEC counting, proportion-correct aptitude scoring, mean 1-5 scaling, and a standalone exploratory K-Means helper. |
| Fitted ML models | **None found.** |
| Saved model artifact | **None found.** |
| Real student training data | **No evidence found.** |
| Synthetic examples | Used in notebook assertions and application test fixtures. |
| K-Means | First notebook imports K-Means and defines/commented pipeline code. It does not fit a model; the master dataset is empty and fit/save cells are commented. |
| Supervised model | No training/fitting/evaluation implementation or artifact was found. |
| Reproducible prediction | The deterministic test scoring functions are reproducible for provided complete inputs. The live Express `/api/predict` result is not reproducible because it adds `Math.random()` noise and depends on a hard-coded RIASEC approximation. |
| Genuine evaluation metrics | Structural assertions and silhouette/K-Means helper definitions are not model evaluation. No held-out real-data metrics or external validity were found. |

### Recommended engine sequence

1. **Deterministic scoring engine — implement immediately after key/rubric approval.**
2. **Explainable rule-based career-matching engine — implement for initial pilots.**
3. **Unsupervised clustering — research-only exploratory phase, not a career predictor.**
4. **Supervised ML — later phase only after consented real student data, prospective outcomes, bias/fairness evaluation and independent validation.**

Do not make K-Means or a match percentage the primary career recommendation mechanism.

## 5. Career-mapping audit

The PDF provides seven Class 10 pathways and 60 careers across eight clusters.

### What is supported

- 60 careers are mapped to a Holland code, aptitude gates, personality/soft drivers and an Indian route.
- The PDF explicitly distinguishes Class 10 stream selection from post-12 entry routing.
- It recommends top-two pathways rather than a single Class 10 stream verdict.
- It proposes aptitude mismatch alerts and says aptitude gates should down-weight or show development areas, not exclude.
- It says personality should be a modifier and never an exclusion factor.
- It proposes local norms and a few-hundred-student pilot.
- It identifies eligible but changing subject/exam rules as requiring maintained data.

### What is not supported or is unresolved

| Topic | Audit result | Severity |
|---|---|---|
| All 27 features used | The stated scoring design uses interest 40%, aptitude 30%, personality 10%, adaptability 10%, soft skills 10% for stream fit. The exact career-level 27-feature coefficients are not supplied. | **High.** |
| Career requirements | Indicative, not O*NET-linked or independently reviewed. | **Critical for career recommendations.** |
| Career codes | Holland codes are described as the author's judgement and the PDF directs the user to verify against O*NET's 923 profiles. | **Critical.** |
| 60 career weights | Only broad cluster rationale and starting gating hypotheses are shown; no complete 60x27 weight matrix or derivation is available. | **Critical.** |
| 0-100 "percentile" normalization | PDF says convert raw vectors to local Indian norms. No Class 10/Class 12 local norms exist in evidence. | **Critical.** |
| Academic eligibility | Some subject/exam requirements are listed, but route rules are not maintained evidence and are explicitly changeable. | **Critical.** |
| Aptitude as gate | PDF correctly proposes development flags rather than career exclusion. This must be implemented as "strengthen X" and not "not suitable". | **High.** |
| Personality exclusions | PDF explicitly says personality is a modifier and not an exclusion; current implementation has no personality scoring and must not invent one. | **High.** |
| Class 10 vs 12 | The document proposes a different re-ranking by post-12 entry route for Class 12. This needs separate schemas/rules. | **High.** |
| Psychometric validity | The PDF admits 5-6 items per vector, modest reliability, gamified personality validation, inflation and bias concerns. | **Critical/Future.** |

The seven pathways and career catalog can be retained as an initial design and reviewable content, but they cannot be treated as scientifically validated or eligibility-authoritative without expert source verification.

## 6. Live application integration findings

The live application has additional blockers outside notebook execution:

- Processing assigns RIASEC category by `index % 6` and adds `(optionIndex + 1) * 5`; this does not implement the notebook option map.
- Express `/api/predict` uses seven hard-coded careers, RIASEC-distance arithmetic and random 0-4 noise.
- Its match score and reason text are presented as career evidence, but no 27-vector evidence or career requirement version is used.
- `Report.tsx` hard-codes Personality 85, a random report ID and printable browser output; no immutable input snapshot or report template/renderer version exists.
- The backend uses mock authentication, a fallback signing secret and an in-memory result store. It is not a production-ready persistent backend.
- Existing structural versioning/validation code is useful and should be preserved, but it currently validates synthetic fixtures and does not create a real approved scorer.

## 7. Recommended integration architecture

1. **Question bank**
   - Version by bank ID/version.
   - Use global stable question IDs and `(questionBankVersion, testId, questionId, optionId)` composite identity.
   - Retain exact wording, visual asset, category and option text.
   - Publish immutable versions.

2. **Answer storage**
   - Store each response with attempt, module, question, assessment version and selected option.
   - Represent missing/unpresented/invalid explicitly.
   - Reject cross-question, cross-version and out-of-range options by database constraints and application validation.
   - Preserve submission checksum and exact question-bank/scoring-key/engine versions.

3. **Five independent scoring functions**
   - Implement as pure versioned functions:
     - interest option contributions;
     - aptitude correctness;
     - personality Likert with explicit direction metadata;
     - adaptability rubric;
     - soft-skills rubric.
   - Return raw counts/means plus normalized feature values and missing status.
   - Keep functions independent and test them with boundaries and synthetic fixtures.

4. **Unified 27-feature vector**
   - Assemble exactly the canonical 27 features in canonical order.
   - Store measured/unknown/missing status separately from numeric values.
   - Label values as "raw/normalized module rubric", never "percentile" until local norms exist.

5. **Career matching**
   - Use a deterministic, versioned rule engine after the scoring engine is approved.
   - Represent 60 careers, routes, Holland codes, aptitude gates and requirement versions relationally.
   - Use Class 10 and Class 12 as separate ranking modes.
   - Treat aptitude gaps as development areas.
   - Make personality/adaptability/soft skills modifiers, not exclusions.

6. **Explainability**
   - Store engine/profile/scoring versions, evidence, observed/target feature values and ordered reasons.
   - Record positive evidence and any limiting/missing evidence.
   - Record match score scale and formula. Never call it probability of success.

7. **Reports**
   - Generate from an immutable input snapshot and exact template/renderer versions.
   - Record status, timestamps, object integrity, retention and revocation.
   - Generate through an approved background-worker design; never use privileged API/database credentials for ordinary user operations.

## 8. Prioritized correction list

### Critical - before student assessment

1. Replace app answer arrays with versioned question/option response records.
2. Add missing/invalid/not-presented statuses and remove all option-A/zero fallback behavior.
3. Restore and verify all missing aptitude stem/visual items, especially Q1, Q3, Q12 and Q17.
4. Obtain independent expert review and approval of all aptitude correct answers.
5. Correct personality index-to-Likert conversion and add explicit item-direction metadata.
6. Replace Processing's modulo-six RIASEC approximation and `(index+1)*5` formula.
7. Replace mock Express auth, in-memory results and fallback secret for production.
8. Remove random career score/noise and hard-coded mock career ranking before student use.

### High - before career recommendations

9. Create approved interest/adaptability/soft-skills option mappings with evidence.
10. Define and approve a 27-feature schema version and exact normalization meaning.
11. Create the versioned career catalog, aptitude gates, subject/eligibility routes and source review dates.
12. Verify Holland/ONET codes for all 60 careers and relevant Job Zones.
13. Implement exact Class 10/Class 12 routing rules separately.
14. Store and explain career evidence and exact engine versions.
15. Replace hard-coded Personality 85 and random report ID.
16. Add valid missing-value handling in every scoring and reporting surface.

### Medium - before pilot

17. Add module-boundary, missing-answer, sparse-array and option-index conversion tests.
18. Add end-to-end reproducibility tests comparing the notebook formulas, TypeScript implementation and database snapshot.
19. Add report snapshots/checksum/status tests.
20. Add counsellor review workflows and parent/mismatch explanations.
21. Separate presentation labels in `src/constants.ts` from canonical feature names.
22. Add fairness, age and gender-bias audit plans.

### Future - requires real data/research

23. Establish local Indian Class 10/Class 12 norms.
24. Conduct reliability, test-retest, construct validity and differential item analysis.
25. Validate gamified/personality items against an approved standard instrument.
26. Conduct prospective pilot follow-up to course choice and satisfaction.
27. Consider supervised models only after a consented, representative and reproducibly evaluated dataset exists.

## 9. Explicit unresolved decisions

- Approved answer key for every aptitude item.
- Correct/usable stem and visual assets for aptitude Q1, Q3, Q12 and Q17.
- Independent scoring-key reviewer and evidence sources.
- Whether every interest/adaptability/soft-skills option contributes to one or multiple features.
- Reverse-coding status for personality/adaptability/soft-skill items.
- Whether personality items measure self-description or a specific validated construct.
- 27-feature scales: raw percentage, rubric mean, band or local percentile.
- Indian Class 10 and Class 12 norm sources and separate norm datasets.
- Complete 60-career feature weights and career-profile requirement versions.
- O*NET/Holland verification and qualified-source evidence for every career code.
- Career eligibility subject and examination rules, review dates and jurisdiction.
- Qualified counsellor/subject-expert approval of stream and career mappings.
- Class 10 and Class 12 user experience rules and mismatch thresholds.
- Match-score formula, scale and minimum explanatory evidence.
- Background-worker and report authorization design.
- Valid retention/consent/legal decisions for real student assessment.

## 10. Phased implementation plan

### Phase 0 - evidence and approval

- Freeze the 150-item bank and existing visual assets.
- Approve question and module versions.
- Independently review all aptitude items and every option mapping.
- Approve response semantics and missing/invalid rules.
- Approve career catalogue/Holland/eligibility review.

### Phase 1 - deterministic scoring

- Implement versioned pure scoring functions for five modules.
- Implement an exact 27-feature vector and missing status.
- Add unit tests for every boundary, max/min, invalid, missing and reverse/direct item.
- Compare TypeScript and database outputs on deterministic fixtures.

### Phase 2 - explainable career matching

- Implement a versioned rule engine, not ML.
- Keep aptitude gaps as development areas.
- Separate Class 10 and Class 12 modes.
- Add explanations/evidence, route eligibility and source review dates.

### Phase 3 - pilot

- Synthetic institutional/counsellor/student tests.
- Pilot with approved consent and age-appropriate guidance.
- Collect structured feedback, retest, fairness and counsellor agreement data.
- Do not report career-success probability or scientific validity.

### Phase 4 - research

- Establish reliability and norms.
- Validate items and conduct bias/fairness studies.
- Consider supervised ML only after real outcome data and ethical/technical approval.

## 11. Reuse, correction and wait summary

### Can be reused immediately

- The canonical 27-feature names and structural order.
- The 150-row question inventory and module/category counts.
- Structural submission and vector validation tests.
- Existing versioned-submission concepts.
- Draft RIASEC, aptitude, personality, adaptability and soft-skill module structures.
- The Career-Mapping PDF as a source of review assumptions and candidate pathways/careers.

### Needs correction before use

- All live response storage and Processing logic.
- Aptitude answer keys and missing visual/diagram items.
- Personality index-to-Likert conversion and item direction metadata.
- Adaptability and soft-skills option rubrics.
- Interest option map evidence.
- Live career matching, random score, hard-coded report values and mock backend.
- Career requirements, codes and eligibility routes.

### Must wait for validation

- Percentile/norm claims.
- Any trained/supervised career recommendation model.
- K-Means operational clustering.
- Career-success probability claims.
- Personality as a definitive or excluding career predictor.
- Public or student-facing claim of psychometric validity or reliability.

