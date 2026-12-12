import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AssessmentResultLoadState, UserSession } from '../types';
import {
  getCanonicalCareerRecommendations,
  getResultDisplayMessage,
  getResultDisplayState,
} from '../lib/reportData';
import RiasecBarChart from '../components/RiasecBarChart';
import CareerResultCard from '../components/CareerResultCard';
import CareerRecommendationNotices from '../components/CareerRecommendationNotices';
import CareerPathwaySummary from '../components/CareerPathwaySummary';
import DownloadReportButton from '../components/DownloadReportButton';

interface ReportProps {
  session: UserSession | null;
  resultLoadState: AssessmentResultLoadState;
}

export default function Report({ session, resultLoadState }: ReportProps) {
  const navigate = useNavigate();
  const displayState = getResultDisplayState(session?.results, resultLoadState);

  if (displayState !== 'available' || !session?.results) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-16 text-center" role="status">
        <h1 className="text-3xl font-semibold text-ink">
          {displayState === 'loading' ? 'Loading your report' : 'Report unavailable'}
        </h1>
        <p className="mt-4 text-ink-soft">{getResultDisplayMessage(displayState)}</p>
        <button onClick={() => navigate('/results')} className="mt-6 rounded-xl bg-ink px-5 py-3 text-sm font-semibold text-white">
          Back to Results
        </button>
      </main>
    );
  }

  const { results } = session;
  const careers = getCanonicalCareerRecommendations(results);

  return (
    <div className="min-h-screen bg-paper pb-14">
      <main className="mx-auto max-w-5xl space-y-5 px-5 py-6 sm:px-8 sm:py-9">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button onClick={() => navigate('/results')} className="inline-flex items-center gap-2 text-sm font-semibold text-ink hover:text-gold-deep">
            <ArrowLeft className="h-4 w-4" /> Back to Results
          </button>
          <DownloadReportButton studentName={session.name} result={results} persisted={session.persisted} />
        </div>

        <header className="rounded-2xl border border-line bg-white p-6 sm:p-8">
          <p className="text-sm font-semibold text-gold-deep">TalentTrack</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-ink">Career Exploration Report</h1>
          <p className="mt-2 text-sm text-ink-soft">{session.name}{results.studentRef ? ` · ${results.studentRef}` : ''}</p>
        </header>

        <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
          <h2 className="text-xl font-semibold text-ink">Interest profile (RIASEC)</h2>
          <div className="mt-3 max-w-xl">
            <RiasecBarChart result={results} />
          </div>
        </section>

        <CareerPathwaySummary
          educationContext={results.educationContext}
          recommendations={results.pathwayRecommendations}
        />

        <section>
          <div className="mb-3 flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-semibold text-ink">Career recommendations</h2>
            <p className="text-sm text-slate-500">{careers.length} available</p>
          </div>
          <CareerRecommendationNotices
            status={results.careerRecommendationStatus}
            message={results.careerRecommendationMessage}
            careers={careers}
          />
          <div className="grid gap-3 md:grid-cols-2">
            {careers.map(career => (
              <div key={career.id}>
                <CareerResultCard career={career} />
              </div>
            ))}
          </div>
          {careers.length === 0 && (
            <p className="rounded-2xl border border-line bg-white p-5 text-sm text-ink-soft">No recommendations are available for this assessment.</p>
          )}
        </section>

        <section className="rounded-2xl border border-line bg-white p-5 text-sm leading-relaxed text-ink-soft sm:p-6">
          <h2 className="text-lg font-semibold text-ink">About these results</h2>
          <p className="mt-2">Career suggestions are options to explore, not compulsory choices or guarantees of eligibility or success.</p>
          <p className="mt-2">Check current subject, course and entry requirements with official institutions and discuss your options with a trusted adult or counsellor.</p>
          <Link to="/results" className="mt-4 inline-block font-semibold text-gold-deep hover:underline">Return to your results</Link>
        </section>
      </main>
    </div>
  );
}
