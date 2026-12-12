import type { ReactNode } from 'react';
import { TestId } from '../types';

interface QuestionVisualProps {
  testId: TestId;
  category?: string;
  questionId: number;
  prominent?: boolean;
}

const ink = '#141414';
const gold = '#E6B325';
const paper = '#F7F4EC';

function Frame({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 360 148" className="h-full w-full" role="img" aria-label={label}>
      <rect width="360" height="148" fill={ink} />
      <rect x="10" y="10" width="340" height="128" fill="none" stroke={gold} strokeWidth="1.25" />
      {children}
    </svg>
  );
}

function Mark({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 64 64" className="h-14 w-14" role="img" aria-label={label}>
      <rect width="64" height="64" fill={ink} />
      {children}
    </svg>
  );
}

function InterestMark({ category }: { category?: string }) {
  const label = category || 'Interest';
  const glyph = (() => {
    switch (category) {
      case 'Realistic':
        return <path d="M18 40h28M22 40V26l10-8 10 8v14M28 40v-8h8v8" fill="none" stroke={gold} strokeWidth="2" />;
      case 'Investigative':
        return <><circle cx="28" cy="28" r="10" fill="none" stroke={gold} strokeWidth="2" /><path d="M35 35l10 10" stroke={gold} strokeWidth="2" /></>;
      case 'Artistic':
        return <path d="M18 44c8-16 12-22 14-22s6 6 14 22" fill="none" stroke={gold} strokeWidth="2" />;
      case 'Social':
        return <><circle cx="24" cy="26" r="5" fill="none" stroke={gold} strokeWidth="2" /><circle cx="40" cy="26" r="5" fill="none" stroke={gold} strokeWidth="2" /><path d="M16 44c1-7 5-10 8-10s7 3 8 10M32 44c1-7 5-10 8-10s7 3 8 10" fill="none" stroke={gold} strokeWidth="2" /></>;
      case 'Enterprising':
        return <path d="M32 14l4 12h12l-10 7 4 12-10-7-10 7 4-12-10-7h12z" fill="none" stroke={gold} strokeWidth="2" />;
      default:
        return <><rect x="18" y="18" width="12" height="16" fill="none" stroke={gold} strokeWidth="2" /><rect x="34" y="18" width="12" height="16" fill="none" stroke={gold} strokeWidth="2" /><path d="M18 42h28" stroke={gold} strokeWidth="2" /></>;
    }
  })();
  return <Mark label={label}>{glyph}</Mark>;
}

function TraitMark({ category }: { category?: string }) {
  return (
    <Mark label={category || 'Trait'}>
      <path d="M14 44h36M18 44V28l14-10 14 10v16" fill="none" stroke={gold} strokeWidth="2" />
      <circle cx="32" cy="30" r="3" fill={gold} />
    </Mark>
  );
}

function SkillsArt({ id }: { id: number }) {
  if (id === 1) {
    return (
      <Frame label="Circles showing A inside B inside C">
        <circle cx="180" cy="78" r="48" fill="none" stroke={gold} strokeWidth="1.5" />
        <circle cx="180" cy="84" r="30" fill="none" stroke={paper} strokeWidth="1.5" />
        <circle cx="180" cy="90" r="14" fill={gold} />
        <text x="168" y="94" fill={ink} fontSize="12" fontFamily="Inter, sans-serif">A</text>
        <text x="214" y="78" fill={paper} fontSize="12" fontFamily="Inter, sans-serif">B</text>
        <text x="214" y="42" fill={gold} fontSize="12" fontFamily="Inter, sans-serif">C</text>
      </Frame>
    );
  }
  if (id === 4 || id === 16) {
    const nums = id === 4 ? ['2', '4', '8', '16', '?'] : ['1', '3', '6', '10', '?'];
    return (
      <Frame label={`Number sequence ${nums.join(' ')}`}>
        {nums.map((n, i) => (
          <g key={n + i}>
            <rect x={36 + i * 64} y="48" width="52" height="52" fill={i === 4 ? 'none' : paper} stroke={gold} />
            <text x={62 + i * 64} y="80" textAnchor="middle" fill={i === 4 ? gold : ink} fontSize="18" fontFamily="Inter, sans-serif">{n}</text>
          </g>
        ))}
      </Frame>
    );
  }
  if (id === 11) {
    return (
      <Frame label="Four candidate shapes and an empty tile">
        <rect x="28" y="46" width="52" height="52" fill="none" stroke={gold} strokeDasharray="4 3" />
        <text x="54" y="78" textAnchor="middle" fill={gold} fontSize="22">?</text>
        <circle cx="130" cy="72" r="18" fill="none" stroke={paper} strokeWidth="2" />
        <rect x="168" y="54" width="36" height="36" fill="none" stroke={paper} strokeWidth="2" />
        <path d="M246 90 L264 50 L282 90 Z" fill="none" stroke={paper} strokeWidth="2" />
        <path d="M312 90 l8-18 8 6 8-16 8 28z" fill="none" stroke={paper} strokeWidth="2" />
      </Frame>
    );
  }
  if (id === 12) {
    return (
      <Frame label="A 20-tooth gear driving a 40-tooth gear">
        <circle cx="130" cy="74" r="28" fill="none" stroke={gold} strokeWidth="6" strokeDasharray="5 4" />
        <circle cx="130" cy="74" r="8" fill={gold} />
        <circle cx="214" cy="78" r="42" fill="none" stroke={paper} strokeWidth="6" strokeDasharray="6 5" />
        <circle cx="214" cy="78" r="8" fill={paper} />
        <text x="130" y="128" textAnchor="middle" fill={gold} fontSize="12" fontFamily="Inter, sans-serif">20 teeth</text>
        <text x="214" y="128" textAnchor="middle" fill={paper} fontSize="12" fontFamily="Inter, sans-serif">40 teeth</text>
        <path d="M96 40h24" stroke={gold} strokeWidth="1.5" />
        <path d="M116 34l8 6-8 6" fill="none" stroke={gold} strokeWidth="1.5" />
      </Frame>
    );
  }
  if (id === 24) {
    const letters = ['Z', 'X', 'V', 'T', '?'];
    return (
      <Frame label="Letter sequence Z X V T">
        {letters.map((n, i) => (
          <g key={n + i}>
            <rect x={36 + i * 64} y="48" width="52" height="52" fill={i === 4 ? 'none' : paper} stroke={gold} />
            <text x={62 + i * 64} y="82" textAnchor="middle" fill={i === 4 ? gold : ink} fontSize="20" fontFamily="Inter, sans-serif">{n}</text>
          </g>
        ))}
      </Frame>
    );
  }
  if (id === 25) {
    return (
      <Frame label="The same block on Earth and on the Moon">
        <rect x="70" y="58" width="36" height="28" fill={gold} />
        <text x="88" y="108" textAnchor="middle" fill={paper} fontSize="12" fontFamily="Inter, sans-serif">Earth · 5 kg</text>
        <rect x="230" y="62" width="28" height="22" fill="none" stroke={gold} />
        <text x="244" y="108" textAnchor="middle" fill={gold} fontSize="12" fontFamily="Inter, sans-serif">Moon · mass?</text>
      </Frame>
    );
  }
  if (id === 30) {
    return (
      <Frame label="One kilogram of lead beside one kilogram of feathers">
        <rect x="70" y="62" width="48" height="32" fill={gold} />
        <text x="94" y="114" textAnchor="middle" fill={paper} fontSize="12" fontFamily="Inter, sans-serif">Lead · 1 kg</text>
        <path d="M230 90c8-20 28-20 36 0-10 4-26 4-36 0z" fill="none" stroke={paper} strokeWidth="2" />
        <text x="248" y="114" textAnchor="middle" fill={paper} fontSize="12" fontFamily="Inter, sans-serif">Feathers · 1 kg</text>
      </Frame>
    );
  }
  if (id === 6 || id === 18) {
    return (
      <Frame label="A vehicle moving along a measured distance">
        <path d="M40 96h280" stroke={gold} strokeWidth="2" />
        <rect x="78" y="68" width="70" height="28" fill={paper} />
        <circle cx="96" cy="98" r="8" fill={ink} stroke={gold} />
        <circle cx="132" cy="98" r="8" fill={ink} stroke={gold} />
        <text x="200" y="58" textAnchor="middle" fill={gold} fontSize="13" fontFamily="Inter, sans-serif">{id === 6 ? '60 miles · 1 hour' : '120 km · 2 hours'}</text>
      </Frame>
    );
  }
  if ([2, 8, 10, 14, 20, 22, 26, 28].includes(id)) {
    const expr: Record<number, string> = {
      2: '15% of 200',
      8: '2x + 5 = 15',
      10: '√144',
      14: '(25 × 4) / 5 + 10',
      20: '3(x − 4) = 12',
      22: '2/3 of 90',
      26: 'Heptagon',
      28: '11²',
    };
    return (
      <Frame label={expr[id]}>
        {id === 26 ? (
          <polygon points="180,36 214,50 226,84 198,114 162,114 134,84 146,50" fill="none" stroke={gold} strokeWidth="2" />
        ) : (
          <text x="180" y="86" textAnchor="middle" fill={gold} fontSize="26" fontFamily="Inter, sans-serif">{expr[id]}</text>
        )}
      </Frame>
    );
  }
  return (
    <Frame label="Reasoning prompt">
      <path d="M70 96h70l20-36 20 36h70" fill="none" stroke={gold} strokeWidth="2" />
      <circle cx="180" cy="58" r="6" fill={gold} />
    </Frame>
  );
}

function PersonalityArt({ id }: { id: number }) {
  const scenes: Record<number, ReactNode> = {
    1: (
      <>
        <rect x="150" y="58" width="60" height="36" rx="2" fill={paper} />
        <path d="M150 70h60" stroke={ink} />
        <circle cx="196" cy="80" r="4" fill={gold} />
      </>
    ),
    2: (
      <>
        <circle cx="140" cy="62" r="12" fill="none" stroke={gold} strokeWidth="2" />
        <path d="M122 108c2-16 10-24 18-24s16 8 18 24" fill="none" stroke={gold} strokeWidth="2" />
        <circle cx="210" cy="66" r="12" fill="none" stroke={paper} strokeWidth="2" />
        <path d="M192 108c2-14 10-20 18-20s16 6 18 20" fill="none" stroke={paper} strokeWidth="2" />
      </>
    ),
    3: (
      <>
        <circle cx="180" cy="74" r="32" fill="none" stroke={gold} strokeWidth="2" />
        <path d="M180 74V52M180 74l16 10" stroke={gold} strokeWidth="2" />
      </>
    ),
    4: (
      <>
        <circle cx="120" cy="70" r="16" fill="none" stroke={paper} />
        <circle cx="180" cy="70" r="16" fill="none" stroke={gold} />
        <circle cx="240" cy="70" r="16" fill="none" stroke={paper} />
      </>
    ),
    11: (
      <>
        <path d="M120 108V48h80v60" fill="none" stroke={gold} strokeWidth="2" />
        <path d="M150 108V72h24v36" fill="none" stroke={paper} strokeWidth="2" />
      </>
    ),
    12: (
      <>
        <rect x="146" y="50" width="68" height="48" fill="none" stroke={gold} strokeWidth="2" />
        <path d="M164 50v-8a16 16 0 0 1 32 0v8" fill="none" stroke={paper} strokeWidth="2" />
      </>
    ),
    18: (
      <>
        <path d="M130 100h100l-16-28H146z" fill="none" stroke={gold} strokeWidth="2" />
        <circle cx="180" cy="56" r="12" fill={paper} />
      </>
    ),
    22: (
      <>
        <rect x="110" y="70" width="140" height="12" fill={gold} />
        <rect x="130" y="48" width="28" height="22" fill="none" stroke={paper} />
        <rect x="168" y="42" width="36" height="28" fill="none" stroke={paper} />
      </>
    ),
    25: (
      <>
        <path d="M80 90h80l40-36 40 20 40-28" fill="none" stroke={gold} strokeWidth="2" />
        <circle cx="200" cy="54" r="5" fill={paper} />
      </>
    ),
  };

  const fallback = (
    <>
      <path d="M80 100c40-50 70-50 100 0 30-40 60-40 100 0" fill="none" stroke={gold} strokeWidth="2" />
      <circle cx="180" cy="58" r="8" fill={paper} />
    </>
  );

  return (
    <Frame label="Scenario illustration">
      {scenes[id] || scenes[id > 15 ? 25 : 4] || fallback}
    </Frame>
  );
}

export default function QuestionVisual({ testId, category, questionId, prominent }: QuestionVisualProps) {
  if (testId === 'skills') {
    return (
      <div className={prominent ? 'h-full w-full' : 'h-28 w-full sm:h-32'}>
        <SkillsArt id={questionId} />
      </div>
    );
  }

  if (testId === 'personality') {
    return (
      <div className={prominent ? 'h-full w-full' : 'h-28 w-full sm:h-32'}>
        <PersonalityArt id={questionId} />
      </div>
    );
  }

  if (testId === 'interest') {
    return <InterestMark category={category} />;
  }

  return <TraitMark category={category} />;
}
