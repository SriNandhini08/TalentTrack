import { CareerMatch, CareerRecommendationStatus } from '../types';
import { hasConsistentCareerRecommendationOrder } from '../lib/reportData';

interface CareerRecommendationNoticesProps {
  status?: CareerRecommendationStatus;
  message?: string;
  careers: readonly CareerMatch[];
}

export default function CareerRecommendationNotices({
  status,
  message,
  careers,
}: CareerRecommendationNoticesProps) {
  return (
    <div className="mt-4 space-y-3">
      {status !== 'complete' && message && (
        <p role="status" className="rounded-xl border border-gold-soft bg-amber-50 px-4 py-3 text-sm text-ink">
          {message}
        </p>
      )}
      {!hasConsistentCareerRecommendationOrder(careers) && (
        <p role="status" className="rounded-xl border border-gold-soft bg-amber-50 px-4 py-3 text-sm text-ink">
          Recommendation ranks are not in ascending order. Career matches remain in the order returned; verify this report.
        </p>
      )}
      <p className="rounded-xl border border-line bg-white px-4 py-3 text-sm text-ink-soft">
        Career recommendations use provisional mappings. Source details are transcribed, but current course and entry rules are unverified. Confirm current requirements with official institutions.
      </p>
    </div>
  );
}
