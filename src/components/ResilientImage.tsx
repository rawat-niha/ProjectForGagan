import { Image as ImageIcon } from 'lucide-react';
import { useState } from 'react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
}

export function ResilientImage({ src, alt, className = '', fallbackTitle }: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#221C2B] via-[#1B1622] to-[#120F17] p-6 text-center ${className}`}
      >
        <ImageIcon className="mb-2 h-6 w-6 text-[#F2B866]/70" aria-hidden="true" />
        {fallbackTitle && (
          <span className="font-display text-sm text-[#D6CCDE]">{fallbackTitle}</span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}
