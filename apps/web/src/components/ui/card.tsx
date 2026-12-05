import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-xl border border-[#E5DFD3] bg-white p-6 text-[#242424] shadow-xs',
        className,
      )}
      {...props}
    />
  );
}
