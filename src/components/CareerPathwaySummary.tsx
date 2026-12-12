import { CareerPathwayRecommendations, EducationContext } from '../types';

interface CareerPathwaySummaryProps {
  educationContext?: EducationContext;
  recommendations?: CareerPathwayRecommendations;
}

export default function CareerPathwaySummary({
  educationContext,
  recommendations,
}: CareerPathwaySummaryProps) {
  if (!educationContext || educationContext.stage === 'unspecified' || !recommendations) return null;

  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6" aria-labelledby="education-pathways-heading">
      <h2 id="education-pathways-heading" className="text-xl font-semibold text-ink">
        {educationContext.stage === 'class10' ? 'Class 10 pathway options' : 'Class 12 route check'}
      </h2>
      <p className="mt-2 text-sm leading-relaxed text-ink-soft">{recommendations.message}</p>
      {educationContext.stage === 'class10' ? (
        recommendations.pathways.length > 0 ? (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {recommendations.pathways.map(pathway => (
              <article key={pathway.id} className="rounded-xl border border-line bg-paper p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">
                  Option {pathway.rank} · {pathway.id}
                </p>
                <h3 className="mt-1 font-semibold text-ink">{pathway.name}</h3>
                <p className="mt-1 text-sm text-ink-soft">Provisional pathway alignment: {pathway.score.toFixed(1)}/100</p>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{pathway.explanation}</p>
                <p className="mt-2 text-xs text-ink-soft">Typical subjects: {pathway.typicalSubjects.join(', ')}.</p>
                {pathway.sharedCareerNames.length > 0 && (
                  <p className="mt-2 text-xs text-ink-soft">Some careers remain open across close options: {pathway.sharedCareerNames.join(', ')}.</p>
                )}
              </article>
            ))}
          </div>
        ) : null
      ) : (
        <div className="mt-4">
          {recommendations.class12OpenPathways.length > 0 ? (
            <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
              {recommendations.class12OpenPathways.map(pathway => (
                <li key={pathway.id}>{pathway.name} ({pathway.id})</li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-ink-soft">
              No source-defined pathway could be matched to the selected subjects. Career suggestions remain visible as exploratory options.
            </p>
          )}
        </div>
      )}
      <p className="mt-3 text-xs leading-relaxed text-ink-soft">
        Pathways are options for discussion, not admissions or eligibility decisions. Check current rules with the relevant official institution or authority.
      </p>
    </section>
  );
}
