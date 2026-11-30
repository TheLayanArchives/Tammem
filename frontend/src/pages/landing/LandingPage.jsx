import LandingHero from './components/LandingHero';
import OfficialPlatforms from './components/OfficialPlatforms';
import HowItWorks from './components/HowItWorks';
import Features from './components/Features';
import Audience from './components/Audience';
import AfterEstablishment from './components/AfterEstablishment';
import Faq from './components/Faq';
import FinalCta from './components/FinalCta';
import './LandingPage.css';

/* Public Landing page ("/"). Each section is its own component,
   and all text lives in locales/{ar,en}/landing.json. */
export default function LandingPage() {
  return (
    <div className="landing">
      <LandingHero />
      <OfficialPlatforms />
      <HowItWorks />
      <Features />
      <Audience />
      <AfterEstablishment />
      <Faq />
      <FinalCta />
    </div>
  );
}
