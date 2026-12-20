interface HeartFillLoaderProps {
  className?: string;
  fillColor?: string;
  waveColor?: string;
}

let loaderCounter = 0;

export function HeartFillLoader({
  className = 'h-5 w-5',
  fillColor = '#FFF3F6',
  waveColor = '#FFD1DC',
}: HeartFillLoaderProps) {
  const clipId = `heart-fill-clip-${(loaderCounter += 1) % 1000}`;

  return (
    <svg
      viewBox="0 0 32 32"
      className={`${className} animate-heart-beat shrink-0`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <path d="M16 27.6c-.4 0-.8-.1-1.1-.4C11.4 24.4 4 18.2 4 11.4 4 7.3 7.2 4 11.1 4c2.1 0 4 .9 4.9 2.4C16.9 4.9 18.8 4 20.9 4 24.8 4 28 7.3 28 11.4c0 6.8-7.4 13-10.9 15.8-.3.3-.7.4-1.1.4z" />
        </clipPath>
      </defs>

      {/* Subtle empty heart track */}
      <path
        d="M16 27.6c-.4 0-.8-.1-1.1-.4C11.4 24.4 4 18.2 4 11.4 4 7.3 7.2 4 11.1 4c2.1 0 4 .9 4.9 2.4C16.9 4.9 18.8 4 20.9 4 24.8 4 28 7.3 28 11.4c0 6.8-7.4 13-10.9 15.8-.3.3-.7.4-1.1.4z"
        fill="rgba(255, 240, 244, 0.22)"
        stroke="currentColor"
        strokeWidth="2"
      />

      {/* Rising animated heart fill */}
      <g clipPath={`url(#${clipId})`}>
        <rect
          x="0"
          y="32"
          width="32"
          height="34"
          className="animate-heart-fill"
          fill={fillColor}
        />
        <ellipse
          cx="16"
          cy="32"
          rx="18"
          ry="3.2"
          className="animate-heart-wave"
          fill={waveColor}
          opacity="0.8"
        />
      </g>
    </svg>
  );
}
