import React from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Play } from 'lucide-react';
import { useCleanSprite } from '../utils/cleanSprite';
import { SPIDER_SPRITES } from './SpiderManStage';

export interface ModuleIntroDefinition {
  key: string;
  number: number;
  title: string;
  shortTitle: string;
  instructions: string;
  introSummary: string;
  howItWorks: string;
  estimatedTime: string;
  answerType: 'choice4' | 'likert5';
  accentColor: string;
  startNumber: number;
  endNumber: number;
}

interface ModuleIntroSlideProps {
  module: ModuleIntroDefinition;
  answeredInModule: number;
  spiderEnabled: boolean;
  onStartModule: () => void;
}

export const ModuleIntroSlide: React.FC<ModuleIntroSlideProps> = ({
  module,
  answeredInModule,
  spiderEnabled,
  onStartModule,
}) => {
  // Alternate dynamic hero cutouts so each module feels fresh and playful
  const rawSprite =
    module.number % 2 === 1 ? SPIDER_SPRITES.leap : SPIDER_SPRITES.perch;
  const heroSprite = useCleanSprite(rawSprite);

  const startLabel = String(module.startNumber);
  const endLabel = String(module.endNumber);
  const totalInModule = module.endNumber - module.startNumber + 1;
  const isResuming = answeredInModule > 0 && answeredInModule < totalInModule;

  return (
    <motion.section
      key={`intro-${module.key}`}
      initial={{ opacity: 0, y: 24, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -28, scale: 0.98 }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      aria-label={`Introduction to Module ${module.number}: ${module.title}`}
      className="relative mx-auto w-full max-w-[1080px] overflow-hidden rounded-2xl border-2 border-[#141413] bg-[#0B1120] text-white shadow-[8px_8px_0px_#141413]"
    >
      {/* Subtle atmospheric city-night radial glow & halftone grid on dark left canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(circle at 24% 38%, rgba(37, 99, 235, 0.24) 0%, transparent 54%), radial-gradient(rgba(255, 255, 255, 0.06) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 20px 20px',
        }}
      />

      {/* Subtle skyline silhouettes along the bottom-left for depth (matching reference mood) */}
      <svg
        aria-hidden="true"
        viewBox="0 0 800 180"
        preserveAspectRatio="none"
        className="pointer-events-none absolute bottom-0 left-0 h-32 w-full opacity-25 sm:h-40 md:w-3/4"
      >
        <path
          d="M0 180 L0 120 L38 120 L38 82 L82 82 L82 132 L118 132 L118 58 L164 58 L164 114 L208 114 L208 92 L256 92 L256 44 L298 44 L298 122 L344 122 L344 74 L392 74 L392 108 L442 108 L442 64 L496 64 L496 135 L546 135 L546 88 L600 88 L600 180 Z"
          fill="#1E293B"
        />
      </svg>

      {/* Sharp Diagonal Crimson Wedge on the Right Side (reference split geometry) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-[46%] md:block"
        style={{
          clipPath: 'polygon(24% 0, 100% 0, 100% 100%, 0% 100%)',
          background:
            'linear-gradient(155deg, #E11D48 0%, #B91C1C 58%, #7F1D1D 100%)',
        }}
      />

      {/* Mobile / Tablet angled crimson panel behind the hero sprite */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 sm:h-48 md:hidden"
        style={{
          clipPath: 'polygon(0 28%, 100% 0, 100% 100%, 0 100%)',
          background:
            'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)',
        }}
      />

      {/* Subtle thin diagonal divider gleam */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-[45.8%] hidden w-px bg-white/15 md:block"
      />

      {/* Main Split Content */}
      <div className="relative z-10 grid grid-cols-1 items-center gap-4 px-5 py-6 sm:px-8 sm:py-8 md:min-h-[440px] md:grid-cols-12 md:gap-4 md:px-12 md:py-10">
        {/* Left Column: Simple Explanation & Start CTA */}
        <div className="flex flex-col items-start md:col-span-7">
          {/* Crisp rectangular brand/module tag echoing the reference lockup */}
          <div className="mb-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold tracking-wide text-slate-300 sm:mb-3 sm:gap-2.5 sm:text-xs">
            <span className="bg-[#DC2626] px-2 py-0.5 font-display text-[10px] font-bold tracking-widest text-white uppercase sm:text-[11px]">
              Module {module.number} of 5
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="font-mono-num text-slate-200">
              Cards {startLabel}–{endLabel}
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span className="text-slate-300">{module.estimatedTime}</span>
          </div>

          <h1
            className="mb-3 font-display text-2xl leading-[1.08] font-bold tracking-tight text-white sm:mb-4 sm:text-4xl lg:text-5xl"
            style={{ textWrap: 'balance' }}
          >
            {module.title}
          </h1>

          {/* Plain-English explanation of what the test is and what to do */}
          <p className="mb-2.5 max-w-xl text-sm leading-relaxed font-semibold text-slate-100 sm:mb-3 sm:text-base lg:text-lg">
            {module.introSummary}
          </p>

          <p className="mb-4 max-w-xl text-xs leading-relaxed text-slate-300 sm:mb-6 sm:text-sm lg:text-[15px]">
            {module.howItWorks}
          </p>

          {/* Simple Quick Fact Line */}
          <div className="mb-5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-300 sm:mb-7 sm:gap-x-4">
            <span>
              Answer type:{' '}
              <strong className="text-white">
                {module.answerType === 'likert5'
                  ? '5-point rating (5 to 1)'
                  : 'Single choice (A–D)'}
              </strong>
            </span>
            <span aria-hidden="true" className="text-slate-500">
              ·
            </span>
            <span>
              Progress:{' '}
              <strong className="font-mono-num text-[#FACC15]">
                {answeredInModule}/{totalInModule} answered
              </strong>
            </span>
          </div>

          {/* Primary Light Rounded Action Button (reference CTA placement) */}
          <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto sm:gap-4">
            <motion.button
              type="button"
              onClick={onStartModule}
              whileHover={{ scale: 1.03, y: -1 }}
              whileTap={{ scale: 0.97 }}
              transition={{ duration: 0.14 }}
              className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-full border-2 border-[#141413] bg-white px-6 py-2.5 text-sm font-bold text-[#0F172A] shadow-[0_4px_0_#FACC15] transition-colors hover:bg-[#FACC15] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto sm:py-3 sm:text-base"
            >
              <Play className="h-4 w-4 fill-current text-[#DC2626]" />
              <span className="whitespace-nowrap">
                {isResuming
                  ? `Continue Module ${module.number}`
                  : `Start Module ${module.number}`}
              </span>
              <ArrowRight className="h-4 w-4" />
            </motion.button>

            <span className="font-mono-num hidden text-xs text-slate-400 md:inline">
              Press Enter to begin
            </span>
          </div>
        </div>

        {/* Right Column: Dynamic Spider-Man Cutout over the Crimson Wedge */}
        <div className="relative flex items-center justify-center pt-2 md:col-span-5 md:min-h-[340px] md:pt-0">
          {spiderEnabled ? (
            <motion.div
              initial={{ x: 48, y: -24, opacity: 0, scale: 0.9 }}
              animate={{ x: 0, y: 0, opacity: 1, scale: 1 }}
              transition={{
                type: 'spring',
                stiffness: 200,
                damping: 20,
                delay: 0.08,
              }}
              className="relative flex items-center justify-center"
            >
              {/* Web Strand Anchoring to Top Corner */}
              <svg
                aria-hidden="true"
                viewBox="0 0 120 120"
                className="pointer-events-none absolute -top-12 right-2 hidden h-28 w-28 opacity-85 md:block"
              >
                <line
                  x1="114"
                  y1="0"
                  x2="26"
                  y2="110"
                  stroke="rgba(255,255,255,0.85)"
                  strokeWidth="2.2"
                />
              </svg>

              <motion.img
                src={heroSprite}
                alt="Spider-Man ready for the module"
                animate={{ y: [0, -8, 0] }}
                transition={{
                  duration: 3.4,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }}
                className="h-40 w-auto object-contain drop-shadow-[0_18px_24px_rgba(0,0,0,0.55)] sm:h-52 md:h-72 lg:h-[340px]"
              />
            </motion.div>
          ) : (
            <div className="flex h-32 w-32 items-center justify-center rounded-2xl border-2 border-white/20 bg-white/10 font-display text-4xl font-bold text-white/90 sm:h-44 sm:w-44 sm:text-5xl">
              {module.number}/5
            </div>
          )}
        </div>
      </div>
    </motion.section>
  );
};
