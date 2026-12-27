import { useEffect, useRef, useState } from 'react';
import {
  calculateMarqueeOffset,
  calculateRow1TranslateX,
  calculateRow2TranslateX,
} from '../utils/portfolioLogic';

const MARQUEE_GIFS = [
  'https://motionsites.ai/assets/hero-space-voyage-preview-eECLH3Yc.gif',
  'https://motionsites.ai/assets/hero-codenest-preview-Cgppc2qV.gif',
  'https://motionsites.ai/assets/hero-vex-ventures-preview-BczMFIiw.gif',
  'https://motionsites.ai/assets/hero-stellar-ai-v2-preview-DjvxjG3C.gif',
  'https://motionsites.ai/assets/hero-asme-preview-B_nGDnTP.gif',
  'https://motionsites.ai/assets/hero-transform-data-preview-Cx5OU29N.gif',
  'https://motionsites.ai/assets/hero-vitara-preview-Cjz2QYyU.gif',
  'https://motionsites.ai/assets/hero-terra-preview-BFjrCr7T.gif',
  'https://motionsites.ai/assets/hero-skyelite-preview-DHaZIgUv.gif',
  'https://motionsites.ai/assets/hero-aethera-preview-DknSlcTa.gif',
  'https://motionsites.ai/assets/hero-designpro-preview-D8c5_een.gif',
  'https://motionsites.ai/assets/hero-stellar-ai-preview-D3HL6bw1.gif',
  'https://motionsites.ai/assets/hero-xportfolio-preview-D4A8maiC.gif',
  'https://motionsites.ai/assets/hero-orbit-web3-preview-BXt4OttD.gif',
  'https://motionsites.ai/assets/hero-nexora-preview-cx5HmUgo.gif',
  'https://motionsites.ai/assets/hero-evr-ventures-preview-DZxeVFEX.gif',
  'https://motionsites.ai/assets/hero-planet-orbit-preview-DWAP8Z1P.gif',
  'https://motionsites.ai/assets/hero-new-era-preview-CocuDUm9.gif',
  'https://motionsites.ai/assets/hero-wealth-preview-B70idl_u.gif',
  'https://motionsites.ai/assets/hero-luminex-preview-CxOP7ce6.gif',
  'https://motionsites.ai/assets/hero-celestia-preview-0yO3jXO8.gif',
];

const ROW_1_BASE = MARQUEE_GIFS.slice(0, 11);
const ROW_2_BASE = MARQUEE_GIFS.slice(11, 21);

const ROW_1_IMAGES = [...ROW_1_BASE, ...ROW_1_BASE, ...ROW_1_BASE];
const ROW_2_IMAGES = [...ROW_2_BASE, ...ROW_2_BASE, ...ROW_2_BASE];

export default function MarqueeSection() {
  const sectionRef = useRef<HTMLElement>(null);
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    const updateScroll = () => {
      if (!sectionRef.current) return;
      const sectionTop = sectionRef.current.offsetTop;
      const nextOffset = calculateMarqueeOffset(
        window.scrollY,
        sectionTop,
        window.innerHeight
      );
      setOffset(nextOffset);
    };

    updateScroll();
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('resize', updateScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScroll);
      window.removeEventListener('resize', updateScroll);
    };
  }, []);

  const row1X = calculateRow1TranslateX(offset);
  const row2X = calculateRow2TranslateX(offset);

  return (
    <section
      ref={sectionRef}
      aria-label="Motion Showcase Marquee"
      className="w-full bg-[#0C0C0C] pt-24 sm:pt-32 md:pt-40 pb-10 overflow-hidden"
    >
      <div className="flex flex-col gap-3">
        {/* Row 1: Moves RIGHT on scroll */}
        <div
          className="flex gap-3 w-max"
          style={{
            transform: `translateX(${row1X}px)`,
            willChange: 'transform',
            marginLeft: '-1400px',
          }}
        >
          {ROW_1_IMAGES.map((src, idx) => (
            <div
              key={`r1-${idx}`}
              className="w-[420px] h-[270px] rounded-2xl overflow-hidden shrink-0 bg-[#16181D]"
            >
              <img
                src={src}
                alt={`3D Motion Showcase ${(idx % 11) + 1}`}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-[420px] h-[270px] rounded-2xl object-cover block"
              />
            </div>
          ))}
        </div>

        {/* Row 2: Moves LEFT on scroll */}
        <div
          className="flex gap-3 w-max"
          style={{
            transform: `translateX(${row2X}px)`,
            willChange: 'transform',
            marginLeft: '-600px',
          }}
        >
          {ROW_2_IMAGES.map((src, idx) => (
            <div
              key={`r2-${idx}`}
              className="w-[420px] h-[270px] rounded-2xl overflow-hidden shrink-0 bg-[#16181D]"
            >
              <img
                src={src}
                alt={`3D Motion Showcase ${(idx % 10) + 12}`}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="w-[420px] h-[270px] rounded-2xl object-cover block"
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
