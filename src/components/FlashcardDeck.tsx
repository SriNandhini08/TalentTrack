import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Expand,
  ImageOff,
  Sparkles,
} from 'lucide-react';

export type FlashcardOptionId = 'A' | 'B' | 'C' | 'D' | '5' | '4' | '3' | '2' | '1';

export interface FlashcardOption {
  id: FlashcardOptionId;
  text: string;
}

export interface FlashcardQuestion {
  id: string;
  displayNumber: string;
  moduleTitle: string;
  answerType: 'choice4' | 'likert5';
  question: string;
  imageUrl: string;
  imageAlt: string;
  sceneHint: string;
  options: FlashcardOption[];
}

interface FlashcardDeckProps {
  question: FlashcardQuestion;
  questionIndex: number;
  totalQuestions: number;
  direction: 1 | -1;
  selectedOptionId?: FlashcardOptionId;
  fxEnabled: boolean;
  imageIsDiagram?: boolean;
  canGoPrev: boolean;
  canGoNext: boolean;
  onSelectOption: (option: FlashcardOption, optionIndex: number) => void;
  onSwipeNext: () => void;
  onSwipePrev: () => void;
}

interface OptionStyle {
  badgeBg: string;
  hoverBorder: string;
  selectedBg: string;
  selectedBorder: string;
  selectedShadow: string;
  ringColor: string;
}

const OPTION_PALETTES: Record<FlashcardOptionId, OptionStyle> = {
  A: {
    badgeBg: '#2563EB',
    hoverBorder: 'hover:border-[#2563EB] hover:bg-[#EFF6FF]',
    selectedBg: 'bg-[#EFF6FF]',
    selectedBorder: 'border-[#2563EB]',
    selectedShadow: 'shadow-[0_4px_0_#2563EB]',
    ringColor: 'focus-visible:outline-[#2563EB]',
  },
  B: {
    badgeBg: '#E11D48',
    hoverBorder: 'hover:border-[#E11D48] hover:bg-[#FFF1F2]',
    selectedBg: 'bg-[#FFF1F2]',
    selectedBorder: 'border-[#E11D48]',
    selectedShadow: 'shadow-[0_4px_0_#E11D48]',
    ringColor: 'focus-visible:outline-[#E11D48]',
  },
  C: {
    badgeBg: '#D97706',
    hoverBorder: 'hover:border-[#D97706] hover:bg-[#FFFBEB]',
    selectedBg: 'bg-[#FFFBEB]',
    selectedBorder: 'border-[#D97706]',
    selectedShadow: 'shadow-[0_4px_0_#D97706]',
    ringColor: 'focus-visible:outline-[#D97706]',
  },
  D: {
    badgeBg: '#059669',
    hoverBorder: 'hover:border-[#059669] hover:bg-[#ECFDF5]',
    selectedBg: 'bg-[#ECFDF5]',
    selectedBorder: 'border-[#059669]',
    selectedShadow: 'shadow-[0_4px_0_#059669]',
    ringColor: 'focus-visible:outline-[#059669]',
  },
  '5': {
    badgeBg: '#E11D48',
    hoverBorder: 'hover:border-[#E11D48] hover:bg-[#FFF1F2]',
    selectedBg: 'bg-[#FFF1F2]',
    selectedBorder: 'border-[#E11D48]',
    selectedShadow: 'shadow-[0_3px_0_#E11D48]',
    ringColor: 'focus-visible:outline-[#E11D48]',
  },
  '4': {
    badgeBg: '#EA580C',
    hoverBorder: 'hover:border-[#EA580C] hover:bg-[#FFF7ED]',
    selectedBg: 'bg-[#FFF7ED]',
    selectedBorder: 'border-[#EA580C]',
    selectedShadow: 'shadow-[0_3px_0_#EA580C]',
    ringColor: 'focus-visible:outline-[#EA580C]',
  },
  '3': {
    badgeBg: '#D97706',
    hoverBorder: 'hover:border-[#D97706] hover:bg-[#FFFBEB]',
    selectedBg: 'bg-[#FFFBEB]',
    selectedBorder: 'border-[#D97706]',
    selectedShadow: 'shadow-[0_3px_0_#D97706]',
    ringColor: 'focus-visible:outline-[#D97706]',
  },
  '2': {
    badgeBg: '#2563EB',
    hoverBorder: 'hover:border-[#2563EB] hover:bg-[#EFF6FF]',
    selectedBg: 'bg-[#EFF6FF]',
    selectedBorder: 'border-[#2563EB]',
    selectedShadow: 'shadow-[0_3px_0_#2563EB]',
    ringColor: 'focus-visible:outline-[#2563EB]',
  },
  '1': {
    badgeBg: '#4F46E5',
    hoverBorder: 'hover:border-[#4F46E5] hover:bg-[#EEF2FF]',
    selectedBg: 'bg-[#EEF2FF]',
    selectedBorder: 'border-[#4F46E5]',
    selectedShadow: 'shadow-[0_3px_0_#4F46E5]',
    ringColor: 'focus-visible:outline-[#4F46E5]',
  },
};

const cardVariants = {
  enter: (dir: number) => ({
    y: dir > 0 ? 320 : -320,
    rotateX: dir > 0 ? -10 : 10,
    scale: 0.95,
    opacity: 0,
  }),
  center: {
    y: 0,
    rotateX: 0,
    scale: 1,
    opacity: 1,
    transition: {
      type: 'spring' as const,
      stiffness: 300,
      damping: 25,
      mass: 0.85,
    },
  },
  exit: (dir: number) => ({
    y: dir > 0 ? -340 : 320,
    rotateX: dir > 0 ? 12 : -12,
    scale: 0.94,
    opacity: 0,
    transition: {
      duration: 0.24,
      ease: [0.22, 1, 0.36, 1] as const,
    },
  }),
};

export const FlashcardDeck: React.FC<FlashcardDeckProps> = ({
  question,
  questionIndex,
  totalQuestions,
  direction,
  selectedOptionId,
  fxEnabled,
  imageIsDiagram = false,
  canGoPrev,
  canGoNext,
  onSelectOption,
  onSwipeNext,
  onSwipePrev,
}) => {
  const [erroredImageId, setErroredImageId] = useState<string | null>(null);
  const [zoomPhoto, setZoomPhoto] = useState(false);
  const touchStartY = useRef<number | null>(null);
  const imageError = erroredImageId === question.id;

  // Touch-only vertical swipe
  const handleTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    touchStartY.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    if (touchStartY.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartY.current;
    const deltaY = touchStartY.current - endY;
    touchStartY.current = null;

    if (deltaY > 55 && canGoNext) {
      onSwipeNext();
    } else if (deltaY < -55 && canGoPrev) {
      onSwipePrev();
    }
  };

  const isLikert = question.answerType === 'likert5';

  return (
    <div
      className="relative mx-auto w-full max-w-[1080px] pt-4 pb-2 sm:pt-6 sm:pb-3"
      style={{ perspective: '1200px' }}
    >
      {/* Colorful Stacked Flashcards behind active card */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-3 top-8 -bottom-1.5 translate-y-2.5 rotate-[1.2deg] rounded-2xl border-2 border-[#141413] bg-[#FDE047] shadow-sm sm:inset-x-7 sm:top-10 sm:-bottom-2 sm:translate-y-3 sm:rotate-[1.4deg]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-1.5 top-7 -bottom-0.5 translate-y-1 -rotate-[0.8deg] rounded-2xl border-2 border-[#141413] bg-[#60A5FA] shadow-sm sm:inset-x-4 sm:top-9 sm:-bottom-1 sm:translate-y-1.5 sm:-rotate-[1deg]"
      />

      {/* Active Binder Flashcard */}
      <div className="relative z-10">
        {/* Twin Metallic Binder Rings */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-4 right-0 left-0 z-20 flex justify-center gap-20 sm:-top-5 sm:gap-48"
        >
          {[0, 1].map((ringIdx) => (
            <div key={ringIdx} className="relative flex flex-col items-center">
              <div className="h-7 w-4 rounded-full border-[3px] border-[#64748B] bg-gradient-to-b from-white via-slate-200 to-slate-400 shadow-[0_2px_4px_rgba(15,23,42,0.3)] sm:h-9 sm:w-5 sm:border-[3.5px]" />
              <div className="-mt-2 h-3 w-3 rounded-full border-2 border-[#141413] bg-[#EEF6FF] sm:-mt-2.5 sm:h-3.5 sm:w-3.5" />
            </div>
          ))}
        </div>

        <AnimatePresence mode="popLayout" custom={direction} initial={false}>
          <motion.article
            key={question.id}
            custom={direction}
            variants={cardVariants}
            initial="enter"
            animate="center"
            exit="exit"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            style={{ transformOrigin: 'top center' }}
            className="flashcard-grid-paper relative cursor-default overflow-hidden rounded-2xl border-2 border-[#141413] p-4 pt-6 shadow-[4px_4px_0px_#141413] sm:p-6 sm:pt-8 sm:shadow-[6px_6px_0px_#141413] lg:p-7 lg:pt-9"
          >
            {/* Playful Corner Comic Star & Lightning Accent */}
            <svg
              aria-hidden="true"
              viewBox="0 0 120 120"
              className="pointer-events-none absolute top-2 right-3 h-20 w-20 opacity-85"
            >
              {fxEnabled && (
                <path
                  d="M120 0 L52 0 M120 0 L72 48 M120 0 L120 68 M96 0 Q90 24 120 26"
                  fill="none"
                  stroke="#93C5FD"
                  strokeWidth="1.4"
                />
              )}
              <polygon
                points="28,12 31,19 38,19 33,24 35,31 28,27 21,31 23,24 18,19 25,19"
                fill="#FACC15"
                stroke="#141413"
                strokeWidth="1.2"
              />
              <polygon
                points="66,18 60,32 67,32 62,46 76,28 69,28"
                fill="#FB923C"
                stroke="#141413"
                strokeWidth="1.2"
              />
            </svg>

            {/* Two-Column Balanced Flashcard Interior */}
            <div className="grid grid-cols-1 items-stretch gap-4 sm:gap-5 lg:grid-cols-12 lg:gap-8">
              {/* Left Column: Diagram SVG or Scenario Photo (5 cols) */}
              <div className="flex flex-col justify-between lg:col-span-5">
                <div className="group relative flex-1 overflow-hidden rounded-xl border-2 border-[#141413] bg-[#DBEAFE] shadow-[3px_3px_0px_#2563EB] sm:shadow-[4px_4px_0px_#2563EB]">
                  {!imageError ? (
                    <img
                      src={question.imageUrl}
                      alt={question.imageAlt}
                      referrerPolicy="no-referrer"
                      onError={() => setErroredImageId(question.id)}
                      className={`aspect-[16/10] max-h-[200px] w-full transition-transform duration-300 ease-out group-hover:scale-[1.03] sm:max-h-[245px] lg:aspect-[4/3] lg:h-full lg:max-h-none lg:min-h-[275px] ${
                        imageIsDiagram
                          ? 'bg-white object-contain'
                          : 'object-cover'
                      }`}
                    />
                  ) : (
                    <div className="flex aspect-[16/10] max-h-[200px] w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#DBEAFE] to-[#FEF08A] p-6 text-center text-[#1E3A8A] sm:max-h-[245px] lg:aspect-[4/3] lg:h-full lg:max-h-none">
                      <ImageOff className="h-7 w-7 opacity-70" />
                      <span className="text-xs font-semibold">{question.sceneHint}</span>
                    </div>
                  )}

                  {/* Measured contrast scrim for inspect button */}
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/55 via-black/15 to-transparent" />

                  <button
                    type="button"
                    onClick={() => setZoomPhoto(true)}
                    className="absolute right-2.5 bottom-2.5 inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-white/30 bg-[#141413]/85 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-xs transition-colors hover:bg-[#141413] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:right-3 sm:bottom-3"
                  >
                    <Expand className="h-3.5 w-3.5 text-[#FACC15]" />
                    <span className="whitespace-nowrap">
                      {imageIsDiagram ? 'Inspect visual' : 'Inspect photo'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Right Column: Question Metadata, Prompt, Options & Flip Bar (7 cols) */}
              <div className="flex flex-col justify-center lg:col-span-7">
                {/* Module-local card number and module title */}
                <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-bold text-[#E11D48] sm:mb-2 sm:text-xs">
                  <span className="font-mono-num">
                    Card {question.displayNumber}
                  </span>
                  <span aria-hidden="true" className="text-[#94A3B8]">
                    ·
                  </span>
                  <span className="font-semibold text-[#2563EB]">
                    {question.moduleTitle}
                  </span>
                  <span aria-hidden="true" className="hidden text-[#94A3B8] sm:inline">
                    ·
                  </span>
                  <span className="hidden font-medium text-[#475569] sm:inline">
                    {isLikert ? '5-point rating' : 'Single choice (A–D)'}
                  </span>
                </div>

                <h2
                  className="mb-3.5 font-display text-base leading-snug font-bold whitespace-pre-line text-[#0F172A] sm:mb-4 sm:text-lg lg:text-xl"
                  style={{ textWrap: 'balance' }}
                >
                  {question.question}
                </h2>

                {isLikert ? (
                  <div>
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#475569]">
                      <span>Scale: 5 (Most like me)</span>
                      <span>1 (Least like me)</span>
                    </div>
                    <div className="flex flex-col gap-2">
                      {question.options.map((opt, idx) => {
                        const isSelected = selectedOptionId === opt.id;
                        const palette = OPTION_PALETTES[opt.id];
                        return (
                          <motion.button
                            key={opt.id}
                            type="button"
                            onClick={() => onSelectOption(opt, idx)}
                            whileHover={{ x: 2 }}
                            whileTap={{ scale: 0.99 }}
                            transition={{ duration: 0.12 }}
                            aria-pressed={isSelected}
                            className={`group relative flex min-h-[46px] w-full cursor-pointer items-center gap-3.5 rounded-xl border-2 px-3.5 py-2.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 ${palette.ringColor} ${
                              isSelected
                                ? `${palette.selectedBorder} ${palette.selectedBg} ${palette.selectedShadow}`
                                : `border-[#CBD5E1] bg-white/95 ${palette.hoverBorder}`
                            }`}
                          >
                            <span
                              style={{
                                backgroundColor: isSelected ? palette.badgeBg : '#F1F5F9',
                                color: isSelected ? '#FFFFFF' : palette.badgeBg,
                                borderColor: isSelected ? '#141413' : '#CBD5E1',
                              }}
                              className="font-mono-num flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs font-bold transition-colors"
                            >
                              {isSelected ? (
                                <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                              ) : (
                                opt.id
                              )}
                            </span>

                            <span className="flex-1 text-sm font-semibold text-[#1E293B]">
                              {opt.text}
                            </span>

                            {isSelected && fxEnabled && (
                              <motion.span
                                initial={{ scale: 0, rotate: -25 }}
                                animate={{ scale: 1, rotate: 0 }}
                                transition={{ type: 'spring', stiffness: 400, damping: 18 }}
                                style={{ color: palette.badgeBg }}
                                className="shrink-0"
                                aria-hidden="true"
                              >
                                <Sparkles className="h-4 w-4" />
                              </motion.span>
                            )}
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3">
                    {question.options.map((opt, idx) => {
                      const isSelected = selectedOptionId === opt.id;
                      const palette = OPTION_PALETTES[opt.id];
                      return (
                        <motion.button
                          key={opt.id}
                          type="button"
                          onClick={() => onSelectOption(opt, idx)}
                          whileHover={{ y: -2 }}
                          whileTap={{ scale: 0.98 }}
                          transition={{ duration: 0.14 }}
                          aria-pressed={isSelected}
                          className={`group relative flex min-h-[54px] cursor-pointer items-start gap-3 rounded-xl border-2 p-3 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 sm:min-h-[76px] sm:gap-3.5 sm:p-3.5 ${palette.ringColor} ${
                            isSelected
                              ? `${palette.selectedBorder} ${palette.selectedBg} ${palette.selectedShadow}`
                              : `border-[#CBD5E1] bg-white/95 ${palette.hoverBorder}`
                          }`}
                        >
                          <span
                            style={{
                              backgroundColor: isSelected ? palette.badgeBg : '#F1F5F9',
                              color: isSelected ? '#FFFFFF' : palette.badgeBg,
                              borderColor: isSelected ? '#141413' : '#CBD5E1',
                            }}
                            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs font-bold transition-colors"
                          >
                            {isSelected ? (
                              <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                            ) : (
                              opt.id
                            )}
                          </span>

                          <span className="flex-1 text-[13.5px] leading-snug font-semibold text-[#1E293B] sm:text-[14px] sm:leading-relaxed">
                            {opt.text}
                          </span>

                          {isSelected && fxEnabled && (
                            <motion.span
                              initial={{ scale: 0, rotate: -25 }}
                              animate={{ scale: 1, rotate: 0 }}
                              transition={{ type: 'spring', stiffness: 400, damping: 18 }}
                              style={{ color: palette.badgeBg }}
                              className="absolute top-2 right-2"
                              aria-hidden="true"
                            >
                              <Sparkles className="h-3.5 w-3.5" />
                            </motion.span>
                          )}
                        </motion.button>
                      );
                    })}
                  </div>
                )}

                {/* Bottom Card Flip Action Strip & Keyboard / Swipe Hints */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3 text-xs font-medium text-[#475569]">
                  <div className="flex w-full items-center gap-2 sm:w-auto">
                    <button
                      type="button"
                      onClick={onSwipeNext}
                      disabled={!canGoNext}
                      className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#141413] bg-[#2563EB] px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-40 sm:flex-initial"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                      <span className="whitespace-nowrap">
                        {questionIndex === totalQuestions - 1
                          ? 'Flip Up to Finish'
                          : 'Flip Up Next'}
                      </span>
                    </button>

                    {canGoPrev && (
                      <button
                        type="button"
                        onClick={onSwipePrev}
                        className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-bold text-[#334155] transition-colors hover:border-[#2563EB] hover:text-[#2563EB] sm:flex-initial"
                      >
                        <ArrowDown className="h-3.5 w-3.5 text-[#2563EB]" />
                        <span className="whitespace-nowrap">Pull Down Prev</span>
                      </button>
                    )}
                  </div>

                  <span className="font-mono-num hidden sm:inline">
                    {isLikert
                      ? 'Keys: 5–1 rate · ↑ / ↓ flip'
                      : 'Keys: A–D select · ↑ / ↓ flip'}
                  </span>
                </div>
              </div>
            </div>
          </motion.article>
        </AnimatePresence>
      </div>

      {/* Photo or Visual Diagram Lightbox Modal */}
      <AnimatePresence>
        {zoomPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setZoomPhoto(false)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/80 p-4 backdrop-blur-xs"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl overflow-hidden rounded-2xl border-2 border-[#141413] bg-[#0F172A] shadow-2xl"
            >
              <img
                src={question.imageUrl}
                alt={question.imageAlt}
                referrerPolicy="no-referrer"
                className={`aspect-[4/3] w-full ${imageIsDiagram ? 'bg-white object-contain' : 'object-cover'}`}
              />
              <div className="flex items-center justify-between gap-4 px-5 py-3.5 text-sm text-white">
                <span className="font-mono-num truncate text-[#E2E8F0]">
                  Card {question.displayNumber}
                </span>
                <button
                  type="button"
                  onClick={() => setZoomPhoto(false)}
                  className="shrink-0 cursor-pointer rounded-lg bg-[#E11D48] px-3.5 py-1.5 text-xs font-bold text-white transition-colors hover:bg-[#BE123C]"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
