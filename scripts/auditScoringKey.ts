import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'csv-parse/sync';
import { ASSESSMENT_SCORING_KEY_EXPECTATION } from '../src/lib/assessmentScoring';
import { validateAssessmentScoringKey } from '../src/lib/assessmentScoringKey';
import { questionArt } from '../src/lib/questionAssets';
import {
  CAREER_MATCHING_WEIGHTS,
  RIASEC_HEXAGON_ORDER,
  validateCareerProfiles,
} from '../src/lib/careerRecommendations';
import { CAREER_PROFILES } from '../src/lib/careerProfiles';
import {
  ASSESSMENT_FEATURE_ORDER,
  Question,
  TestId,
} from '../src/types';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputDirectory = path.join(root, 'docs', 'audits');
const questionCsvPath = path.join(root, 'data', 'questions.csv');
const scoringKeyPath = path.join(root, 'data', 'scoring-key-v2.json');
const questionAssetsPath = path.join(root, 'src', 'lib', 'questionAssets.ts');

const moduleOrder: TestId[] = ['interest', 'skills', 'personality', 'adaptability', 'soft-skills'];
const reviewGuidance: Record<TestId, string> = {
  interest: 'Review each option-level RIASEC contribution against the intended Holland construct, item wording, and a documented instrument/evidence source. Do not treat the CSV category as proof that all response options measure that feature.',
  skills: 'Independently verify the item solution, correct option, distractor quality, and any required diagram against the exact published item version. Record the solver and an authoritative review source.',
  personality: 'Review the construct assignment and response direction for every option; explicitly identify any reverse-coded items from an authoritative instrument source. Do not infer direction from option order.',
  adaptability: 'Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.',
  'soft-skills': 'Review each option rubric and feature assignment against a documented construct definition and scoring manual. The present option contributions are proposals, not validated scales.',
};

function sha256(contents: string) {
  return createHash('sha256').update(contents).digest('hex');
}

function readSourceFile(filePath: string) {
  return readFileSync(filePath, 'utf8');
}

function escapeMarkdown(value: string) {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

function itemFeatures(item: Record<string, unknown> | undefined): string[] {
  if (!item || item.status === 'blocked') return [];
  if (item.method === 'correct_option' || item.method === 'likert') {
    return typeof item.targetFeature === 'string' ? [item.targetFeature] : [];
  }
  return Array.isArray(item.scoredFeatures)
    ? item.scoredFeatures.filter((feature): feature is string => typeof feature === 'string')
    : [];
}

function questionPrompt(question: Question) {
  return `${question.testId}/${question.id} ${question.text}`;
}

const questionSource = readSourceFile(questionCsvPath);
const keySource = readSourceFile(scoringKeyPath);
const questionAssetSource = readSourceFile(questionAssetsPath);
const questionRows = parse(questionSource, {
  columns: true,
  skip_empty_lines: true,
}) as Record<string, string>[];
const questions: Question[] = questionRows.map(row => ({
  id: Number(row.id),
  testId: row.testId as TestId,
  text: row.text,
  options: row.options.split(';'),
  category: row.category,
  image: row.image || undefined,
}));
const rawKey = JSON.parse(keySource) as Record<string, unknown>;
const rawItems = Array.isArray(rawKey.items)
  ? rawKey.items as Record<string, unknown>[]
  : [];
const validation = validateAssessmentScoringKey(
  rawKey,
  questions,
  ASSESSMENT_SCORING_KEY_EXPECTATION,
);
const questionsById = new Map(questions.map(question => [`${question.testId}:${question.id}`, question]));
const keyItemsById = new Map<string, Record<string, unknown>[]>();
for (const item of rawItems) {
  if (typeof item.testId !== 'string' || typeof item.questionId !== 'number') continue;
  const identity = `${item.testId}:${item.questionId}`;
  keyItemsById.set(identity, [...(keyItemsById.get(identity) || []), item]);
}

const evidenceReferences = [...new Set(rawItems.flatMap(item =>
  Array.isArray(item.evidenceRefs)
    ? item.evidenceRefs.filter((reference): reference is string => typeof reference === 'string')
    : [],
))].map(reference => {
  const artifact = reference.split('#')[0];
  return {
    reference,
    artifact,
    artifactExistsInCheckout: existsSync(path.resolve(root, artifact)),
  };
});

const entries = questions.map((question, index) => {
  const identity = `${question.testId}:${question.id}`;
  const matchingItems = keyItemsById.get(identity) || [];
  const item = matchingItems[0];
  const art = questionArt(question.testId, question.id, question.category, question.image);
  const publicAssetPath = art
    ? path.join(root, 'public', art.src.replace(/^\/+/, '').replace(/\//g, path.sep))
    : null;
  const computedAssetExists = publicAssetPath ? existsSync(publicAssetPath) : null;
  const assetSha256 = publicAssetPath && computedAssetExists
    ? sha256(readSourceFile(publicAssetPath))
    : null;
  const findings: string[] = [];

  if (!item) findings.push('No scoring-key entry exists for this bank question.');
  if (matchingItems.length > 1) findings.push(`The scoring key contains ${matchingItems.length} entries for this module/question identity.`);
  if (item && item.category !== question.category) findings.push('Scoring-key category differs from the question bank.');
  if (item && item.optionCount !== question.options.length) findings.push('Scoring-key option count differs from the question bank.');
  if (item?.status === 'blocked') findings.push('This item is explicitly blocked in the scoring key.');
  if (art && computedAssetExists === false) findings.push('The question-art helper resolves to an asset path that does not exist in public/.');
  if (item && item.status === 'scored') {
    findings.push('The key labels this item scored; that label and its rationale/evidence have not been independently reviewed by this audit.');
  }

  return {
    sourceIndex: index,
    identity: { testId: question.testId, questionId: question.id },
    question: {
      text: question.text,
      category: question.category,
      options: question.options,
      csvImageReference: question.image ?? null,
    },
    keyEntry: item ?? null,
    comparison: {
      matchingKeyEntryCount: matchingItems.length,
      categoryMatches: item?.category === question.category,
      optionCountMatches: item?.optionCount === question.options.length,
      featureMappings: itemFeatures(item),
    },
    assetInspection: {
      helperResolvedPath: art?.src ?? null,
      resolvedPublicAssetExists: computedAssetExists,
      resolvedPublicAssetSha256: assetSha256,
      csvImageReference: question.image ?? null,
    },
    reviewRequired: true,
    mappingDecisionStatus: 'unverified',
    reviewGuidance: reviewGuidance[question.testId],
    findings,
  };
});

const missingQuestionKeys = questions
  .filter(question => !(keyItemsById.get(`${question.testId}:${question.id}`) || []).length)
  .map(question => `${question.testId}/${question.id}`);
const unsupportedKeyEntries = rawItems
  .filter(item => typeof item.testId === 'string'
    && typeof item.questionId === 'number'
    && !questionsById.has(`${item.testId}:${item.questionId}`))
  .map(item => `${String(item.testId)}/${String(item.questionId)}`);
const duplicateKeyEntries = [...keyItemsById]
  .filter(([, items]) => items.length > 1)
  .map(([identity, items]) => ({ identity: identity.replace(':', '/'), count: items.length }));
const statusCounts = Object.fromEntries(
  ['scored', 'blocked'].map(status => [status, rawItems.filter(item => item.status === status).length]),
);
const moduleCounts = Object.fromEntries(moduleOrder.map(testId => [
  testId,
  {
    questionCount: questions.filter(question => question.testId === testId).length,
    keyEntryCount: rawItems.filter(item => item.testId === testId).length,
  },
]));
const featureMappingCounts = validation.valid ? validation.value.featureItemCounts : {};
const questionAssetIssues = entries
  .filter(entry => entry.assetInspection.helperResolvedPath
    && entry.assetInspection.resolvedPublicAssetExists === false)
  .map(entry => ({
    identity: entry.identity,
    csvImageReference: entry.question.csvImageReference,
    helperResolvedPath: entry.assetInspection.helperResolvedPath,
  }));
const careerProfileValidation = validateCareerProfiles(CAREER_PROFILES);
const profilesByStatus = Object.fromEntries(
  [...new Set(CAREER_PROFILES.map(profile => profile.profileStatus))].map(status => [
    status,
    CAREER_PROFILES.filter(profile => profile.profileStatus === status).length,
  ]),
);

mkdirSync(outputDirectory, { recursive: true });

const report = {
  auditSchemaVersion: 'talenttrack-scoring-key-audit-v1',
  scope: 'Checked-in scoring key, CSV question bank, question-art resolver/assets, scoring implementation, and recommendation implementation only; no database or production access.',
  sourceFiles: {
    scoringKey: {
      path: 'data/scoring-key-v2.json',
      sha256: sha256(keySource),
    },
    questionBank: {
      path: 'data/questions.csv',
      sha256: sha256(questionSource),
    },
    questionArtResolver: {
      path: 'src/lib/questionAssets.ts',
      sha256: sha256(questionAssetSource),
      referencedByAssessmentPage: false,
    },
  },
  keyState: {
    status: rawKey.status,
    review: rawKey.review,
    itemCount: rawItems.length,
    itemStatusCounts: statusCounts,
    evidenceReferences,
  },
  bankComparison: {
    questionCount: questions.length,
    moduleCounts,
    missingQuestionKeys,
    unsupportedKeyEntries,
    duplicateKeyEntries,
    categoryMismatches: entries.filter(entry => !entry.comparison.categoryMatches).map(entry => entry.identity),
    optionCountMismatches: entries.filter(entry => !entry.comparison.optionCountMatches).map(entry => entry.identity),
  },
  readiness: validation.valid
    ? {
      structurallyValid: true,
      readyForScoring: validation.value.readyForScoring,
      blockers: validation.value.blockers,
      issues: [],
    }
    : {
      structurallyValid: false,
      readyForScoring: false,
      blockers: [],
      issues: validation.issues,
    },
  mappingAudit: {
    missingQuestionKeys,
    unsupportedKeyEntries,
    duplicateKeyEntries,
    categoryMismatches: entries.filter(entry => !entry.comparison.categoryMatches).map(entry => entry.identity),
    optionCountMismatches: entries.filter(entry => !entry.comparison.optionCountMatches).map(entry => entry.identity),
    explicitBlockedItems: entries
      .filter(entry => (entry.keyEntry as Record<string, unknown> | null)?.status === 'blocked')
      .map(entry => entry.identity),
    unverifiedScoredEntries: entries
      .filter(entry => (entry.keyEntry as Record<string, unknown> | null)?.status === 'scored')
      .map(entry => entry.identity),
    semanticAccuracyIndependentlyVerified: false,
  },
  questionAssetIssues,
  featureSchema: {
    count: ASSESSMENT_FEATURE_ORDER.length,
    order: [...ASSESSMENT_FEATURE_ORDER],
    keyItemCounts: featureMappingCounts,
  },
  scoringImplementation: {
    moduleOrder,
    minimumValidAnswers: {
      interest: 24,
      skills: 4,
      personality: 5,
      adaptability: 5,
      'soft-skills': 5,
    },
    formulas: {
      interest: 'For each feature, 100 * sum(option contribution) / answered mapped items; at least 24 valid RIASEC responses overall.',
      skills: 'For each aptitude feature, 100 * correct answers / valid answered items; minimum 4 valid answers.',
      personality: 'Per feature, 100 * (sum(Likert score) - answered count) / (answered count * 4); minimum 5; item direction is encoded by optionValues.',
      adaptability: 'Per feature, 100 * (raw score - observed floor) / (observed ceiling - observed floor); minimum 5.',
      'soft-skills': 'Per feature, 100 * (raw score - observed floor) / (observed ceiling - observed floor); minimum 5.',
    },
  },
  careerMatching: {
    profileCount: CAREER_PROFILES.length,
    profilesByStatus,
    validation: careerProfileValidation,
    moduleWeights: CAREER_MATCHING_WEIGHTS,
    riasecHexagonOrder: RIASEC_HEXAGON_ORDER,
    ranking: 'When Class 12 context is supplied, route-status priority is sorted first; ties and other contexts use descending match score and lexical career ID. Return the top five.',
    interestSimilarity: 'Provisional linear hexagon similarity: max(0, (1 - circular distance / 3) * 100), with top-three tie permutations averaged.',
    scoreAggregation: 'Weighted average of each mapped module mean, renormalized across active modules. Profiles with missing mapped scores are excluded.',
    validationNote: 'These are deterministic implementation rules, not evidence that the weights, profile mappings, routes, or resulting recommendations are valid.',
  },
  assetInspectionNote: 'helperResolvedPath reports questionArt() output only. The resolver is not referenced by any current TSX assessment page, so this is not proof that an image is rendered.',
  entries,
};

function formatKeyMapping(item: Record<string, unknown> | null) {
  if (!item) return 'No key entry.';
  if (item.status === 'blocked') return `BLOCKED — ${String(item.blockedReason)}`;
  if (item.method === 'correct_option') {
    const optionIndex = item.correctOptionIndex;
    return `Proposed correct option index ${String(optionIndex)} (${String.fromCharCode(65 + Number(optionIndex))}); target ${String(item.targetFeature)}.`;
  }
  if (item.method === 'likert') {
    return `Proposed ${String(item.targetFeature)} option values: ${JSON.stringify(item.optionValues)}.`;
  }
  return `Proposed features ${JSON.stringify(item.scoredFeatures)} with option contributions ${JSON.stringify(item.optionScores)}.`;
}

function renderHumanReview() {
  const validationSummary = validation.valid
    ? validation.value.blockers.map(blocker => `- ${blocker}`).join('\n')
    : validation.issues.map(issue => `- ${issue.path}: ${issue.message}`).join('\n');
  const lines = [
    '# Scoring key v2 — human review register',
    '',
    '> Review-only artifact generated from the checked-in question bank and scoring key. It does not approve the key, certify any answer, or endorse a career mapping.',
    '',
    '## Current decision state',
    '',
    `- Key: \`${String(rawKey.keyVersion)}\`; status **${String(rawKey.status)}**; review metadata is ${rawKey.review === null ? '`null`' : 'present'}.`,
    `- The key has ${rawItems.length} entries for ${questions.length} questions; ${statusCounts.scored || 0} entries are labeled scored and ${statusCounts.blocked || 0} are explicitly blocked.`,
    `- Structural validator: **${validation.valid ? 'valid' : 'invalid'}**; ready for scoring: **${validation.valid && validation.value.readyForScoring ? 'yes' : 'no'}**.`,
    validationSummary,
    '- No item-level validator blocker is present in this checkout because no entry is explicitly blocked. This does not establish that the currently scored mappings are correct.',
    `- Human review remains required for all ${entries.filter(entry => entry.reviewRequired).length} entries; see the complete register below.`,
    `- The question-art helper has ${questionAssetIssues.length} unresolved path(s): ${questionAssetIssues.map(issue => `${issue.identity.testId}/${issue.identity.questionId} (${String(issue.csvImageReference)} → ${issue.helperResolvedPath})`).join('; ') || 'none'}. The helper is not currently wired to the assessment UI.`,
    '- The key references `TalentTrack_V2_Question_Bank_150.xlsx` as evidence, but that artifact is absent from this checkout. The CSV and key are the only question/scoring sources compared here.',
    `- Feature coverage: ${ASSESSMENT_FEATURE_ORDER.map(feature => `${feature} (${validation.valid ? validation.value.featureItemCounts[feature] || 0 : 'invalid'})`).join('; ')}.`,
    '- Scoring formulas in code: interest/aptitude use contribution or correct-answer ratios; personality uses directed 1–5 Likert values; adaptability/soft skills normalize rubric values across observed bounds. Module minimums are 24, 4, 5, 5, and 5 valid answers respectively.',
    `- Career engine: ${CAREER_PROFILES.length} profiles (${JSON.stringify(profilesByStatus)}); provisional module weights ${JSON.stringify(CAREER_MATCHING_WEIGHTS)}.`,
    '- All 60 career profiles remain provisional; the matcher’s weights and scores are deterministic implementation choices, not validated career evidence.',
    '',
    '## Questions requiring human review',
    '',
    'Each entry below is included because a structurally valid mapping is not a psychometrically or subject-matter-approved mapping. Current rationales and option scores are reproduced as proposals, not confirmed answers.',
    '',
  ];

  for (const testId of moduleOrder) {
    lines.push(`## ${testId}`, '', reviewGuidance[testId], '');
    for (const entry of entries.filter(candidate => candidate.identity.testId === testId)) {
      const question = entry.question;
      const item = entry.keyEntry as Record<string, unknown> | null;
      lines.push(
        `### ${entry.identity.testId}/${entry.identity.questionId} — ${escapeMarkdown(question.category || 'uncategorized')}`,
        '',
        `**Question:** ${escapeMarkdown(question.text)}`,
        '',
        `**Options:** ${question.options.map((option, index) => `${String.fromCharCode(65 + index)}: ${escapeMarkdown(option)}`).join(' · ')}`,
        '',
        `**Current key mapping (unverified):** ${formatKeyMapping(item)}`,
        '',
        `**Key rationale (unverified):** ${item && typeof item.rationale === 'string' ? escapeMarkdown(item.rationale) : 'None recorded.'}`,
        '',
        `**Evidence references:** ${item && Array.isArray(item.evidenceRefs) ? item.evidenceRefs.map(String).join(', ') : 'None.'}`,
        '',
        `**Question art:** CSV reference ${question.csvImageReference ? `\`${String(question.csvImageReference)}\`` : 'none'}; helper output ${entry.assetInspection.helperResolvedPath ? `\`${entry.assetInspection.helperResolvedPath}\` (file exists: ${String(entry.assetInspection.resolvedPublicAssetExists)})` : 'none'}.`,
        '',
        `**Review action:** ${entry.reviewGuidance}`,
        '',
      );
    }
  }

  lines.push(
    '## Decisions required before a legitimate approval',
    '',
    '1. A qualified psychometric reviewer must review the construct definitions, item-to-feature assignments, response process, missing-data policy, and scoring directions. For interest, adaptability, and soft skills, review every option-level contribution; category labels alone do not validate options.',
    '2. A subject-matter reviewer must independently solve every aptitude item against the exact item version, inspect required diagrams, check distractors/ambiguity, and document evidence. Do not infer an answer solely from this key’s rationale.',
    '3. A personality-instrument owner/reviewer must verify item direction and reverse scoring from the instrument source; do not invent reverse coding.',
    '4. The key must point to durable, versioned evidence artifacts that actually exist. Record actual reviewer role, review date, and evidence references only after the work is completed.',
    '5. Career-mapping reviewers must separately substantiate each profile’s Holland code, aptitude/supporting drivers, 60 occupational routes, and education/eligibility claims. The current profiles are explicitly provisional; scoring-key approval alone cannot validate career recommendations.',
    '6. Run independent psychometric validation (reliability, construct/criterion validity, fairness/bias, and local norms as appropriate) before interpreting scores as validated measures. Do not describe match percentages as success probabilities.',
    '',
    'The validator requires an approved key plus review metadata (`reviewerRole`, parseable `reviewedAt`, and non-empty `evidenceRefs`), complete feature coverage, and zero blocked items. Its schema checks those fields structurally; it cannot establish that the reviewer is qualified or that cited evidence supports a mapping.',
    '',
    '## Human approval handoff',
    '',
    'After the independent reviews are completed outside this code change, the authorized reviewer/owner should update the key in a separately approved change, use truthful review metadata and evidence references, run the complete scoring and recommendation tests, and submit that change through the project’s normal review process. This audit deliberately leaves the key status and review metadata unchanged.',
    '',
  );
  return `${lines.join('\n')}\n`;
}

writeFileSync(
  path.join(outputDirectory, 'scoring-key-v2-audit.json'),
  `${JSON.stringify(report, null, 2)}\n`,
);
writeFileSync(
  path.join(outputDirectory, 'scoring-key-v2-human-review.md'),
  renderHumanReview(),
);

console.log(JSON.stringify({
  auditJson: 'docs/audits/scoring-key-v2-audit.json',
  humanReview: 'docs/audits/scoring-key-v2-human-review.md',
  questionCount: entries.length,
  keyEntryCount: rawItems.length,
  structurallyValid: validation.valid,
  readyForScoring: validation.valid && validation.value.readyForScoring,
  blockers: validation.valid ? validation.value.blockers : validation.issues,
}, null, 2));
