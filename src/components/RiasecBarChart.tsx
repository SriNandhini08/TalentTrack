import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AssessmentResult } from '../types';
import { buildRiasecReportData } from '../lib/reportData';

interface RiasecBarChartProps {
  result: AssessmentResult;
}

const DIMENSION_CODES: Record<string, string> = {
  Realistic: 'R',
  Investigative: 'I',
  Artistic: 'A',
  Social: 'S',
  Enterprising: 'E',
  Conventional: 'C',
};

export default function RiasecBarChart({ result }: RiasecBarChartProps) {
  const reportData = buildRiasecReportData(result);
  if (!reportData) return null;

  const data = reportData.dimensions.map(item => ({
    dimension: `${DIMENSION_CODES[item.dimension]} - ${item.dimension}`,
    score: item.normalizedScore,
  }));
  const hollandCode = reportData.hollandCode;

  return (
    <div aria-label="RIASEC interest profile">
      <div className="h-[240px] w-full" role="img" aria-label={`RIASEC horizontal bar chart, Holland code ${hollandCode || 'unavailable'}`}>
        <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={240} initialDimension={{ width: 360, height: 240 }}>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 0 }}>
            <CartesianGrid horizontal={false} stroke="#e3d9c4" />
            <XAxis
              type="number"
              domain={[0, 100]}
              ticks={[0, 25, 50, 75, 100]}
              tick={{ fill: '#4b4b4b', fontSize: 9 }}
              axisLine={{ stroke: '#cfc8ba' }}
              tickLine={false}
            />
            <YAxis
              type="category"
              dataKey="dimension"
              width={112}
              tick={{ fill: '#141414', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value: number | undefined) => [value == null ? 'Unavailable' : `${value} / 100`, 'Interest']}
              contentStyle={{ borderColor: '#e3d9c4', borderRadius: 8 }}
            />
            <Bar dataKey="score" name="Interest" fill="#e6b325" radius={[0, 4, 4, 0]} maxBarSize={16} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
        <p className="text-sm font-semibold text-ink">
          Holland code: <span>{hollandCode || 'Unavailable'}</span>
        </p>
        <p className="text-xs text-ink-soft">Interest indicators, not predictions of ability or career success</p>
      </div>
      <p className="mt-2 text-sm text-ink-soft" aria-label="RIASEC profile interpretation">
        {reportData.profileSummary}
      </p>
      <p className="mt-2 text-xs text-ink-soft" aria-label="RIASEC response completeness">
        {`Response completeness: ${reportData.responseComplete ? 'Complete' : 'Incomplete or unavailable'} · Valid: ${reportData.answeredCount ?? 'unavailable'}/30 · Invalid: ${reportData.invalidCount ?? 'unavailable'} · Unanswered: ${reportData.unansweredCount ?? 'unavailable'}`}
      </p>
      <p className="mt-1 text-xs text-ink-soft" aria-label="RIASEC score completeness">
        {`Score profile: ${reportData.scoresComplete ? 'Complete' : 'Incomplete or unavailable'}`}
      </p>
      {!reportData.isComplete && (
        <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-ink">
          {!reportData.responseComplete
            ? 'A final RIASEC profile requires all 30 responses to be valid and answered.'
            : 'Responses are complete, but the normalized RIASEC score profile is incomplete or unavailable.'}
        </p>
      )}
      <ul className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3" aria-label="RIASEC scores">
        {reportData.dimensions.map(item => (
          <li key={item.dimension} className="flex justify-between gap-2 rounded-lg bg-stone-50 px-3 py-2 text-ink-soft">
            <span>{DIMENSION_CODES[item.dimension]} – {item.dimension}</span>
            <strong className="text-ink">{item.normalizedScore === null ? 'Unavailable' : item.normalizedScore}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
