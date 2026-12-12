import React, { useState } from 'react';
import { Gamepad2, BarChart3, Send, Compass, Rocket, ArrowRight } from 'lucide-react';
import { CAREER_JOURNEY_STEPS, MAPPING_STAGES } from '../data/talenttrackData';

const STEP_THEMES = [
  {
    icon: <Gamepad2 className="w-6 h-6 text-white" strokeWidth={2} />,
    circleBg: 'bg-[#14B8A6]',
    ringBg: 'ring-teal-500/20',
    activeBox: 'bg-teal-50 border-teal-500',
  },
  {
    icon: <BarChart3 className="w-6 h-6 text-white" strokeWidth={2} />,
    circleBg: 'bg-[#2563EB]',
    ringBg: 'ring-blue-600/20',
    activeBox: 'bg-blue-50 border-blue-600',
  },
  {
    icon: <Send className="w-6 h-6 text-white" strokeWidth={2} />,
    circleBg: 'bg-[#7C3AED]',
    ringBg: 'ring-violet-600/20',
    activeBox: 'bg-violet-50 border-violet-600',
  },
  {
    icon: <Compass className="w-6 h-6 text-white" strokeWidth={2} />,
    circleBg: 'bg-[#F43F5E]',
    ringBg: 'ring-rose-500/20',
    activeBox: 'bg-rose-50 border-rose-500',
  },
  {
    icon: <Rocket className="w-6 h-6 text-[#111111]" strokeWidth={2} />,
    circleBg: 'bg-[#F5C542]',
    ringBg: 'ring-amber-400/25',
    activeBox: 'bg-amber-50 border-amber-500',
  },
];

const MAPPING_CARD_STYLES = [
  'border-teal-200 bg-gradient-to-br from-teal-50/70 to-white',
  'border-blue-200 bg-gradient-to-br from-blue-50/70 to-white',
  'border-amber-200 bg-gradient-to-br from-amber-50/70 to-white',
];

const MAPPING_BADGE_STYLES = [
  'bg-teal-600 text-white',
  'bg-blue-600 text-white',
  'bg-[#F5C542] text-[#111111]',
];

export const CareerDirectionSection: React.FC = () => {
  const [activeIdx, setActiveIdx] = useState(0);
  const currentStep = CAREER_JOURNEY_STEPS[activeIdx];

  return (
    <section id="journey" className="bg-slate-50/90 py-12 sm:py-16 border-t border-slate-200/70">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Top White Card: Your Journey */}
        <div className="relative overflow-hidden rounded-3xl bg-white border border-slate-200/80 shadow-xs p-5 sm:p-8 lg:p-12">
          {/* Subtle vibrant golden & teal swoosh accent */}
          <svg
            viewBox="0 0 220 140"
            className="pointer-events-none absolute right-0 top-0 w-36 sm:w-56 h-auto opacity-80"
            aria-hidden="true"
          >
            <path
              d="M30 0 Q100 95 220 55"
              fill="none"
              stroke="#F5C542"
              strokeWidth="2"
            />
            <path
              d="M90 0 Q150 75 220 35"
              fill="none"
              stroke="#14B8A6"
              strokeOpacity="0.45"
              strokeWidth="1.5"
            />
          </svg>

          <div className="relative z-10 max-w-2xl space-y-2.5 mb-8 sm:mb-10">
            <p className="inline-block bg-violet-600 text-white text-xs font-bold px-3.5 py-1 rounded-full">
              Your Journey
            </p>
            <h2
              className="font-display font-bold text-[#0F172A] tracking-[-0.02em] leading-[1.15]"
              style={{
                fontSize: 'clamp(1.65rem, 3vw, 2.4rem)',
                textWrap: 'balance',
              }}
            >
              A Simple, Engaging Experience
            </h2>
            <p className="text-sm sm:text-base text-slate-600">
              No stress. No right or wrong answers. Just five clear steps toward
              real direction.
            </p>
          </div>

          {/* 5 Equal-Width Vibrant Colored Medallion Steps */}
          <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 lg:gap-5 items-stretch">
            {CAREER_JOURNEY_STEPS.map((step, idx) => {
              const isCurrent = idx === activeIdx;
              const theme = STEP_THEMES[idx];
              return (
                <div key={step.id} className="relative flex">
                  <button
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    aria-pressed={isCurrent}
                    className={`w-full text-center p-4 rounded-2xl border transition-all duration-150 flex flex-col items-center cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F172A] ${
                      isCurrent
                        ? `${theme.activeBox} shadow-xs`
                        : 'bg-white border-slate-100 lg:border-transparent hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl ${theme.circleBg} flex items-center justify-center mb-3.5 shadow-sm transition-all ${
                        isCurrent ? `ring-8 ${theme.ringBg} scale-105` : 'opacity-90'
                      }`}
                    >
                      {theme.icon}
                    </div>
                    <h3 className="font-display font-bold text-sm sm:text-base text-[#0F172A]">
                      {step.label}
                    </h3>
                    <p className="mt-1 text-xs text-slate-600 leading-[1.45]">
                      {step.caption}
                    </p>
                  </button>

                  {idx < CAREER_JOURNEY_STEPS.length - 1 && (
                    <ArrowRight
                      className="hidden lg:block pointer-events-none absolute -right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 z-10"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Interactive Active Stage Explanation Strip */}
          <div className="mt-6 pt-5 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3">
            <p className="text-xs sm:text-sm text-slate-700 leading-[1.6]">
              <span className="font-bold text-[#0F172A]">
                0{activeIdx + 1}. {currentStep.label}:{' '}
              </span>
              {currentStep.detail}
            </p>
            <span className="text-xs text-slate-500 sm:whitespace-nowrap">
              Helps explore possibilities · Never dictates a path
            </span>
          </div>
        </div>

        {/* The Power of Mapping (3 Vibrant Stage Cards) */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {MAPPING_STAGES.map((stage, idx) => (
            <div
              key={stage.step}
              className={`border rounded-2xl p-6 space-y-2.5 ${MAPPING_CARD_STYLES[idx]}`}
            >
              <span
                className={`inline-block font-mono text-xs font-bold px-2.5 py-1 rounded-md tabular-nums ${MAPPING_BADGE_STYLES[idx]}`}
              >
                {stage.step} — {stage.title}
              </span>
              <h3 className="font-display font-bold text-base text-[#0F172A]">
                {stage.description}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 leading-[1.55]">
                {stage.outcome}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
