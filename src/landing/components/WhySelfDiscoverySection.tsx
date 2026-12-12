import React, { useState } from 'react';
import { WHY_MATTERS_AREAS } from '../data/talenttrackData';

const AREA_COLORS = [
  'bg-teal-600 text-white border-teal-600',
  'bg-rose-600 text-white border-rose-600',
  'bg-violet-600 text-white border-violet-600',
  'bg-blue-600 text-white border-blue-600',
  'bg-[#F5C542] text-[#111111] border-[#F5C542]',
];

export const WhySelfDiscoverySection: React.FC = () => {
  const [activePill, setActivePill] = useState(0);
  const selectedArea = WHY_MATTERS_AREAS[activePill];

  return (
    <section className="bg-white pb-10 sm:pb-12">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Seamless Full-Bleed Right Image Banner with Vibrant Sky-to-Warm Gradient */}
        <div className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-gradient-to-r from-[#EFF6FF] via-[#F8FAFC] to-[#FEF9E7]">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left Copy */}
            <div className="lg:col-span-7 p-6 sm:p-9 lg:p-12 flex flex-col justify-center space-y-4 z-10">
              <p className="inline-block self-start bg-[#2563EB]/12 text-[#1D4ED8] text-xs font-bold px-3.5 py-1 rounded-full">
                Why It Matters
              </p>

              <h2
                className="font-display font-bold text-[#0F172A] tracking-[-0.02em] leading-[1.15]"
                style={{
                  fontSize: 'clamp(1.65rem, 2.7vw, 2.25rem)',
                  textWrap: 'balance',
                }}
              >
                A Career Decision Is Bigger Than Choosing a Course.
              </h2>

              <p className="text-sm sm:text-base text-slate-600 leading-[1.65] max-w-xl">
                Picking a stream on marks alone is guesswork. When you understand
                your curiosity, strengths, and style first, every next choice
                feels clearer.
              </p>

              {/* Interactive Color-Coded 5-Area Selector */}
              <div className="pt-1 flex flex-wrap gap-2">
                {WHY_MATTERS_AREAS.map((area, idx) => {
                  const active = idx === activePill;
                  return (
                    <button
                      key={area.id}
                      type="button"
                      onClick={() => setActivePill(idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                        active
                          ? `${AREA_COLORS[idx]} shadow-xs`
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'
                      }`}
                    >
                      {area.label}
                    </button>
                  );
                })}
              </div>

              <div className="bg-white/95 border border-sky-200 rounded-xl p-4 text-xs sm:text-sm text-slate-700 leading-[1.55] shadow-xs">
                <span className="font-bold text-[#0F172A]">
                  {selectedArea.headline}:{' '}
                </span>
                {selectedArea.detail}
              </div>
            </div>

            {/* Right Column: Edge-to-edge full height, zero blank space */}
            <div className="lg:col-span-5 relative h-[280px] sm:h-[360px] lg:h-auto lg:min-h-0">
              <img
                src="/assets/aistudio/image_3331cc75.png"
                alt="Student reflecting at a study desk surrounded by learning, goal, and career exploration icons"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-top block"
              />
              <div
                className="lg:hidden pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#F8FAFC] to-transparent"
                aria-hidden="true"
              />
              <div
                className="hidden lg:block pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-[#F8FAFC] to-transparent"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
