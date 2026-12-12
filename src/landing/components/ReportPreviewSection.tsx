import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronUp,
  Download,
  FileText,
  GraduationCap,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  REPORT_ADAPTABILITY_METRICS,
  REPORT_APTITUDE_METRICS,
  REPORT_METADATA,
  REPORT_PERSONALITY_METRICS,
  REPORT_SOFT_SKILL_METRICS,
  REPORT_TABS,
  RIASEC_THEMES,
  SAMPLE_CAREER_DIRECTIONS,
} from '../data/talenttrackData';
import { ReportMetric, ReportSectionTab } from '../types/talenttrack';

const DONUT_SEGMENTS = [
  { label: 'Realistic', score: 35.0, color: '#F5C542' },
  { label: 'Social', score: 35.0, color: '#F43F5E' },
  { label: 'Enterprising', score: 25.0, color: '#2563EB' },
  { label: 'Conventional', score: 25.0, color: '#0F172A' },
  { label: 'Artistic', score: 20.0, color: '#7C3AED' },
  { label: 'Investigative', score: 10.0, color: '#14B8A6' },
];

const TOTAL_RIASEC_SCORE = DONUT_SEGMENTS.reduce((sum, s) => sum + s.score, 0);

const KEY_INSIGHTS_LIST = [
  { text: 'RIASEC interest profile & Holland Code (RSE)', dotColor: '#14B8A6' },
  { text: 'All five assessment module scores out of 100', dotColor: '#2563EB' },
  { text: 'Aptitude, personality, adaptability & soft skills', dotColor: '#7C3AED' },
  { text: 'Top 5 career matches with stream & college paths', dotColor: '#F43F5E' },
  { text: 'Beginner first steps, free tools & skill-gap notes', dotColor: '#F5C542' },
];

const MetricBars: React.FC<{ metrics: ReportMetric[]; barColor: string }> = ({
  metrics,
  barColor,
}) => (
  <div className="space-y-3">
    {metrics.map((m) => (
      <div key={m.label} className="space-y-1">
        <div className="flex items-center justify-between text-xs sm:text-sm">
          <span className="font-semibold text-[#0F172A]">{m.label}</span>
          <span className="font-mono font-bold text-slate-700 tabular-nums">
            {m.score.toFixed(1)} / 100
          </span>
        </div>
        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${Math.max(m.score, 2)}%`,
              backgroundColor: barColor,
            }}
          />
        </div>
      </div>
    ))}
  </div>
);

export const ReportPreviewSection: React.FC = () => {
  const [hoveredSegment, setHoveredSegment] = useState<string | null>(null);
  const [showFullReport, setShowFullReport] = useState(true);
  const [activeTab, setActiveTab] = useState<ReportSectionTab['id']>('pdf');
  const [selectedCareerIdx, setSelectedCareerIdx] = useState(0);

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let cumulativeFraction = 0;

  const activeCareer = SAMPLE_CAREER_DIRECTIONS[selectedCareerIdx];

  return (
    <section id="what-you-get" className="bg-slate-50/90 pb-12 sm:pb-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Vibrant Sunlit & Sky Report Showcase Container */}
        <div className="relative overflow-hidden rounded-3xl border border-amber-200/80 bg-gradient-to-br from-[#EFF6FF] via-[#FFFDF7] to-[#FEF3C7] p-5 sm:p-8 lg:p-12 shadow-xs">
          {/* Ascending vibrant bars + curved arrow graphic in top-right */}
          <svg
            viewBox="0 0 180 120"
            className="pointer-events-none absolute right-6 top-6 w-32 sm:w-40 h-auto opacity-85 hidden sm:block"
            aria-hidden="true"
          >
            <rect x="38" y="80" width="16" height="32" rx="4" fill="#14B8A6" fillOpacity="0.65" />
            <rect x="64" y="64" width="16" height="48" rx="4" fill="#2563EB" fillOpacity="0.7" />
            <rect x="90" y="46" width="16" height="66" rx="4" fill="#7C3AED" fillOpacity="0.7" />
            <rect x="116" y="28" width="16" height="84" rx="4" fill="#F5C542" />
            <path
              d="M28 74 Q82 54 134 14"
              fill="none"
              stroke="#0F172A"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M120 14 L136 12 L134 28"
              fill="none"
              stroke="#0F172A"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>

          {/* Header */}
          <div className="relative z-10 max-w-2xl space-y-2.5 mb-8">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-block bg-[#F5C542] text-[#111111] text-xs font-bold px-3.5 py-1 rounded-full">
                Your Report
              </span>
              <span className="text-xs font-semibold text-slate-600">
                Sample Career Exploration Report · Anonymized
              </span>
            </div>
            <h2
              className="font-display font-bold text-[#0F172A] tracking-[-0.02em] leading-[1.15]"
              style={{
                fontSize: 'clamp(1.75rem, 3vw, 2.4rem)',
                textWrap: 'balance',
              }}
            >
              A Detailed &amp; Visual Report
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              Clear visuals, honest insights, and real next steps—explore the
              complete 11-page Career Exploration Report below.
            </p>
          </div>

          {/* Two White Cards Side-by-Side */}
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Left White Card: RIASEC Profile Donut */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 sm:p-7 flex flex-col justify-between">
              <div className="flex items-center justify-between gap-2 mb-5">
                <div>
                  <h3 className="font-display font-bold text-base sm:text-lg text-[#0F172A]">
                    Interest Profile (RIASEC)
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Holland Code: <strong className="text-[#0F172A]">{REPORT_METADATA.hollandCode}</strong> · Interest indicators, not ability scores
                  </p>
                </div>
                <span className="text-[11px] font-mono font-bold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-full shrink-0">
                  Anonymized
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center my-auto">
                {/* Donut Chart */}
                <div className="sm:col-span-5 flex justify-center">
                  <div className="relative w-44 h-44">
                    <svg
                      viewBox="0 0 150 150"
                      className="w-full h-full -rotate-90"
                      role="img"
                      aria-label="Sample RIASEC Profile Donut Chart"
                    >
                      {DONUT_SEGMENTS.map((seg) => {
                        const fraction = seg.score / TOTAL_RIASEC_SCORE;
                        const dash = fraction * circumference;
                        const offset = -cumulativeFraction * circumference;
                        cumulativeFraction += fraction;
                        const isHovered = hoveredSegment === seg.label;
                        return (
                          <circle
                            key={seg.label}
                            cx="75"
                            cy="75"
                            r={radius}
                            fill="transparent"
                            stroke={seg.color}
                            strokeWidth={isHovered ? 26 : 22}
                            strokeDasharray={`${dash} ${circumference - dash}`}
                            strokeDashoffset={offset}
                            className="transition-all duration-150 cursor-pointer"
                            onMouseEnter={() => setHoveredSegment(seg.label)}
                            onMouseLeave={() => setHoveredSegment(null)}
                          />
                        );
                      })}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center px-3">
                      <span className="font-display font-bold text-sm text-[#0F172A]">
                        {hoveredSegment || `Code: ${REPORT_METADATA.hollandCode}`}
                      </span>
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {hoveredSegment
                          ? `${DONUT_SEGMENTS.find((s) => s.label === hoveredSegment)?.score.toFixed(1)} / 100`
                          : 'R · S · E'}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Legend */}
                <div className="sm:col-span-7 space-y-2.5">
                  {DONUT_SEGMENTS.map((seg) => (
                    <div
                      key={seg.label}
                      onMouseEnter={() => setHoveredSegment(seg.label)}
                      onMouseLeave={() => setHoveredSegment(null)}
                      className="flex items-center justify-between gap-3 text-sm cursor-default"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-3 h-3 rounded-full shrink-0"
                          style={{ backgroundColor: seg.color }}
                          aria-hidden="true"
                        />
                        <span className="text-slate-700 font-semibold">
                          {seg.label}
                        </span>
                      </div>
                      <span className="font-mono font-bold text-[#0F172A] tabular-nums">
                        {seg.score.toFixed(1)} / 100
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right White Card: Key Insights Checklist */}
            <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 sm:p-7 flex flex-col justify-between">
              <div>
                <h3 className="font-display font-bold text-base sm:text-lg text-[#0F172A] mb-5">
                  What&apos;s Inside the Report
                </h3>

                <ul className="space-y-3.5">
                  {KEY_INSIGHTS_LIST.map((item) => (
                    <li
                      key={item.text}
                      className="flex items-start gap-3 text-sm sm:text-base text-slate-700"
                    >
                      <span
                        className="mt-0.5 w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                        style={{ backgroundColor: item.dotColor }}
                      >
                        <Check
                          className={`w-3 h-3 ${
                            item.dotColor === '#F5C542' ? 'text-[#111111]' : 'text-white'
                          }`}
                          strokeWidth={3}
                          aria-hidden="true"
                        />
                      </span>
                      <span>{item.text}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center justify-between gap-3">
                <a
                  href={REPORT_METADATA.pdfUrl}
                  download="TalentTrack_Career_Report_Sample.pdf"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-full bg-[#F5C542] hover:bg-[#f0b922] text-[#111111] text-xs sm:text-sm font-bold transition-colors"
                >
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>Download 11-Page PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowFullReport((prev) => !prev)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-[#0F172A] hover:bg-slate-800 text-white text-xs sm:text-sm font-bold transition-colors cursor-pointer"
                >
                  <span>
                    {showFullReport
                      ? 'Hide Full Sample Report'
                      : 'View Sample Report'}
                  </span>
                  {showFullReport ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Full Interactive Report Preview (Open by default so the attached report is immediately visible) */}
          {showFullReport && (
            <div className="relative z-10 mt-6 bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
              <div className="px-5 py-3.5 bg-[#0F172A] text-white flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#F5C542]">
                  TalentTrack Career Exploration Report — Anonymized Sample
                </span>
                <span className="text-slate-300 font-mono">
                  Status: {REPORT_METADATA.status} · Holland Code: {REPORT_METADATA.hollandCode}
                </span>
              </div>

              <div className="px-4 py-3 border-b border-slate-200 overflow-x-auto">
                <div className="flex items-center gap-1.5 min-w-max">
                  {REPORT_TABS.map((tab) => {
                    const isSelected = tab.id === activeTab;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                          isSelected
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-slate-100 text-slate-600 hover:text-[#0F172A]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-6 sm:p-8">
                {activeTab === 'overview' && (
                  <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                      <div>
                        <h4 className="font-display font-bold text-lg text-[#0F172A]">
                          {REPORT_METADATA.studentName} — Assessment Summary
                        </h4>
                        <p className="text-xs text-slate-500 font-mono mt-0.5">
                          Student ID: {REPORT_METADATA.studentId} · Ref: {REPORT_METADATA.assessmentRef}
                        </p>
                      </div>
                      <span className="self-start inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-teal-50 border border-teal-200 text-xs font-bold text-teal-800">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        Assessment Status: {REPORT_METADATA.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200">
                        <p className="text-xs font-bold text-amber-900">Holland Code</p>
                        <p className="font-display text-2xl font-extrabold text-[#0F172A] mt-1">
                          {REPORT_METADATA.hollandCode}
                        </p>
                        <p className="text-xs text-slate-600 mt-1">
                          Strongest interests: {REPORT_METADATA.strongestInterests}
                        </p>
                      </div>
                      <div className="p-4 rounded-xl bg-sky-50/70 border border-sky-200">
                        <p className="text-xs font-bold text-blue-900">Top Aptitude &amp; Personality</p>
                        <p className="font-display text-lg font-bold text-[#0F172A] mt-1">
                          Logical 60.0 · Emotional Stability 66.7
                        </p>
                        <p className="text-xs text-slate-600 mt-1">
                          Initiative 53.9 · Teamwork 50.0 · Decision Making 50.0
                        </p>
                      </div>
                      <div className="p-4 rounded-xl bg-teal-50/70 border border-teal-200">
                        <p className="text-xs font-bold text-teal-900">Career Mapping</p>
                        <p className="font-display text-lg font-bold text-[#0F172A] mt-1">
                          5 Matches · {REPORT_METADATA.eligibleProfiles} Profiles
                        </p>
                        <p className="text-xs text-slate-600 mt-1">
                          Scored across available mapped dimensions for exploration.
                        </p>
                      </div>
                    </div>

                    <p className="text-xs text-slate-500 leading-[1.6]">
                      About these results: Career suggestions are options to
                      explore, not compulsory choices or guarantees of eligibility
                      or success. Confirm current subject, course, and entry
                      requirements with official institutions.
                    </p>
                  </div>
                )}

                {activeTab === 'modules' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    {[
                      ['Interests', 'RSE · Top 35.0', 'bg-teal-50 border-teal-200 text-teal-800'],
                      ['Aptitude', 'Logical 60.0 / 100', 'bg-rose-50 border-rose-200 text-rose-800'],
                      ['Personality', 'Stability 66.7 / 100', 'bg-violet-50 border-violet-200 text-violet-800'],
                      ['Adaptability', 'Initiative 53.9 / 100', 'bg-blue-50 border-blue-200 text-blue-800'],
                      ['Soft Skills', 'Teamwork 50.0 / 100', 'bg-amber-50 border-amber-200 text-amber-800'],
                    ].map(([title, note, classes]) => (
                      <div
                        key={title}
                        className={`p-4 rounded-xl border ${classes}`}
                      >
                        <p className="font-display font-bold text-sm text-[#0F172A]">
                          {title}
                        </p>
                        <p className="text-xs font-semibold mt-1 font-mono tabular-nums">
                          {note}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'riasec' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {RIASEC_THEMES.map((t) => (
                      <div
                        key={t.letter}
                        className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-display font-bold text-sm text-[#0F172A]">
                            {t.letter} · {t.name}
                          </p>
                          <p className="text-xs text-slate-500">{t.shortTag}</p>
                        </div>
                        <span className="font-mono text-xs font-bold text-[#2563EB] tabular-nums">
                          {t.sampleScore.toFixed(1)} / 100
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab === 'aptitude' && (
                  <div className="space-y-4">
                    <h4 className="font-display font-bold text-base text-[#0F172A]">
                      Aptitude Results (out of 100)
                    </h4>
                    <MetricBars metrics={REPORT_APTITUDE_METRICS} barColor="#F43F5E" />
                  </div>
                )}

                {activeTab === 'personality' && (
                  <div className="space-y-4">
                    <h4 className="font-display font-bold text-base text-[#0F172A]">
                      Personality Insights (out of 100)
                    </h4>
                    <MetricBars metrics={REPORT_PERSONALITY_METRICS} barColor="#7C3AED" />
                  </div>
                )}

                {activeTab === 'adaptability' && (
                  <div className="space-y-4">
                    <h4 className="font-display font-bold text-base text-[#0F172A]">
                      Adaptability Results (out of 100)
                    </h4>
                    <MetricBars metrics={REPORT_ADAPTABILITY_METRICS} barColor="#2563EB" />
                  </div>
                )}

                {activeTab === 'soft-skills' && (
                  <div className="space-y-4">
                    <h4 className="font-display font-bold text-base text-[#0F172A]">
                      Soft Skills &amp; Communication Results (out of 100)
                    </h4>
                    <MetricBars metrics={REPORT_SOFT_SKILL_METRICS} barColor="#14B8A6" />
                  </div>
                )}

                {activeTab === 'careers' && (
                  <div className="space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-2.5">
                      {SAMPLE_CAREER_DIRECTIONS.map((c, idx) => {
                        const isChosen = idx === selectedCareerIdx;
                        return (
                          <button
                            key={c.rank}
                            type="button"
                            onClick={() => setSelectedCareerIdx(idx)}
                            className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                              isChosen
                                ? 'bg-[#0F172A] border-[#0F172A] text-white shadow-xs'
                                : 'bg-slate-50 border-slate-200 text-[#0F172A] hover:border-blue-400'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-mono font-bold">
                              <span className={isChosen ? 'text-[#F5C542]' : 'text-blue-600'}>
                                #{c.rank}
                              </span>
                              <span>{c.matchPct}</span>
                            </div>
                            <p className="font-display font-bold text-xs sm:text-sm mt-1 leading-snug">
                              {c.title}
                            </p>
                          </button>
                        );
                      })}
                    </div>

                    <div className="rounded-2xl bg-slate-50 border border-slate-200 p-5 sm:p-6 space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-bold text-teal-700">{activeCareer.field}</p>
                          <h5 className="font-display font-bold text-lg sm:text-xl text-[#0F172A]">
                            {activeCareer.rank} {activeCareer.title} — {activeCareer.matchPct}
                          </h5>
                        </div>
                        <span className="text-xs font-bold px-3 py-1 rounded-full bg-amber-100 text-amber-900">
                          Priority: {activeCareer.developmentPriority}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-1.5">
                          <p className="text-xs font-bold text-[#2563EB] flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                            What This Career Is
                          </p>
                          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                            {activeCareer.whatItIs}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500 pt-1">
                            Route: {activeCareer.streamRoute}
                          </p>
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-slate-200 space-y-1.5">
                          <p className="text-xs font-bold text-teal-700 flex items-center gap-1.5">
                            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                            Your First Step
                          </p>
                          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                            {activeCareer.firstStep}
                          </p>
                          <p className="text-[11px] text-slate-500 pt-1">
                            {activeCareer.skillGapNote}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs sm:text-sm">
                        <div className="bg-white rounded-xl p-4 border border-slate-200">
                          <p className="font-bold text-[#0F172A] mb-2">Beginner Learning Path</p>
                          <ul className="space-y-1 text-slate-600 text-xs">
                            {activeCareer.learningPath.map((step, i) => (
                              <li key={step}>
                                {i + 1}. {step}
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-slate-200">
                          <p className="font-bold text-[#0F172A] mb-2">Free Tools for Beginners</p>
                          <ul className="space-y-1 text-slate-600 text-xs">
                            {activeCareer.freeTools.map((tool) => (
                              <li key={tool}>• {tool}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="bg-white rounded-xl p-4 border border-slate-200">
                          <p className="font-bold text-[#0F172A] mb-2 flex items-center gap-1.5">
                            <GraduationCap className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                            Suggested UG &amp; PG Colleges
                          </p>
                          <p className="text-[11px] text-slate-600">
                            <strong>UG:</strong> {activeCareer.ugColleges.join(', ')}
                          </p>
                          <p className="text-[11px] text-slate-600 mt-1.5">
                            <strong>PG:</strong> {activeCareer.pgColleges.join(', ')}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'pdf' && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                        <FileText className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                        <span>Full 11-Page Career Exploration Report PDF (Anonymized Sample)</span>
                      </div>
                      <a
                        href={REPORT_METADATA.pdfUrl}
                        download="TalentTrack_Career_Report_Sample.pdf"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#F5C542] hover:bg-[#f0b922] text-[#111111] text-xs font-bold transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Download PDF</span>
                      </a>
                    </div>
                    <iframe
                      src={REPORT_METADATA.pdfUrl}
                      title="Anonymized TalentTrack Career Exploration Report PDF"
                      className="w-full h-[380px] sm:h-[480px] lg:h-[580px] rounded-xl border border-slate-200 bg-slate-50"
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
