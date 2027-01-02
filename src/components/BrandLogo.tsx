import { useState } from 'react';
import type { Brand } from '../types';
import { CATEGORY_META } from '../utils/category';
import { getBrandInitials, getBrandLogoUrl } from '../utils/brandLogo';

type BrandLogoSize = 'xs' | 'sm' | 'md' | 'lg';

interface BrandLogoProps {
  brand?: Brand;
  fallbackName?: string;
  size?: BrandLogoSize;
  className?: string;
}

const SIZE_CLASSES: Record<BrandLogoSize, { box: string; img: string; text: string }> = {
  xs: { box: 'h-5 w-5 rounded-md', img: 'h-3.5 w-3.5', text: 'text-[8px]' },
  sm: { box: 'h-6 w-6 rounded-lg', img: 'h-4 w-4', text: 'text-[9px]' },
  md: { box: 'h-8 w-8 rounded-lg', img: 'h-5 w-5', text: 'text-[10px]' },
  lg: { box: 'h-9 w-9 rounded-xl', img: 'h-6 w-6', text: 'text-[11px]' },
};

export function BrandLogo({
  brand,
  fallbackName = '',
  size = 'md',
  className = '',
}: BrandLogoProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const logoUrl = getBrandLogoUrl(brand);
  const showImage = Boolean(logoUrl) && failedUrl !== logoUrl;
  const label = brand?.nameEn ?? fallbackName;
  const initials = getBrandInitials(label);
  const meta = brand ? CATEGORY_META[brand.category] : CATEGORY_META['アパレル'];
  const sizing = SIZE_CLASSES[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden border border-[#e4e2dc] bg-white shadow-2xs ${sizing.box} ${className}`}
      style={{
        backgroundColor: showImage ? '#ffffff' : meta.bgLight,
        borderColor: showImage ? '#e4e2dc' : `${meta.color}40`,
      }}
      title={label}
      aria-hidden="true"
    >
      {showImage ? (
        <img
          src={logoUrl!}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className={`${sizing.img} object-contain`}
          onError={() => setFailedUrl(logoUrl)}
        />
      ) : (
        <span
          className={`font-bold leading-none tracking-tight ${sizing.text}`}
          style={{ color: meta.textColor }}
        >
          {initials}
        </span>
      )}
    </span>
  );
}
