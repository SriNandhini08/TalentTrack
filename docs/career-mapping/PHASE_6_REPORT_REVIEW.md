# Phase 6 — Report and Career Explanation Review

**Status: audit and proposal only. No UI, report, API, or download behavior changed.**

## Existing display

- `Results.tsx` shows a RIASEC chart, pathway summary, and the Top 5 career cards.
- `CareerRecommendationCard.tsx` displays the career title, cluster, source Holland code, percentage, provisional profile status, explanation bullets, module alignment, mapped strengths, development prompts, route text, generic projects and mapping rationale.
- `Report.tsx` prints the assessment report and includes the same career cards. It also displays all 27 feature values and labels module score scales/methods.
- `SkillGap.tsx` explicitly says approved skill-gap data is unavailable; the relative prompts shown on career cards are separate and are not career-specific target gaps.

## Strengths and limitations

- UI text calls the matches provisional/exploratory and says they do not predict success. This is appropriate and should be retained.
- Main match reasons include the student's computed Holland congruence, career code, mean mapped aptitude scores, and the highest mapped supporting drivers. These are based on the submitted feature scores.
- “Relative strength”/“development area” is based on the student's own module median, not a role requirement. Labels and report copy should continue to make that distinction explicit.
- Career role descriptions, responsibilities, activities, and projects are cluster-level templates in `careerProfiles.ts`, not researched career-specific content. A generic career/project statement should not be presented as evidence that the student fits that job.
- `drivingFactors` include high actual mapped scores; `workingAgainst` includes the lowest below-median mapped supporting driver. They do not compare a student against independently sourced career targets.
- The route displayed is source-transcribed and unverified. It should not be presented as authoritative eligibility.
- The score is rendered with `%`, which can suggest a probability or absolute suitability. Existing disclaimers mitigate but do not change the mathematical meaning.

## Report download/print

The Print button calls `window.print()`. This is a browser print flow, not a generated or persisted PDF export. The Download button in `Report.tsx` has no click handler or download implementation; it is currently a non-functional control. The requested audit did not implement it.

## Proposed explanation content

Keep the present UI structure; change content only after profile evidence review and approval:

1. Explain the score as an exploratory relative ranking with its formula version and evidence coverage, not a probability.
2. For each career, cite the actual strongest primary feature scores and their mapped role; show the source and status for each mapping.
3. Show supporting dimensions distinctly and say when a module was not mapped.
4. Label personal-median contrasts “relative to your own module profile,” not “career gaps.”
5. Show a “career development target” comparison only when the target is evidence-backed and its scale is compatible; otherwise state that no validated target is available.
6. Separate source-suggested entry routes from current, verified official eligibility.
7. Replace generic descriptions/projects with reviewed career-specific content, or label cluster-level descriptions as general exploration ideas.
8. Provide PDF download only after an approved implementation specifies file format, generation, error handling, and privacy behavior.

No career-specific requirement, score target, or claim of scientific validity is proposed here.
