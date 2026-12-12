import React, { useState } from 'react';
import { Menu, X, ExternalLink } from 'lucide-react';

export const Navbar: React.FC = () => {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full bg-white/95 backdrop-blur-md border-b border-slate-200/80">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3 sm:gap-6">
        {/* Zone 1: Compass Icon + TalentTrack Brand Wordmark + Product of Expert Guidance */}
        <a
          href="#top"
          className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F172A] rounded"
        >
          <svg
            width="30"
            height="30"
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
            <span className="text-lg font-display font-bold tracking-tight text-[#0F172A]">
              TalentTrack
            </span>
            <span className="text-[10px] sm:text-[11px] font-semibold text-[#1B5E3A] tracking-tight mt-0.5">
              A product of Expert Guidance
            </span>
          </span>
        </a>

        {/* Zone 2: Clean Navigation Links with Know About Us linking to expertguidance.in */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center md:gap-5 lg:gap-7">
          <a
            href="#why-talenttrack"
            className="text-sm font-semibold text-slate-600 hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
          >
            Why TalentTrack
          </a>
          <a
            href="#our-science"
            className="text-sm font-semibold text-slate-600 hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
          >
            Our Science
          </a>
          <a
            href="#what-you-get"
            className="text-sm font-semibold text-slate-600 hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0"
          >
            What You Get
          </a>
          <a
            href="https://expertguidance.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#1B5E3A] hover:text-[#14472c] transition-colors whitespace-nowrap shrink-0"
          >
            <span>Know About Us</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </nav>

        <div className="flex items-center lg:hidden shrink-0">
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex items-center justify-center w-11 h-11 rounded-lg border border-slate-200 text-[#0F172A] hover:bg-slate-50 transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden bg-white border-t border-slate-200 px-4 sm:px-6 py-4">
          <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
            <a
              href="#why-talenttrack"
              onClick={() => setMobileOpen(false)}
              className="py-3 px-3 text-base font-semibold text-[#0F172A] hover:bg-sky-50 rounded-lg"
            >
              Why TalentTrack
            </a>
            <a
              href="#our-science"
              onClick={() => setMobileOpen(false)}
              className="py-3 px-3 text-base font-semibold text-[#0F172A] hover:bg-sky-50 rounded-lg"
            >
              Our Science
            </a>
            <a
              href="#what-you-get"
              onClick={() => setMobileOpen(false)}
              className="py-3 px-3 text-base font-semibold text-[#0F172A] hover:bg-sky-50 rounded-lg"
            >
              What You Get
            </a>
            <a
              href="https://expertguidance.in"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMobileOpen(false)}
              className="py-3 px-3 text-base font-semibold text-[#1B5E3A] hover:bg-emerald-50 rounded-lg inline-flex items-center justify-between"
            >
              <span>Know About Us</span>
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            </a>
          </nav>
        </div>
      )}
    </header>
  );
};
