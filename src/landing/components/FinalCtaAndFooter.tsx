import React from 'react';
import {
  Mail,
  Phone,
  ArrowUpRight,
  Facebook,
  Linkedin,
  Instagram,
  Youtube,
  BookOpen,
} from 'lucide-react';

const QUICK_LINKS = [
  { label: 'Home', href: '#top', external: false },
  { label: 'About Us', href: 'https://expertguidance.in', external: true },
  { label: 'Our Services', href: 'https://expertguidance.in', external: true },
  { label: 'Blog', href: 'https://expertguidance4u.blogspot.com/', external: true },
  { label: 'Contact Us', href: 'https://expertguidance.in', external: true },
];

const SOCIAL_LINKS = [
  {
    label: 'Facebook',
    href: 'https://www.facebook.com/people/Expert-Guidance/61565479377283/',
    icon: <Facebook className="w-4 h-4 text-white" aria-hidden="true" />,
    badgeBg: 'bg-[#2563EB]',
    hoverBorder: 'hover:border-blue-300 hover:bg-blue-50/70',
  },
  {
    label: 'LinkedIn',
    href: 'https://www.linkedin.com/in/expert-guidance-0b1535343/',
    icon: <Linkedin className="w-4 h-4 text-white" aria-hidden="true" />,
    badgeBg: 'bg-[#0284C7]',
    hoverBorder: 'hover:border-sky-300 hover:bg-sky-50/70',
  },
  {
    label: 'Instagram',
    href: 'https://www.instagram.com/expertguidance.in/?hl=en',
    icon: <Instagram className="w-4 h-4 text-white" aria-hidden="true" />,
    badgeBg: 'bg-[#F43F5E]',
    hoverBorder: 'hover:border-rose-300 hover:bg-rose-50/70',
  },
  {
    label: 'YouTube',
    href: 'https://www.youtube.com/@ExpertGuidance8',
    icon: <Youtube className="w-4 h-4 text-white" aria-hidden="true" />,
    badgeBg: 'bg-[#DC2626]',
    hoverBorder: 'hover:border-red-300 hover:bg-red-50/70',
  },
  {
    label: 'Blog',
    href: 'https://expertguidance4u.blogspot.com/',
    icon: <BookOpen className="w-4 h-4 text-[#111111]" aria-hidden="true" />,
    badgeBg: 'bg-[#F5C542]',
    hoverBorder: 'hover:border-amber-300 hover:bg-amber-50/70',
  },
];

export const FinalCtaAndFooter: React.FC = () => {
  return (
    <>
      {/* Final Closing Banner (Buttons Removed) */}
      <section className="bg-gradient-to-br from-[#0F172A] via-[#111827] to-[#1E293B] text-white py-14 sm:py-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-4 sm:space-y-5">
          <p className="text-xs sm:text-sm font-bold text-[#F5C542]">
            Discover Potential. Shape Futures.
          </p>

          <h2
            className="font-display font-bold text-white tracking-[-0.02em] leading-[1.12] mx-auto max-w-3xl"
            style={{
              fontSize: 'clamp(1.7rem, 3.4vw, 2.85rem)',
              textWrap: 'balance',
            }}
          >
            Your Next Chapter Starts With Knowing Yourself.
          </h2>

          <p className="text-sm sm:text-base text-slate-300 leading-[1.65] max-w-xl mx-auto">
            Take five minutes to spot your strengths, explore new paths, and
            step forward with real clarity.
          </p>
        </div>
      </section>

      {/* Cohesive Footer & Copyright UI Matching TalentTrack + Expert Guidance */}
      <footer className="bg-white text-[#0F172A] border-t border-slate-200/80">
        <div className="bg-gradient-to-b from-slate-50/80 to-white py-10 sm:py-14">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
            {/* Column 1: Brand Lockup */}
            <div className="lg:col-span-4 space-y-4">
              <a
                href="#top"
                className="inline-flex items-center gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F172A] rounded"
              >
                <svg
                  width="32"
                  height="32"
                  viewBox="0 0 30 30"
                  fill="none"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <circle cx="15" cy="15" r="14" fill="#111111" />
                  <circle cx="15" cy="15" r="9.5" stroke="#F5C542" strokeWidth="1.5" />
                  <path d="M19.5 10.5L16.8 16.8L10.5 19.5L13.2 13.2L19.5 10.5Z" fill="#F5C542" />
                  <circle cx="15" cy="15" r="1.75" fill="#14B8A6" />
                </svg>
                <span className="flex flex-col leading-none">
                  <span className="font-display font-bold text-lg text-[#0F172A]">
                    TalentTrack
                  </span>
                  <span className="text-[11px] font-semibold text-[#1B5E3A] mt-0.5">
                    A product of Expert Guidance
                  </span>
                </span>
              </a>

              <p className="text-sm text-slate-600 leading-[1.6] max-w-xs">
                Discover Potential. Shape Futures. Self-discovery and career
                exploration built for Grades 8–10 students and parents.
              </p>

              <a
                href="https://expertguidance.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50/70 hover:bg-emerald-50 border border-[#1B5E3A]/20 transition-colors"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <rect width="16" height="16" rx="4" fill="#1B5E3A" />
                  <path
                    d="M4.5 8.5L7 11L11.5 5.5"
                    stroke="#C59B27"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span className="font-display text-xs font-bold tracking-tight text-[#1B5E3A]">
                  Expert Guidance
                </span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#1B5E3A]" aria-hidden="true" />
              </a>
            </div>

            {/* Column 2: Get In Touch */}
            <div className="lg:col-span-3 space-y-4">
              <div>
                <h3 className="font-display font-bold text-base text-[#0F172A]">
                  Get In Touch
                </h3>
                <div className="mt-2 flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-1 w-10 bg-[#14B8A6] rounded-full" />
                  <span className="h-1 w-3 bg-[#F5C542] rounded-full" />
                </div>
              </div>

              <div className="space-y-3 text-sm">
                <a
                  href="mailto:support@expertguidance.in"
                  className="flex items-center gap-3 text-slate-600 hover:text-[#0F172A] transition-colors group"
                >
                  <span className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 flex items-center justify-center shrink-0 group-hover:bg-teal-100 transition-colors">
                    <Mail className="w-4 h-4 text-teal-700" aria-hidden="true" />
                  </span>
                  <span className="break-all">support@expertguidance.in</span>
                </a>
                <a
                  href="tel:+916382865082"
                  className="flex items-center gap-3 text-slate-600 hover:text-[#0F172A] transition-colors font-mono tabular-nums group"
                >
                  <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center shrink-0 group-hover:bg-amber-100 transition-colors">
                    <Phone className="w-4 h-4 text-amber-700" aria-hidden="true" />
                  </span>
                  <span>+91 63828 65082</span>
                </a>
              </div>
            </div>

            {/* Column 3: Quick Links */}
            <div className="lg:col-span-2 space-y-4">
              <div>
                <h3 className="font-display font-bold text-base text-[#0F172A]">
                  Quick Links
                </h3>
                <div className="mt-2 flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-1 w-10 bg-[#2563EB] rounded-full" />
                  <span className="h-1 w-3 bg-[#F5C542] rounded-full" />
                </div>
              </div>

              <ul className="space-y-2 text-sm">
                {QUICK_LINKS.map((item) => (
                  <li key={item.label}>
                    <a
                      href={item.href}
                      target={item.external ? '_blank' : undefined}
                      rel={item.external ? 'noopener noreferrer' : undefined}
                      className="inline-flex items-center gap-1.5 text-slate-600 hover:text-[#2563EB] font-medium transition-colors"
                    >
                      <span>{item.label}</span>
                      {item.external && (
                        <ArrowUpRight className="w-3.5 h-3.5 opacity-60" aria-hidden="true" />
                      )}
                    </a>
                  </li>
                ))}
              </ul>
            </div>

            {/* Column 4: Connect With Us (Social & Blog Links) */}
            <div className="lg:col-span-3 space-y-4">
              <div>
                <h3 className="font-display font-bold text-base text-[#0F172A]">
                  Connect With Us
                </h3>
                <div className="mt-2 flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-1 w-10 bg-[#F43F5E] rounded-full" />
                  <span className="h-1 w-3 bg-[#F5C542] rounded-full" />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 xl:grid-cols-2 gap-2.5">
                {SOCIAL_LINKS.map((social) => (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`inline-flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-[#0F172A] shadow-2xs transition-all whitespace-nowrap ${social.hoverBorder}`}
                  >
                    <span
                      className={`w-6 h-6 rounded-lg ${social.badgeBg} flex items-center justify-center shrink-0`}
                    >
                      {social.icon}
                    </span>
                    <span>{social.label}</span>
                  </a>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Clean Matching Midnight Navy Copyright Bar */}
        <div className="bg-[#0F172A] text-slate-300 py-5 px-4 sm:px-6 lg:px-8 border-t border-slate-800">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs sm:text-sm text-center sm:text-left">
            <p>
              © 2026{' '}
              <a
                href="https://expertguidance.in"
                target="_blank"
                rel="noopener noreferrer"
                className="underline underline-offset-4 font-bold text-[#F5C542] hover:text-white transition-colors"
              >
                EXPERT GUIDANCE
              </a>
              . All Rights Reserved.
            </p>
            <p className="text-slate-400 text-xs">
              TalentTrack · Built for Students &amp; Parents
            </p>
          </div>
        </div>
      </footer>
    </>
  );
};
