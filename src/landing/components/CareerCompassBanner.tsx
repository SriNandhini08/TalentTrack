import React from 'react';

export const CareerCompassBanner: React.FC = () => {
  return (
    <section className="bg-white pb-12 sm:pb-16 lg:pb-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#0F172A] via-[#111827] to-[#1E293B] px-5 py-5 sm:px-9 sm:py-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-5 shadow-lg shadow-slate-900/10">
          {/* Subtle golden & teal sweeping curves */}
          <svg
            viewBox="0 0 360 120"
            className="pointer-events-none absolute right-24 top-0 h-full w-auto opacity-55"
            aria-hidden="true"
          >
            <path
              d="M0 110 Q160 15 360 80"
              fill="none"
              stroke="#F5C542"
              strokeWidth="1.5"
            />
            <path
              d="M30 120 Q190 45 360 105"
              fill="none"
              stroke="#14B8A6"
              strokeOpacity="0.65"
              strokeWidth="1.25"
            />
          </svg>

          <div className="relative z-10 flex items-center gap-3.5 sm:gap-4">
            <div className="w-11 h-11 rounded-xl bg-white/10 border border-[#F5C542]/45 flex items-center justify-center shrink-0">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M7 4H17V10C17 12.7614 14.7614 15 12 15C9.23858 15 7 12.7614 7 10V4Z"
                  fill="#F5C542"
                />
                <path
                  d="M7 6H4.5C4.5 8.5 5.5 10 7 10.5M17 6H19.5C19.5 8.5 18.5 10 17 10.5"
                  stroke="#F5C542"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <path
                  d="M12 15V19M8.5 19.5H15.5"
                  stroke="#F5C542"
                  strokeWidth="1.75"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <div>
              <h3 className="font-display font-bold text-base sm:text-lg text-white">
                TalentTrack — Your Career Compass
              </h3>
            </div>
          </div>

        </div>
      </div>
    </section>
  );
};
