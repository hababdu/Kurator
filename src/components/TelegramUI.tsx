import React, { useEffect } from 'react';
import { FileText, Film, Image as ImageIcon, X } from 'lucide-react';
import type { AssignmentContentType } from '../types.ts';

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function TgAvatar({
  name,
  color,
  size = 'md',
}: {
  name: string;
  color: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizeClass =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
        ? 'w-14 h-14 text-lg'
        : 'w-10 h-10 text-sm';

  return (
    <div
      className={`${sizeClass} rounded-full flex items-center justify-center font-semibold text-white shrink-0 select-none`}
      style={{ backgroundColor: color }}
      aria-hidden="true"
    >
      {getInitials(name)}
    </div>
  );
}

export function TgSectionHeader({
  title,
  rightAction,
}: {
  title: string;
  rightAction?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between px-1 pb-1.5 pt-1">
      <h2 className="text-[13px] font-semibold tracking-tight text-[var(--tg-section-header-text-color)]">
        {title}
      </h2>
      {rightAction}
    </div>
  );
}

export function TgSection({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`tg-section overflow-hidden ${className}`}>{children}</div>;
}

export function TgIconTile({
  icon,
  bgColor,
}: {
  icon: React.ReactNode;
  bgColor: string;
}) {
  return (
    <div
      className="w-8 h-8 rounded-[9px] flex items-center justify-center text-white shrink-0"
      style={{ backgroundColor: bgColor }}
    >
      {icon}
    </div>
  );
}

export function TgBottomSheet({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/50 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full md:max-w-lg max-h-[90vh] flex flex-col bg-[var(--tg-section-bg-color)] text-[var(--tg-text-color)] rounded-t-3xl md:rounded-2xl border border-[var(--tg-separator-color)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="md:hidden pt-2.5 pb-1 flex justify-center">
          <div className="w-10 h-1 rounded-full bg-[var(--tg-hint-color)]/35" />
        </div>
        <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--tg-separator-color)]">
          <h3 className="text-base font-semibold truncate pr-2">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-[var(--tg-surface-hover)] text-[var(--tg-hint-color)] tg-transition"
            aria-label="Yopish"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 overflow-y-auto space-y-4">{children}</div>
        {footer && (
          <div className="p-4 border-t border-[var(--tg-separator-color)] bg-[var(--tg-section-bg-color)]">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function TgTrendBars({
  values,
  labels,
}: {
  values: number[];
  labels?: string[];
}) {
  const safeValues = values.length > 0 ? values : [0];
  return (
    <div className="flex items-end gap-2 h-24 pt-2">
      {safeValues.map((val, idx) => {
        const clamped = Math.max(8, Math.min(100, val));
        const barColor =
          val >= 75
            ? 'var(--tg-button-color)'
            : val >= 55
              ? 'var(--tg-warning-color)'
              : 'var(--tg-destructive-text-color)';
        return (
          <div key={idx} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
            <span className="text-[11px] font-mono-num text-[var(--tg-hint-color)]">{val}%</span>
            <div className="w-full max-w-[32px] flex-1 flex items-end bg-[var(--tg-secondary-bg-color)] rounded-md overflow-hidden">
              <div
                className="w-full rounded-md tg-transition"
                style={{ height: `${clamped}%`, backgroundColor: barColor }}
              />
            </div>
            <span className="text-[11px] text-[var(--tg-hint-color)] truncate max-w-full">
              {labels?.[idx] ?? `${idx + 1}-dars`}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export function TgMediaPreview({
  contentType,
  attachmentUrl,
  attachmentName,
  title,
}: {
  contentType: AssignmentContentType;
  attachmentUrl?: string;
  attachmentName?: string;
  title: string;
}) {
  if (!attachmentUrl && !attachmentName) return null;

  if (contentType === 'rasm' && attachmentUrl) {
    return (
      <div className="mt-2.5 rounded-xl overflow-hidden border border-[var(--tg-separator-color)] bg-[var(--tg-secondary-bg-color)]">
        <img
          src={attachmentUrl}
          alt={title}
          referrerPolicy="no-referrer"
          className="w-full max-h-56 object-cover"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
        {attachmentName && (
          <div className="px-3 py-2 flex items-center gap-2 text-xs text-[var(--tg-hint-color)]">
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{attachmentName}</span>
          </div>
        )}
      </div>
    );
  }

  if (contentType === 'video' && attachmentUrl && attachmentUrl.startsWith('data:video')) {
    return (
      <div className="mt-2.5 rounded-xl overflow-hidden border border-[var(--tg-separator-color)] bg-black">
        <video src={attachmentUrl} controls className="w-full max-h-56" />
      </div>
    );
  }

  const Icon =
    contentType === 'video' ? Film : contentType === 'rasm' ? ImageIcon : FileText;

  return (
    <div className="mt-2.5 px-3 py-2.5 rounded-xl bg-[var(--tg-secondary-bg-color)] flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-[var(--tg-button-color)] text-white flex items-center justify-center shrink-0">
          <Icon className="w-4 h-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-medium text-[var(--tg-text-color)] truncate">
            {attachmentName || `${contentType.toUpperCase()} biriktirma`}
          </p>
          <p className="text-[11px] text-[var(--tg-hint-color)]">
            {contentType === 'video'
              ? 'Video material'
              : contentType === 'rasm'
                ? 'Rasm material'
                : 'Biriktirilgan hujjat'}
          </p>
        </div>
      </div>
      {attachmentUrl && (
        <a
          href={attachmentUrl}
          download={attachmentName || 'material'}
          target="_blank"
          rel="noreferrer"
          className="text-xs font-medium text-[var(--tg-link-color)] hover:underline whitespace-nowrap shrink-0"
        >
          Ochish
        </a>
      )}
    </div>
  );
}

export function formatContentTypeLabel(type: AssignmentContentType): string {
  switch (type) {
    case 'matn':
      return 'Matn';
    case 'rasm':
      return 'Rasm';
    case 'video':
      return 'Video';
    case 'fayl':
      return 'Fayl';
  }
}

export function readFileAsSafeDataUrl(file: File): Promise<{ url: string; name: string }> {
  return new Promise((resolve, reject) => {
    if (file.size > 2_500_000) {
      reject(new Error('Fayl hajmi 2.5 MB dan oshmasligi kerak'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve({ url: reader.result, name: file.name });
      } else {
        reject(new Error('Faylni o‘qib bo‘lmadi'));
      }
    };
    reader.onerror = () => reject(new Error('Fayl yuklashda xatolik'));
    reader.readAsDataURL(file);
  });
}
