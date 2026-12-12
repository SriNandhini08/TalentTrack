import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { CareerMatch } from '../types';
import { formatCareerMatchPercentage } from '../lib/reportData';

interface CareerResultCardProps {
  career: CareerMatch;
}

export default function CareerResultCard({ career }: CareerResultCardProps) {
  const careerName = career.name.trim() ? career.name : 'Career name unavailable';
  const careerDescription = career.description.trim()
    ? career.description
    : 'Description unavailable for this career.';
  const routeLabels = {
    listed_route_matches_subjects: 'Listed route matches subjects',
    additional_qualification: 'Additional qualification may be needed',
    not_listed_for_subjects: 'Not listed for selected subjects',
    verify: 'Verify current subject requirements',
  } as const;

  return (
    <Link
      to={`/career/${encodeURIComponent(career.id)}`}
      className="group flex items-start gap-4 rounded-2xl border border-line bg-white p-4 shadow-sm transition hover:border-gold-deep hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-gold-deep sm:p-5"
      aria-label={`View details for ${careerName}, ranked ${career.rank}, match ${formatCareerMatchPercentage(career.match)}`}
    >
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold-soft text-sm font-bold text-ink">
        {String(career.rank).padStart(2, '0')}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <span className="font-semibold text-slate-900">{careerName}</span>
          <span className="text-sm font-bold text-ink">{formatCareerMatchPercentage(career.match)}</span>
        </span>
        <span className="mt-1 block line-clamp-2 text-sm leading-relaxed text-slate-600">{careerDescription}</span>
        {career.routeStatus && (
          <span className="mt-3 block rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-ink">
            <strong>{routeLabels[career.routeStatus.status]}.</strong> {career.routeStatus.explanation}
          </span>
        )}
        <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-stone-100">
          <span className="block h-full rounded-full bg-gold" style={{ width: `${career.match}%` }} />
        </span>
        <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-ink">
          View career details <ArrowUpRight className="h-3.5 w-3.5" />
        </span>
      </span>
    </Link>
  );
}
