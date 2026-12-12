import { CareerMatch } from '../types';
import { formatCareerMatchPercentage } from '../lib/reportData';

interface CareerMatchChartProps {
  careers: readonly CareerMatch[];
}

export default function CareerMatchChart({ careers }: CareerMatchChartProps) {
  if (careers.length === 0) {
    return (
      <section className="min-w-0 rounded-2xl border border-line bg-white p-5" aria-labelledby="career-match-heading">
        <h2 id="career-match-heading" className="text-lg font-semibold text-ink">Career match comparison</h2>
        <p className="mt-3 text-sm text-ink-soft">No career matches are available for this result.</p>
      </section>
    );
  }

  return (
    <section className="min-w-0 rounded-2xl border border-line bg-white p-5 sm:p-6" aria-labelledby="career-match-heading">
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-2">
        <h2 id="career-match-heading" className="min-w-0 text-lg font-semibold text-ink">Career match comparison</h2>
        <p className="text-xs text-ink-soft">Match returned by your assessment</p>
      </div>
      <ol className="mt-5 min-w-0 space-y-4">
        {careers.map(career => (
          <li key={career.id} className="min-w-0">
            <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
              <span className="min-w-0 truncate font-medium text-ink-soft">
                <span className="mr-2 text-stone-400">{String(career.rank).padStart(2, '0')}</span>
                {career.name}
              </span>
              <span className="shrink-0 font-semibold text-ink">{formatCareerMatchPercentage(career.match)}</span>
            </div>
            <div
              className="h-2.5 overflow-hidden rounded-full bg-stone-100"
              role="img"
              aria-label={`${career.name}: ${formatCareerMatchPercentage(career.match)}`}
            >
              <div
                className="h-full rounded-full bg-gold"
                style={{ width: `${career.match}%` }}
              />
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-3 flex justify-between text-[11px] text-stone-400" aria-hidden="true">
        <span>0%</span><span>25%</span><span>50%</span><span>75%</span><span>100%</span>
      </div>
    </section>
  );
}
