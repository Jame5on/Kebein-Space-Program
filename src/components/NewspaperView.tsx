import React, { useEffect, useRef } from 'react';
import { soundEngine } from '../game/audio';
import { drawNewspaperIllustration } from '../game/sprites';
import { NewspaperEdition } from '../game/types';

interface NewspaperViewProps {
  edition: NewspaperEdition;
  pageLabel?: string;
  primaryButtonLabel: string;
  onPrimaryAction: () => void;
  secondaryButtonLabel?: string;
  onSecondaryAction?: () => void;
}

export const NewspaperView: React.FC<NewspaperViewProps> = ({
  edition,
  pageLabel,
  primaryButtonLabel,
  onPrimaryAction,
  secondaryButtonLabel,
  onSecondaryAction,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    drawNewspaperIllustration(ctx, edition.illustration);
  }, [edition]);

  return (
    <div className="w-screen h-screen mac-desktop flex flex-col items-center justify-center p-4 sm:p-6 overflow-y-auto">
      <article
        key={edition.id}
        className="animate-news-in newsprint-page w-full max-w-4xl p-6 sm:p-8 flex flex-col gap-4"
      >
        {/* Classic 1950s Broadsheet Masthead */}
        <header className="border-b-4 border-double border-[#1a1612] pb-2 text-center">
          <div className="flex items-center justify-between text-[10px] font-telemetry uppercase tracking-widest border-b border-[#1a1612] pb-1 mb-2">
            <span>{edition.editionTag}</span>
            <span>{pageLabel || `ISSUE #${edition.issueNumber}`}</span>
          </div>
          <h1 className="font-news font-black text-3xl sm:text-5xl tracking-tight text-[#14110d]">
            {edition.bannerTitle}
          </h1>
        </header>

        {/* Banner Sensational Headline */}
        <div className="text-center border-b-2 border-[#1a1612] pb-3">
          <h2 className="font-news font-black text-2xl sm:text-3xl leading-tight text-[#14110d] text-balance">
            {edition.mainHeadline}
          </h2>
          <p className="font-news italic text-sm sm:text-base text-[#362e24] mt-1">
            {edition.subHeadline}
          </p>
        </div>

        {/* Main 3-Column 1950s Broadsheet Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Lead Story + Halftone 16-bit Pixel Illustration */}
          <div className="md:col-span-7 flex flex-col gap-3 md:border-r md:border-[#1a1612]/40 md:pr-4">
            <div className="border-2 border-[#1a1612] bg-[#d8ccb0] p-1">
              <canvas
                ref={canvasRef}
                width={220}
                height={104}
                className="w-full h-36 sm:h-44 pixelated block"
              />
            </div>
            <p className="font-news text-sm sm:text-[15px] leading-relaxed text-[#1e1913] first-letter:text-3xl first-letter:font-bold first-letter:float-left first-letter:mr-2 first-letter:leading-none">
              {edition.leadBody}
            </p>

            {edition.budgetSummary && (
              <div className="border-2 border-[#1a1612] bg-[#dcd0b2] p-2.5">
                <div className="font-telemetry text-[10px] font-bold uppercase tracking-wider text-[#543010]">
                  TREASURY APPROPRIATIONS DISPATCH
                </div>
                <div className="font-news font-bold text-sm text-[#1a1612] mt-0.5">
                  {edition.budgetSummary}
                </div>
              </div>
            )}
          </div>

          {/* Side Columns: Keibein Science Watch, Politics, New Hardware & Notices */}
          <div className="md:col-span-5 flex flex-col gap-3">
            {edition.sideArticles.map((art, i) => (
              <div key={i} className="border-b border-[#1a1612]/40 pb-2.5">
                <div className="font-telemetry text-[9px] font-bold uppercase tracking-wider text-[#6a2818]">
                  {art.kicker}
                </div>
                <h3 className="font-news font-bold text-base leading-snug text-[#14110d]">
                  {art.headline}
                </h3>
                <p className="font-news text-xs leading-relaxed text-[#2c261e] mt-1">
                  {art.body}
                </p>
              </div>
            ))}

            {edition.newTechSummary && edition.newTechSummary.length > 0 && (
              <div className="bg-[#ded2b4] border border-[#1a1612] p-2">
                <div className="font-telemetry text-[9px] font-bold uppercase text-[#144438]">
                  NEW HARDWARE ENTERING SERVICE ({edition.year})
                </div>
                <ul className="mt-1 space-y-0.5 font-telemetry text-[10px] text-[#1a1612]">
                  {edition.newTechSummary.map((item, idx) => (
                    <li key={idx}>• {item}</li>
                  ))}
                </ul>
              </div>
            )}

            {edition.notifications && edition.notifications.length > 0 && (
              <div className="text-[11px] font-telemetry text-[#362e24] space-y-1">
                {edition.notifications.map((n, idx) => (
                  <div key={idx} className="font-bold">
                    » {n}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Action Strip */}
        <div className="pt-3 border-t-2 border-[#1a1612] flex items-center justify-between gap-3">
          {secondaryButtonLabel && onSecondaryAction ? (
            <button
              type="button"
              onClick={() => {
                soundEngine.playClick(520);
                onSecondaryAction();
              }}
              className="snes-btn px-4 py-2 font-retro text-xs text-[#1a1713] cursor-pointer"
            >
              {secondaryButtonLabel}
            </button>
          ) : (
            <span className="font-telemetry text-[10px] text-[#524838]">
              KEIBEIN NATIONAL PRESS · PORT KEIBEIN
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              soundEngine.playClick(720);
              onPrimaryAction();
            }}
            className="snes-btn snes-btn-green px-6 py-2.5 font-pixel text-[12px] cursor-pointer whitespace-nowrap"
          >
            {primaryButtonLabel}
          </button>
        </div>
      </article>
    </div>
  );
};
