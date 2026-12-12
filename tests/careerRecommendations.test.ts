import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ASSESSMENT_FEATURE_ORDER,
  AssessmentFeatureScores,
  EducationContext,
} from '../src/types';
import { CAREER_PROFILES, CareerProfile } from '../src/lib/careerProfiles';
import {
  CAREER_MATCHING_WEIGHTS,
  evaluateCareerProfile,
  getCareerRecommendations,
  hollandLetterSimilarity,
  validateCareerProfiles,
} from '../src/lib/careerRecommendations';
import { parseEducationContext } from '../src/lib/educationContext';
import { getCareerRouteStatus } from '../src/lib/careerPathwayMatcher';

function makeScores(value: number | null): AssessmentFeatureScores {
  return Object.fromEntries(ASSESSMENT_FEATURE_ORDER.map(feature => [
    feature,
    {
      score: value,
      scoreStatus: value === null ? 'unavailable' : 'measured',
      answeredCount: value === null ? 0 : 1,
      unansweredCount: 0,
      invalidCount: 0,
    },
  ])) as AssessmentFeatureScores;
}

function makeClass12RankingProfiles(highRoute: string, lowerRoute: string): CareerProfile[] {
  return CAREER_PROFILES.map(profile => {
    if (profile.sourceNumber === 25) {
      return { ...profile, educationRouteFromSource: highRoute };
    }
    if (profile.sourceNumber === 38) {
      return { ...profile, educationRouteFromSource: lowerRoute };
    }
    const adaptabilityDrivers = new Set<CareerProfile['adaptabilityDrivers'][number]>(
      profile.adaptabilityDrivers,
    );
    adaptabilityDrivers.add('adaptability_uncertainty');
    return {
      ...profile,
      adaptabilityDrivers: [...adaptabilityDrivers],
    };
  });
}

function makeClass12PreciselyTiedProfiles(highRoute: string, lowerRoute: string): CareerProfile[] {
  const profiles = makeClass12RankingProfiles(highRoute, lowerRoute);
  const template = profiles.find(profile => profile.sourceNumber === 25);
  assert.ok(template);

  return profiles.map(profile => {
    if (profile.sourceNumber !== 25 && profile.sourceNumber !== 38) return profile;
    return {
      ...profile,
      hollandCode: template.hollandCode,
      dominantInterest: template.dominantInterest,
      supportingInterests: [...template.supportingInterests],
      aptitudeGates: [...template.aptitudeGates],
      personalityDrivers: [...template.personalityDrivers],
      softSkillDrivers: [...template.softSkillDrivers],
      adaptabilityDrivers: [...template.adaptabilityDrivers],
      adaptabilityNote: template.adaptabilityNote,
      mappingRationale: template.mappingRationale,
    };
  });
}

function makeClass12RankingScores(): AssessmentFeatureScores {
  const scores = makeScores(50);
  scores.adaptability_uncertainty.score = null;
  scores.interest_conventional.score = 100;
  scores.interest_enterprising.score = 90;
  scores.interest_investigative.score = 80;
  return scores;
}

function makeClass12BalancedScores(): AssessmentFeatureScores {
  const scores = makeScores(50);
  scores.adaptability_uncertainty.score = null;
  return scores;
}

test('the 60 source profiles cover the verified cluster counts and every vector', () => {
  const validation = validateCareerProfiles(CAREER_PROFILES);
  assert.equal(validation.valid, true, validation.issues.join('\n'));
  assert.equal(CAREER_PROFILES.length, 60);
  assert.deepEqual(
    Object.fromEntries([...new Set(CAREER_PROFILES.map(profile => profile.cluster))]
      .map(cluster => [cluster, CAREER_PROFILES.filter(profile => profile.cluster === cluster).length])),
    {
      health: 9,
      engineering: 12,
      science: 3,
      commerce: 11,
      law: 6,
      creative: 7,
      education: 5,
      vocational: 7,
    },
  );
  assert.equal(new Set(CAREER_PROFILES.map(profile => profile.sourceNumber)).size, 60);
  for (const profile of CAREER_PROFILES) {
    assert.equal(profile.profileStatus, 'PROVISIONAL');
    assert.ok(profile.hollandCode.match(/^[RIASEC]-[RIASEC]-[RIASEC]$/));
    assert.ok(profile.mappingRationale.includes(profile.hollandCode));
  }
  for (const feature of ASSESSMENT_FEATURE_ORDER.filter(item => item.startsWith('aptitude_'))) {
    assert.ok(CAREER_PROFILES.filter(profile => profile.aptitudeGates.includes(feature)).length >= 4);
  }
});

test('source table codes are retained and the inconsistent Decision-making gate is flagged', () => {
  assert.deepEqual(
    [CAREER_PROFILES[0].hollandCode, ...CAREER_PROFILES.slice(0, 3).map(profile => profile.aptitudeGates)],
    [
      'I-S-R',
      ['aptitude_problem_solving', 'aptitude_verbal', 'aptitude_logical'],
      ['aptitude_spatial', 'aptitude_mechanical', 'aptitude_problem_solving'],
      ['aptitude_logical', 'aptitude_problem_solving', 'aptitude_numerical'],
    ],
  );
  const administrator = CAREER_PROFILES.find(profile => profile.sourceNumber === 9);
  assert.ok(administrator);
  assert.deepEqual(administrator.aptitudeGates, ['aptitude_numerical', 'aptitude_verbal']);
  assert.ok(administrator.softSkillDrivers.includes('soft_decision_making'));
  assert.ok(administrator.mappingReviewNotes.some(note =>
    /source row lists Dec both among aptitude gates and among the soft-skill drivers/i.test(note),
  ));
  const pharmacist = CAREER_PROFILES.find(profile => profile.sourceNumber === 3);
  assert.ok(pharmacist);
  assert.deepEqual(pharmacist.class10Pathways, ['S2', 'S1']);
  assert.ok(pharmacist.mappingReviewNotes.some(note => /page 5's pathway association table/i.test(note)));
  const agriculturalScientist = CAREER_PROFILES.find(profile => profile.sourceNumber === 21);
  assert.ok(agriculturalScientist);
  assert.deepEqual(agriculturalScientist.aptitudeGates, [
    'aptitude_problem_solving',
    'aptitude_mechanical',
  ]);
  assert.ok(agriculturalScientist.mappingReviewNotes.some(note =>
    /cluster rationale names Logical, Numerical, Spatial, and Mechanical aptitude/i.test(note),
  ));
});

test('career matching uses independently calculated Holland congruence and weighted module scores', () => {
  const scores = makeScores(50);
  scores.interest_realistic.score = 100;
  scores.interest_investigative.score = 90;
  scores.interest_artistic.score = 80;
  scores.interest_social.score = 80;
  scores.interest_enterprising.score = 40;
  scores.interest_conventional.score = 10;
  scores.aptitude_problem_solving.score = 60;
  scores.aptitude_verbal.score = 80;
  scores.aptitude_logical.score = 40;
  scores.personality_conscientiousness.score = 80;
  scores.personality_emotional_stability.score = 70;
  scores.adaptability_resilience.score = 50;
  scores.soft_responsibility.score = 60;
  scores.soft_communication.score = 50;

  const dentist = evaluateCareerProfile(CAREER_PROFILES[1], scores);
  assert.ok(dentist);

  // Two possible third letters average 94.444...; the mapped aptitude,
  // personality, and soft-skill scores are 53.333..., 80, and 55.
  assert.equal(dentist.interestCongruence, 94.44);
  assert.equal(dentist.aptitudeCompatibility, 53.33);
  assert.equal(dentist.moduleAlignments.find(item => item.module === 'personality')?.score, 80);
  assert.equal(dentist.match, 74.75);
  assert.equal(CAREER_MATCHING_WEIGHTS.interest, 40);
  assert.equal(CAREER_MATCHING_WEIGHTS.aptitude, 30);
  assert.equal(dentist.reasons.length, 3);
  assert.match(dentist.reasons[0], /R-I-S/);
  assert.match(dentist.reasons[1], /53\.3/);
  assert.match(dentist.reasons[2], /Conscientiousness/);
});

test('RIASEC candidates retain ties at the third-place cutoff without forcing one code', () => {
  const scores = makeScores(50);
  scores.interest_realistic.score = 100;
  scores.interest_investigative.score = 90;
  scores.interest_artistic.score = 80;
  scores.interest_social.score = 80;
  scores.interest_enterprising.score = 40;
  scores.interest_conventional.score = 10;
  const dentist = evaluateCareerProfile(CAREER_PROFILES[1], scores);
  assert.ok(dentist);
  assert.deepEqual(
    dentist.studentTopInterests.filter(item => item.tiedAtCutoff).map(item => item.code).sort(),
    ['A', 'S'],
  );
  assert.deepEqual(
    dentist.studentTopInterests.map(item => item.code),
    ['R', 'I', 'A', 'S'],
  );
  assert.ok(Math.abs(hollandLetterSimilarity('R', 'I') - 66.66666666666667) < 0.000001);
  assert.equal(hollandLetterSimilarity('R', 'S'), 0);
  assert.throws(() => hollandLetterSimilarity('X', 'R'), /valid RIASEC codes/i);

  const differentlyRankedScores = makeScores(50);
  differentlyRankedScores.interest_investigative.score = 100;
  differentlyRankedScores.interest_realistic.score = 90;
  differentlyRankedScores.interest_artistic.score = 80;
  const differentlyRanked = evaluateCareerProfile(CAREER_PROFILES[1], differentlyRankedScores);
  assert.ok(differentlyRanked);
  assert.deepEqual(differentlyRanked.studentTopInterests.map(item => item.code), ['I', 'R', 'A']);
});

test('missing and invalid mapped scores exclude profiles instead of becoming zero', () => {
  const missingScores = makeScores(null);
  const missing = getCareerRecommendations(missingScores);
  assert.equal(missing.status, 'no_eligible_profiles');
  assert.equal(missing.recommendations.length, 0);
  assert.match(missing.message, /not treated as zero/i);

  const partialScores = makeScores(50);
  partialScores.aptitude_logical.score = null;
  const partial = getCareerRecommendations(partialScores);
  assert.equal(partial.status, 'insufficient_data');
  assert.ok(partial.eligibleCareerCount > 0 && partial.eligibleCareerCount < CAREER_PROFILES.length);
  assert.ok(partial.recommendations.every(career =>
    career.aptitudeGates.every(gate => Number.isFinite(gate.score)),
  ));

  partialScores.aptitude_logical.score = Number.NaN;
  const invalid = getCareerRecommendations(partialScores);
  assert.ok(invalid.eligibleCareerCount < CAREER_PROFILES.length);
  assert.ok(invalid.recommendations.every(career => Number.isFinite(career.match)));

  const noConscientiousness = makeScores(50);
  noConscientiousness.personality_conscientiousness.score = null;
  assert.equal(evaluateCareerProfile(CAREER_PROFILES[0], noConscientiousness), null);
  assert.ok(!CAREER_PROFILES[29].personalityDrivers.includes('personality_conscientiousness'));
  assert.ok(evaluateCareerProfile(CAREER_PROFILES[29], noConscientiousness));
});

test('returns five deterministic matches and tie-breaks by career ID', () => {
  const scores = makeScores(50);
  const first = getCareerRecommendations(scores);
  const reversed = getCareerRecommendations(scores, [...CAREER_PROFILES].reverse());
  assert.equal(first.status, 'complete');
  assert.equal(first.recommendations.length, 5);
  assert.ok(first.recommendations.every(item => item.match === 50));
  assert.deepEqual(first.recommendations, reversed.recommendations);
  assert.deepEqual(first.recommendations.map(item => item.rank), [1, 2, 3, 4, 5]);
});

test('ranks equal displayed matches by full precision without changing the response shape', () => {
  const scoreVector = [
    98, 14, 44, 41, 32, 34, 89, 27, 91, 34, 84, 97, 16, 56, 4, 93, 28, 95, 4, 78, 49, 15, 8, 55, 1, 80, 5,
  ];
  const scores = makeScores(50);
  ASSESSMENT_FEATURE_ORDER.forEach((feature, index) => {
    scores[feature].score = scoreVector[index];
  });

  const result = getCareerRecommendations(scores);
  const reversed = getCareerRecommendations(scores, [...CAREER_PROFILES].reverse());
  const dentist = result.recommendations.find(item => item.sourceNumber === 2);
  const agriculturalScientist = result.recommendations.find(item => item.sourceNumber === 21);
  const agriculturalScientistProfile = CAREER_PROFILES.find(profile => profile.sourceNumber === 21);
  assert.ok(dentist && agriculturalScientist && agriculturalScientistProfile);
  assert.ok(agriculturalScientist.rank < dentist.rank);
  assert.equal(agriculturalScientist.match, 74.51);
  assert.equal(dentist.match, 74.51);
  assert.deepEqual(result.recommendations, reversed.recommendations);
  assert.deepEqual(Object.keys(result), [
    'status',
    'message',
    'eligibleCareerCount',
    'profileCount',
    'recommendations',
    'pathwayRecommendations',
  ]);
  assert.deepEqual(
    Object.keys(agriculturalScientist),
    Object.keys(evaluateCareerProfile(agriculturalScientistProfile, scores) ?? {}),
  );
});

test('Class 12 recommendations rank higher-fit unlisted routes above lower-fit listed routes', () => {
  const profiles = makeClass12RankingProfiles('S4 → CA Foundation → CA', 'S1 → NDA / CDS');
  const scores = makeClass12RankingScores();
  const context: EducationContext = {
    stage: 'class12',
    class12Subjects: ['Physics', 'Chemistry', 'Mathematics'],
  };
  const result = getCareerRecommendations(scores, profiles, context);
  const accountant = profiles.find(profile => profile.sourceNumber === 25);
  const defenceOfficer = profiles.find(profile => profile.sourceNumber === 38);
  assert.ok(accountant && defenceOfficer);
  const accountantMatch = result.recommendations.find(item => item.id === accountant.id);
  const defenceMatch = result.recommendations.find(item => item.id === defenceOfficer.id);
  assert.ok(accountantMatch && defenceMatch);
  assert.ok(accountantMatch.match > defenceMatch.match);
  assert.equal(accountantMatch.routeStatus?.status, 'not_listed_for_subjects');
  assert.match(accountantMatch.routeStatus?.explanation ?? '', /selected subjects do not match/i);
  assert.equal(defenceMatch.routeStatus?.status, 'listed_route_matches_subjects');
  assert.deepEqual(result.recommendations.map(item => item.id), [accountant.id, defenceOfficer.id]);
  assert.equal(
    accountantMatch.match,
    evaluateCareerProfile(accountant, scores, context)?.match,
    'ranking must preserve the raw career-fit score',
  );
});

test('Class 12 recommendations rank by fit when route statuses are the same', () => {
  const profiles = makeClass12RankingProfiles('S4 → CA Foundation → CA', 'S4 → NDA / CDS');
  const result = getCareerRecommendations(makeClass12RankingScores(), profiles, {
    stage: 'class12',
    class12Subjects: ['Physics', 'Chemistry', 'Mathematics'],
  });
  const accountant = result.recommendations.find(item => item.id.includes('chartered-accountant'));
  const defenceOfficer = result.recommendations.find(item => item.id.includes('defence-officer'));
  assert.ok(accountant && defenceOfficer);
  assert.equal(accountant.routeStatus?.status, 'not_listed_for_subjects');
  assert.equal(defenceOfficer.routeStatus?.status, 'not_listed_for_subjects');
  assert.ok(accountant.match > defenceOfficer.match);
  assert.ok(result.recommendations.indexOf(accountant) < result.recommendations.indexOf(defenceOfficer));
});

test('equal Class 12 fit scores use career ID as the deterministic tie-breaker', () => {
  const profiles = makeClass12PreciselyTiedProfiles('S4 → CA Foundation → CA', 'S1 → NDA / CDS');
  const result = getCareerRecommendations(makeClass12BalancedScores(), profiles, {
    stage: 'class12',
    class12Subjects: ['Physics', 'Chemistry', 'Mathematics'],
  });
  const accountant = result.recommendations.find(item => item.id.includes('chartered-accountant'));
  const defenceOfficer = result.recommendations.find(item => item.id.includes('defence-officer'));
  assert.ok(accountant && defenceOfficer);
  assert.equal(accountant.match, defenceOfficer.match);
  assert.equal(accountant.routeStatus?.status, 'not_listed_for_subjects');
  assert.equal(defenceOfficer.routeStatus?.status, 'listed_route_matches_subjects');
  assert.equal(result.recommendations.indexOf(accountant) < result.recommendations.indexOf(defenceOfficer), true);
  assert.equal(result.recommendations[0].id, [accountant.id, defenceOfficer.id]
    .sort((left, right) => left.localeCompare(right))[0]);
});

test('missing route context keeps recommendations and marks route status for verification', () => {
  const result = getCareerRecommendations(makeScores(50));
  assert.equal(result.recommendations.length, 5);
  assert.ok(result.recommendations.every(item => item.routeStatus?.status === 'verify'));
  assert.deepEqual(
    result.recommendations.map(item => item.match),
    [...result.recommendations.map(item => item.match)].sort((left, right) => right - left),
  );
});

test('additional-qualification route warnings do not hard-exclude otherwise eligible careers', () => {
  const profiles = makeClass12RankingProfiles(
    'Maths in Class 12 → NATA / JEE Paper 2 → B.Arch',
    'S2 → NDA / CDS',
  );
  const result = getCareerRecommendations(makeClass12RankingScores(), profiles, {
    stage: 'class12',
    class12Subjects: ['Physics', 'Chemistry', 'Biology'],
  });
  const accountant = result.recommendations.find(item => item.id.includes('chartered-accountant'));
  const defenceOfficer = result.recommendations.find(item => item.id.includes('defence-officer'));
  assert.ok(accountant && defenceOfficer);
  assert.equal(accountant.routeStatus?.status, 'additional_qualification');
  assert.equal(defenceOfficer.routeStatus?.status, 'listed_route_matches_subjects');
  assert.equal(result.eligibleCareerCount, 2);
  assert.ok(result.recommendations.some(item => item.id === accountant.id));
});

test('a hard-ineligible profile is not restored by its route status or fit score', () => {
  const profiles = makeClass12RankingProfiles('S4 → CA Foundation → CA', 'S1 → NDA / CDS');
  const scores = makeClass12RankingScores();
  scores.aptitude_numerical.score = null;
  const result = getCareerRecommendations(scores, profiles, {
    stage: 'class12',
    class12Subjects: ['Physics', 'Chemistry', 'Mathematics'],
  });
  const defenceOfficer = profiles.find(profile => profile.sourceNumber === 38);
  assert.ok(defenceOfficer);
  assert.deepEqual(result.recommendations.map(item => item.id), [defenceOfficer.id]);
  assert.equal(result.eligibleCareerCount, 1);
  assert.match(result.message, /missing or invalid dimensions/i);
});

test('missing required scoring dimensions still exclude careers from Class 12 recommendations', () => {
  const profiles = makeClass12RankingProfiles('S4 → CA Foundation → CA', 'S1 → NDA / CDS');
  const scores = makeClass12RankingScores();
  scores.aptitude_logical.score = null;
  const result = getCareerRecommendations(scores, profiles, {
    stage: 'class12',
    class12Subjects: ['Physics', 'Chemistry', 'Mathematics'],
  });
  assert.equal(result.eligibleCareerCount, 0);
  assert.equal(result.recommendations.length, 0);
  assert.equal(result.status, 'no_eligible_profiles');
  assert.match(result.message, /not treated as zero/i);
});

test('balanced RIASEC scores keep equal raw fit and deterministic Class 12 ranking', () => {
  const profiles = makeClass12PreciselyTiedProfiles('S4 → CA Foundation → CA', 'S1 → NDA / CDS');
  const result = getCareerRecommendations(makeClass12BalancedScores(), profiles, {
    stage: 'class12',
    class12Subjects: ['Physics', 'Chemistry', 'Mathematics'],
  });
  const accountant = result.recommendations.find(item => item.id.includes('chartered-accountant'));
  const defenceOfficer = result.recommendations.find(item => item.id.includes('defence-officer'));
  assert.ok(accountant && defenceOfficer);
  assert.equal(accountant.interestCongruence, 50);
  assert.equal(defenceOfficer.interestCongruence, 50);
  assert.equal(accountant.match, 50);
  assert.equal(defenceOfficer.match, 50);
  assert.equal(result.recommendations[0].id, accountant.id);
});

test('strong interest and weak aptitude remain distinct from strong aptitude and weak interest', () => {
  const accountant = CAREER_PROFILES.find(profile => profile.sourceNumber === 25);
  assert.ok(accountant);

  const strongInterest = makeScores(50);
  strongInterest.interest_conventional.score = 100;
  strongInterest.interest_enterprising.score = 90;
  strongInterest.interest_investigative.score = 80;
  for (const feature of accountant.aptitudeGates) strongInterest[feature].score = 0;
  const interestLed = evaluateCareerProfile(accountant, strongInterest);
  assert.ok(interestLed);
  assert.equal(interestLed.interestCongruence, 100);
  assert.equal(interestLed.aptitudeCompatibility, 0);
  assert.equal(
    evaluateCareerProfile(accountant, strongInterest, {
      stage: 'class12',
      class12Subjects: ['Physics', 'Chemistry', 'Mathematics'],
    })?.match,
    interestLed.match,
  );

  const strongAptitude = makeScores(50);
  strongAptitude.interest_realistic.score = 100;
  strongAptitude.interest_artistic.score = 90;
  strongAptitude.interest_social.score = 80;
  for (const feature of accountant.aptitudeGates) strongAptitude[feature].score = 100;
  const aptitudeLed = evaluateCareerProfile(accountant, strongAptitude);
  assert.ok(aptitudeLed);
  assert.ok(aptitudeLed.interestCongruence < 50);
  assert.equal(aptitudeLed.aptitudeCompatibility, 100);
});

test('gaps are relative development prompts and are traceable to mapped dimensions', () => {
  const scores = makeScores(50);
  scores.aptitude_logical.score = 10;
  const doctor = evaluateCareerProfile(CAREER_PROFILES[0], scores);
  assert.ok(doctor);
  const logical = doctor.gapAnalysis.aptitudeGaps.find(item => item.feature === 'aptitude_logical');
  assert.ok(logical);
  assert.equal(logical.score, 10);
  assert.equal(logical.relativeStanding, 'below_midpoint');
  assert.equal(logical.driverType, 'Aptitude gate');
  assert.match(logical.developmentAction, /suggested activity/i);
  assert.match(doctor.gapAnalysis.supportiveSummary, /not limitations/i);
});

test('Class 10 pathways are deterministic and Class 12 routing never hides careers', () => {
  const scores = makeScores(50);
  const class10: EducationContext = { stage: 'class10', class12Subjects: [] };
  const class10Result = getCareerRecommendations(scores, CAREER_PROFILES, class10);
  assert.deepEqual(class10Result.pathwayRecommendations.pathways.map(item => item.id), ['S1', 'S2']);
  assert.equal(class10Result.pathwayRecommendations.pathways.length, 2);
  assert.equal(class10Result.pathwayRecommendations.pathways[0].marginToNext, 0);
  assert.ok(class10Result.pathwayRecommendations.message.includes('provisional'));

  const class12: EducationContext = {
    stage: 'class12',
    class12Subjects: ['Physics', 'Chemistry', 'Mathematics', 'Biology'],
  };
  const class12Result = getCareerRecommendations(scores, CAREER_PROFILES, class12);
  assert.deepEqual(class12Result.pathwayRecommendations.class12OpenPathwayIds, ['S1', 'S2', 'S3']);
  assert.equal(class12Result.recommendations.length, 5);
  assert.ok(class12Result.recommendations.every(item => item.routeStatus));
  assert.match(class12Result.message, /ranked by compatibility score/i);
  const marketing = CAREER_PROFILES.find(profile => profile.sourceNumber === 31);
  assert.ok(marketing);
  assert.equal(
    getCareerRouteStatus(marketing.educationRouteFromSource, marketing.class10Pathways, {
      stage: 'class12',
      class12Subjects: ['Accountancy', 'Business Studies', 'Economics'],
    }).status,
    'listed_route_matches_subjects',
  );
  const architect = CAREER_PROFILES.find(profile => profile.sourceNumber === 42);
  assert.ok(architect);
  assert.equal(getCareerRouteStatus(architect.educationRouteFromSource, architect.class10Pathways, {
    stage: 'class12',
    class12Subjects: ['Mathematics'],
  }).status, 'listed_route_matches_subjects');
  assert.equal(getCareerRouteStatus(architect.educationRouteFromSource, architect.class10Pathways, {
    stage: 'class12',
    class12Subjects: ['Psychology'],
  }).status, 'additional_qualification');
});

test('education context accepts known subjects and rejects malformed or contradictory values', () => {
  assert.deepEqual(
    parseEducationContext({
      stage: 'class12',
      class12Subjects: ['Physics', 'Mathematics', 'Physics'],
      vocationalQualification: true,
    }),
    {
      stage: 'class12',
      class12Subjects: ['Physics', 'Mathematics'],
      vocationalQualification: true,
    },
  );
  assert.throws(() => parseEducationContext({ stage: 'class10', class12Subjects: ['Physics'] }), /only be supplied/i);
  assert.throws(() => parseEducationContext({ stage: 'class12', class12Subjects: ['Unsupported subject'] }), /unsupported value/i);
});
