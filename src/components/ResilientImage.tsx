import { useEffect, useState } from 'react';
import { ImageIcon } from 'lucide-react';

export function ResilientImage({
  src,
  alt,
  className = '',
  fallbackClassName = '',
}: {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackClassName?: string;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [src]);

  if (!src || failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#fff0ea] via-[#f5f3ff] to-[#fef3c7] text-neutral-500 ${fallbackClassName || className}`}
      >
        <ImageIcon className="w-7 h-7 opacity-60 mb-1.5" />
        <span className="text-xs font-medium px-4 text-center line-clamp-1 opacity-75">
          {alt}
        </span>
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
