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
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#FDE8EE] via-[#FFF6F2] to-[#F7D7DF] p-6 text-center ${className}`}
      >
        <ImageIcon className="mb-2 h-6 w-6 text-[#B82E4B]/65" aria-hidden="true" />
        {fallbackTitle && (
          <span className="font-display text-sm text-[#6B2B3E]">{fallbackTitle}</span>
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
