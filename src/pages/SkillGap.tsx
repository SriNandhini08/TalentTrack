import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { AssessmentResultLoadState, UserSession } from '../types';
import {
  getCanonicalCareerRecommendations,
  getCareerLearningRoadmap,
  getCareerSkillGapData,
  getRecommendedCareerById,
  getResultDisplayMessage,
  getResultDisplayState,
} from '../lib/reportData';
import {
  getBeginnerLearningSteps,
  getCareerStarterCardByCareerId,
  splitCareerStarterList,
} from '../lib/careerStarterCards';

interface SkillGapProps {
  session: UserSession | null;
  resultLoadState: AssessmentResultLoadState;
}

export default function SkillGap({ session, resultLoadState }: SkillGapProps) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const displayState = getResultDisplayState(session?.results, resultLoadState);
  const careers = getCanonicalCareerRecommendations(session?.results);
  const requestedCareerId = searchParams.get('career');
  const selectedCareer = requestedCareerId
    ? getRecommendedCareerById(careers, requestedCareerId)
    : careers[0];
  const skillGap = selectedCareer ? getCareerSkillGapData(selectedCareer) : undefined;
  const roadmap = selectedCareer ? getCareerLearningRoadmap(selectedCareer) : undefined;
  const starterCard = selectedCareer ? getCareerStarterCardByCareerId(selectedCareer.id) : undefined;
  const learningSteps = starterCard ? getBeginnerLearningSteps(starterCard.beginnerLearningPath) : [];
  const freeTools = starterCard ? splitCareerStarterList(starterCard.freeTools, 'semicolons') : [];

  const changeCareer = (careerId: string) => setSearchParams({ career: careerId });

  return (
    <div className="min-h-screen bg-paper pb-14">
      <header className="border-b border-line bg-white">
        <div className="mx-auto max-w-5xl px-5 py-6 sm:px-8 sm:py-8">
          <button onClick={() => navigate('/results')} className="mb-4 inline-flex items-center gap-2 text-sm font-semibold text-ink hover:text-gold-deep">
            <ArrowLeft className="h-4 w-4" /> Back to Results
          </button>
          <h1 className="text-3xl font-semibold tracking-tight text-ink">Skill Gap & Learning Plan</h1>
          <p className="mt-2 text-sm text-ink-soft">Explore the skills and next steps for a recommended career.</p>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-5 px-5 py-6 sm:px-8 sm:py-8" aria-live="polite">
        {displayState !== 'available' ? (
          <section className="rounded-2xl border border-line bg-white p-6" role="status">
            <h2 className="text-xl font-semibold text-ink">Assessment result unavailable</h2>
            <p className="mt-2 text-sm text-ink-soft">{getResultDisplayMessage(displayState)}</p>
          </section>
        ) : careers.length === 0 ? (
          <section className="rounded-2xl border border-line bg-white p-6" role="status">
            <h2 className="text-xl font-semibold text-ink">No career-specific data available</h2>
            <p className="mt-2 text-sm text-ink-soft">This assessment has no recommended careers to use for a skill-gap view.</p>
          </section>
        ) : !selectedCareer || !skillGap || !roadmap ? (
          <section className="rounded-2xl border border-line bg-white p-6" role="status">
            <h2 className="text-xl font-semibold text-ink">That career is not in this result</h2>
            <p className="mt-2 text-sm text-ink-soft">Choose a career from your Top Results to view its skill information.</p>
            <button onClick={() => navigate('/results')} className="mt-4 rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white">
              Back to Results
            </button>
          </section>
        ) : (
          <>
            <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
              <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
                <div>
                  <p className="text-sm font-semibold text-gold-deep">#{String(selectedCareer.rank).padStart(2, '0')} · {selectedCareer.clusterName}</p>
                  <h2 className="mt-1 text-2xl font-semibold text-ink">{selectedCareer.name}</h2>
                </div>
                <label className="block text-sm font-medium text-ink sm:min-w-72">
                  Recommended career
                  <select
                    value={selectedCareer.id}
                    onChange={event => changeCareer(event.target.value)}
                    className="mt-1.5 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-ink focus:border-gold-deep focus:outline-none focus:ring-2 focus:ring-amber-100"
                  >
                    {careers.map(career => (
                      <option key={career.id} value={career.id}>
                        {String(career.rank).padStart(2, '0')} · {career.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            </section>

            <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
              <h2 className="text-xl font-semibold text-ink">Skills assessed for this career</h2>
              <p className="mt-1 text-sm text-ink-soft">Current levels appear only where this assessment returned mapped evidence.</p>
              {skillGap.relevantDimensions.length > 0 ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {skillGap.relevantDimensions.map(item => (
                    <article key={item.feature} className="rounded-xl bg-stone-50 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <h3 className="font-medium text-ink">{item.dimension}</h3>
                        <span className="shrink-0 text-sm font-semibold text-ink">{item.score}/100</span>
                      </div>
                      <p className="mt-1 text-xs text-ink-soft">{item.relativeStanding.replaceAll('_', ' ')}</p>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-ink-soft">Mapped skill evidence is unavailable for this career.</p>
              )}
            </section>

            <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-xl font-semibold text-ink">Development areas</h2>
                <p className="text-sm text-ink-soft">Overall priority: <strong>{selectedCareer.gapAnalysis.priority}</strong></p>
              </div>
              {skillGap.developmentAreas.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {skillGap.developmentAreas.map(item => (
                    <article key={item.feature} className="rounded-xl border border-stone-100 p-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="font-semibold text-ink">{item.dimension}</h3>
                        <span className="text-xs text-ink-soft">Current mapped indicator: {item.score}/100</span>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-ink-soft">{item.developmentAction}</p>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-ink-soft">No specific development area is available for this career.</p>
              )}
            </section>

            <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
              <h2 className="text-xl font-semibold text-ink">Learning roadmap</h2>
              {starterCard?.streamRoute ? (
                <p className="mt-3 text-sm text-ink-soft">
                  <strong className="text-ink">Stream / route:</strong> {starterCard.streamRoute}
                </p>
              ) : (
                <p className="mt-3 text-sm text-ink-soft">Stream / route: Information not available</p>
              )}
              <h3 className="mt-5 text-sm font-semibold text-ink">Beginner learning path</h3>
              {learningSteps.length > 0 ? (
                <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-soft">
                  {learningSteps.map((step, index) => (
                    <li key={`${index}-${step}`}>{step}</li>
                  ))}
                </ol>
              ) : (
                <p className="mt-2 text-sm text-ink-soft">Information not available</p>
              )}
              <h3 className="mt-5 text-sm font-semibold text-ink">Free tools for beginners</h3>
              {freeTools.length > 0 ? (
                <ul className="mt-2 list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-soft">
                  {freeTools.map((tool, index) => (
                    <li key={`${index}-${tool}`}>{tool}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-ink-soft">Information not available</p>
              )}
              {starterCard?.firstStep && (
                <div className="mt-5 rounded-xl bg-gold-soft p-4">
                  <h3 className="text-sm font-semibold text-ink">Your first step</h3>
                  <p className="mt-1 text-sm leading-relaxed text-ink">{starterCard.firstStep}</p>
                </div>
              )}
              {roadmap?.resource && (
                <a href={roadmap.resource.url} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-ink hover:text-gold-deep hover:underline">
                  Suggested external roadmap: {roadmap.resource.label} <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <p className="mt-4 text-xs text-ink-soft">This learning path is from the career starter cards. Confirm current requirements and resource availability with official sources.</p>
            </section>

            <button onClick={() => navigate(`/career/${encodeURIComponent(selectedCareer.id)}`)} className="rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold text-ink hover:border-gold-deep">
              View full career details
            </button>
          </>
        )}
      </main>
    </div>
  );
}
