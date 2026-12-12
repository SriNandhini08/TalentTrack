import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, ExternalLink } from 'lucide-react';
import { AssessmentResultLoadState, UserSession } from '../types';
import { CAREER_PROFILES } from '../lib/careerProfiles';
import {
  getBeginnerLearningSteps,
  getCareerStarterCardByCareerId,
  splitCareerStarterList,
} from '../lib/careerStarterCards';
import {
  formatCareerMatchPercentage,
  getCanonicalCareerRecommendations,
  getCareerLearningRoadmap,
  getCareerSkillGapData,
  getRecommendedCareerById,
  getResultDisplayMessage,
  getResultDisplayState,
} from '../lib/reportData';

interface CareerDetailsProps {
  session: UserSession | null;
  resultLoadState: AssessmentResultLoadState;
}

function InformationText({ value }: { value: string | undefined }) {
  return <p className="text-sm leading-relaxed text-ink-soft">{value?.trim() || 'Information not available'}</p>;
}

function InformationList({ items }: { items: readonly string[] }) {
  return items.length > 0 ? (
    <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-soft">
      {items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
    </ul>
  ) : (
    <p className="mt-3 text-sm text-ink-soft">Information not available</p>
  );
}

export default function CareerDetails({ session, resultLoadState }: CareerDetailsProps) {
  const navigate = useNavigate();
  const { careerId } = useParams();
  const displayState = getResultDisplayState(session?.results, resultLoadState);
  const careers = getCanonicalCareerRecommendations(session?.results);
  const profile = CAREER_PROFILES.find(item => item.id === careerId);
  const recommendedCareer = getRecommendedCareerById(careers, careerId);
  const starterCard = getCareerStarterCardByCareerId(profile?.id);

  if (displayState !== 'available' || !session?.results) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16 text-center" role="status">
        <h1 className="text-3xl font-semibold text-ink">Career details unavailable</h1>
        <p className="mt-4 text-ink-soft">{getResultDisplayMessage(displayState)}</p>
        <button onClick={() => navigate('/results')} className="mt-6 rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-white">
          Back to Results
        </button>
      </main>
    );
  }

  if (!profile) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16 text-center" role="status">
        <h1 className="text-3xl font-semibold text-ink">Career not found</h1>
        <p className="mt-4 text-ink-soft">This career ID is not in the career catalogue.</p>
        <button onClick={() => navigate('/results')} className="mt-6 rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-white">
          Back to Results
        </button>
      </main>
    );
  }

  const card = starterCard;
  const learningSteps = card ? getBeginnerLearningSteps(card.beginnerLearningPath) : [];
  const freeTools = card ? splitCareerStarterList(card.freeTools, 'semicolons') : [];
  const ugColleges = card ? splitCareerStarterList(card.suggestedUgColleges) : [];
  const pgUniversities = card ? splitCareerStarterList(card.pgUniversitiesAbroad) : [];
  const roadmap = getCareerLearningRoadmap(profile);
  const skillGap = recommendedCareer ? getCareerSkillGapData(recommendedCareer) : undefined;
  const recommendedIds = new Set(careers.map(item => item.id));
  const otherProfiles = [...CAREER_PROFILES]
    .filter(item => !recommendedIds.has(item.id))
    .sort((left, right) => left.sourceNumber - right.sourceNumber);
  const selectCareer = (id: string) => navigate(`/career/${encodeURIComponent(id)}`);

  return (
    <div className="min-h-screen bg-paper pb-14">
      <main className="mx-auto max-w-5xl space-y-5 px-5 py-6 sm:px-8 sm:py-9">
        <button onClick={() => navigate('/results')} className="inline-flex items-center gap-2 text-sm font-semibold text-ink hover:text-gold-deep">
          <ArrowLeft className="h-4 w-4" /> Back to Top 5 Results
        </button>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-7">
          <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gold-deep">
                {recommendedCareer
                  ? `#${String(recommendedCareer.rank).padStart(2, '0')} · ${card?.cluster ?? profile.clusterName}`
                  : `Career starter card ${String(profile.sourceNumber).padStart(2, '0')} · ${card?.cluster ?? profile.clusterName}`}
              </p>
              <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">{card?.career ?? profile.name}</h1>
              {recommendedCareer ? (
                <p className="mt-2 text-sm font-medium text-ink-soft">
                  Assessment match: {formatCareerMatchPercentage(recommendedCareer.match)}
                </p>
              ) : (
                <p className="mt-2 text-sm text-ink-soft">Career information from the TalentTrack starter cards.</p>
              )}
            </div>
            <label className="block w-full text-sm font-medium text-ink sm:max-w-sm">
              Explore a career
              <select
                value={profile.id}
                onChange={event => selectCareer(event.target.value)}
                className="mt-2 block w-full rounded-lg border border-line bg-white px-3 py-2.5 text-ink focus:border-gold-deep focus:outline-none focus:ring-2 focus:ring-amber-100"
              >
                {careers.length > 0 && (
                  <optgroup label="Your top recommendations">
                    {careers.map(item => (
                      <option key={item.id} value={item.id}>
                        {String(item.rank).padStart(2, '0')} · {getCareerStarterCardByCareerId(item.id)?.career ?? item.name}
                      </option>
                    ))}
                  </optgroup>
                )}
                {otherProfiles.length > 0 && (
                  <optgroup label="Explore other careers">
                    {otherProfiles.map(item => (
                      <option key={item.id} value={item.id}>
                        {String(item.sourceNumber).padStart(2, '0')} · {getCareerStarterCardByCareerId(item.id)?.career ?? item.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </label>
          </div>
          <div className="mt-5 border-t border-line pt-4">
            <p className="text-sm font-semibold text-ink">Stream / route</p>
            <InformationText value={card?.streamRoute} />
          </div>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-ink">What this career is</h2>
          <div className="mt-3"><InformationText value={card?.whatIsThisCareer} /></div>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-ink">Your first step</h2>
          <div className="mt-3"><InformationText value={card?.firstStep} /></div>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-ink">Beginner learning path</h2>
          {learningSteps.length > 0 ? (
            <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-soft">
              {learningSteps.map((step, index) => <li key={`${index}-${step}`}>{step}</li>)}
            </ol>
          ) : (
            <p className="mt-3 text-sm text-ink-soft">Information not available</p>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-ink">Free tools for beginners</h2>
          <InformationList items={freeTools} />
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-ink">Suggested UG Colleges</h2>
          <InformationList items={ugColleges} />
          <p className="mt-4 text-xs leading-relaxed text-ink-soft">
            These are suggested options, not an official ranking. Admissions, eligibility, licensing requirements,
            university details and free-tool availability can change; confirm them on official sources.
          </p>
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-ink">Universities to Explore for PG</h2>
          <InformationList items={pgUniversities} />
          <p className="mt-4 text-xs leading-relaxed text-ink-soft">
            These are suggested options, not an official ranking. Admissions, eligibility, licensing requirements,
            university details and free-tool availability can change; confirm them on official sources.
          </p>
        </section>

        {card?.goodToKnow && (
          <section className="rounded-2xl border border-gold-soft bg-amber-50 p-5 sm:p-6">
            <h2 className="text-lg font-semibold text-ink">Good to know</h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">{card.goodToKnow}</p>
          </section>
        )}

        {skillGap && (
          <>
            <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
              <h2 className="text-xl font-semibold text-ink">Skills connected to your recommendation</h2>
              <p className="mt-1 text-sm text-ink-soft">Assessment indicators appear only where mapped evidence is available.</p>
              {skillGap.relevantDimensions.length > 0 ? (
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {skillGap.relevantDimensions.map(item => (
                    <article key={item.feature} className="rounded-xl border border-stone-100 bg-stone-50 p-4">
                      <div className="flex justify-between gap-3">
                        <h3 className="font-medium text-ink">{item.dimension}</h3>
                        <span className="shrink-0 text-sm font-semibold text-ink">{item.score}/100</span>
                      </div>
                      <p className="mt-1 text-xs text-ink-soft">{item.relativeStanding.replaceAll('_', ' ')}</p>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="mt-3 text-sm text-ink-soft">No mapped skill-dimension data is available for this career.</p>
              )}
            </section>
            {skillGap.developmentAreas.length > 0 && (
              <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-xl font-semibold text-ink">Development areas</h2>
                  <p className="text-sm text-ink-soft">Overall priority: <strong>{recommendedCareer.gapAnalysis.priority}</strong></p>
                </div>
                <div className="mt-3 space-y-3">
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
              </section>
            )}
          </>
        )}

        {roadmap.resource && (
          <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-ink">External roadmap resource</h2>
                <a href={roadmap.resource.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-ink hover:text-gold-deep hover:underline">
                  {roadmap.resource.label} <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              {roadmap.stages.map((stage, index) => (
                <article key={stage.title} className="rounded-xl bg-stone-50 p-4">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <span className="grid h-6 w-6 place-items-center rounded-full bg-gold-soft text-xs text-ink">{index + 1}</span>
                    {stage.title}
                  </h3>
                  <ul className="mt-3 space-y-2 text-sm leading-relaxed text-ink-soft">
                    {stage.activities.map((activity, activityIndex) => <li key={`${activity}-${activityIndex}`}>{activity}</li>)}
                  </ul>
                </article>
              ))}
            </div>
          </section>
        )}

        <div className="flex flex-wrap justify-between gap-3">
          <button onClick={() => navigate('/results')} className="inline-flex items-center gap-2 rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold text-ink hover:border-gold-deep">
            <ArrowLeft className="h-4 w-4" /> Back to Results
          </button>
          {recommendedCareer && (
            <button onClick={() => navigate(`/skill-gap?career=${encodeURIComponent(recommendedCareer.id)}`)} className="inline-flex items-center gap-2 rounded-xl bg-ink px-4 py-3 text-sm font-semibold text-white hover:bg-black">
              View Skill Gap <ArrowRight className="h-4 w-4" />
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
