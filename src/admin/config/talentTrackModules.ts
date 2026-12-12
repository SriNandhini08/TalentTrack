/**
 * TalentTrack Assessment Module Registry
 * ---------------------------------------------------------------------------
 * Mirrors the assessment module order and names used by the TalentTrack app.
 */

export interface TalentTrackModuleDefinition {
  moduleNumber: 1 | 2 | 3 | 4 | 5;
  name: string;
  isHostDefined?: boolean;
}

export const DEFAULT_TALENTTRACK_MODULES: TalentTrackModuleDefinition[] = [
  { moduleNumber: 1, name: 'Interest Assessment' },
  { moduleNumber: 2, name: 'Skills & Aptitude' },
  { moduleNumber: 3, name: 'Personality Assessment' },
  { moduleNumber: 4, name: 'Adaptability Assessment' },
  { moduleNumber: 5, name: 'Working with People' },
];

export const ATTEMPT_POLICY = {
  DEFAULT_ALLOWED_ATTEMPTS: 1,
  MAX_ALLOWED_ATTEMPTS: 5,
} as const;
