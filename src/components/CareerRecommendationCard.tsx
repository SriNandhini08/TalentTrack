import { CareerMatch } from '../types';

interface CareerRecommendationCardProps {
  career: CareerMatch;
}

export default function CareerRecommendationCard({ career }: CareerRecommendationCardProps) {
  const developmentAreas = [
    ...career.gapAnalysis.aptitudeGaps,
    ...career.gapAnalysis.personalityDevelopment,
    ...career.gapAnalysis.adaptabilityOpportunities,
    ...career.gapAnalysis.softSkillDevelopment,
  ].slice(0, 3);
  const strengths = career.gapAnalysis.currentStrengths.slice(0, 3);

  return (
    <article className="rounded-2xl border border-line bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
            #{career.rank} · {career.clusterName}
          </p>
          <h3 className="mt-1 text-xl font-semibold text-ink">{career.name}</h3>
          <p className="mt-1 text-xs text-ink-soft">Holland code: {career.hollandCode}</p>
        </div>
        <div className="text-right">
          <p className="text-2xl font-bold text-ink">{career.match}%</p>
          <p className="text-xs font-semibold text-amber-800">Explore</p>
        </div>
      </div>

      <p className="mt-3 text-sm leading-relaxed text-ink-soft">{career.description}</p>

      <div className="mt-4">
        <h4 className="text-sm font-semibold text-ink">Why this is a match</h4>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ink-soft">
          {career.reasons.slice(0, 2).map(reason => <li key={reason}>{reason}</li>)}
        </ul>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div>
          <h4 className="text-sm font-semibold text-ink">Relevant strengths</h4>
          {strengths.length > 0 ? (
            <ul className="mt-2 space-y-1 text-sm text-ink-soft">
              {strengths.map(item => (
                <li key={item.feature}>{item.dimension}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">No mapped strength stands out clearly.</p>
          )}
        </div>
        <div>
          <h4 className="text-sm font-semibold text-ink">Areas to develop</h4>
          {developmentAreas.length > 0 ? (
            <ul className="mt-2 space-y-2 text-sm text-ink-soft">
              {developmentAreas.map(item => (
                <li key={item.feature}>
                  <strong className="text-ink">{item.dimension}</strong>
                  <p className="mt-1">{item.developmentAction}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-soft">No specific development area is highlighted.</p>
          )}
        </div>
      </div>

      <div className="mt-4">
        <h4 className="text-sm font-semibold text-ink">Ways to explore</h4>
        <p className="mt-1 text-sm text-ink-soft">
          {[...career.developmentActivities, ...career.practicalProjects].slice(0, 2).join(' ') ||
            'Talk to a career counsellor and try a relevant introductory project.'}
        </p>
      </div>
    </article>
  );
}
