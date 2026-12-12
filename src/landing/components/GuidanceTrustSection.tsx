import React from 'react';
import { ExternalLink, ShieldCheck, Target, Flag } from 'lucide-react';

export const GuidanceTrustSection: React.FC = () => {
  return (
    <section className="bg-slate-50/90 pb-12 sm:pb-16 lg:pb-20">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 sm:space-y-8">
        {/* Expert Guidance — Guidance You Can Trust Card */}
        <div className="relative overflow-hidden rounded-3xl border border-sky-200/80 bg-gradient-to-r from-[#FFFFFF] via-[#F8FAFC] to-[#FEF3C7]/75 shadow-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Left Copy & 3 Vibrant Trust Pillars */}
            <div className="lg:col-span-6 p-6 sm:p-9 lg:p-12 space-y-6 flex flex-col justify-center z-10">
              <div className="space-y-2.5">
                <p className="inline-block bg-[#F5C542] text-[#111111] text-xs font-bold px-3.5 py-1 rounded-full">
                  Expert Guidance
                </p>
                <h2
                  className="font-display font-bold text-[#0F172A] tracking-[-0.02em] leading-[1.15]"
                  style={{
                    fontSize: 'clamp(1.75rem, 3vw, 2.4rem)',
                    textWrap: 'balance',
                  }}
                >
                  Guidance You Can Trust
                </h2>
                <p className="text-sm sm:text-base text-slate-600 max-w-md">
                  Thoughtful guidance built around proven ideas—so families can
                  explore the future with clarity.
                </p>
              </div>

              {/* 3 Colorful Pillar Icons */}
              <div className="grid grid-cols-3 gap-2 sm:gap-5 pt-2">
                <div className="text-center pr-1.5 sm:pr-4 border-r border-slate-200 flex flex-col items-center space-y-2">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-xs">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <p className="font-display font-semibold text-[11px] sm:text-sm text-[#0F172A] leading-snug">
                    Thoughtful Design
                  </p>
                </div>

                <div className="text-center px-1.5 sm:px-3 border-r border-slate-200 flex flex-col items-center space-y-2">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#2563EB] text-white flex items-center justify-center shadow-xs">
                    <Target className="w-5 h-5" />
                  </div>
                  <p className="font-display font-semibold text-[11px] sm:text-sm text-[#0F172A] leading-snug">
                    Clear Profile Insights
                  </p>
                </div>

                <div className="text-center pl-1.5 sm:pl-3 flex flex-col items-center space-y-2">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-[#F43F5E] text-white flex items-center justify-center shadow-xs">
                    <Flag className="w-5 h-5" />
                  </div>
                  <p className="font-display font-semibold text-[11px] sm:text-sm text-[#0F172A] leading-snug">
                    Practical Next Steps
                  </p>
                </div>
              </div>

              <div className="pt-1 flex flex-wrap items-center gap-3">
                <a
                  href="https://expertguidance.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#1B5E3A] hover:bg-[#154b2e] text-white text-xs sm:text-sm font-bold transition-colors shadow-xs"
                >
                  <span>Learn More</span>
                  <ExternalLink className="w-4 h-4" aria-hidden="true" />
                </a>
              </div>
            </div>

            {/* Right Column: Mentor & Student Guidance Image fitting cleanly edge-to-edge */}
            <div className="lg:col-span-6 relative h-[250px] sm:h-[330px] lg:h-auto lg:min-h-0 flex items-stretch">
              <img
                src="/assets/aistudio/image_a17224fe.png"
                alt="Guidance mentor reviewing career exploration ideas on a laptop with a student"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center block"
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

        {/* Vibrant Warm-Light Our Goal Strip matching the Coral & Blue Target */}
        <div className="rounded-3xl bg-gradient-to-r from-[#FFF1F2]/60 via-white to-[#EFF6FF] border border-rose-200/80 px-6 py-7 sm:px-10 sm:py-10 flex flex-col md:flex-row md:items-center justify-between gap-6 shadow-xs">
          <div className="space-y-2.5 max-w-2xl">
            <p className="inline-block bg-rose-600 text-white text-xs font-bold px-3 py-1 rounded-full">
              Our Goal
            </p>
            <h3 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] leading-[1.25]">
              Every student has potential. Every student deserves the
              opportunity to understand it.
            </h3>
            <p className="text-sm sm:text-base text-slate-600 leading-[1.6]">
              We help students spot their own strengths, explore meaningful
              possibilities, and step toward their future with confidence.
            </p>
          </div>
          <div className="shrink-0 flex justify-center md:justify-end">
            <img
              src="/assets/aistudio/image_b89c938a.png"
              alt="Dart hitting the bullseye of a target representing clear student goals"
              referrerPolicy="no-referrer"
              className="w-40 sm:w-52 md:w-60 h-auto object-contain mix-blend-multiply"
            />
          </div>
        </div>
      </div>
    </section>
  );
};
