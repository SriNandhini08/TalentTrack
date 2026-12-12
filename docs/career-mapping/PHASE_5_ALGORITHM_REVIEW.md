# Phase 5 — Matching Algorithm Review

**Status: audit and proposal only. The existing weights and algorithm were not changed.**

## Current calculation

In `src/lib/careerRecommendations.ts`, career matching requires all six valid RIASEC scores. The interest calculation chooses all possible top-three letter orders when there is a score tie, compares each position against the career's three-letter Holland code, and averages the order-level letter similarities.

The circular order is **R-I-A-S-E-C**. Similarity is:

```text
max(0, (1 - hexagonDistance / 3) * 100)
```

Thus same letter = 100, adjacent = 66.67, two steps = 33.33, opposite = 0. The source asks for partial adjacency credit but does not define this numeric scale; the code explicitly calls the scale provisional.

The other modules use the mean of the profile's mapped values:

- Aptitude: `aptitudeGates`.
- Personality: `personalityDrivers`.
- Adaptability: `adaptabilityDrivers`.
- Soft skills: `softSkillDrivers`.

The module weights are Interest 40%, Aptitude 30%, Personality 10%, Adaptability 10%, Soft Skills 10%. They are design hypotheses, not validated estimates.

For active modules, the normalized weighted average is:

```text
careerMatch = Σ(moduleScore × moduleWeight) / Σ(activeModuleWeights)
```

Interest and aptitude are always active for an evaluable profile. An unmapped supporting module is omitted and its weight removed from the denominator. A career is omitted if any *mapped* student score is missing or invalid; it is not imputed as zero. Invalid/missing RIASEC values prevent evaluation of every profile.

## Comparability and incomplete mappings

The matcher renormalizes the weights across modules present on each profile. This means profiles with different mapped modules are scored over different evidence. Omitting a low-scoring module can raise a profile's average; omitting a high-scoring module can lower it. Neither outcome means the career has better or worse fit. Inside a module, mapped dimensions are simply averaged; mapping one dimension and mapping several dimensions both produce a module score on the same module weight.

Current code does not calculate a mapping coverage fraction or evidence confidence. Validation checks that the catalogue in aggregate covers all 27 features and that each aptitude dimension appears often enough, but does not ensure every career has comparable coverage. It also requires every career to have at least one aptitude mapping, which is a code/schema rule—not evidence that every profile has a well-supported aptitude gate.

Missing student data and missing career data are handled differently:

- Missing/invalid **mapped student score**: exclude that career from evaluated recommendations.
- Missing career module mapping: treat that module as absent and renormalize; it is not marked “unknown” in the numeric calculation.
- No score is invented from missing data, but the incomplete profile can still change cross-career score comparability.

## Ranking, ties, Top 5, and context

- Sort by `match` descending, then career ID lexically for deterministic ties.
- With Class 12 context, route-status priority is sorted *before* match score. Routes that appear to match supplied subjects therefore outrank `verify`, additional-qualification, and not-listed statuses even when their match score is lower. The system warns that these are indicative and does not hide careers.
- Return the first five evaluated profiles; there is no distinct-career-cluster or occupational-similarity adjustment.
- Class 10 context produces a separate top-two school-pathway output. Class 12 subjects affect route-status ordering. These pathways are outside the requested TalentTrack scope and should be treated as an existing scope issue, not expanded.

## Development-gap logic

The “relative standing” for mapped drivers compares a student's feature score with the median of that student's available scores in the same module. This reports within-person profile contrast; it does not measure distance from a career target or minimum requirement. A profile can flag the student's lowest mapped aptitude as a “gap” despite having no documented occupational target. Conversely, an objectively relevant career-development need may not appear below that student's personal median.

The gap builder additionally compares top interests with the career's dominant interest and gives supportive non-disqualification language. It does not disqualify based on low scores. Missing mapped values exclude the profile before the gap explanation is built.

## Example of why an explicit coverage policy matters

Suppose two profiles have the same interest and aptitude scores, but one has no mapped personality score. Renormalization increases the relative shares of the other active modules for that profile. If the student's personality score would have been lower than the other active module scores, omitting it raises the profile's weighted average; if it would have been higher, omission lowers it. The direction is data-dependent, but scores no longer mean the same evidence mix.

## Proposed future policy (requires evidence and approval)

1. Keep primary (interest and aptitude) and supporting factors distinct. Do not allow supporting-factor completeness to act as a suitability gate.
2. Publish three separate outputs: **fit signal**, **mapping coverage**, and **evidence quality**. Do not combine these into a probability or unsupported confidence.
3. Define coverage over eligible, relevant profile mappings and show which features/modules are absent. Do not interpret absence as neutral, zero, or irrelevance.
4. Select and document a missing-profile policy before score comparison: e.g., compare only profiles meeting a minimum evidence/coverage policy, or retain unscaled factor results and suppress a single aggregate when evidence mixes are not comparable. Do not silently renormalize sparse profiles.
5. Use target-based development gaps only when a reviewed source establishes a compatible, validated numerical target. Qualitative job tasks can support explanations but cannot be converted into invented score cutoffs.
6. Continue deterministic tie-breaking; test stability under near-ties. Consider diversity only as a transparent secondary presentation step, preserving access to strong similar careers and explaining substitutions.
7. Calibrate weights only with a documented decision process and suitable independent data; current 40/30/10/10/10 weights remain provisional until explicit approval.

## Known issues for an approved later implementation

- Profile-specific denominators and missing-module renormalization impair score comparability.
- No evidence confidence or career mapping coverage is returned.
- A “gate” name suggests a threshold, but the matcher uses no aptitude threshold; it averages mapped aptitudes.
- The Top 5 can contain close occupational neighbours.
- Current gaps use personal module medians, not career requirements.
- A Class 12 route status can outrank match score and comes from unverified, hardcoded route text; this behavior is outside the stated scope.
- Score percentages are exploratory scores. They are not success chances, validated suitability probabilities, or demonstrated psychometric percentiles.
