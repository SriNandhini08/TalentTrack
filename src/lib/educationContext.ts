import { EducationContext } from '../types';
import { CLASS12_SUBJECT_OPTIONS } from './careerPathwayData';

export const EDUCATION_CONTEXT_STORAGE_KEY = 'talenttrack_education_context';

const VALID_SUBJECTS = new Set<string>(CLASS12_SUBJECT_OPTIONS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseEducationContext(value: unknown): EducationContext | undefined {
  if (value === undefined || value === null) return undefined;
  if (!isRecord(value)) {
    throw new Error('Education context must be an object.');
  }

  const candidate = value;
  const stage = candidate.stage;
  if (stage !== 'class10' && stage !== 'class12' && stage !== 'unspecified') {
    throw new Error('Education stage must be Class 10, Class 12, or unspecified.');
  }
  if (!Array.isArray(candidate.class12Subjects)) {
    throw new Error('Class 12 subjects must be provided as a list.');
  }
  const subjects: string[] = [];
  for (const subject of candidate.class12Subjects) {
    if (typeof subject !== 'string' || !VALID_SUBJECTS.has(subject)) {
      throw new Error('Class 12 subjects contain an unsupported value.');
    }
    subjects.push(subject);
  }
  if (candidate.vocationalQualification !== undefined && typeof candidate.vocationalQualification !== 'boolean') {
    throw new Error('Vocational qualification must be a boolean value.');
  }
  if (stage !== 'class12' && subjects.length > 0) {
    throw new Error('Class 12 subjects can only be supplied for a Class 12 profile.');
  }

  return {
    stage,
    class12Subjects: [...new Set(subjects)],
    ...(typeof candidate.vocationalQualification === 'boolean'
      ? { vocationalQualification: candidate.vocationalQualification }
      : {}),
  };
}

export function saveEducationContext(context: EducationContext): void {
  const validated = parseEducationContext(context);
  if (!validated) throw new Error('Education context is required.');
  localStorage.setItem(EDUCATION_CONTEXT_STORAGE_KEY, JSON.stringify(validated));
}

export function loadEducationContext(): EducationContext | undefined {
  const serialized = localStorage.getItem(EDUCATION_CONTEXT_STORAGE_KEY);
  if (serialized === null) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(serialized);
  } catch {
    throw new Error('Saved education context is invalid. Update your education details and try again.');
  }
  return parseEducationContext(value);
}
