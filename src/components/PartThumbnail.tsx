import React, { useEffect, useRef } from 'react';
import { PART_MAP } from '../game/catalog';
import { drawPartSprite } from '../game/sprites';
import { PartVariant, UpgradeLevel } from '../game/types';

interface PartThumbnailProps {
  partId: string;
  variant?: PartVariant;
  upgradeLv?: UpgradeLevel;
  size?: number;
  className?: string;
}

export const PartThumbnail: React.FC<PartThumbnailProps> = ({
  partId,
  variant = 'standard',
  upgradeLv = 0,
  size = 42,
  className = '',
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cv.width, cv.height);

    const def = PART_MAP[partId];
    if (!def) return;
    const pad = 4;
    const availW = cv.width - pad * 2;
    const availH = cv.height - pad * 2;
    const scale = Math.min(1.1, availW / Math.max(def.width, 16), availH / Math.max(def.height, 14));

    ctx.save();
    ctx.translate(Math.round(cv.width / 2), Math.round(cv.height / 2));
    ctx.scale(scale, scale);
    drawPartSprite(ctx, partId, 0, -def.height / 2, {
      variant,
      upgradeLv,
      side: 'right',
      frame: 0,
      solarDeployed: partId === 'PW03',
    });
    ctx.restore();
  }, [partId, variant, upgradeLv]);

  return (
    <canvas
      ref={ref}
      width={44}
      height={44}
      style={{ width: size, height: size }}
      className={`pixelated block shrink-0 ${className}`}
    />
  );
};
