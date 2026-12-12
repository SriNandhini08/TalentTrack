import { TestId } from '../types';

const BASE = '/question-assets';

const pad = (n: number) => String(n).padStart(2, '0');

/** Interest art is grouped in RIASEC blocks of five, not in question order. */
const INTEREST_POOL: Record<string, number[]> = {
  Realistic: [1, 2, 3, 4, 5],
  Investigative: [6, 7, 8, 9, 10],
  Artistic: [11, 12, 13, 14, 15],
  Social: [16, 17, 18, 19, 20],
  Enterprising: [21, 22, 23, 24, 25],
  Conventional: [26, 27, 28, 29, 30],
};

/**
 * Aptitude files chosen because the illustration matches the item type.
 * Diagrams that would invent a different puzzle are not used.
 * Question 26 (heptagon) has no fitting diagram in the pack.
 */
const SKILLS_FILES: Record<number, { file: string; diagram: boolean }> = {
  1: { file: 'aptitude/logical/q02.svg', diagram: false },
  2: { file: 'aptitude/numerical/q02.svg', diagram: false },
  3: { file: 'aptitude/verbal/q01.svg', diagram: false },
  4: { file: 'aptitude/logical/q05.svg', diagram: false },
  5: { file: 'aptitude/verbal/q01.svg', diagram: false },
  11: { file: 'aptitude/spatial/spatial-02-matrix.svg', diagram: true },
  12: { file: 'aptitude/mechanical/mechanical-01-gears.svg', diagram: true },
  13: { file: 'aptitude/logical/q02.svg', diagram: false },
  15: { file: 'aptitude/verbal/q01.svg', diagram: false },
  16: { file: 'aptitude/logical/q05.svg', diagram: false },
  17: { file: 'aptitude/verbal/q01.svg', diagram: false },
  19: { file: 'aptitude/logical/q02.svg', diagram: false },
  21: { file: 'aptitude/verbal/q03.svg', diagram: false },
  23: { file: 'aptitude/verbal/q01.svg', diagram: false },
  24: { file: 'aptitude/logical/q03.svg', diagram: false },
  29: { file: 'aptitude/logical/q02.svg', diagram: false },
  27: { file: 'aptitude/verbal/q04.svg', diagram: false },
  22: { file: 'aptitude/numerical/q04.svg', diagram: false },
};

const ADAPT_CATEGORIES = [
  'Learning Agility', 'Flexibility', 'Resilience', 'Growth Mindset', 'Flexibility', 'Flexibility', 'Growth Mindset', 'Growth Mindset', 'Resilience', 'Resilience',
  'Flexibility', 'Flexibility', 'Growth Mindset', 'Flexibility', 'Learning Agility', 'Resilience', 'Growth Mindset', 'Flexibility', 'Learning Agility', 'Resilience',
  'Growth Mindset', 'Learning Agility', 'Flexibility', 'Flexibility', 'Growth Mindset', 'Resilience', 'Resilience', 'Learning Agility', 'Learning Agility', 'Resilience',
];

const SOFT_CATEGORIES = [
  'Communication', 'Communication', 'Teamwork', 'Teamwork', 'Leadership', 'Emotional Intelligence', 'Emotional Intelligence', 'Leadership', 'Communication', 'Emotional Intelligence',
  'Communication', 'Leadership', 'Leadership', 'Emotional Intelligence', 'Emotional Intelligence', 'Teamwork', 'Leadership', 'Emotional Intelligence', 'Communication', 'Leadership',
  'Emotional Intelligence', 'Teamwork', 'Leadership', 'Communication', 'Teamwork', 'Communication', 'Emotional Intelligence', 'Teamwork', 'Emotional Intelligence', 'Teamwork',
];

const ADAPT_POOL: Record<string, number[]> = {
  'Learning Agility': [2, 7, 12, 17, 22, 27],
  Flexibility: [1, 6, 11, 16, 21, 26],
  Resilience: [3, 8, 13, 18, 23, 28],
  'Growth Mindset': [5, 10, 15, 20, 25, 30, 4, 9, 14, 19, 24, 29],
};

const SOFT_POOL: Record<string, number[]> = {
  Communication: [1, 6, 11, 16, 21, 26],
  Teamwork: [2, 7, 12, 17, 22, 27],
  Leadership: [5, 10, 15, 20, 25, 30],
  'Emotional Intelligence': [4, 9, 14, 19, 24, 29, 3, 8, 13, 18, 23, 28],
};

function byCategory(categories: string[], pools: Record<string, number[]>, folder: string) {
  const seen: Record<string, number> = {};
  const map: Record<number, string> = {};
  categories.forEach((category, index) => {
    const pool = pools[category];
    if (!pool) return;
    const turn = seen[category] || 0;
    seen[category] = turn + 1;
    map[index + 1] = `${BASE}/${folder}/q${pad(pool[turn % pool.length])}.svg`;
  });
  return map;
}

const ADAPT_FILES = byCategory(ADAPT_CATEGORIES, ADAPT_POOL, 'adaptability');
const SOFT_FILES = byCategory(SOFT_CATEGORIES, SOFT_POOL, 'soft-skills');

export interface QuestionArt {
  src: string;
  diagram: boolean;
  alt: string;
}

function imageSource(image: string) {
  const normalized = image.trim().replace(/\\/g, '/').replace(/^\.\/+/, '');
  if (normalized.startsWith('/')) return normalized;

  return `${BASE}/${normalized.replace(/^(?:public\/)?(?:question-assets\/)?/, '')}`;
}

export function questionArt(testId: TestId, id: number, category?: string, image?: string): QuestionArt | null {
  if (image?.trim()) {
    const src = imageSource(image);
    const diagram = /(?:^|\/)(?:spatial|mechanical)(?:\/|[-_])|diagram/i.test(src);
    return {
      src,
      diagram,
      alt: `${category || 'Assessment'} question illustration`,
    };
  }

  if (testId === 'interest' && category && INTEREST_POOL[category]) {
    const slot = (id - 1) % INTEREST_POOL[category].length;
    const file = INTEREST_POOL[category][slot];
    if (!file) return null;
    return {
      src: `${BASE}/interest/q${pad(file)}.svg`,
      diagram: false,
      alt: `${category} interest illustration`,
    };
  }

  if (testId === 'skills') {
    const hit = SKILLS_FILES[id];
    if (!hit) return null;
    return {
      src: `${BASE}/${hit.file}`,
      diagram: hit.diagram,
      alt: category ? `${category} question diagram` : 'Question diagram',
    };
  }

  if (testId === 'adaptability') {
    const src = ADAPT_FILES[id];
    return src ? { src, diagram: false, alt: `${category || 'Adaptability'} illustration` } : null;
  }

  if (testId === 'soft-skills') {
    const src = SOFT_FILES[id];
    return src ? { src, diagram: false, alt: `${category || 'Soft skill'} illustration` } : null;
  }

  return null;
}

export const ATLAS = {
  guide: `${BASE}/gamified/character/guide-character.svg`,
  opening: `${BASE}/gamified/opening/opening.svg`,
  finale: `${BASE}/gamified/finale/finale.svg`,
  chapters: {
    interest: `${BASE}/gamified/chapters/chapter-2.svg`,
    skills: `${BASE}/gamified/chapters/chapter-3.svg`,
    personality: `${BASE}/gamified/chapters/chapter-4.svg`,
    adaptability: `${BASE}/gamified/chapters/chapter-5.svg`,
    'soft-skills': `${BASE}/gamified/chapters/chapter-6.svg`,
    revealed: `${BASE}/gamified/chapters/chapter-7.svg`,
    atlas: `${BASE}/gamified/chapters/chapter-1.svg`,
  } as Record<string, string>,
};
