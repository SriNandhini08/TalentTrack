import React, { useState } from 'react';
import { Heart, Brain, Settings, Compass, Users } from 'lucide-react';
import { DIMENSIONS } from '../data/talenttrackData';
import { DimensionId } from '../types/talenttrack';

const DIMENSION_STYLES: Record<
  DimensionId,
  {
    icon: React.ReactNode;
    cardBg: string;
    borderColor: string;
    activeBorder: string;
    badgeBg: string;
    iconBg: string;
    accentColor: string;
    labelText: string;
  }
> = {
  interests: {
    icon: <Heart className="w-6 h-6 text-white" strokeWidth={2} />,
    cardBg: 'bg-teal-50/75 hover:bg-teal-50',
    borderColor: 'border-teal-200/80',
    activeBorder: 'border-teal-500 ring-2 ring-teal-500/20 bg-teal-50',
    badgeBg: 'bg-teal-600 text-white',
    iconBg: 'bg-[#14B8A6]',
    accentColor: '#14B8A6',
    labelText: 'text-teal-700',
  },
  aptitude: {
    icon: <Settings className="w-6 h-6 text-white" strokeWidth={2} />,
    cardBg: 'bg-rose-50/75 hover:bg-rose-50',
    borderColor: 'border-rose-200/80',
    activeBorder: 'border-rose-500 ring-2 ring-rose-500/20 bg-rose-50',
    badgeBg: 'bg-rose-600 text-white',
    iconBg: 'bg-[#F43F5E]',
    accentColor: '#F43F5E',
    labelText: 'text-rose-700',
  },
  personality: {
    icon: <Brain className="w-6 h-6 text-white" strokeWidth={2} />,
    cardBg: 'bg-violet-50/75 hover:bg-violet-50',
    borderColor: 'border-violet-200/80',
    activeBorder: 'border-violet-500 ring-2 ring-violet-500/20 bg-violet-50',
    badgeBg: 'bg-violet-600 text-white',
    iconBg: 'bg-[#7C3AED]',
    accentColor: '#7C3AED',
    labelText: 'text-violet-700',
  },
  adaptability: {
    icon: <Compass className="w-6 h-6 text-white" strokeWidth={2} />,
    cardBg: 'bg-blue-50/75 hover:bg-blue-50',
    borderColor: 'border-blue-200/80',
    activeBorder: 'border-blue-600 ring-2 ring-blue-600/20 bg-blue-50',
    badgeBg: 'bg-blue-600 text-white',
    iconBg: 'bg-[#2563EB]',
    accentColor: '#2563EB',
    labelText: 'text-blue-700',
  },
  'soft-skills': {
    icon: <Users className="w-6 h-6 text-[#111111]" strokeWidth={2} />,
    cardBg: 'bg-amber-50/85 hover:bg-amber-50',
    borderColor: 'border-amber-200/90',
    activeBorder: 'border-amber-500 ring-2 ring-amber-500/25 bg-amber-50',
    badgeBg: 'bg-[#F5C542] text-[#111111]',
    iconBg: 'bg-[#F5C542]',
    accentColor: '#F5C542',
    labelText: 'text-amber-800',
  },
};

export const DimensionsSection: React.FC = () => {
  const [selectedId, setSelectedId] = useState<DimensionId | null>(null);
  const activeDimension = DIMENSIONS.find((d) => d.id === selectedId);
  const activeStyle = selectedId ? DIMENSION_STYLES[selectedId] : null;

  return (
    <section
      id="why-talenttrack"
      className="bg-white pt-10 pb-6 sm:pt-14 sm:pb-8"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Segment Header with Frameless 3rd Image */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-center mb-8 sm:mb-12">
          <div className="lg:col-span-7 space-y-3 text-center lg:text-left">
            <p className="inline-block bg-gradient-to-r from-teal-500/15 to-blue-500/15 border border-teal-300/60 text-teal-800 text-xs font-bold px-3.5 py-1 rounded-full">
              Our Assessment
            </p>
            <h2
              className="font-display font-bold text-[#0F172A] tracking-[-0.02em] leading-[1.15]"
              style={{
                fontSize: 'clamp(1.75rem, 3vw, 2.5rem)',
                textWrap: 'balance',
              }}
            >
              Five Dimensions. One Clearer Picture.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-[1.65] max-w-xl mx-auto lg:mx-0">
              Grades only show part of who you are. TalentTrack looks at five
              everyday dimensions that shape your future—tap any card to see
              more.
            </p>
          </div>

          <div className="lg:col-span-5 flex justify-center lg:justify-end">
            <img
              src="/assets/aistudio/image_67aa6d0c.png"
              alt="Illustration of a student surrounded by interconnected assessment icons and thinking pathways"
              referrerPolicy="no-referrer"
              className="w-full max-w-[340px] h-auto object-contain mix-blend-multiply"
            />
          </div>
        </div>

        {/* 5 Vibrant Dimension Cards matching the exact 5 roadmap pin colors */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
          {DIMENSIONS.map((dim) => {
            const isSelected = dim.id === selectedId;
            const style = DIMENSION_STYLES[dim.id];
            return (
              <button
                key={dim.id}
                type="button"
                onClick={() =>
                  setSelectedId((prev) => (prev === dim.id ? null : dim.id))
                }
                aria-expanded={isSelected}
                className={`group text-center px-5 py-7 rounded-2xl border transition-all duration-150 flex flex-col items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F172A] ${
                  isSelected
                    ? `${style.activeBorder} shadow-sm -translate-y-0.5`
                    : `${style.cardBg} ${style.borderColor} hover:-translate-y-0.5`
                }`}
              >
                <div
                  className={`w-14 h-14 rounded-2xl ${style.iconBg} shadow-sm flex items-center justify-center mb-4 transition-transform duration-150 group-hover:scale-105`}
                >
                  {style.icon}
                </div>

                <h3 className="font-display text-base sm:text-lg font-bold text-[#0F172A] mb-1.5">
                  {dim.name}
                </h3>

                <p className="text-xs sm:text-sm text-slate-600 leading-[1.5]">
                  {dim.question}
                </p>

                <span className={`mt-4 text-[11px] font-bold ${style.labelText}`}>
                  {isSelected ? 'Hide details' : 'Learn more'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Interactive Expanded Dimension Panel */}
        {activeDimension && activeStyle && (
          <div className="mt-6 bg-slate-50 border border-slate-200 rounded-2xl p-6 sm:p-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7 space-y-2.5">
                <span
                  className={`inline-block text-xs font-bold px-2.5 py-1 rounded-md ${activeStyle.badgeBg}`}
                >
                  Dimension {activeDimension.index} · {activeDimension.name}
                </span>
                <h3 className="font-display text-xl font-bold text-[#0F172A]">
                  {activeDimension.question}
                </h3>
                <p className="text-sm sm:text-base text-slate-600 leading-[1.6]">
                  {activeDimension.summary}
                </p>
              </div>
              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5">
                <p className="text-xs font-bold text-[#0F172A] mb-3">
                  What this dimension illuminates
                </p>
                <ul className="space-y-2">
                  {activeDimension.whatItReveals.map((item) => (
                    <li
                      key={item}
                      className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-600"
                    >
                      <span
                        className="mt-1.5 w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: activeStyle.accentColor }}
                        aria-hidden="true"
                      />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Full-width widened 5-Module Roadmap Visual with zero side blank spaces */}
      <div className="w-full mt-4 overflow-hidden">
        <img
          src="/assets/aistudio/image_b3bf4745.png"
          alt="Winding pathway showing the five assessment modules in sequence: 1. Interests, 2. Aptitude, 3. Personality, 4. Adaptability, and 5. Soft Skills"
          referrerPolicy="no-referrer"
          className="w-full h-auto object-cover object-center mix-blend-multiply block"
        />
      </div>
    </section>
  );
};
