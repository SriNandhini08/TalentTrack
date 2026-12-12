import React from 'react';
import { ArrowRight, Play } from 'lucide-react';
import { Link } from 'react-router-dom';

interface HeroSectionProps {
  onScrollToJourney: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  onScrollToJourney,
}) => {
  return (
    <section
      id="top"
      className="relative overflow-hidden bg-gradient-to-r from-[#F8FAFC] via-[#EFF8FF] to-[#E3F3FD]"
    >
      {/* Left Editorial Content aligned to standard container */}
      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-9 pb-7 sm:pt-12 sm:pb-10 lg:py-24">
        <div className="lg:w-[49%] space-y-4 sm:space-y-6">
          <p className="inline-block bg-[#F5C542] text-[#111111] text-xs sm:text-sm font-bold px-3.5 py-1.5 rounded-md shadow-xs">
            Know Yourself. Shape Your Future.
          </p>

          <h1
            className="font-display font-extrabold text-[#0F172A] tracking-[-0.03em] leading-[1.08]"
            style={{
              fontSize: 'clamp(2rem, 4.1vw, 3.65rem)',
              textWrap: 'balance',
            }}
          >
            Before You Choose Your Future, Discover{' '}
            <span className="text-[#0D9488]">Yourself.</span>
          </h1>

          <p className="text-sm sm:text-lg text-slate-700 leading-[1.65] max-w-lg">
            Spot what excites you, see where you shine, and explore career
            paths built around who you really are.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 sm:gap-4">
            <div className="flex max-w-sm flex-col gap-1.5">
              <Link
                to="/login/student"
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 text-sm sm:text-base font-bold text-[#111111] bg-[#F5C542] rounded-full shadow-md shadow-amber-500/20 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F172A]"
              >
                <span>Start Assessment</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>
              <p className="text-xs text-slate-600 sm:text-sm">
                Discover your strengths, interests and career possibilities.
              </p>
            </div>

            <button
              type="button"
              onClick={onScrollToJourney}
              className="inline-flex items-center justify-center gap-2.5 px-4 py-3 text-sm sm:text-base font-semibold text-[#0F172A] bg-white/90 hover:bg-white border border-sky-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F172A] rounded-full shadow-xs"
            >
              <span className="inline-flex items-center justify-center w-7 h-7 rounded-full bg-[#2563EB] text-white shrink-0">
                <Play className="w-3 h-3 fill-white ml-0.5" aria-hidden="true" />
              </span>
              <span>Discover How It Works</span>
            </button>
          </div>
        </div>
      </div>

      {/* Full-bleed Right-Half Merged Image matching its cool sky tones seamlessly */}
      <div className="relative lg:absolute lg:inset-y-0 lg:right-0 lg:w-[54%]">
        <img
          src="/assets/aistudio/image_1c2157d1.png"
          alt="Person stepping forward along a rising pathway toward five capability icons and a sunlit city horizon"
          referrerPolicy="no-referrer"
          className="w-full h-[260px] sm:h-[360px] md:h-[420px] lg:h-full object-cover object-[60%_center] lg:object-center block"
        />
        {/* Seamless horizontal merge gradient matching the vibrant sky backdrop */}
        <div
          className="hidden lg:block pointer-events-none absolute inset-y-0 left-0 w-36 bg-gradient-to-r from-[#EBF5FE] via-[#EBF5FE]/75 to-transparent"
          aria-hidden="true"
        />
        <div
          className="lg:hidden pointer-events-none absolute inset-x-0 top-0 h-10 bg-gradient-to-b from-[#EBF5FE] to-transparent"
          aria-hidden="true"
        />
      </div>

      {/* Smooth Curved Wave Divider transitioning cleanly into white */}
      <div className="relative z-20 -mt-10 sm:-mt-14 lg:mt-0 lg:absolute lg:bottom-0 lg:left-0 lg:right-0 leading-none pointer-events-none">
        <svg
          viewBox="0 0 1440 72"
          fill="none"
          preserveAspectRatio="none"
          className="w-full h-10 sm:h-14 block"
          aria-hidden="true"
        >
          <path
            d="M0 32 C360 76, 1080 -8, 1440 42 L1440 72 L0 72 Z"
            fill="#FFFFFF"
          />
        </svg>
      </div>
    </section>
  );
};
