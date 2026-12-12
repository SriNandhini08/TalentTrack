import React, { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { RIASEC_THEMES } from '../data/talenttrackData';

export const ScienceAndAudienceSection: React.FC = () => {
  const [audienceTab, setAudienceTab] = useState<'students' | 'parents'>('students');
  const [showScienceDetail, setShowScienceDetail] = useState(false);
  const [activeRiasec, setActiveRiasec] = useState<'R' | 'I' | 'A' | 'S' | 'E' | 'C'>('I');

  const selectedTheme =
    RIASEC_THEMES.find((t) => t.letter === activeRiasec) || RIASEC_THEMES[1];

  return (
    <section id="our-science" className="bg-white pb-10 sm:pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Two Parallel Symmetrical Cards with Vibrant Matching Tints */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Left Card: Built Around Established Ideas (Cool Mint & Sky Tint matching magnifying glass) */}
          <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#ECFEFF] via-white to-[#F0FDFA] border border-teal-200/80 flex flex-col justify-between">
            <div className="p-6 sm:p-8 pb-4 space-y-3 z-10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="inline-block bg-teal-600 text-white text-xs font-bold px-3 py-1 rounded-full">
                  Powered by Science
                </p>
                <button
                  type="button"
                  onClick={() => setShowScienceDetail((p) => !p)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#F5C542] hover:bg-[#f0b922] text-xs font-bold text-[#111111] transition-colors cursor-pointer shadow-xs"
                >
                  <span>{showScienceDetail ? 'Hide Framework' : 'Learn More'}</span>
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>

              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] leading-[1.2]">
                Built Around Established Ideas
              </h3>

              <p className="text-sm text-slate-600 leading-[1.6]">
                Rooted in Holland&apos;s RIASEC framework and thoughtful
                assessment design—turned into quick, engaging activities instead
                of boring tests.
              </p>
            </div>

            <div className="relative w-full mt-auto px-6 pb-4 flex justify-center items-end">
              <img
                src="/assets/aistudio/image_1253fbb8.png"
                alt="Magnifying glass inspecting structured assessment charts and profile data"
                referrerPolicy="no-referrer"
                className="w-full max-w-[300px] h-auto max-h-[290px] object-contain mix-blend-multiply block"
              />
            </div>
          </div>

          {/* Right Card: Students in Grades 8–10 & Parents (Warm Amber & Coral Tint matching doodles) */}
          <div
            id="who-is-it-for"
            className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#FFFBEB] via-white to-[#FFF1F2] border border-amber-200/90 flex flex-col justify-between"
          >
            <div className="p-6 sm:p-8 pb-4 space-y-3 z-10">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-block bg-[#2563EB] text-white text-xs font-bold px-3 py-1 rounded-full">
                  Who Is It For?
                </span>
                <div className="inline-flex bg-white border border-slate-200 rounded-full p-0.5 text-[11px] shadow-xs">
                  <button
                    type="button"
                    onClick={() => setAudienceTab('students')}
                    className={`px-2.5 py-0.5 rounded-full font-bold transition-colors cursor-pointer ${
                      audienceTab === 'students'
                        ? 'bg-[#0F172A] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    Students 8–10
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudienceTab('parents')}
                    className={`px-2.5 py-0.5 rounded-full font-bold transition-colors cursor-pointer ${
                      audienceTab === 'parents'
                        ? 'bg-[#0F172A] text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    Parents
                  </button>
                </div>
              </div>

              <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] leading-[1.2]">
                {audienceTab === 'students'
                  ? 'Students in Grades 8–10'
                  : 'Parents & Families'}
              </h3>

              <p className="text-sm text-slate-600 leading-[1.6]">
                {audienceTab === 'students'
                  ? 'Find out what excites you, where you shine, and which career paths fit—before big subject choices arrive.'
                  : "See your child's unique strengths clearly, so career talks at home feel calm, hopeful, and informed."}
              </p>
            </div>

            {/* Full-width landscape / portrait container so entire illustration fits uncropped */}
            <div className="relative w-full mt-auto">
              {audienceTab === 'students' ? (
                <>
                  <div
                    className="pointer-events-none absolute inset-x-0 top-0 h-8 bg-gradient-to-b from-white/95 to-transparent z-10"
                    aria-hidden="true"
                  />
                  <img
                    src="/assets/aistudio/image_06cd1fd3.png"
                    alt="Student in Grades 8 to 10 writing in a notebook surrounded by ideas, growth charts, and goal sketches"
                    referrerPolicy="no-referrer"
                    className="w-full h-auto object-contain block"
                  />
                </>
              ) : (
                <div className="px-6 pb-4 flex justify-center items-end">
                  <img
                    src="/assets/aistudio/image_d8bc9c3b.png"
                    alt="Smiling parents standing supportively behind their child"
                    referrerPolicy="no-referrer"
                    className="w-full max-w-[270px] h-auto max-h-[300px] object-contain mix-blend-multiply block"
                  />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Expandable Interactive RIASEC & Methodology Drawer */}
        {showScienceDetail && (
          <div className="rounded-3xl bg-gradient-to-br from-[#F0FDFA] to-[#EFF6FF] border border-teal-200 p-6 sm:p-8 space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-teal-700">
                  Research &amp; Methodology
                </p>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A]">
                  Holland&apos;s RIASEC Interest Themes &amp; Assessment Design
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowScienceDetail(false)}
                className="self-start text-xs font-bold text-[#0F172A] underline underline-offset-4 cursor-pointer"
              >
                Close details
              </button>
            </div>

            <div className="flex flex-wrap gap-2">
              {RIASEC_THEMES.map((theme) => {
                const isSelected = theme.letter === activeRiasec;
                return (
                  <button
                    key={theme.letter}
                    type="button"
                    onClick={() => setActiveRiasec(theme.letter)}
                    className={`px-3.5 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-white text-[#0F172A] border-slate-200 hover:border-teal-500'
                    }`}
                  >
                    <span
                      className={`font-mono font-bold mr-1.5 ${
                        isSelected ? 'text-[#F5C542]' : 'text-teal-700'
                      }`}
                    >
                      {theme.letter}
                    </span>
                    {theme.name}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
              <div className="md:col-span-7 space-y-2">
                <p className="text-xs font-bold text-teal-700">
                  {selectedTheme.shortTag}
                </p>
                <h4 className="font-display text-lg font-bold text-[#0F172A]">
                  {selectedTheme.letter} — {selectedTheme.name}
                </h4>
                <p className="text-sm text-slate-600 leading-[1.6]">
                  {selectedTheme.description}
                </p>
              </div>
              <div className="md:col-span-5 space-y-2 border-t md:border-t-0 md:border-l border-slate-200 pt-4 md:pt-0 md:pl-6">
                <p className="text-xs font-bold text-[#0F172A]">
                  Everyday student examples
                </p>
                <ul className="space-y-1.5 text-xs sm:text-sm text-slate-600">
                  {selectedTheme.everydayExamples.map((ex) => (
                    <li key={ex}>• {ex}</li>
                  ))}
                </ul>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-[1.6]">
              Built on established career-exploration frameworks and interactive
              tasks to spark genuine self-reflection and better family
              conversations—never meant as a rigid clinical test.
            </p>
          </div>
        )}
      </div>
    </section>
  );
};
