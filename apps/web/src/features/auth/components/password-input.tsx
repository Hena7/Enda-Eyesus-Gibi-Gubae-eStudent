'use client';

import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { forwardRef, useState, type InputHTMLAttributes } from 'react';

import { cn } from '@/lib/utils';

export interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  hasError?: boolean;
}

export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput({ className, hasError, ...props }, ref) {
    const [visible, setVisible] = useState(false);
    const t = useTranslations('auth');

    return (
      <div className="relative">
        <input
          ref={ref}
          type={visible ? 'text' : 'password'}
          className={cn(
            'min-h-11 w-full rounded-lg border bg-white px-3 py-2 pr-11 text-sm text-[#242424] transition-colors focus:border-[#702C36] focus:outline-none',
            hasError ? 'border-red-600' : 'border-[#E5DFD3]',
            className,
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => {
            setVisible((v) => !v);
          }}
          aria-label={visible ? t('hidePassword') : t('showPassword')}
          className="absolute top-1/2 right-2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-[#59564F] hover:bg-[#F8F6F0] hover:text-[#242424]"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    );
  },
);
