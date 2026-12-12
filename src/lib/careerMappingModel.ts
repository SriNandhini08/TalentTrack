import {
  ASSESSMENT_FEATURE_ORDER,
  AssessmentFeature,
} from '../types';
import type { CareerProfile } from './careerProfiles';

export const CAREER_MODULE_IDS = [
  'interest',
  'aptitude',
  'personality',
  'adaptability',
  'softSkills',
] as const;

export type CareerModuleId = typeof CAREER_MODULE_IDS[number];

export const CAREER_MAPPING_APPLICABILITY_VALUES = [
  'applicable',
  'not_applicable',
  'unknown',
  'conflicting',
] as const;

export type CareerMappingApplicability = typeof CAREER_MAPPING_APPLICABILITY_VALUES[number];

export const CAREER_MAPPING_REVIEW_STATUSES = [
  'provisional',
  'reviewed',
  'approved',
] as const;

export type CareerMappingReviewStatus = typeof CAREER_MAPPING_REVIEW_STATUSES[number];

type FeatureForPrefix<Prefix extends string> = Extract<AssessmentFeature, `${Prefix}_${string}`>;

export interface CareerModuleFeatureMap {
  interest: FeatureForPrefix<'interest'>;
  aptitude: FeatureForPrefix<'aptitude'>;
  personality: FeatureForPrefix<'personality'>;
  adaptability: FeatureForPrefix<'adaptability'>;
  softSkills: FeatureForPrefix<'soft'>;
}

type CareerMappingReviewMetadata =
  | {
    reviewStatus: 'provisional' | 'reviewed';
    sourceReference?: string;
    reviewer?: string;
    reviewNotes?: readonly string[];
    reviewRationale?: string;
  }
  | {
    reviewStatus: 'approved';
    sourceReference: string;
    reviewRationale: string;
    reviewer: string;
    reviewNotes?: readonly string[];
  };

type CareerModuleApplicabilityMetadata<TFeature extends AssessmentFeature> =
  | {
    applicability: 'applicable';
    drivers: readonly [TFeature, ...TFeature[]];
  }
  | {
    applicability: 'not_applicable';
    drivers: readonly [];
  }
  | {
    applicability: 'unknown' | 'conflicting';
    drivers: readonly TFeature[];
  };

export type CareerModuleMapping<TFeature extends AssessmentFeature> =
  CareerMappingReviewMetadata
  & CareerModuleApplicabilityMetadata<TFeature>
  & { mappingRationale?: string };

export type CareerProfileModuleMappings = {
  [Module in CareerModuleId]: CareerModuleMapping<CareerModuleFeatureMap[Module]>;
};

const MODULE_FEATURE_PREFIXES: Readonly<Record<CareerModuleId, string>> = {
  interest: 'interest_',
  aptitude: 'aptitude_',
  personality: 'personality_',
  adaptability: 'adaptability_',
  softSkills: 'soft_',
};

const VALID_ASSESSMENT_FEATURES: ReadonlySet<string> = new Set(ASSESSMENT_FEATURE_ORDER);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function includesValue<T extends string>(values: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && values.some(candidate => candidate === value);
}

export function validateCareerModuleMapping(
  module: unknown,
  mapping: unknown,
): readonly string[] {
  if (!includesValue(CAREER_MODULE_IDS, module)) {
    return ['Module must be a supported career module.'];
  }
  if (!isRecord(mapping)) return ['Mapping must be an object.'];

  const issues: string[] = [];
  const applicability = mapping.applicability;
  const reviewStatus = mapping.reviewStatus;
  const drivers = mapping.drivers;

  if (!includesValue(CAREER_MAPPING_APPLICABILITY_VALUES, applicability)) {
    issues.push('Applicability must be a supported value.');
  }
  if (!includesValue(CAREER_MAPPING_REVIEW_STATUSES, reviewStatus)) {
    issues.push('Review status must be a supported value.');
  }

  if (!Array.isArray(drivers)) {
    issues.push('Drivers must be an array.');
  } else {
    if (applicability === 'applicable' && drivers.length === 0) {
      issues.push('Applicable mappings require at least one driver.');
    }
    if (applicability === 'not_applicable' && drivers.length > 0) {
      issues.push('Not-applicable mappings cannot contain scoring drivers.');
    }
    for (const driver of drivers) {
      if (typeof driver !== 'string' || !VALID_ASSESSMENT_FEATURES.has(driver)) {
        issues.push(`Driver "${String(driver)}" is not a valid assessment feature.`);
      } else if (!driver.startsWith(MODULE_FEATURE_PREFIXES[module])) {
        issues.push(`Driver "${driver}" does not belong to the ${module} module.`);
      }
    }
  }

  if (reviewStatus === 'approved') {
    if (typeof mapping.sourceReference !== 'string' || mapping.sourceReference.trim() === '') {
      issues.push('Approved mappings require a source reference.');
    }
    if (typeof mapping.reviewRationale !== 'string' || mapping.reviewRationale.trim() === '') {
      issues.push('Approved mappings require a review rationale.');
    }
    if (typeof mapping.reviewer !== 'string' || mapping.reviewer.trim() === '') {
      issues.push('Approved mappings require a reviewer identity.');
    }
  }

  return issues;
}

export function isCareerModuleMappingEligibleForScoring(
  module: unknown,
  mapping: unknown,
): boolean {
  if (validateCareerModuleMapping(module, mapping).length > 0 || !isRecord(mapping)) {
    return false;
  }
  return mapping.applicability === 'applicable' && mapping.reviewStatus === 'approved';
}

type InterestFeature = CareerModuleFeatureMap['interest'];
type AptitudeFeature = CareerModuleFeatureMap['aptitude'];
type PersonalityFeature = CareerModuleFeatureMap['personality'];
type AdaptabilityFeature = CareerModuleFeatureMap['adaptability'];
type SoftSkillFeature = CareerModuleFeatureMap['softSkills'];

function isInterestFeature(feature: AssessmentFeature): feature is InterestFeature {
  return feature.startsWith('interest_');
}

function isAptitudeFeature(feature: AssessmentFeature): feature is AptitudeFeature {
  return feature.startsWith('aptitude_');
}

function isPersonalityFeature(feature: AssessmentFeature): feature is PersonalityFeature {
  return feature.startsWith('personality_');
}

function isAdaptabilityFeature(feature: AssessmentFeature): feature is AdaptabilityFeature {
  return feature.startsWith('adaptability_');
}

function isSoftSkillFeature(feature: AssessmentFeature): feature is SoftSkillFeature {
  return feature.startsWith('soft_');
}

function retainModuleDrivers<Feature extends AssessmentFeature>(
  module: CareerModuleId,
  drivers: readonly AssessmentFeature[],
  isModuleFeature: (feature: AssessmentFeature) => feature is Feature,
): readonly Feature[] {
  if (drivers.some(feature => !isModuleFeature(feature))) {
    throw new Error(`Legacy ${module} drivers contain a feature from another module.`);
  }
  return drivers.filter(isModuleFeature);
}

function legacyUnknownMapping<Feature extends AssessmentFeature>(
  profile: CareerProfile,
  drivers: readonly Feature[],
): CareerModuleMapping<Feature> {
  return {
    applicability: 'unknown',
    reviewStatus: 'provisional',
    drivers,
    sourceReference: `${profile.sourceDocument} (page ${profile.sourcePage})`,
    reviewNotes: profile.mappingReviewNotes,
    mappingRationale: profile.mappingRationale,
  };
}

export function getCareerProfileModuleMappings(
  profile: CareerProfile,
): CareerProfileModuleMappings {
  if (profile.moduleMappings) return profile.moduleMappings;

  return {
    interest: legacyUnknownMapping(
      profile,
      retainModuleDrivers(
        'interest',
        [profile.dominantInterest, ...profile.supportingInterests],
        isInterestFeature,
      ),
    ),
    aptitude: legacyUnknownMapping(
      profile,
      retainModuleDrivers('aptitude', profile.aptitudeGates, isAptitudeFeature),
    ),
    personality: legacyUnknownMapping(
      profile,
      retainModuleDrivers('personality', profile.personalityDrivers, isPersonalityFeature),
    ),
    adaptability: legacyUnknownMapping(
      profile,
      retainModuleDrivers('adaptability', profile.adaptabilityDrivers, isAdaptabilityFeature),
    ),
    softSkills: legacyUnknownMapping(
      profile,
      retainModuleDrivers('softSkills', profile.softSkillDrivers, isSoftSkillFeature),
    ),
  };
}
