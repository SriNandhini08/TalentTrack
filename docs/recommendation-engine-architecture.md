# TalentTrack Recommendation Engine Architecture

**Status:** planning only. It does not define a trained model or set of synthetic labels.

**Primary sources:** [scoring spec](./assessment-scoring-specification.md), [career verification plan](./career-mapping-verification-plan.md), [remediation roadmap](./assessment-remediation-roadmap.md), [audit](./talenttrack-assessment-engine-audit.md), and the existing Express/React architecture.

## 1. System boundary

The recommendation engine accepts:

- exact 27-feature vector and feature statuses;
- approved career profile and eligibility catalogue versions;
- Class 10 or Class 12 mode;
- supplied qualifications/subjects and verified eligibility context;
- missing/unknown data and consent context.

It outputs:

- ranked career or pathway options;
- match score plus formula/scale explanation;
- evidence summary;
- development areas;
- eligibility status;
- missing-data warnings;
- source references;
- exact engine/profile/scoring versions.

## 2. Engine stages

### Stage 1 - deterministic assessment scoring

Pure module functions generate five module vectors and one canonical 27-feature vector. No career logic is present in this stage.

### Stage 2 - academic context

Class 10:

- determine declared or known subject basket;
- show the seven exploratory pathways;
- never treat a single pathway as an irrevocable decision.

Class 12:

- consume declared subject/stream;
- filter or rank only by recorded, approved eligibility rules;
- distinguish mandatory eligibility from preferences or competitive demand;
- keep routes outside current eligibility visible as “subject/qualification change required” where useful.

Academic facts come from a versioned rule catalog, not hard-coded UI text.

### Stage 3 - rule-based career matching

Use a transparent candidate rule:

- interest congruence for approved RIASEC features;
- aptitude as a gate/development indicator;
- academic eligibility as an eligibility constraint;
- personality, adaptability and soft skills only as modifiers;
- career-specific feature relevance from a reviewed profile.

No complete coefficient set is currently approved. Until it is, use candidate classifications or a single documented formula only after expert approval. Do not infer the weights from the PDF.

### Stage 4 - explanation

For every result, persist:

- top positive feature evidence;
- at least one development/missing area;
- academic eligibility evidence;
- career profile version;
- engine version;
- source references;
- exact formula inputs and scale.

### Stage 5 - ranking and guardrails

- remove results that require an exact qualification the student definitively lacks;
- retain otherwise relevant careers with a missing/unknown aptitude or feature and mark uncertainty;
- never permanently exclude a career for low aptitude alone;
- never use low personality or low adaptability as a hard career exclusion;
- show insufficient data as an exploratory result or return a “more information needed” state.

## 3. Match-score meaning

A match score is one of these, only after a formula is approved:

- a 0-100 relative fit score over reviewed dimensions;
- a rank percentile derived from an approved norm population;
- an eligibility/completeness score.

It must not initially be described as probability of:

- career success;
- job placement;
- satisfaction;
- admission;
- performance.

The formula, scale, missing-data behavior and version must be stored with every recommendation.

## 4. Hybrid option

The initial engine should be:

```text
assessment vector
+ academic subject/qualification context
+ review-approved career profile
+ explainable rule score
+ uncertainty/missing-data handling
+ counsellor-reviewable explanation
```

ML may be added only after:

- a justified, consented and representative dataset;
- independent real-outcome labels;
- validated reproducibility;
- fairness/bias tests;
- a clear addition over deterministic rules;
- no replacement of an explanation layer.

K-Means is not a primary career recommendation method in this plan.

## 5. Insufficient/missing data

| Situation | Behavior |
|---|---|
| Entire module missing | Mark module unknown; do not generate a 27-value completion |
| Some item missing | Mark feature incomplete; apply only approved coverage policy |
| Invalid response | Record invalid and exclude from measured evidence |
| Academic subject unknown | Use Class 10 exploration or mark Class 12 eligibility unknown |
| Eligibility source expired | Return unverified or out-of-date warning |
| No career meets eligibility | Return broader exploration options and explain what information/route is missing |

## 6. Reproducibility

A recommendation record must include:

- student response-set ID/hash;
- question-bank version;
- scoring-key version;
- feature-schema version;
- career catalogue and eligibility versions;
- career engine version;
- input snapshot checksum;
- recommendation formula result;
- explanation records;
- creation time and status.

Identical inputs and versions must produce identical candidate rankings and explanations.

## 7. React/Express/PostgreSQL boundaries

Planning boundary:

- React collects and displays versioned answers only.
- Express validates/authenticates and invokes approved scoring/career services.
- PostgreSQL stores attempts, versions, scores, eligibility and immutable snapshots.
- Storage holds private report objects.
- Background report generation must use an approved worker identity, not a privileged API key or direct PostgreSQL URL.
- RLS must enforce institution/student scope.

This is an architecture recommendation only and does not authorize implementation.

## 8. Testing requirements

See the remediation roadmap and scoring specification for software test cases.

Additional engine tests:

- exact eligibility match and mismatch;
- missing subject context;
- out-of-date source;
- low aptitude with high interest;
- high aptitude with low interest;
- low personality as modifier only;
- identical inputs and versions;
- missing feature propagation;
- explanation references existing evidence;
- Class 10 returns pathways, not a Class 12 admission result;
- Class 12 reranks by actual approved eligibility.

## 9. Pilot and expert-review process

Before student pilot:

1. approve item/option mappings and scoring keys;
2. approve career catalogue and official eligibility sources;
3. have a qualified counsellor review result wording;
4. have subject-matter reviewers inspect career requirements;
5. run synthetic/security tests;
6. run a small consented exploratory pilot;
7. distinguish software failure from psychometric disagreement;
8. collect usability and mismatch feedback;
9. do not publish validity or accuracy claims from an unrepresentative pilot.

Future validation may include:

- test-retest reliability;
- internal consistency;
- criterion and construct evidence;
- fairness/bias audits;
- counsellor agreement;
- longitudinal course-choice and satisfaction outcomes.

