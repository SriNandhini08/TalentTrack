# TalentTrack Assessment Scoring Specification

**Status:** Overall specification and item mappings remain **DRAFT/UNRESOLVED** unless an approved evidence/status field says otherwise. RIASEC Option A normalization is approved for staging testing only; this technical decision is not independent psychometric validation.

**Staging normalization approval:** use each dimension's 20 mapped opportunities (`raw score / 20 * 100`) only when all 30 RIASEC responses are valid and answered. Incomplete or invalid assessments retain response-state counts but have no final RIASEC scores, top dimensions, or score-based career recommendations. The scoring-key version `talenttrack-v2-150-staging-option-a` records this staging normalization choice. The question-bank version remains `talenttrack-v2-150-draft` because the question content itself was not approved or changed.

**Canonical source:** `src/types.ts` currently declares the 27 names and order; `data/questions.csv` declares 150 module-local items; the executed scoring notebook is under `TalentTrack_Assessment_Engine1.ipynb`; the unexecuted second notebook is under `TalentTrack_Assessment_engine.ipynb`.

## 1. Contract rules

1. The canonical feature vector has exactly 27 ordered values.
2. Each value is a module-specific raw or normalized quantity, never a percentile unless approved local norms exist.
3. No 0-100 value is a probability or career-success percentage.
4. Every feature output includes `measured`, `missing`, `unknown`, `not_applicable` or `invalid` status.
5. Missing values are `null` and statused; they are never 0.
6. Every calculation requires exact question-bank, scoring-key and feature-schema versions.
7. Pure scoring functions must accept complete response records or an explicit missing-value representation.

## 2. Common output contract

```text
FeatureResult {
  featureId
  featureName
  rawValue
  normalizedValue: number | null  // 0-100 only for approved normalization
  status
  sourceQuestionIds
  scoringKeyVersion
  featureSchemaVersion
  missingCount
  invalidCount
  notPresentedCount
}
```

## 3. RIASEC features

| Feature ID | Feature name | Source questions | Formula | Expected input | Output range | Normalization | Missing handling | Validation |
|---|---|---|---|---|---:|---|---|---|
| `interest_realistic` | Realistic | 20 mapped opportunities among Interest Q1-Q30 | `rawRealisticScore / 20 * 100` | All 30 RIASEC responses must be valid and answered | 0-100 | 20 mapped opportunities; incomplete module score is unavailable | Preserve answered, invalid, and unanswered counts; no final score when incomplete | Staging Option A only |
| `interest_investigative` | Investigative | 20 mapped opportunities among Interest Q1-Q30 | `rawInvestigativeScore / 20 * 100` | All 30 RIASEC responses must be valid and answered | 0-100 | 20 mapped opportunities; incomplete module score is unavailable | Preserve answered, invalid, and unanswered counts; no final score when incomplete | Staging Option A only |
| `interest_artistic` | Artistic | 20 mapped opportunities among Interest Q1-Q30 | `rawArtisticScore / 20 * 100` | All 30 RIASEC responses must be valid and answered | 0-100 | 20 mapped opportunities; incomplete module score is unavailable | Preserve answered, invalid, and unanswered counts; no final score when incomplete | Staging Option A only |
| `interest_social` | Social | 20 mapped opportunities among Interest Q1-Q30 | `rawSocialScore / 20 * 100` | All 30 RIASEC responses must be valid and answered | 0-100 | 20 mapped opportunities; incomplete module score is unavailable | Preserve answered, invalid, and unanswered counts; no final score when incomplete | Staging Option A only |
| `interest_enterprising` | Enterprising | 20 mapped opportunities among Interest Q1-Q30 | `rawEnterprisingScore / 20 * 100` | All 30 RIASEC responses must be valid and answered | 0-100 | 20 mapped opportunities; incomplete module score is unavailable | Preserve answered, invalid, and unanswered counts; no final score when incomplete | Staging Option A only |
| `interest_conventional` | Conventional | 20 mapped opportunities among Interest Q1-Q30 | `rawConventionalScore / 20 * 100` | All 30 RIASEC responses must be valid and answered | 0-100 | 20 mapped opportunities; incomplete module score is unavailable | Preserve answered, invalid, and unanswered counts; no final score when incomplete | Staging Option A only |

Interpretation: a raw contribution total relative to each dimension's 20 mapped opportunities. It is not a percentile. The 30-item completion requirement is separate from the 20-item feature denominator.

The existing notebook map and [mapping proposal](./assessment-scoring-mapping-proposal.md) are candidate evidence only. Every item-option mapping is unresolved until reviewed.

## 4. Aptitude features

| Feature ID | Feature name | Source questions | Formula | Expected input | Output range | Missing handling | Validation |
|---|---|---|---|---|---:|---|---|
| `aptitude_logical` | Logical | Skills Q1-Q5 | `100 * approvedCorrectAnswers / 5` | One approved key per item | 0-100 | Blocked/missing items excluded; module result status incomplete | **Q1 and Q3 blocked** |
| `aptitude_numerical` | Numerical | Skills Q6-Q10 | `100 * approvedCorrectAnswers / 5` | Approved key | 0-100 | Missing is not zero | **Provisional** |
| `aptitude_verbal` | Verbal | Skills Q11-Q15 | `100 * approvedCorrectAnswers / 5` | Approved key | 0-100 | Missing is not zero | **Q12 blocked** |
| `aptitude_spatial` | Spatial | Skills Q16-Q20 | `100 * approvedCorrectAnswers / 5` | Approved key and visual assets | 0-100 | Missing/blocked items incomplete | **Q17 blocked; Q16-Q20 provisional** |
| `aptitude_mechanical` | Mechanical | Skills Q21-Q25 | `100 * approvedCorrectAnswers / 5` | Approved key | 0-100 | Missing is not zero | **Provisional** |
| `aptitude_problem_solving` | Problem Solving | Skills Q26-Q30 | `100 * approvedCorrectAnswers / 5` | Approved key | 0-100 | Missing is not zero | **Provisional** |

Do not calculate a five-item denominator until missing treatment is approved. The safest initial policy is to mark each feature incomplete/unknown unless all five items are `answered` and have approved keys. Later policy changes require a new scoring-key version.

## 5. Personality features

All Personality source items use 5-point option text. No reverse-code direction is currently approved.

| Feature ID | Feature name | Source questions | Formula | Expected input | Output range | Missing handling | Validation |
|---|---|---|---|---|---:|---|---|
| `personality_openness` | Openness | Q1-Q6 | `(sum(approvedDirectionScore) / 6 - 1) / 4 * 100` | Explicit 1-5 item direction | 0-100 | Incomplete until coverage policy is approved | **Unresolved** |
| `personality_conscientiousness` | Conscientiousness | Q7-Q12 | same 6-item mean formula | Explicit 1-5 item direction | 0-100 | Incomplete if missing | **Unresolved** |
| `personality_extraversion` | Extraversion | Q13-Q18 | same 6-item mean formula | Explicit 1-5 item direction | 0-100 | Incomplete if missing | **Unresolved** |
| `personality_agreeableness` | Agreeableness | Q19-Q24 | same 6-item mean formula | Explicit 1-5 item direction | 0-100 | Incomplete if missing | **Unresolved** |
| `personality_emotional_stability` | Emotional Stability | Q25-Q30 | same 6-item mean formula | Explicit 1-5 item direction | 0-100 | Incomplete if missing | **Unresolved** |

Option-to-Likert conversion:

- A: 5
- B: 4
- C: 3
- D: 2
- E: 1

This conversion follows the existing text order and is valid only as a direct-keyed provisional mapping. Item direction must be stored in the scoring key. The app currently stores 0-4 indexes and must not pass raw indexes to this formula.

## 6. Adaptability features

Every A-D option has a draft 1-5 score in `TalentTrack_Assessment_Engine1.ipynb`. Every mapping requires expert review.

| Feature ID | Feature name | Source questions | Formula | Expected input | Output range | Missing handling | Validation |
|---|---|---|---|---|---:|---|---|
| `adaptability_change` | Responding to Change | Q1-Q6 | `(mean(approvedOptionScore) - 1)/4*100` | 6 approved 1-5 scores | 0-100 | Missing/invalid is unknown | **Unresolved** |
| `adaptability_learning_agility` | Learning Agility | Q7-Q12 | same | 6 approved scores | 0-100 | Missing/invalid is unknown | **Unresolved** |
| `adaptability_resilience` | Resilience | Q13-Q18 | same | 6 approved scores | 0-100 | Missing/invalid is unknown | **Unresolved** |
| `adaptability_uncertainty` | Decision-Making | Q19-Q24 | same | 6 approved scores | 0-100 | Missing/invalid is unknown | **Unresolved** |
| `adaptability_initiative` | Initiative | Q25-Q30 | same | 6 approved scores | 0-100 | Missing/invalid is unknown | **Unresolved** |

The source notebook defines `adaptability_uncertainty` for the category called “Decision-Making.” The specification must resolve display naming versus feature ID in one published feature-schema version. No new label should silently replace the existing ID.

## 7. Soft-skill features

Every A-D option has a draft 1-5 score in `TalentTrack_Assessment_Engine1.ipynb`. Every mapping requires expert review.

| Feature ID | Feature name | Source questions | Formula | Expected input | Output range | Missing handling | Validation |
|---|---|---|---|---|---:|---|---|
| `soft_communication` | Communication | Q1-Q6 | `(mean(approvedOptionScore)-1)/4*100` | 6 scores | 0-100 | Missing/invalid unknown | **Unresolved** |
| `soft_teamwork` | Teamwork | Q7-Q12 | same | 6 scores | 0-100 | Missing/invalid unknown | **Unresolved** |
| `soft_decision_making` | Decision-Making | Q13-Q18 | same | 6 scores | 0-100 | Missing/invalid unknown | **Unresolved** |
| `soft_responsibility` | Responsibility | Q19-Q24 | same | 6 scores | 0-100 | Missing/invalid unknown | **Unresolved** |
| `soft_leadership` | Leadership | Q25-Q30 | same | 6 scores | 0-100 | Missing/invalid unknown | **Unresolved** |

## 8. Canonical ordering

The exact order is defined in `src/types.ts`:

1-6 interest, 7-12 aptitude, 13-17 personality, 18-22 adaptability, 23-27 soft skills.

The implementation must reject duplicate, renamed, missing or re-ordered feature arrays unless a new feature-schema version is published.

## 9. Mathematical interpretation

- RIASEC values: share of the 30-item selection distribution mapped to each RIASEC feature.
- Aptitude values: proportion of approved correct answers in a five-item domain.
- Personality/adaptability/soft-skill values: linear 1-5 mean normalized to 0-100.
- None: percentile rank, success probability or pass/fail classification.
- A result may later be converted to bands or local percentiles only with approved method and norms.

