import { CareerMatch } from '../types';
import { CAREER_PROFILES, CareerProfile } from './careerProfiles';
import { CAREER_STARTER_CARDS, CareerStarterCard } from './careerStarterCards.data';

export { CAREER_STARTER_CARDS };
export type { CareerStarterCard };

const cardsBySourceNumber = new Map<number, CareerStarterCard>(
  CAREER_STARTER_CARDS.map(card => [card.sourceNumber, card] as const),
);
const profilesById = new Map<string, CareerProfile>(
  CAREER_PROFILES.map(profile => [profile.id, profile]),
);

export function getCareerStarterCardByCareerId(
  careerId: string | null | undefined,
): CareerStarterCard | undefined {
  if (!careerId) return undefined;
  const profile = profilesById.get(careerId);
  return profile ? cardsBySourceNumber.get(profile.sourceNumber) : undefined;
}

export function getCareerStarterCardForCareer(
  career: Pick<CareerMatch, 'id' | 'sourceNumber'>,
): CareerStarterCard | undefined {
  const profile = profilesById.get(career.id);
  if (!profile || profile.sourceNumber !== career.sourceNumber) return undefined;
  return cardsBySourceNumber.get(profile.sourceNumber);
}

export function getBeginnerLearningSteps(value: string): string[] {
  const text = value.trim();
  if (!text) return [];

  const markers = [...text.matchAll(/(?:^|\s)([1-3])\)\s*/g)];
  if (markers.length === 0) return [text];

  return markers.map((marker, index) => {
    const start = (marker.index ?? 0) + marker[0].length;
    const end = markers[index + 1]?.index ?? text.length;
    return text.slice(start, end).trim();
  }).filter(Boolean);
}

export function splitCareerStarterList(value: string, separator: 'lines' | 'semicolons' = 'lines'): string[] {
  if (!value.trim()) return [];
  const entries = separator === 'lines' ? value.split(/\r?\n/) : value.split(';');
  return entries
    .map(entry => entry.replace(/^\s*[•●·-]\s*/, '').trim())
    .filter(Boolean);
}
