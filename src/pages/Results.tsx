import { Link, useNavigate } from 'react-router-dom';
import { AssessmentResultLoadState, UserSession } from '../types';
import { getCanonicalCareerRecommendations, getResultDisplayMessage, getResultDisplayState } from '../lib/reportData';
import RiasecBarChart from '../components/RiasecBarChart';
import CareerMatchChart from '../components/CareerMatchChart';
import CareerResultCard from '../components/CareerResultCard';
import CareerRecommendationNotices from '../components/CareerRecommendationNotices';
import CareerPathwaySummary from '../components/CareerPathwaySummary';
import DownloadReportButton from '../components/DownloadReportButton';

interface ResultsProps {
  session: UserSession | null;
  resultLoadState: AssessmentResultLoadState;
  guest?: boolean;
}

export default function Results({ session, resultLoadState, guest = false }: ResultsProps) {
  const navigate = useNavigate();
  const displayState = getResultDisplayState(session?.results, resultLoadState);

  if (displayState !== 'available' || !session?.results) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16 text-center" role="status">
        <h1 className="text-3xl font-semibold text-ink">
          {displayState === 'loading' ? 'Loading your results' : 'Results unavailable'}
        </h1>
        <p className="mt-4 text-ink-soft">{getResultDisplayMessage(displayState)}</p>
        {displayState !== 'loading' && (
          <button
            onClick={() => navigate('/instructions')}
            className="mt-6 rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-white hover:bg-black"
          >
            Start an assessment
          </button>
        )}
      </main>
    );
  }

  const { results } = session;
  const careers = getCanonicalCareerRecommendations(results);

  return (
    <div className="min-h-screen bg-paper pb-16">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-5 px-5 py-8 sm:flex-row sm:items-center sm:px-8 lg:px-10">
          <div>
            <p className="text-sm font-semibold text-gold-deep">Assessment complete</p>
            <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
              Welcome, {session.name.split(' ')[0]}
            </h1>
            <p className="mt-2 text-sm text-ink-soft">Explore your interests and career options.</p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {!guest && (
              <>
                <Link to="/report" className="rounded-xl border border-line bg-white px-4 py-3 text-sm font-semibold text-ink hover:border-gold-deep">
                  View full report
                </Link>
                <DownloadReportButton studentName={session.name} result={results} persisted={session.persisted} />
              </>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-8 px-5 py-7 sm:px-8 sm:py-9 lg:px-10">
        <div className="grid min-w-0 gap-5 lg:grid-cols-2">
          <CareerMatchChart careers={careers} />
          <section className="min-w-0 rounded-2xl border border-line bg-white p-5 sm:p-6" aria-labelledby="riasec-profile-heading">
            <h2 id="riasec-profile-heading" className="text-lg font-semibold text-ink">Interest profile (RIASEC)</h2>
            <div className="mt-3">
              <RiasecBarChart result={results} />
            </div>
          </section>
        </div>

        <CareerPathwaySummary
          educationContext={results.educationContext}
          recommendations={results.pathwayRecommendations}
        />

        <section aria-labelledby="top-careers-heading">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="top-careers-heading" className="text-2xl font-semibold text-ink">Top career matches</h2>
              <p className="mt-1 text-sm text-ink-soft">Open a career to explore its details and learning path.</p>
            </div>
          </div>
          <CareerRecommendationNotices
            status={results.careerRecommendationStatus}
            message={results.careerRecommendationMessage}
            careers={careers}
          />
          {careers.length > 0 ? (
            <div className="mt-4 grid gap-3 md:grid-cols-2">
              {careers.map(career => (
                <div key={career.id}>
                  <CareerResultCard career={career} />
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-4 rounded-2xl border border-line bg-white p-5 text-sm text-ink-soft">
              No career recommendations are available for this assessment.
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
