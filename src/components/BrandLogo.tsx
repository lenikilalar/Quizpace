import Link from 'next/link';
import { Sparkles } from 'lucide-react';

interface BrandLogoProps {
  href?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BrandLogo({ href = '/', size = 'md' }: BrandLogoProps) {
  const iconBoxClass =
    size === 'lg'
      ? 'h-11 w-11 rounded-2xl'
      : size === 'sm'
      ? 'h-8 w-8 rounded-xl'
      : 'h-9 w-9 rounded-xl';
  const iconClass = size === 'lg' ? 'h-6 w-6' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5';
  const textClass =
    size === 'lg' ? 'text-2xl' : size === 'sm' ? 'text-lg' : 'text-xl';

  const content = (
    <span className="inline-flex items-center gap-2.5 select-none">
      <span
        className={`inline-flex items-center justify-center bg-[#4B3FE4] text-white shadow-sm ${iconBoxClass}`}
      >
        <Sparkles className={iconClass} />
      </span>
      <span className={`font-bold tracking-tight text-[#18182F] ${textClass}`}>
        Quiz<span className="text-[#4B3FE4]">pace</span>
      </span>
    </span>
  );

  if (!href) return content;

  return (
    <Link href={href} className="inline-flex items-center focus:outline-none">
      {content}
    </Link>
  );
}
