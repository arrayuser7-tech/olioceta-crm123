import React, { useState, useEffect } from 'react';

interface BusinessLogoProps {
  logoUrl?: string | null;
  businessName?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
  imageClassName?: string;
}

export function getBusinessInitials(name?: string): string {
  if (!name || !name.trim()) return 'B';
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return (words[0][0] + words[1][0]).toUpperCase();
}

const SIZE_CONFIGS = {
  xs: { box: 'w-6 h-6 rounded-md', text: 'text-[10px]', imgMax: 'max-h-5 max-w-5' },
  sm: { box: 'w-8 h-8 rounded-lg', text: 'text-xs', imgMax: 'max-h-7 max-w-7' },
  md: { box: 'w-10 h-10 rounded-xl', text: 'text-sm font-bold', imgMax: 'max-h-9 max-w-9' },
  lg: { box: 'w-12 h-12 rounded-xl', text: 'text-base font-bold', imgMax: 'max-h-11 max-w-11' },
  xl: { box: 'w-16 h-16 rounded-2xl', text: 'text-xl font-bold', imgMax: 'max-h-14 max-w-14' },
  '2xl': { box: 'w-20 h-20 rounded-2xl', text: 'text-2xl font-bold', imgMax: 'max-h-18 max-w-18' },
};

export default function BusinessLogo({
  logoUrl,
  businessName = 'Business',
  size = 'md',
  className = '',
  imageClassName = '',
}: BusinessLogoProps) {
  const [imageError, setImageError] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);

  // Reset error state when logoUrl changes
  useEffect(() => {
    setImageError(false);
    setLoadedUrl(logoUrl || null);
  }, [logoUrl]);

  const config = SIZE_CONFIGS[size] || SIZE_CONFIGS.md;
  const initials = getBusinessInitials(businessName);
  const hasValidLogo = Boolean(loadedUrl && !imageError);

  if (hasValidLogo) {
    return (
      <div
        className={`flex items-center justify-center flex-shrink-0 bg-white border border-[#E8ECE8] shadow-xs overflow-hidden p-1 ${config.box} ${className}`}
      >
        <img
          src={loadedUrl!}
          alt={businessName}
          className={`w-full h-full object-contain ${imageClassName}`}
          onError={() => setImageError(true)}
        />
      </div>
    );
  }

  // Fallback monogram badge
  return (
    <div
      className={`flex items-center justify-center flex-shrink-0 bg-gradient-to-br from-[#087F5B] to-[#075C46] text-white font-semibold shadow-[0_1px_3px_rgba(8,127,91,0.25)] select-none ${config.box} ${className}`}
      title={businessName}
    >
      <span className={`tracking-wider ${config.text}`}>{initials}</span>
    </div>
  );
}
