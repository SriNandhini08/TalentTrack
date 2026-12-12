import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useCleanSprite } from '../utils/cleanSprite';
import hangSprite from '../assets/sprites/spiderman_hang.png';
import perchSprite from '../assets/sprites/spiderman_perch.png';
import leapSprite from '../assets/sprites/spiderman_leap.png';

export type SpiderAction =
  | { type: 'idle'; key: number }
  | { type: 'select'; optionIndex: number; key: number }
  | { type: 'swing'; direction: 1 | -1; key: number }
  | { type: 'sense'; key: number };

interface SpiderManStageProps {
  enabled: boolean;
  questionIndex: number;
  action: SpiderAction;
  onPoke?: () => void;
}

export const SPIDER_SPRITES = {
  hang: hangSprite,
  perch: perchSprite,
  leap: leapSprite,
} as const;

const HANG_SPRITE = hangSprite;
const PERCH_SPRITE = perchSprite;
const LEAP_SPRITE = leapSprite;

type RoamSpot = 'top-right' | 'top-left' | 'side-right' | 'side-left';

const OPTION_WEB_COLORS = ['#2563EB', '#E11D48', '#D97706', '#059669'];

export const SpiderManStage: React.FC<SpiderManStageProps> = ({
  enabled,
  questionIndex,
  action,
  onPoke,
}) => {
  const hangSrc = useCleanSprite(HANG_SPRITE);
  const perchSrc = useCleanSprite(PERCH_SPRITE);
  const leapSrc = useCleanSprite(LEAP_SPRITE);

  const [roamSpot, setRoamSpot] = useState<RoamSpot>('top-right');
  const [webBurst, setWebBurst] = useState<{
    id: number;
    label: string;
    color: string;
  } | null>(null);
  const [isSwingingAcross, setIsSwingingAcross] = useState<{
    id: number;
    direction: 1 | -1;
  } | null>(null);
  const [shotLine, setShotLine] = useState<{
    id: number;
    targetY: number;
    fromRight: boolean;
    color: string;
  } | null>(null);

  // Move Spider-Man playfully between perimeter spots as user progresses or reads
  useEffect(() => {
    if (!enabled) return;
    const spots: RoamSpot[] = ['top-right', 'side-right', 'top-left', 'side-left'];
    setRoamSpot(spots[questionIndex % spots.length]);

    const timer = window.setInterval(() => {
      setRoamSpot((prev) => {
        const idx = spots.indexOf(prev);
        return spots[(idx + 1) % spots.length];
      });
    }, 6400);

    return () => window.clearInterval(timer);
  }, [enabled, questionIndex]);

  // React to quiz interactions (selecting options, vertical card flips, spider-sense pokes)
  useEffect(() => {
    if (!enabled) return;

    if (action.type === 'select') {
      const yOffsets = [38, 48, 60, 72];
      const targetY = yOffsets[action.optionIndex] ?? 50;
      const fromRight = action.optionIndex % 2 === 1;
      const color = OPTION_WEB_COLORS[action.optionIndex] ?? '#EF4444';
      setRoamSpot(fromRight ? 'side-right' : 'side-left');
      setShotLine({ id: action.key, targetY, fromRight, color });
      setWebBurst({ id: action.key, label: 'THWIP!', color });

      const t = window.setTimeout(() => {
        setShotLine(null);
        setWebBurst(null);
      }, 650);
      return () => window.clearTimeout(t);
    }

    if (action.type === 'swing') {
      setIsSwingingAcross({ id: action.key, direction: action.direction });
      setWebBurst({
        id: action.key,
        label: action.direction > 0 ? 'FLIP UP!' : 'PULL DOWN!',
        color: '#2563EB',
      });

      const t = window.setTimeout(() => {
        setIsSwingingAcross(null);
        setWebBurst(null);
      }, 620);
      return () => window.clearTimeout(t);
    }

    if (action.type === 'sense') {
      setWebBurst({ id: action.key, label: 'SPIDER-SENSE!', color: '#E11D48' });
      const t = window.setTimeout(() => setWebBurst(null), 750);
      return () => window.clearTimeout(t);
    }
  }, [action, enabled]);

  if (!enabled) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-30 overflow-hidden"
      aria-hidden="true"
    >
      {/* Dynamic SVG Web-Shot Layer (option selection & vertical swing trail) */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
      >
        <AnimatePresence>
          {shotLine && (
            <motion.g
              key={`shot-${shotLine.id}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
            >
              <motion.line
                x1={shotLine.fromRight ? 90 : 10}
                y1={36}
                x2={shotLine.fromRight ? 66 : 38}
                y2={shotLine.targetY}
                stroke="#FFFFFF"
                strokeWidth="0.55"
                strokeLinecap="round"
                initial={{ pathLength: 0, opacity: 0.98 }}
                animate={{ pathLength: 1, opacity: 0.95 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              />
              <motion.line
                x1={shotLine.fromRight ? 90 : 10}
                y1={36}
                x2={shotLine.fromRight ? 66 : 38}
                y2={shotLine.targetY}
                stroke={shotLine.color}
                strokeWidth="0.22"
                strokeDasharray="1.2 1.2"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.22 }}
              />
              <motion.circle
                cx={shotLine.fromRight ? 66 : 38}
                cy={shotLine.targetY}
                r="1.25"
                fill="#FFFFFF"
                stroke={shotLine.color}
                strokeWidth="0.38"
                initial={{ scale: 0, opacity: 0 }}
                animate={{ scale: [0, 1.45, 1], opacity: 1 }}
                exit={{ scale: 0, opacity: 0 }}
                transition={{ duration: 0.24 }}
              />
            </motion.g>
          )}
        </AnimatePresence>

        {/* Upward/Downward web anchor line during vertical card flips */}
        <AnimatePresence>
          {isSwingingAcross && (
            <motion.line
              key={`sling-${isSwingingAcross.id}`}
              x1={isSwingingAcross.direction > 0 ? 84 : 16}
              y1={isSwingingAcross.direction > 0 ? 85 : 10}
              x2={isSwingingAcross.direction > 0 ? 22 : 78}
              y2={isSwingingAcross.direction > 0 ? 8 : 85}
              stroke="rgba(255,255,255,0.9)"
              strokeWidth="0.45"
              initial={{ pathLength: 0, opacity: 0.95 }}
              animate={{ pathLength: 1, opacity: 0.85 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            />
          )}
        </AnimatePresence>
      </svg>

      {/* Mid-Air Leaping Spider-Man slinging across as card moves bottom-to-top */}
      <AnimatePresence>
        {isSwingingAcross && (
          <motion.div
            key={`leap-${isSwingingAcross.id}`}
            className="absolute"
            initial={{
              left: isSwingingAcross.direction > 0 ? '74%' : '4%',
              top: isSwingingAcross.direction > 0 ? '72%' : '12%',
              rotate: isSwingingAcross.direction > 0 ? -16 : 16,
              scale: 0.85,
              opacity: 0,
            }}
            animate={{
              left: isSwingingAcross.direction > 0 ? '4%' : '74%',
              top: isSwingingAcross.direction > 0 ? '12%' : '72%',
              rotate: isSwingingAcross.direction > 0 ? [-16, 4, 18] : [16, -4, -18],
              scale: [0.9, 1.08, 0.9],
              opacity: [0, 1, 1, 0],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.56, ease: [0.22, 1, 0.36, 1] }}
          >
            <img
              src={leapSrc}
              alt=""
              className="h-24 w-24 object-contain drop-shadow-[0_12px_18px_rgba(15,23,42,0.28)] sm:h-44 sm:w-44 lg:h-60 lg:w-60"
              style={{
                transform: isSwingingAcross.direction > 0 ? 'scaleX(-1)' : undefined,
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Hanging Upside-Down Spider-Man dropping from the top corner */}
      <AnimatePresence>
        {(roamSpot === 'top-right' || roamSpot === 'top-left') && !isSwingingAcross && (
          <motion.div
            key={roamSpot}
            className={`pointer-events-none absolute top-[62px] select-none sm:pointer-events-auto sm:top-[56px] ${
              roamSpot === 'top-right'
                ? 'right-1 sm:right-5 lg:right-10'
                : 'left-1 sm:left-5 lg:left-10'
            }`}
            initial={{ y: -180, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: -180, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 210, damping: 18 }}
            onClick={onPoke}
            title="Tap Spider-Man!"
          >
            {/* Web Anchor Strand connected to header */}
            <div className="mx-auto h-3 w-[2px] bg-gradient-to-b from-white via-blue-100 to-white/75 shadow-sm sm:h-8 lg:h-10" />
            <motion.div
              animate={{
                rotate: [-4, 4, -4],
                y: [0, 5, 0],
              }}
              transition={{
                duration: 3.2,
                repeat: Infinity,
                ease: 'easeInOut',
              }}
              whileHover={{ scale: 1.08, y: 8 }}
              whileTap={{ scale: 0.94, y: -14 }}
              className="-mt-1 origin-top sm:-mt-2"
            >
              <img
                src={hangSrc}
                alt="Spider-Man hanging upside down"
                className="h-20 w-auto object-contain drop-shadow-[0_10px_16px_rgba(15,23,42,0.25)] sm:h-40 md:h-48 lg:h-56"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Side-Perched Web-Shooting Spider-Man moving left & right */}
      <AnimatePresence>
        {(roamSpot === 'side-right' || roamSpot === 'side-left') && !isSwingingAcross && (
          <motion.div
            key={roamSpot}
            className={`pointer-events-none absolute top-[20%] hidden cursor-pointer select-none md:pointer-events-auto md:block ${
              roamSpot === 'side-right' ? 'right-1 lg:right-5' : 'left-1 lg:left-5'
            }`}
            initial={{
              x: roamSpot === 'side-right' ? 180 : -180,
              y: -30,
              opacity: 0,
            }}
            animate={{
              x: 0,
              y: [0, -10, 0],
              opacity: 1,
            }}
            exit={{
              x: roamSpot === 'side-right' ? 180 : -180,
              opacity: 0,
            }}
            transition={{
              x: { type: 'spring', stiffness: 240, damping: 20 },
              y: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' },
              opacity: { duration: 0.2 },
            }}
            onClick={onPoke}
            title="Tap Spider-Man!"
          >
            {/* Diagonal support web line to upper corner */}
            <svg
              className={`pointer-events-none absolute -top-28 h-32 w-32 ${
                roamSpot === 'side-right' ? '-right-2' : '-left-2 -scale-x-100'
              }`}
              viewBox="0 0 100 100"
            >
              <line
                x1="88"
                y1="0"
                x2="38"
                y2="94"
                stroke="rgba(255,255,255,0.92)"
                strokeWidth="2.4"
              />
            </svg>
            <motion.img
              src={perchSrc}
              alt="Spider-Man perched"
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              className="h-44 w-auto object-contain drop-shadow-[0_16px_24px_rgba(15,23,42,0.28)] lg:h-60"
              style={{
                transform: roamSpot === 'side-left' ? 'scaleX(-1)' : undefined,
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Playful Comic Action Callout ("THWIP!" / "FLIP UP!" / "SPIDER-SENSE!") */}
      <AnimatePresence>
        {webBurst && (
          <motion.div
            key={`burst-${webBurst.id}`}
            initial={{ scale: 0.55, opacity: 0, y: 14, rotate: -6 }}
            animate={{ scale: 1, opacity: 1, y: 0, rotate: -3 }}
            exit={{ scale: 0.8, opacity: 0, y: -14 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            style={{ backgroundColor: webBurst.color }}
            className="fixed right-3 bottom-28 z-40 rounded-lg border-2 border-[#141413] px-2.5 py-1 font-display text-xs font-bold tracking-wider text-white shadow-[3px_3px_0px_#141413] sm:right-6 sm:bottom-24 sm:px-3.5 sm:py-1.5 sm:text-sm sm:shadow-[4px_4px_0px_#141413]"
          >
            {webBurst.label}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
