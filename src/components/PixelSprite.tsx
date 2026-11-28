import React, { useMemo } from 'react';
import { getVisualDataUrl, VisualId } from '../render/visualRegistry';

interface PixelSpriteProps {
  id: VisualId;
  size?: number;
  className?: string;
  alt?: string;
}

/**
 * Crisp integer-scaled 16-bit SNES pixel art sprite component backed by the central visualRegistry.
 */
export const PixelSprite: React.FC<PixelSpriteProps> = ({
  id,
  size = 16,
  className = '',
  alt = '',
}) => {
  const src = useMemo(() => getVisualDataUrl(id), [id]);
  return (
    <img
      src={src}
      width={size}
      height={size}
      alt={alt}
      draggable={false}
      style={{ width: size, height: size }}
      className={`pixelated inline-block shrink-0 select-none ${className}`}
    />
  );
};
