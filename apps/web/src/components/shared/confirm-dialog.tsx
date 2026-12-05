'use client';

import { AlertTriangle } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  isPending,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  isPending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const tc = useTranslations('common');
  const ta = useTranslations('admin');

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
    >
      <Card className="w-full max-w-md space-y-4 border-t-4 border-t-[#702C36]">
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#702C36]" aria-hidden="true" />
          <div className="space-y-1">
            <h2 id="confirm-dialog-title" className="text-lg font-semibold text-[#242424]">
              {title}
            </h2>
            <p className="text-sm text-[#59564F]">{description}</p>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onCancel} disabled={isPending}>
            {tc('cancel')}
          </Button>
          <Button onClick={onConfirm} disabled={isPending}>
            {isPending ? tc('loading') : (confirmLabel ?? ta('confirmAction'))}
          </Button>
        </div>
      </Card>
    </div>
  );
}
