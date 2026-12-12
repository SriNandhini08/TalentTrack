import React from 'react';
import { Navbar } from '../landing/components/Navbar';
import { HeroSection } from '../landing/components/HeroSection';
import { DimensionsSection } from '../landing/components/DimensionsSection';
import { WhySelfDiscoverySection } from '../landing/components/WhySelfDiscoverySection';
import { ScienceAndAudienceSection } from '../landing/components/ScienceAndAudienceSection';
import { CareerCompassBanner } from '../landing/components/CareerCompassBanner';
import { CareerDirectionSection } from '../landing/components/CareerDirectionSection';
import { ReportPreviewSection } from '../landing/components/ReportPreviewSection';
import { GuidanceTrustSection } from '../landing/components/GuidanceTrustSection';
import { FinalCtaAndFooter } from '../landing/components/FinalCtaAndFooter';

export default function Landing() {
  const handleScrollToJourney = () => {
    document.getElementById('journey')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-white text-[#0F172A] overflow-x-clip">
      <Navbar />

      <div>
        <HeroSection onScrollToJourney={handleScrollToJourney} />
        <DimensionsSection />
        <WhySelfDiscoverySection />
        <ScienceAndAudienceSection />
        <CareerCompassBanner />
        <CareerDirectionSection />
        <ReportPreviewSection />
        <GuidanceTrustSection />
      </div>

      <FinalCtaAndFooter />
    </div>
  );
}
