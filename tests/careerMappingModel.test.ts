import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import {
  CAREER_MAPPING_APPLICABILITY_VALUES,
  CAREER_MAPPING_REVIEW_STATUSES,
  CAREER_MODULE_IDS,
  CareerModuleMapping,
  CareerModuleFeatureMap,
  getCareerProfileModuleMappings,
  isCareerModuleMappingEligibleForScoring,
  validateCareerModuleMapping,
} from '../src/lib/careerMappingModel';
import { CAREER_PROFILES } from '../src/lib/careerProfiles';

test('mapping metadata exposes the supported applicability and review states', () => {
  assert.deepEqual(CAREER_MAPPING_APPLICABILITY_VALUES, [
    'applicable',
    'not_applicable',
    'unknown',
    'conflicting',
  ]);
  assert.deepEqual(CAREER_MAPPING_REVIEW_STATUSES, ['provisional', 'reviewed', 'approved']);
  assert.deepEqual(CAREER_MODULE_IDS, [
    'interest',
    'aptitude',
    'personality',
    'adaptability',
    'softSkills',
  ]);

  const applicable: CareerModuleMapping<CareerModuleFeatureMap['interest']> = {
    applicability: 'applicable',
    reviewStatus: 'provisional',
    drivers: ['interest_realistic'],
  };
  const notApplicable: CareerModuleMapping<CareerModuleFeatureMap['aptitude']> = {
    applicability: 'not_applicable',
    reviewStatus: 'reviewed',
    drivers: [],
  };
  const unknown: CareerModuleMapping<CareerModuleFeatureMap['personality']> = {
    applicability: 'unknown',
    reviewStatus: 'provisional',
    drivers: [],
  };
  const conflicting: CareerModuleMapping<CareerModuleFeatureMap['adaptability']> = {
    applicability: 'conflicting',
    reviewStatus: 'reviewed',
    drivers: ['adaptability_resilience'],
  };
  const approved: CareerModuleMapping<CareerModuleFeatureMap['softSkills']> = {
    applicability: 'applicable',
    reviewStatus: 'approved',
    drivers: ['soft_communication'],
    sourceReference: 'reviewed source, page 1',
    reviewRationale: 'The reviewed evidence supports this mapping.',
    reviewer: 'review-panel-member',
  };

  assert.equal(applicable.applicability, 'applicable');
  assert.equal(notApplicable.applicability, 'not_applicable');
  assert.notEqual(unknown.applicability, conflicting.applicability);
  assert.equal(approved.reviewStatus, 'approved');
});

test('mapping validation enforces drivers, feature-module membership, and approval evidence', () => {
  const validApplicable: CareerModuleMapping<CareerModuleFeatureMap['aptitude']> = {
    applicability: 'applicable',
    reviewStatus: 'reviewed',
    drivers: ['aptitude_logical'],
  };
  const validNotApplicable: CareerModuleMapping<CareerModuleFeatureMap['personality']> = {
    applicability: 'not_applicable',
    reviewStatus: 'approved',
    drivers: [],
    sourceReference: 'reviewed source, page 2',
    reviewRationale: 'The qualified review found this module should not contribute.',
    reviewer: 'review-panel-member',
  };

  assert.deepEqual(validateCareerModuleMapping('aptitude', validApplicable), []);
  assert.deepEqual(validateCareerModuleMapping('personality', validNotApplicable), []);
  assert.ok(validateCareerModuleMapping('aptitude', {
    applicability: 'applicable',
    reviewStatus: 'provisional',
    drivers: [],
  }).some(issue => issue.includes('at least one driver')));
  assert.ok(validateCareerModuleMapping('personality', {
    applicability: 'not_applicable',
    reviewStatus: 'reviewed',
    drivers: ['personality_openness'],
  }).some(issue => issue.includes('cannot contain scoring drivers')));
  assert.ok(validateCareerModuleMapping('aptitude', {
    applicability: 'applicable',
    reviewStatus: 'reviewed',
    drivers: ['interest_realistic'],
  }).some(issue => issue.includes('does not belong to the aptitude module')));
  assert.ok(validateCareerModuleMapping('softSkills', {
    applicability: 'applicable',
    reviewStatus: 'approved',
    drivers: ['soft_communication'],
    reviewer: 'review-panel-member',
    sourceReference: ' ',
    reviewRationale: '',
  }).some(issue => issue.includes('source reference')));
  assert.ok(validateCareerModuleMapping('softSkills', {
    applicability: 'applicable',
    reviewStatus: 'approved',
    drivers: ['soft_communication'],
    reviewer: 'review-panel-member',
    sourceReference: 'reviewed source, page 3',
    reviewRationale: ' ',
  }).some(issue => issue.includes('review rationale')));
});

test('approved mappings require a non-empty reviewer while provisional mappings do not', () => {
  const withoutReviewer = {
    applicability: 'applicable',
    reviewStatus: 'approved',
    drivers: ['interest_investigative'],
    sourceReference: 'reviewed source, page 1',
    reviewRationale: 'The mapping was validated.',
  };
  const withWhitespaceReviewer = {
    ...withoutReviewer,
    reviewer: '   ',
  };
  const withReviewer = {
    ...withoutReviewer,
    reviewer: 'review-panel-member',
  };
  const provisionalWithoutReviewer = {
    applicability: 'applicable',
    reviewStatus: 'provisional',
    drivers: ['interest_investigative'],
  };

  assert.ok(validateCareerModuleMapping('interest', withoutReviewer)
    .some(issue => issue.includes('reviewer identity')));
  assert.ok(validateCareerModuleMapping('interest', withWhitespaceReviewer)
    .some(issue => issue.includes('reviewer identity')));
  assert.deepEqual(validateCareerModuleMapping('interest', withReviewer), []);
  assert.deepEqual(validateCareerModuleMapping('interest', provisionalWithoutReviewer), []);
});

test('only approved applicable mappings with valid metadata can contribute to scoring', () => {
  const approved: CareerModuleMapping<CareerModuleFeatureMap['interest']> = {
    applicability: 'applicable',
    reviewStatus: 'approved',
    drivers: ['interest_investigative'],
    sourceReference: 'reviewed source, page 4',
    reviewRationale: 'The mapping was validated by the review panel.',
    reviewer: 'review-panel-member',
  };
  const provisional: CareerModuleMapping<CareerModuleFeatureMap['interest']> = {
    applicability: 'applicable',
    reviewStatus: 'provisional',
    drivers: ['interest_investigative'],
  };
  const unknown: CareerModuleMapping<CareerModuleFeatureMap['interest']> = {
    applicability: 'unknown',
    reviewStatus: 'approved',
    drivers: ['interest_investigative'],
    sourceReference: 'reviewed source, page 4',
    reviewRationale: 'Review confirmed the available evidence is insufficient.',
    reviewer: 'review-panel-member',
  };
  const conflicting: CareerModuleMapping<CareerModuleFeatureMap['interest']> = {
    applicability: 'conflicting',
    reviewStatus: 'approved',
    drivers: ['interest_investigative'],
    sourceReference: 'conflicting sources, page 4',
    reviewRationale: 'The evidence disagrees and needs resolution.',
    reviewer: 'review-panel-member',
  };

  assert.equal(isCareerModuleMappingEligibleForScoring('interest', approved), true);
  assert.equal(isCareerModuleMappingEligibleForScoring('interest', provisional), false);
  assert.equal(isCareerModuleMappingEligibleForScoring('interest', unknown), false);
  assert.equal(isCareerModuleMappingEligibleForScoring('interest', conflicting), false);
  assert.equal(isCareerModuleMappingEligibleForScoring('aptitude', approved), false);
});

test('invalid module identifiers fail validation and are not scoring eligible', () => {
  const validMapping = {
    applicability: 'applicable',
    reviewStatus: 'approved',
    drivers: ['interest_investigative'],
    sourceReference: 'reviewed source, page 1',
    reviewRationale: 'The mapping was validated.',
    reviewer: 'review-panel-member',
  };

  assert.doesNotThrow(() => validateCareerModuleMapping('unsupported-module', validMapping));
  assert.ok(validateCareerModuleMapping('unsupported-module', validMapping)
    .some(issue => issue.includes('supported career module')));
  assert.equal(
    isCareerModuleMappingEligibleForScoring('unsupported-module', validMapping),
    false,
  );
  assert.equal(isCareerModuleMappingEligibleForScoring(null, null), false);
});

test('legacy profiles preserve provisional metadata and explicit source conflicts without changing drivers', () => {
  assert.equal(CAREER_PROFILES.length, 60);
  for (const profile of CAREER_PROFILES) {
    if (profile.sourceNumber === 9) {
      assert.equal(profile.moduleMappings?.aptitude.applicability, 'conflicting');
    } else {
      assert.equal(profile.moduleMappings, undefined);
    }
    const mappings = getCareerProfileModuleMappings(profile);
    assert.deepEqual(mappings.interest.drivers, [
      profile.dominantInterest,
      ...profile.supportingInterests,
    ]);
    assert.deepEqual(mappings.aptitude.drivers, profile.aptitudeGates);
    assert.deepEqual(mappings.personality.drivers, profile.personalityDrivers);
    assert.deepEqual(mappings.adaptability.drivers, profile.adaptabilityDrivers);
    assert.deepEqual(mappings.softSkills.drivers, profile.softSkillDrivers);
    for (const module of CAREER_MODULE_IDS) {
      const mapping = mappings[module];
      assert.equal(
        mapping.applicability,
        profile.sourceNumber === 9 && module === 'aptitude' ? 'conflicting' : 'unknown',
      );
      assert.equal(mapping.reviewStatus, 'provisional');
      assert.equal(mapping.mappingRationale, profile.mappingRationale);
      assert.equal(isCareerModuleMappingEligibleForScoring(module, mapping), false);
    }
    if (profile.adaptabilityDrivers.length === 0) {
      assert.match(profile.adaptabilityNote, /module applicability remains unknown/i);
      assert.doesNotMatch(profile.adaptabilityNote, /module is not applied/i);
    }
  }

  const legacyProfileFingerprint = CAREER_PROFILES.map(({
    id,
    sourceNumber,
    name,
    hollandCode,
    dominantInterest,
    supportingInterests,
    aptitudeGates,
    personalityDrivers,
    adaptabilityDrivers,
    softSkillDrivers,
    adaptabilityNote,
    class10Pathways,
    typicalClass11Subjects,
    postClass12Route,
    entranceQualifications,
    educationRouteFromSource,
    mappingReviewNotes,
  }) => ({
    id,
    sourceNumber,
    name,
    hollandCode,
    dominantInterest,
    supportingInterests,
    aptitudeGates,
    personalityDrivers,
    adaptabilityDrivers,
    softSkillDrivers,
    adaptabilityNote,
    class10Pathways,
    typicalClass11Subjects,
    postClass12Route,
    entranceQualifications,
    educationRouteFromSource,
    mappingReviewNotes,
  }));
  assert.equal(
    createHash('sha256').update(JSON.stringify(legacyProfileFingerprint)).digest('hex'),
    'f85fda23bae56a4446cb283712d4c175bb41ca2d78b982ad0b95b2823fc2dc45',
  );
});
