import assert from 'node:assert/strict';
import { createElement, ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import test from 'node:test';
import {
  buildRiasecReportData,
  formatCareerMatchPercentage,
  getCareerLearningRoadmap,
  getCareerSkillGapData,
  getRecommendedCareerById,
  getCanonicalCareerRecommendations,
  hasConsistentCareerRecommendationOrder,
  getHollandCode,
  getResultDisplayMessage,
  getResultDisplayState,
  RIASEC_DIMENSIONS,
} from '../src/lib/reportData';
import {
  ASSESSMENT_FEATURE_ORDER,
  AssessmentFeatureScores,
  AssessmentResult,
  CareerDriverEvidence,
  CareerMatch,
  EducationContext,
  RiasecScores,
  UserSession,
} from '../src/types';
import RiasecBarChart from '../src/components/RiasecBarChart';
import { buildStudentReportPdf, getStudentReportFilename } from '../src/lib/studentReportPdf';
import { CAREER_PROFILES } from '../src/lib/careerProfiles';
import { getPathwayRecommendations } from '../src/lib/careerPathwayMatcher';
import CareerPathwaySummary from '../src/components/CareerPathwaySummary';
import CareerResultCard from '../src/components/CareerResultCard';
import Results from '../src/pages/Results';
import Report from '../src/pages/Report';

function makeFeatureScores(): AssessmentFeatureScores {
  return Object.fromEntries(ASSESSMENT_FEATURE_ORDER.map(feature => [
    feature,
    {
      score: 50,
      scoreStatus: 'measured',
      answeredCount: 5,
      unansweredCount: 0,
      invalidCount: 0,
    },
  ])) as AssessmentFeatureScores;
}

function makeResult(): AssessmentResult {
  const scores: RiasecScores = {
    Realistic: 16.67,
    Investigative: 16.67,
    Artistic: 16.67,
    Social: 16.67,
    Enterprising: 16.67,
    Conventional: 16.67,
  };

  return {
    riasec: scores,
    riasecRawScores: {
      Realistic: 5,
      Investigative: 5,
      Artistic: 5,
      Social: 5,
      Enterprising: 5,
      Conventional: 5,
    },
    riasecAnsweredCount: 30,
    riasecUnansweredCount: 0,
    riasecInvalidCount: 0,
    riasecTopDimensions: [...RIASEC_DIMENSIONS],
    skills: [],
    personality: [],
    adaptability: [],
    softSkills: [],
    topCareers: [],
    skillGaps: [],
  };
}

test('report data exposes all backend RIASEC scores and raw counts', () => {
  const report = buildRiasecReportData(makeResult());

  assert.ok(report);
  assert.deepEqual(report.dimensions.map(item => item.dimension), RIASEC_DIMENSIONS);
  assert.deepEqual(report.dimensions.map(item => item.normalizedScore), Array(6).fill(16.67));
  assert.deepEqual(report.dimensions.map(item => item.rawCount), Array(6).fill(5));
  assert.equal(report.answeredCount, 30);
  assert.equal(report.unansweredCount, 0);
  assert.equal(report.invalidCount, 0);
  assert.equal(report.responseComplete, true);
  assert.equal(report.scoresComplete, true);
  assert.equal(report.isComplete, true);
  assert.equal(report.hollandCode, '');
  assert.deepEqual(report.topDimensions, []);
  assert.match(report.profileSummary, /Flat RIASEC profile/);
});

test('report ranks normalized scores instead of trusting a conflicting stored top-dimension list', () => {
  const result = makeResult();
  result.riasec = {
    Realistic: 90,
    Investigative: 80,
    Artistic: 70,
    Social: 60,
    Enterprising: 50,
    Conventional: 40,
  };
  result.riasecTopDimensions = ['Social', 'Enterprising', 'Conventional'];
  const report = buildRiasecReportData(result);

  assert.ok(report);
  assert.deepEqual(report.topDimensions, ['Realistic', 'Investigative', 'Artistic']);
  assert.equal(report.hollandCode, 'RIA');
  assert.match(report.profileSummary, /Top RIASEC scores: Realistic \(90\), Investigative \(80\), Artistic \(70\)/);
  assert.equal(getHollandCode(report.topDimensions), 'RIA');
});

test('a tie crossing the third-place cutoff does not invent a Holland code', () => {
  const result = makeResult();
  delete result.riasecTopDimensions;
  result.riasecRawScores = {
    Realistic: 99,
    Investigative: 1,
    Artistic: 1,
    Social: 1,
    Enterprising: 1,
    Conventional: 1,
  };
  result.riasec = {
    Realistic: 20,
    Investigative: 90,
    Artistic: 80,
    Social: 70,
    Enterprising: 70,
    Conventional: 10,
  };

  const report = buildRiasecReportData(result);
  assert.ok(report);
  assert.deepEqual(report.topDimensions, []);
  assert.equal(report.hollandCode, '');
  assert.match(report.profileSummary, /Tied interest dimensions: Social and Enterprising \(70\)/);
});

test('a flat profile with six scores of 25 is not presented as RIA', () => {
  const result = makeResult();
  result.riasec = {
    Realistic: 25,
    Investigative: 25,
    Artistic: 25,
    Social: 25,
    Enterprising: 25,
    Conventional: 25,
  };
  result.riasecTopDimensions = ['Realistic', 'Investigative', 'Artistic'];

  const report = buildRiasecReportData(result);

  assert.ok(report);
  assert.equal(report.isComplete, true);
  assert.deepEqual(report.dimensions.map(item => item.normalizedScore), Array(6).fill(25));
  assert.equal(report.hollandCode, '');
  assert.match(report.profileSummary, /Flat RIASEC profile: all six dimensions have an equal score of 25/);
});

test('ties within the top three do not produce a unique code', () => {
  const result = makeResult();
  result.riasec = {
    Realistic: 90,
    Investigative: 80,
    Artistic: 80,
    Social: 60,
    Enterprising: 50,
    Conventional: 40,
  };
  const report = buildRiasecReportData(result);

  assert.ok(report);
  assert.equal(report.hollandCode, '');
  assert.match(report.profileSummary, /Tied interest dimensions: Investigative and Artistic \(80\)/);
});

test('two dimensions tied for first do not produce a unique code', () => {
  const result = makeResult();
  result.riasec = {
    Realistic: 90,
    Investigative: 90,
    Artistic: 80,
    Social: 70,
    Enterprising: 60,
    Conventional: 50,
  };
  const report = buildRiasecReportData(result);

  assert.ok(report);
  assert.equal(report.hollandCode, '');
  assert.match(report.profileSummary, /Tied interest dimensions: Realistic and Investigative \(90\)/);
});

test('ties below the third-place cutoff do not invalidate an unambiguous Holland code', () => {
  const result = makeResult();
  result.riasec = {
    Realistic: 90,
    Investigative: 80,
    Artistic: 70,
    Social: 60,
    Enterprising: 60,
    Conventional: 50,
  };
  const report = buildRiasecReportData(result);

  assert.ok(report);
  assert.deepEqual(report.topDimensions, ['Realistic', 'Investigative', 'Artistic']);
  assert.equal(report.hollandCode, 'RIA');
});

test('complete response counts do not produce a final profile when a score is missing or invalid', () => {
  const invalidScoreSets: AssessmentResult['riasec'][] = [
    { Realistic: 25, Investigative: 25, Artistic: 25, Social: 25, Enterprising: 25 },
    { ...makeResult().riasec, Conventional: null },
    { ...makeResult().riasec, Realistic: Number.NaN },
    { ...makeResult().riasec, Realistic: Number.POSITIVE_INFINITY },
    { ...makeResult().riasec, Realistic: -1 },
    { ...makeResult().riasec, Realistic: 101 },
    { ...makeResult().riasec, Extra: 25 } as unknown as AssessmentResult['riasec'],
    {} as AssessmentResult['riasec'],
  ];

  invalidScoreSets.forEach(riasec => {
    const report = buildRiasecReportData({ ...makeResult(), riasec });

    assert.ok(report);
    assert.equal(report.responseComplete, true);
    assert.equal(report.scoresComplete, false);
    assert.equal(report.isComplete, false);
    assert.equal(report.hollandCode, '');
    assert.deepEqual(report.topDimensions, []);
    assert.match(report.profileSummary, /score profile is unavailable or incomplete/i);
  });
});

test('only three finite dimensions cannot produce a final Holland code', () => {
  const result = makeResult();
  result.riasec = {
    Realistic: 90,
    Investigative: 80,
    Artistic: 70,
  };
  const report = buildRiasecReportData(result);

  assert.ok(report);
  assert.equal(report.scoresComplete, false);
  assert.equal(report.hollandCode, '');
  assert.deepEqual(report.topDimensions, []);
  assert.equal(report.dimensions[0].normalizedScore, 90);
  assert.equal(report.dimensions[3].normalizedScore, null);
});

test('incomplete responses cannot produce a code even when all six scores are valid', () => {
  const result = makeResult();
  result.riasec = {
    Realistic: 90,
    Investigative: 80,
    Artistic: 70,
    Social: 60,
    Enterprising: 50,
    Conventional: 0,
  };
  result.riasecAnsweredCount = 29;
  result.riasecUnansweredCount = 1;

  const report = buildRiasecReportData(result);

  assert.ok(report);
  assert.equal(report.responseComplete, false);
  assert.equal(report.scoresComplete, true);
  assert.equal(report.isComplete, false);
  assert.equal(report.hollandCode, '');
  assert.deepEqual(report.topDimensions, []);
  assert.match(report.profileSummary, /response profile is incomplete/i);
});

test('valid boundary scores remain available and measured zero stays distinct from missing', () => {
  const result = makeResult();
  result.riasec = {
    Realistic: 100,
    Investigative: 90,
    Artistic: 80,
    Social: 70,
    Enterprising: 60,
    Conventional: 0,
  };

  const report = buildRiasecReportData(result);

  assert.ok(report);
  assert.equal(report.scoresComplete, true);
  assert.equal(report.dimensions[0].normalizedScore, 100);
  assert.equal(report.dimensions[5].normalizedScore, 0);
  assert.equal(report.hollandCode, 'RIA');
});

test('report marks absent scores, raw counts, and answer counts unavailable', () => {
  const result = makeResult();
  delete result.riasecRawScores;
  delete result.riasecAnsweredCount;
  delete result.riasecUnansweredCount;
  delete result.riasecInvalidCount;
  delete result.riasecTopDimensions;
  result.riasec.Realistic = Number.NaN;

  const report = buildRiasecReportData(result);

  assert.ok(report);
  assert.equal(report.dimensions[0].rawCount, null);
  assert.equal(report.dimensions[0].normalizedScore, null);
  assert.equal(report.answeredCount, null);
  assert.equal(report.unansweredCount, null);
  assert.equal(report.invalidCount, null);
  assert.equal(report.responseComplete, false);
  assert.equal(report.scoresComplete, false);
  assert.equal(report.hollandCode, '');
  assert.deepEqual(report.topDimensions, []);
});

test('report preserves invalid and unanswered counts and marks RIASEC incomplete', () => {
  const result = makeResult();
  result.riasecAnsweredCount = 28;
  result.riasecUnansweredCount = 1;
  result.riasecInvalidCount = 1;
  result.riasec = {};
  result.riasecTopDimensions = [];

  const report = buildRiasecReportData(result);

  assert.ok(report);
  assert.equal(report.answeredCount, 28);
  assert.equal(report.unansweredCount, 1);
  assert.equal(report.invalidCount, 1);
  assert.equal(report.responseComplete, false);
  assert.equal(report.scoresComplete, false);
  assert.equal(report.isComplete, false);
  assert.deepEqual(report.topDimensions, []);
  assert.equal(report.hollandCode, '');
});

test('chart displays exact scores, a measured zero, and the shared tie interpretation', () => {
  const result = makeResult();
  result.riasec = {
    Realistic: 0,
    Investigative: 25.25,
    Artistic: 25.25,
    Social: 25.25,
    Enterprising: 25.25,
    Conventional: 25.25,
  };
  const markup = renderToStaticMarkup(createElement(RiasecBarChart, { result }));

  assert.match(markup, /Holland code:/);
  assert.match(markup, /<strong[^>]*>0<\/strong>/);
  assert.match(markup, /<strong[^>]*>25\.25<\/strong>/);
  assert.equal((markup.match(/<li\b/g) ?? []).length, 6);
  assert.equal((markup.match(/<strong[^>]*>25\.25<\/strong>/g) ?? []).length, 5);
  assert.equal((markup.match(/<strong[^>]*>0<\/strong>/g) ?? []).length, 1);
  assert.match(markup, /Tied interest dimensions/);
  assert.match(markup, /No unique Holland code can be determined/);
  assert.doesNotMatch(markup, /Holland code RIA/);
});

test('chart marks a missing score unavailable and withholds the final code', () => {
  const result = makeResult();
  delete result.riasec.Realistic;
  const markup = renderToStaticMarkup(createElement(RiasecBarChart, { result }));

  assert.match(markup, /Holland code: <span>Unavailable/);
  assert.match(markup, /Score profile: Incomplete or unavailable/);
  assert.match(markup, /RIASEC score profile is unavailable or incomplete/);
  assert.match(markup, /<strong[^>]*>Unavailable<\/strong>/);
  assert.doesNotMatch(markup, /Holland code RIA/);
});

test('pathway summary renders Class 10 scores and Class 12 open-pathway messages', () => {
  const features = makeFeatureScores();
  const class10: EducationContext = { stage: 'class10', class12Subjects: [] };
  const class10Markup = renderToStaticMarkup(createElement(CareerPathwaySummary, {
    educationContext: class10,
    recommendations: getPathwayRecommendations(features, class10),
  }));
  assert.match(class10Markup, /Class 10 pathway options/);
  assert.match(class10Markup, /Provisional pathway alignment:/);
  assert.match(class10Markup, /This provisional pathway profile aligns/);

  const class12: EducationContext = {
    stage: 'class12',
    class12Subjects: ['Physics', 'Chemistry', 'Mathematics'],
  };
  const class12Markup = renderToStaticMarkup(createElement(CareerPathwaySummary, {
    educationContext: class12,
    recommendations: getPathwayRecommendations(features, class12),
  }));
  assert.match(class12Markup, /Class 12 route check/);
  assert.match(class12Markup, /PCM \(\+CS\)/);
  assert.match(class12Markup, /must be verified with official sources/);
});

test('career cards retain subject-route warnings and explanations', () => {
  const career = {
    id: 'route-test',
    rank: 1,
    name: 'Route Test Career',
    match: 76,
    description: 'Exploratory career option.',
    routeStatus: {
      status: 'not_listed_for_subjects',
      explanation: 'Selected subjects do not match the listed route; verify alternate qualifications.',
    },
  } as CareerMatch;
  const markup = renderToStaticMarkup(createElement(
    MemoryRouter,
    null,
    createElement(CareerResultCard, { career }),
  ));

  assert.match(markup, /Not listed for selected subjects/);
  assert.match(markup, /verify alternate qualifications/);
});

test('career cards display safe fallbacks without changing empty career data', () => {
  const career = {
    id: 'empty-copy-career',
    rank: 1,
    name: '  ',
    match: 76,
    description: '',
  } as CareerMatch;
  const markup = renderToStaticMarkup(createElement(
    MemoryRouter,
    null,
    createElement(CareerResultCard, { career }),
  ));

  assert.match(markup, /Career name unavailable/);
  assert.match(markup, /Description unavailable for this career\./);
  assert.match(markup, /aria-label="View details for Career name unavailable, ranked 1, match 76%"/);
  assert.equal(career.name, '  ');
  assert.equal(career.description, '');
});

test('missing results produce an explicit unavailable state and message', () => {
  assert.equal(buildRiasecReportData(null), null);
  assert.equal(getResultDisplayState(null, 'unavailable'), 'unavailable');
  assert.match(getResultDisplayMessage('unavailable'), /No saved assessment result is available in this browser/);
});

test('canonical recommendations preserve the existing ranked output and career IDs', () => {
  const result = makeResult();
  result.topCareers = Array.from({ length: 5 }, (_, index) => ({
    id: `career-${index + 1}`,
    rank: index + 1,
    name: `Career ${index + 1}`,
  })) as AssessmentResult['topCareers'];

  assert.equal(getCanonicalCareerRecommendations(result), result.topCareers);
  assert.deepEqual(getCanonicalCareerRecommendations(result).map(career => [career.id, career.rank]), [
    ['career-1', 1],
    ['career-2', 2],
    ['career-3', 3],
    ['career-4', 4],
    ['career-5', 5],
  ]);
});

test('career recommendation order validation flags duplicates and non-ascending ranks only', () => {
  const first = { id: 'career-1', rank: 1 } as CareerMatch;
  const second = { id: 'career-2', rank: 2 } as CareerMatch;
  const rankGap = { id: 'career-4', rank: 4 } as CareerMatch;
  const duplicate = { id: 'career-duplicate', rank: 2 } as CareerMatch;

  assert.equal(hasConsistentCareerRecommendationOrder([]), true);
  assert.equal(hasConsistentCareerRecommendationOrder([first, second, rankGap]), true);
  assert.equal(hasConsistentCareerRecommendationOrder([first, second, duplicate]), false);
  assert.equal(hasConsistentCareerRecommendationOrder([second, first]), false);
});

test('Results and Report share recommendation notices and preserve career order and details', () => {
  const result = makeResult();
  const recommendationMessage = 'Only two recommendations are available for this assessment.';
  result.careerRecommendationStatus = 'insufficient_data';
  result.careerRecommendationMessage = recommendationMessage;
  result.topCareers = [
    { id: 'career-2', rank: 2, name: 'Second Career', match: 82, description: 'Second description.' },
    { id: 'career-1', rank: 1, name: 'First Career', match: 64, description: 'First description.' },
  ] as CareerMatch[];
  const session: UserSession = {
    id: 'student-1',
    assessmentAttemptId: 'attempt-1',
    name: 'Test Student',
    currentTest: 'interest',
    answers: { interest: [], skills: [], personality: [], adaptability: [], 'soft-skills': [] },
    results: result,
  };
  const renderPage = (page: ReactElement) => renderToStaticMarkup(
    createElement(MemoryRouter, null, page),
  );
  const resultsMarkup = renderPage(createElement(Results, { session, resultLoadState: 'available' }));
  const reportMarkup = renderPage(createElement(Report, { session, resultLoadState: 'available' }));

  for (const markup of [resultsMarkup, reportMarkup]) {
    assert.ok(markup.includes(recommendationMessage));
    assert.ok(markup.includes('Career recommendations use provisional mappings.'));
    assert.ok(markup.includes('current course and entry rules are unverified.'));
    assert.ok(markup.includes('Recommendation ranks are not in ascending order.'));
    assert.ok(markup.includes('Second Career'));
    assert.ok(markup.includes('First Career'));
    assert.ok(markup.includes('82%'));
    assert.ok(markup.includes('64%'));
    assert.ok(markup.includes('Second description.'));
    assert.ok(markup.includes('First description.'));
    assert.ok(markup.indexOf('Second Career') < markup.indexOf('First Career'));
  }
  const completeSession: UserSession = {
    ...session,
    results: { ...result, careerRecommendationStatus: 'complete' },
  };
  const completeResultsMarkup = renderPage(createElement(Results, {
    session: completeSession,
    resultLoadState: 'available',
  }));
  const completeReportMarkup = renderPage(createElement(Report, {
    session: completeSession,
    resultLoadState: 'available',
  }));
  assert.ok(!completeResultsMarkup.includes(recommendationMessage));
  assert.ok(!completeReportMarkup.includes(recommendationMessage));
  assert.deepEqual(result.topCareers.map(career => [career.id, career.rank, career.match]), [
    ['career-2', 2, 82],
    ['career-1', 1, 64],
  ]);
});

test('career presentation preserves the engine percentage and selects by stable career ID', () => {
  const first = { id: 'career-1', rank: 1, match: 4 } as CareerMatch;
  const second = { id: 'career-2', rank: 2, match: 82 } as CareerMatch;

  assert.equal(formatCareerMatchPercentage(first.match), '4%');
  assert.equal(getRecommendedCareerById([first, second], 'career-2'), second);
  assert.equal(getRecommendedCareerById([first, second], 'unknown'), undefined);
});

test('skill-gap data uses only the selected career evidence and available mapped strengths', () => {
  const evidence = {
    feature: 'aptitude_logical',
    dimension: 'Logical reasoning',
    score: 42,
    relativeStanding: 'below_midpoint',
    driverType: 'Aptitude gate',
    developmentAction: 'Practice step-by-step puzzles.',
  } as CareerDriverEvidence;
  const career = {
    aptitudeGates: [evidence],
    personalityDrivers: [],
    adaptabilityDrivers: [],
    softSkillDrivers: [],
    gapAnalysis: {
      currentStrengths: [],
      aptitudeGaps: [evidence],
      personalityDevelopment: [],
      adaptabilityOpportunities: [],
      softSkillDevelopment: [],
    },
  } as CareerMatch;

  const data = getCareerSkillGapData(career);
  assert.deepEqual(data.relevantDimensions, [evidence]);
  assert.deepEqual(data.developmentAreas, [evidence]);
  assert.deepEqual(data.currentStrengths, []);

  const secondEvidence = { ...evidence, feature: 'soft_teamwork', dimension: 'Teamwork', score: 61 };
  const secondCareer = {
    id: 'career-2',
    aptitudeGates: [],
    personalityDrivers: [],
    adaptabilityDrivers: [],
    softSkillDrivers: [secondEvidence],
    gapAnalysis: {
      currentStrengths: [],
      aptitudeGaps: [],
      personalityDevelopment: [],
      adaptabilityOpportunities: [],
      softSkillDevelopment: [secondEvidence],
    },
  } as CareerMatch;
  const selectedCareer = getRecommendedCareerById([
    { ...career, id: 'career-1' },
    secondCareer,
  ], 'career-2');

  assert.ok(selectedCareer);
  assert.deepEqual(getCareerSkillGapData(selectedCareer).developmentAreas, [secondEvidence]);
});

test('roadmap suggestions use verified roadmap.sh resources only for matching technical careers', () => {
  const career = {
    name: 'Cyber Security Analyst',
    professionalSkillsToExplore: ['Security basics'],
    developmentActivities: ['Study common security practices.'],
    practicalProjects: ['Review a safe sample configuration.'],
  } as CareerMatch;
  const unrelatedCareer = { ...career, name: 'Teacher' } as CareerMatch;

  assert.equal(getCareerLearningRoadmap(career).resource?.url, 'https://roadmap.sh/cyber-security');
  assert.equal(getCareerLearningRoadmap(unrelatedCareer).resource, undefined);
  assert.match(getCareerLearningRoadmap(unrelatedCareer).title, /Suggested learning path/);
});

test('student PDF export creates a valid PDF using the report result and safe filename', async () => {
  const result = makeResult();
  const doctorProfile = CAREER_PROFILES.find(profile => profile.sourceNumber === 1);
  assert.ok(doctorProfile);
  const career = {
    id: doctorProfile.id,
    rank: 1,
    sourceNumber: doctorProfile.sourceNumber,
    name: doctorProfile.name,
    match: 4,
    clusterName: 'Science',
    description: 'A student career overview.',
    typicalResponsibilities: [
      'First responsibility',
      'Second responsibility',
      'Third responsibility',
      'Fourth responsibility retained',
    ],
    professionalSkillsToExplore: [],
    educationRouteFromSource: '',
    postClass12Route: '',
    entranceQualifications: [],
    relatedRoles: [],
    developmentActivities: [],
    practicalProjects: [],
    aptitudeGates: [],
    personalityDrivers: [],
    adaptabilityDrivers: [],
    softSkillDrivers: [],
    gapAnalysis: {
      currentStrengths: [],
      aptitudeGaps: [],
      personalityDevelopment: [],
      adaptabilityOpportunities: [],
      softSkillDevelopment: [],
      interestMismatchAlerts: [],
      priority: 'Low',
      supportiveSummary: '',
    },
  } as CareerMatch;
  result.featureScores = {
    aptitude_logical: { score: 78.5, scoreStatus: 'measured', answeredCount: 5, unansweredCount: 0, invalidCount: 0 },
    personality_openness: { score: 64, scoreStatus: 'measured', answeredCount: 5, unansweredCount: 0, invalidCount: 0 },
  } as AssessmentResult['featureScores'];
  result.topCareers = [
    career,
    { ...career, id: 'career-3', rank: 3, name: 'Career Three', match: 2 },
    { ...career, id: 'career-2', rank: 2, name: 'Career Two', match: 3 },
    { ...career, id: 'career-4', rank: 4, name: 'Career Four', match: 1 },
    { ...career, id: 'career-5', rank: 5, name: 'Career Five', match: 0 },
    { ...career, id: 'career-6', rank: 6, name: 'Career Six', match: 0 },
  ];
  const pdf = await buildStudentReportPdf('Test Student', result);
  const bytes = new Uint8Array(pdf.output('arraybuffer'));

  assert.equal(new TextDecoder().decode(bytes.slice(0, 5)), '%PDF-');
  assert.ok(pdf.getNumberOfPages() >= 2);
  const pdfText = pdf.output();
  assert.match(pdfText, /Doctor/);
  assert.match(pdfText, /4%/);
  assert.match(pdfText, /Spend a day with a family doctor/);
  assert.match(pdfText, /Suggested UG Colleges/);
  assert.match(pdfText, /Universities to Explore for PG/);
  assert.match(pdfText, /About these results/);
  assert.match(pdfText, /Logical/);
  assert.match(pdfText, /78\.5 \/ 100/);
  assert.match(pdfText, /Fourth responsibility retained/);
  assert.match(pdfText, /Career recommendations/);
  assert.match(pdfText, /5 available/);
  assert.match(pdfText, /Page 1 of/);
  assert.doesNotMatch(pdfText, /Career Six/);
  assert.ok(pdfText.indexOf('Doctor') < pdfText.indexOf('Career Five'));
  assert.ok(pdfText.indexOf('Career Two') < pdfText.indexOf('Career Three'));
  assert.equal(getStudentReportFilename('student / 24'), 'TalentTrack_Career_Report_student_24.pdf');
  const chartMarkup = renderToStaticMarkup(createElement(RiasecBarChart, { result }));
  assert.match(chartMarkup, /Flat RIASEC profile/);
  assert.doesNotMatch(chartMarkup, /Holland code RIA/);
  assert.match(pdfText, /Flat RIASEC profile/);
  assert.match(pdfText, /No unique Holland code can be/);
  assert.match(pdfText, /determined from these scores/);
  assert.doesNotMatch(pdfText, /Holland code: RIA/);
  assert.match(pdfText, /16\.67/);
  assert.equal((pdfText.match(/\(16\.67\) Tj/g) ?? []).length, 6);
});

test('student PDF marks a missing RIASEC score unavailable without a final code', async () => {
  const result = makeResult();
  delete result.riasec.Realistic;
  const pdf = await buildStudentReportPdf('Test Student', result);
  const pdfText = pdf.output();

  assert.match(pdfText, /Holland code: Unavailable/);
  assert.match(pdfText, /Score profile: Incomplete or unavailable/);
  assert.match(pdfText, /RIASEC score profile is unavailable or incomplete/);
  assert.match(pdfText, /\(Unavailable\) Tj/);
  assert.doesNotMatch(pdfText, /Holland code: RIA/);
});
