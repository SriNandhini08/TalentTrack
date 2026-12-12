# Phase 7 — Testing and Validation Plan

**Status: existing software checks executed; additional tests and human validation remain pending. Passing software tests do not establish psychometric validity or career prediction accuracy.**

## Executed checks

Executed from the project directory, without modifying dependencies or runtime files:

```text
npm test
ℹ tests 70
ℹ pass 70
ℹ fail 0
ℹ duration_ms 13316.6879
```

```text
npm run lint
> tsc --noEmit
```

Both completed successfully. These were structural and deterministic software tests with synthetic fixtures, not a study with student outcomes or expert-approved career mappings.

## Existing coverage observed

- Career matcher tests assert 60 source profiles, cluster counts, unique source numbers, aggregate coverage of all 27 features, and a minimum aggregate count per aptitude.
- One test checks the #9 `Dec` classification and one route-table conflict (#3).
- Formula, tie-aware RIASEC ordering, missing/invalid mapped scores, deterministic ranking, personal-median gap text, and Class 10/12 route behavior are tested.
- API integration confirms the API returns the same career list produced by backend scoring.
- No current test proves the career evidence is valid, profiles have comparable coverage, similar careers diversify, explanations never overstate evidence, or target-based gaps match occupational targets.

## Recommended software tests

1. **Catalogue integrity:** all 60 IDs/names and eight clusters; all 27 features stay in schema; report missing counts per career/module; flag duplicate/cross-module/mistyped mappings.
2. **Evidence lifecycle:** source-supported-not-validated vs externally supported vs provisional/missing/conflicting/unsupported states; no approval without evidence metadata.
3. **Known conflicts:** exact assertions for all 17 route conflicts and #9 `Dec`; tests must preserve both source facts until adjudication, not assert a guessed resolution.
4. **Scoring cases:** high interest/low aptitude; high aptitude/low interest; strong supporting dimensions with average primary scores; balanced profiles.
5. **Missing and invalid cases:** missing student dimensions in each module; missing career mappings; invalid/NaN/out-of-range scores; verify the documented policy and no zero imputation.
6. **Comparability:** profiles differing only in mapping coverage; demonstrate no artificial score gain from missing fields under the approved policy.
7. **RIASEC ties:** ties at first/second/third positions, adjacent/opposite letters, identical and near-equal scores.
8. **Ranking:** all 60 profiles evaluated where data permits; deterministic ties and input order; small perturbation stability; fewer than five candidates.
9. **Diversity:** similar-role clusters and strong-score cases; verify any diversity rule is secondary, explainable, and does not suppress genuinely strong alternatives.
10. **Explanation integrity:** displayed factors originate in the student's scores and an active mapping; each mapping links to the correct evidence/status; no unsupported target or “career gap” wording.
11. **Target gaps:** target comparisons only for evidence-backed, scale-compatible targets; missing targets generate no fabricated comparison.
12. **API-to-report flow:** contract preservation, 27 features, Top 5, explicit status/coverage, persisted report display, print path, and—if separately approved—download success/failure.
13. **School pathway scope:** test intended removal/containment separately only after explicit scope approval; do not make current path tests acceptance criteria for a career-only engine.

## Human review and empirical validation

1. Preserve provenance for the user-selected revised/numbered source edition and obtain reviewer approval for its occupational claims.
2. Have qualified occupational/career reviewers map titles to standard occupation classifications and independently review dimension relevance/rationale. Use psychometric reviewers for construct compatibility and instrument limitations.
3. Have Indian professional/regulatory reviewers verify route/licensing claims using current primary documents; record jurisdiction, publication date, and review expiry.
4. Use a second reviewer for high-impact mappings; log disagreements and adjudication instead of replacing them silently.
5. Conduct a consented, representative pilot only after the assessment content/key review is independently approved; assess response quality, reliability, accessibility, and subgroup fairness.
6. Define prospective outcomes before evaluating predictive utility. Compare recommendation outputs to relevant outcomes and qualified counselor judgment without treating counselor agreement as a gold standard.
7. Validate calibration, temporal stability, subgroup performance, and data drift before making claims. A pilot or software test alone cannot establish predictive validity.

No empirical validity or fairness results were run in this audit.
