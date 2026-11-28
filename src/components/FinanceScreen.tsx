import React, { useEffect, useRef } from 'react';
import { soundEngine } from '../game/audio';
import { CampaignState } from '../game/types';
import { PixelSprite } from './PixelSprite';

interface Props {
  campaign: CampaignState;
  onBorrowLoan: (amountK: number) => void;
  onRepayLoan: (amountK: number) => void;
}

export const FinanceScreen: React.FC<Props> = ({ campaign, onBorrowLoan, onRepayLoan }) => {
  const chartRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = chartRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#dcd4c2';
    ctx.fillRect(0, 0, w, h);

    // Classic 1984 Macintosh Warm Beige Gridlines
    ctx.strokeStyle = '#b4ab97';
    ctx.lineWidth = 1;
    for (let y = 20; y < h - 20; y += 30) {
      ctx.beginPath();
      ctx.moveTo(42, y + 0.5);
      ctx.lineTo(w - 12, y + 0.5);
      ctx.stroke();
    }

    const hist = campaign.financeHistory;
    if (hist.length === 0) return;

    const maxVal = Math.max(
      1500,
      ...hist.map((r) => Math.max(r.endBalanceK, r.annualGrantK))
    );

    const plotW = w - 62;
    const plotH = h - 42;
    const stepX = hist.length > 1 ? plotW / (hist.length - 1) : plotW;

    // Classic Macintosh Hatched/Grey Bar Chart for Annual Grants
    hist.forEach((rec, i) => {
      const x = Math.round(46 + i * stepX);
      const barH = Math.round((rec.annualGrantK / maxVal) * plotH);
      ctx.fillStyle = '#1f1c17';
      ctx.fillRect(x - 7, h - 24 - barH - 1, 14, barH + 1);
      ctx.fillStyle = '#a89f8d';
      ctx.fillRect(x - 6, h - 24 - barH, 12, barH);
      ctx.fillStyle = '#cfc6b2';
      ctx.fillRect(x - 6, h - 24 - barH, 4, barH);
    });

    // Solid Black Line Chart for End-of-Year Treasury Balance
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    hist.forEach((rec, i) => {
      const x = Math.round(46 + i * stepX);
      const y = Math.round(h - 24 - (Math.max(0, rec.endBalanceK) / maxVal) * plotH);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // Points & Year Labels
    ctx.font = 'bold 9px "IBM Plex Mono", "Monaco", monospace';
    hist.forEach((rec, i) => {
      const x = Math.round(46 + i * stepX);
      const y = Math.round(h - 24 - (Math.max(0, rec.endBalanceK) / maxVal) * plotH);
      ctx.fillStyle = '#1f1c17';
      ctx.fillRect(x - 3, y - 3, 7, 7);
      ctx.fillStyle = '#dcd4c2';
      ctx.fillRect(x - 2, y - 2, 5, 5);
      if (hist.length <= 10 || i % 2 === 0 || i === hist.length - 1) {
        ctx.fillStyle = '#1a1713';
        ctx.textAlign = 'center';
        ctx.fillText(String(rec.year), x, h - 8);
      }
    });

    ctx.textAlign = 'left';
    ctx.fillStyle = '#000000';
    ctx.fillText(`₭${Math.round(maxVal)}K`, 4, 24);
    ctx.fillText('₭0K', 4, h - 22);
  }, [campaign.financeHistory]);

  const infraUpkeepK =
    140 + Object.values(campaign.infrastructure).reduce((s, v) => s + v, 0) * 55;
  const estInterestK = Math.round(campaign.debtK * 0.1);
  const commsAnnualK = campaign.commsSatellitesActive * 180;

  // Finance Minister reactive mood portrait!
  const ministerState =
    campaign.debtK > campaign.moneyK || campaign.publicOpinion < 40
      ? {
          portrait: 'portrait_minister_worried' as const,
          mood: 'CONCERNED',
          color: '#8c1414',
          quote:
            'Parliament is watching every Crown, Director. Deliver a visible triumph or trim our debt before the next budget vote!',
        }
      : campaign.publicOpinion >= 62 && campaign.moneyK >= 600
      ? {
          portrait: 'portrait_minister_happy' as const,
          mood: 'PLEASED',
          color: '#145c28',
          quote:
            'Magnificent stewardship! Both Parliament and the Keibein public cheer our progress—your next grant looks generous.',
        }
      : {
          portrait: 'portrait_minister_stern' as const,
          mood: 'CAUTIOUS',
          color: '#6e4400',
          quote:
            'Keep launches disciplined and complete Parliamentary objectives to secure steady Crown appropriations.',
        };

  return (
    <div className="flex-1 overflow-y-auto mac-desktop text-[#1a1713] p-3">
      <div className="max-w-6xl mx-auto space-y-3">
        {/* Finance Minister Briefing Strip with Reactive 16-bit Pixel Portrait */}
        <div className="snes-panel p-3 flex items-center gap-3.5">
          <div className="border-2 border-[#1f1c17] bg-[#dcd4c2] shrink-0">
            <PixelSprite id={ministerState.portrait} size={56} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 font-pixel text-[12px]">
              <span className="text-[#1a1713]">MINISTER OF THE TREASURY</span>
              <span
                className="px-1.5 py-0.5 font-telemetry text-[9px] font-bold border bg-[#dcd4c2]"
                style={{ color: ministerState.color, borderColor: ministerState.color }}
              >
                MOOD: {ministerState.mood}
              </span>
            </div>
            <p className="text-xs text-[#26221c] mt-1 leading-snug italic">
              &ldquo;{ministerState.quote}&rdquo;
            </p>
          </div>
        </div>

        {/* Top KPI Strip with 16-bit Icons */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <div className="snes-panel p-3 font-telemetry">
            <div className="text-[9px] text-[#4a4338] font-bold flex items-center gap-1">
              <PixelSprite id="res_crown" size={13} />
              CURRENT TREASURY
            </div>
            <div className="text-lg font-bold text-[#1b5628] mt-0.5">
              {campaign.isSandbox ? '₭∞ (UNLIMITED)' : `₭${campaign.moneyK.toLocaleString()}K`}
            </div>
          </div>
          <div className="snes-panel p-3 font-telemetry">
            <div className="text-[9px] text-[#4a4338] font-bold flex items-center gap-1">
              <PixelSprite id="res_debt" size={13} />
              GOVERNMENT LOAN DEBT
            </div>
            <div className="text-lg font-bold text-[#8c1e1a] mt-0.5">
              ₭{campaign.debtK.toLocaleString()}K
            </div>
            <div className="text-[9px] text-[#4a4338]">Interest: ₭{estInterestK}K/yr (10%)</div>
          </div>
          <div className="snes-panel p-3 font-telemetry">
            <div className="text-[9px] text-[#4a4338] font-bold flex items-center gap-1">
              <PixelSprite id="icon_wrench" size={13} />
              ANNUAL FACILITY UPKEEP
            </div>
            <div className="text-lg font-bold text-[#1a1713] mt-0.5">₭{infraUpkeepK}K / yr</div>
            <div className="text-[9px] text-[#4a4338]">Comms Sat Revenue: +₭{commsAnnualK}K/yr</div>
          </div>
          <div className="snes-panel p-3 font-telemetry">
            <div className="text-[9px] text-[#4a4338] font-bold flex items-center gap-1">
              <PixelSprite id="res_opinion" size={13} />
              PARLIAMENT APPROVAL
            </div>
            <div className="text-lg font-bold text-[#1a1713] mt-0.5">{campaign.publicOpinion}%</div>
            <div className="text-[9px] text-[#4a4338]">Prestige: {campaign.prestige}/100</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* History Graph */}
          <div className="lg:col-span-2 snes-panel p-3">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-pixel text-[12px] text-[#1a1713] flex items-center gap-1.5">
                <PixelSprite id="nav_finance" size={14} />
                ANNUAL TREASURY &amp; GRANT HISTORY
              </h2>
              <div className="flex gap-3 font-telemetry text-[9px] font-bold">
                <span className="text-[#1a1713]">■ TREASURY BALANCE</span>
                <span className="text-[#574f42]">■ ANNUAL GRANT</span>
              </div>
            </div>
            <canvas
              ref={chartRef}
              width={620}
              height={220}
              className="w-full h-auto border-2 border-[#1f1c17] pixelated"
            />
          </div>

          {/* Emergency Loans Desk */}
          <div className="snes-panel p-3 flex flex-col justify-between gap-3">
            <div>
              <h2 className="font-pixel text-[12px] text-[#1a1713] mb-1.5 flex items-center gap-1.5">
                <PixelSprite id="res_debt" size={14} />
                TREASURY EMERGENCY LOANS
              </h2>
              <p className="text-[11px] text-[#26221c] leading-relaxed">
                Need bridge funding for an urgent lunar lifter? Parliament offers emergency loans at 10% annual interest (small public-opinion dip when borrowing).
              </p>
              <div className="mt-3 space-y-2">
                <button
                  onClick={() => {
                    soundEngine.playClick();
                    onBorrowLoan(500);
                  }}
                  className="snes-btn w-full py-2 font-retro text-[11px] font-bold text-[#1a1713] cursor-pointer"
                >
                  BORROW ₭500K (10% ANNUAL INTEREST)
                </button>
                <button
                  onClick={() => {
                    soundEngine.playClick();
                    onBorrowLoan(1500);
                  }}
                  className="snes-btn w-full py-2 font-retro text-[11px] font-bold text-[#1a1713] cursor-pointer"
                >
                  BORROW ₭1,500K (10% ANNUAL INTEREST)
                </button>
                {campaign.debtK > 0 && (
                  <button
                    disabled={campaign.moneyK < Math.min(500, campaign.debtK)}
                    onClick={() => {
                      soundEngine.playOrbitFanfare();
                      onRepayLoan(Math.min(500, campaign.debtK));
                    }}
                    className={`snes-btn w-full py-2 font-retro text-[11px] font-bold cursor-pointer ${
                      campaign.moneyK >= Math.min(500, campaign.debtK) ? 'snes-btn-green' : ''
                    }`}
                  >
                    REPAY ₭{Math.min(500, campaign.debtK)}K DEBT
                  </button>
                )}
              </div>
            </div>

            <div className="snes-inset p-2 font-telemetry text-[9px] text-[#383229]">
              YEAR-TO-DATE: Launches ₭{campaign.yearStats.launchCostsK}K · Contracts +₭
              {campaign.yearStats.contractIncomeK}K · Upgrades ₭{campaign.yearStats.researchMoneyK}K
            </div>
          </div>
        </div>

        {/* Annual Ledger Table */}
        <div className="snes-panel p-3">
          <h3 className="font-pixel text-[12px] text-[#1a1713] mb-2 flex items-center gap-1.5">
            <PixelSprite id="icon_clipboard" size={14} />
            PARLIAMENTARY AUDIT LEDGER
          </h3>
          <div className="overflow-x-auto bg-[#dcd4c2] border-[1.5px] border-[#1f1c17]">
            <table className="w-full font-telemetry text-[10px] border-collapse">
              <thead>
                <tr className="bg-[#c3b9a4] text-[#1a1713] border-b-2 border-[#1f1c17]">
                  <th className="p-1.5 text-left">YEAR</th>
                  <th className="p-1.5 text-right">GRANT</th>
                  <th className="p-1.5 text-right">CONTRACTS</th>
                  <th className="p-1.5 text-right">LAUNCHES</th>
                  <th className="p-1.5 text-right">UPKEEP</th>
                  <th className="p-1.5 text-right">INTEREST</th>
                  <th className="p-1.5 text-right">BALANCE</th>
                  <th className="p-1.5 text-left">POLITICAL CLIMATE</th>
                </tr>
              </thead>
              <tbody>
                {[...campaign.financeHistory].reverse().map((r) => (
                  <tr key={r.year} className="border-b border-[#b2a894] even:bg-[#d6cebc]">
                    <td className="p-1.5 font-bold text-[#1a1713]">{r.year}</td>
                    <td className="p-1.5 text-right text-[#1b5628] font-bold">+₭{r.annualGrantK}K</td>
                    <td className="p-1.5 text-right text-[#1a1713] font-bold">+₭{r.contractIncomeK}K</td>
                    <td className="p-1.5 text-right text-[#8c1e1a]">-₭{r.launchCostsK}K</td>
                    <td className="p-1.5 text-right text-[#6e4400]">-₭{r.upkeepCostsK}K</td>
                    <td className="p-1.5 text-right text-[#8c1e1a]">-₭{r.loanInterestK}K</td>
                    <td className="p-1.5 text-right font-bold text-[#1a1713]">₭{r.endBalanceK}K</td>
                    <td className="p-1.5 text-[#383229]">{r.politicalNote}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
