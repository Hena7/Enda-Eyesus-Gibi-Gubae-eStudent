/* eslint-disable @next/next/no-img-element */
import { cn } from '@/lib/utils';

export function BrandLogo({
  size = 'md',
  className,
}: {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}) {
  const dimensions =
    size === 'sm'
      ? 'h-9 w-9'
      : size === 'lg'
        ? 'h-16 w-16'
        : size === 'xl'
          ? 'h-24 w-24'
          : 'h-10 w-10';

  return (
    <div
      className={cn(
        'shrink-0 overflow-hidden rounded-full border border-[#B08D48]/60 bg-white p-0.5 shadow-sm',
        dimensions,
        className,
      )}
    >
      <img
        src="/images/logo.jpg"
        alt="እንዳ ኢየሱስ ግቢ ጉባኤ"
        className="h-full w-full rounded-full object-cover"
      />
    </div>
  );
}
