import React, { useEffect, useRef, useState } from 'react';
import { soundEngine } from '../game/audio';
import { MissionResultSummary, TelemetrySample } from '../game/types';

interface Props {
  summary: MissionResultSummary;
  bestRunRecorder: TelemetrySample[];
  onContinue: () => void;
}

export const ResultsScreen: React.FC<Props> = ({
  summary,
  bestRunRecorder,
  onContinue,
}) => {
  const [showRawDiag, setShowRawDiag] = useState(false);
  const [graphMetric, setGraphMetric] = useState<'altitude' | 'speed' | 'gForce' | 'hullTemp'>(
    'altitude'
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const w = c.width;
    const h = c.height;
    ctx.imageSmoothingEnabled = false;

    ctx.fillStyle = '#dcd4c2';
    ctx.fillRect(0, 0, w, h);

    // Gridlines
    ctx.strokeStyle = 'rgba(31, 28, 23, 0.16)';
    ctx.lineWidth = 1;
    for (let y = 20; y < h - 20; y += 32) {
      ctx.beginPath();
      ctx.moveTo(42, y + 0.5);
      ctx.lineTo(w - 10, y + 0.5);
      ctx.stroke();
    }

    const cur = summary.recorder;
    const best = bestRunRecorder;
    if (cur.length < 2) {
      ctx.fillStyle = '#444444';
      ctx.font = 'bold 10px "JetBrains Mono", monospace';
      ctx.fillText('NO FLIGHT RECORDER SAMPLES LOGGED', 52, h / 2);
      return;
    }

    const getVal = (s: TelemetrySample) => s[graphMetric];
    const maxTime = Math.max(
      10,
      cur[cur.length - 1].time,
      best.length > 0 ? best[best.length - 1].time : 0
    );
    const maxVal = Math.max(
      10,
      ...cur.map(getVal),
      ...best.map(getVal)
    );

    const drawSeries = (series: TelemetrySample[], color: string, dashed: boolean) => {
      if (series.length < 2) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = dashed ? 1.5 : 2.5;
      if (dashed) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      series.forEach((s, idx) => {
        const x = 44 + (s.time / maxTime) * (w - 58);
        const y = h - 22 - (getVal(s) / maxVal) * (h - 42);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    };

    if (best.length >= 2) drawSeries(best, '#2c4f8c', true);
    drawSeries(cur, '#146c2e', false);

    ctx.font = 'bold 9px "JetBrains Mono", monospace';
    ctx.fillStyle = '#000000';
    const unit =
      graphMetric === 'altitude'
        ? `${Math.round(maxVal / 1000)}km`
        : graphMetric === 'speed'
        ? `${Math.round(maxVal)}m/s`
        : graphMetric === 'gForce'
        ? `${maxVal.toFixed(1)}G`
        : `${Math.round(maxVal)}K`;
    ctx.fillText(unit, 4, 22);
    ctx.fillText('0', 4, h - 20);
    ctx.fillStyle = '#333333';
    ctx.fillText(`T+0s`, 44, h - 6);
    ctx.fillText(`T+${Math.round(maxTime)}s`, w - 58, h - 6);
  }, [summary.recorder, bestRunRecorder, graphMetric]);

  return (
    <div className="flex-1 overflow-y-auto mac-desktop text-[#1a1713] p-3">
      <div className="max-w-5xl mx-auto space-y-3">
        {/* Outcome Banner */}
        <div
          className={`snes-panel-gold p-4 border-2 flex flex-wrap items-center justify-between gap-3 ${
            summary.crewLost
              ? 'border-[#8c1e1a] bg-[#dfc5be]'
              : summary.success
              ? 'border-[#1f1c17] bg-[#e8f2e8]'
              : 'border-[#1f1c17] bg-[#d8d0be]'
          }`}
        >
          <div>
            <div className="font-mono text-[10px] text-[#383229] font-bold">
              KEIBEIN MISSION DEBRIEF · {summary.dateLabel} · {summary.vehicleName.toUpperCase()}
            </div>
            <h1 className={`font-mono text-xl font-bold mt-0.5 ${summary.crewLost ? 'text-[#8c1e1a]' : 'text-[#1a1713]'}`}>
              {summary.crewLost
                ? 'TRAGIC MISSION LOSS — CREW LOST'
                : summary.success
                ? 'MISSION SUCCESSFUL — TELEMETRY VERIFIED'
                : 'MISSION ENDED — PARTIAL DATA RECOVERED'}
            </h1>
            <div className="font-mono text-[11px] text-[#26221c] mt-1 flex flex-wrap gap-3">
              <span>PEAK ALT: <b>{(summary.maxAltitudeM / 1000).toFixed(1)} km</b></span>
              <span>ORBIT: <b>{summary.orbitAchieved ? 'YES' : 'NO'}</b></span>
              {summary.targetReached && <span>TARGET: <b className="text-[#1b5628]">{summary.targetReached}</b></span>}
              {summary.landingOutcome && (
                <span>
                  LANDING: <b className="text-[#6e4400]">{summary.landingOutcome.result.toUpperCase()}</b>
                </span>
              )}
            </div>
            {summary.crewFlown && summary.crewFlown.length > 0 && (
              <div className="font-mono text-[10px] mt-1.5 flex flex-wrap items-center gap-1.5">
                <span className="text-[#383229] font-bold">ABOARD:</span>
                {summary.crewFlown.map((c) => (
                  <span
                    key={c.id}
                    className={`px-1.5 py-0.5 border font-bold ${
                      c.lost
                        ? 'bg-[#dfc5be] border-[#8c1e1a] text-[#8c1e1a]'
                        : c.kind === 'animal'
                        ? 'bg-[#cbd5c2] border-[#1f1c17] text-[#1b5628]'
                        : 'bg-[#dcd4c2] border-[#1f1c17] text-[#1a1713]'
                    }`}
                  >
                    {c.name} {c.lost ? '(LOST)' : '(SAFE)'}
                  </span>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => {
              soundEngine.playClick();
              onContinue();
            }}
            className="snes-btn snes-btn-green px-5 py-2.5 font-mono text-xs font-bold cursor-pointer"
          >
            RETURN TO HEADQUARTERS ▶
          </button>
        </div>

        {/* Science & Money Breakdown */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="snes-panel p-3">
            <div className="flex items-center justify-between font-mono text-xs font-bold text-[#1a1713] mb-2">
              <span>SCIENCE EARNED (DIMINISHING RETURNS APPLIED)</span>
              <span>+{summary.scienceEarned} SCI</span>
            </div>
            <div className="space-y-1 font-mono text-[10px]">
              {summary.scienceBreakdown.length === 0 ? (
                <div className="text-[#574f42]">No new science experiments logged on this flight.</div>
              ) : (
                summary.scienceBreakdown.map((item, i) => (
                  <div
                    key={i}
                    className="flex justify-between px-2 py-1 bg-[#dcd4c2] border border-[#1f1c17]"
                  >
                    <span className="text-[#1a1713]">{item.label}</span>
                    <span className="text-[#1a1713] font-bold">+{item.amount} SCI</span>
                  </div>
                ))
              )}
              {summary.usedAutopilot && (
                <div className="text-[9px] text-[#6e4400] font-bold pt-1">
                  Note: Automated ascent / landing reduced science yield by 25%.
                </div>
              )}
            </div>
          </div>

          <div className="snes-panel p-3 space-y-2.5 font-mono">
            <div className="text-xs font-bold text-[#1a1713]">
              FINANCE, PRESTIGE &amp; MILESTONES
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-[10px]">
              <div className="bg-[#dcd4c2] border-[1.5px] border-[#1f1c17] p-2">
                <div className="text-[#4a4338] font-bold">MONEY</div>
                <div className="text-sm font-bold text-[#1b5628]">+₭{summary.moneyEarnedK}K</div>
              </div>
              <div className="bg-[#dcd4c2] border-[1.5px] border-[#1f1c17] p-2">
                <div className="text-[#4a4338] font-bold">PRESTIGE</div>
                <div className={`text-sm font-bold ${summary.prestigeDelta >= 0 ? 'text-[#1a1713]' : 'text-[#8c1e1a]'}`}>
                  {summary.prestigeDelta >= 0 ? `+${summary.prestigeDelta}` : summary.prestigeDelta}
                </div>
              </div>
              <div className="bg-[#dcd4c2] border-[1.5px] border-[#1f1c17] p-2">
                <div className="text-[#4a4338] font-bold">OPINION</div>
                <div className={`text-sm font-bold ${summary.publicOpinionDelta >= 0 ? 'text-[#1b5628]' : 'text-[#8c1e1a]'}`}>
                  {summary.publicOpinionDelta >= 0
                    ? `+${summary.publicOpinionDelta}%`
                    : `${summary.publicOpinionDelta}%`}
                </div>
              </div>
            </div>

            {summary.runwayRecoveredK > 0 && (
              <div className="px-2 py-1.5 bg-[#cbd5c2] border border-[#1f1c17] text-[10px] text-[#1b5628] font-bold">
                REUSABLE RUNWAY RECOVERY REFUND: +₭{summary.runwayRecoveredK}K!
              </div>
            )}

            {summary.newAchievements.length > 0 && (
              <div>
                <div className="text-[9px] text-[#4a4338] font-bold mb-1">NEW NATIONAL FIRSTS:</div>
                {summary.newAchievements.map((a, i) => (
                  <div key={i} className="text-[10px] text-[#1a1713] font-bold">★ {a}</div>
                ))}
              </div>
            )}

            {summary.completedContracts.length > 0 && (
              <div>
                <div className="text-[9px] text-[#4a4338] font-bold mb-1">OBJECTIVES COMPLETED:</div>
                {summary.completedContracts.map((c, i) => (
                  <div key={i} className="text-[10px] text-[#1b5628] font-bold">✓ {c}</div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* "WHY DID THIS FAIL?" Diagnostic Card (Plain Language + Raw Telemetry Toggle) */}
        <div className="snes-panel p-3">
          <div className="flex items-center justify-between mb-1.5">
            <h2 className="font-mono text-xs font-bold text-[#6e4400]">
              ENGINEERING DIAGNOSTIC — &ldquo;WHY DID THIS HAPPEN?&rdquo;
            </h2>
            <button
              onClick={() => setShowRawDiag((v) => !v)}
              className="snes-btn px-2 py-0.5 font-mono text-[9px] cursor-pointer"
            >
              {showRawDiag ? 'SHOW PLAIN LANGUAGE' : 'SHOW RAW TELEMETRY'}
            </button>
          </div>
          {!showRawDiag ? (
            <p className="text-xs text-[#26221c] leading-relaxed">
              {summary.plainFailureSummary}
            </p>
          ) : (
            <pre className="font-mono text-[10px] text-[#1a1713] bg-[#dcd4c2] p-2 border-[1.5px] border-[#1f1c17] overflow-x-auto">
              {summary.rawFailureTelemetry}
              {summary.failures.length > 0 &&
                '\n' + summary.failures.map((f) => f.rawDetails).join('\n')}
            </pre>
          )}
        </div>

        {/* Flight Data Recorder Graph */}
        <div className="snes-panel p-3">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div className="font-mono text-xs font-bold text-[#1a1713]">
              FLIGHT DATA RECORDER (GREEN = THIS FLIGHT · DASHED BLUE = BEST RUN)
            </div>
            <div className="flex gap-1">
              {(['altitude', 'speed', 'gForce', 'hullTemp'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setGraphMetric(m)}
                  className={`snes-btn px-2 py-0.5 font-mono text-[9px] font-bold cursor-pointer ${
                    graphMetric === m
                      ? 'snes-btn-active'
                      : ''
                  }`}
                >
                  {m.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          <canvas
            ref={canvasRef}
            width={680}
            height={170}
            className="w-full h-auto border-2 border-[#1f1c17] pixelated"
          />
        </div>
      </div>
    </div>
  );
};
