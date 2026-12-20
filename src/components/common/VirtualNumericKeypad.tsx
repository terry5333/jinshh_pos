'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Delete, CornerDownLeft, X, ShieldCheck } from 'lucide-react';

interface VirtualNumericKeypadProps {
  value: string;
  onChange: (nextValue: string) => void;
  onSubmit?: () => void;
  onClose?: () => void;
  title?: string;
  subtitle?: string;
  maxLength?: number;
  allowDecimal?: boolean;
  maskInput?: boolean;
  quickAmounts?: number[];
  submitLabel?: string;
  inline?: boolean;
}

export function VirtualNumericKeypad({
  value,
  onChange,
  onSubmit,
  onClose,
  title = '數字鍵盤輸入',
  subtitle,
  maxLength = 16,
  allowDecimal = false,
  maskInput = false,
  quickAmounts,
  submitLabel = '確認',
  inline = false,
}: VirtualNumericKeypadProps) {
  const pushDigit = useCallback(
    (digit: string) => {
      if (digit === '.' && (!allowDecimal || value.includes('.'))) return;
      if (value.length >= maxLength) return;
      onChange(`${value}${digit}`);
    },
    [allowDecimal, maxLength, onChange, value]
  );

  const handleBackspace = useCallback(() => {
    onChange(value.slice(0, -1));
  }, [onChange, value]);

  const handleClear = useCallback(() => {
    onChange('');
  }, [onChange]);

  // Support physical keyboard input (0-9, Numpad 0-9, Backspace, Enter, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === '.' && allowDecimal) {
        e.preventDefault();
        pushDigit('.');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter' && onSubmit) {
        e.preventDefault();
        onSubmit();
      } else if (e.key === 'Escape' && onClose) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [allowDecimal, handleBackspace, onClose, onSubmit, pushDigit]);

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  const keypadBody = (
    <div className="bg-white/95 backdrop-blur-xl rounded-3xl border border-stone-200/90 shadow-glass p-4 sm:p-5 w-full max-w-sm">
      {(title || onClose) && (
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-espresso-900">{title}</h3>
            {subtitle && <p className="text-xs text-espresso-500 mt-0.5">{subtitle}</p>}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉數字鍵盤"
              className="w-9 h-9 rounded-full bg-cream-100 hover:bg-cream-200 text-espresso-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Digital Display */}
      <div className="mb-3 rounded-2xl bg-cream-100 border border-stone-200/80 px-4 py-3 flex items-center justify-between min-h-[54px]">
        <span className="text-xs font-semibold text-espresso-400">
          {maskInput ? '安全加密輸入' : '目前數值'}
        </span>
        <span className="text-xl font-bold text-espresso-900 tabular-nums tracking-wider">
          {value
            ? maskInput
              ? '•'.repeat(value.length)
              : value
            : '—'}
        </span>
      </div>

      {/* Quick Cash Amounts */}
      {quickAmounts && quickAmounts.length > 0 && (
        <div className="grid grid-cols-4 gap-2 mb-3">
          {quickAmounts.map((amt) => (
            <button
              key={amt}
              type="button"
              onClick={() => onChange(String(amt))}
              className="min-h-[42px] rounded-xl bg-amberwarm-100/80 hover:bg-amberwarm-100 text-amberwarm-700 text-xs font-bold tabular-nums transition-colors cursor-pointer"
            >
              ${amt}
            </button>
          ))}
        </div>
      )}

      {/* 3x4 Elegant Touch Grid */}
      <div className="grid grid-cols-3 gap-2">
        {keys.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => pushDigit(k)}
            className="min-h-[54px] rounded-2xl bg-cream-50 hover:bg-cream-200 active:scale-95 border border-stone-200/80 text-lg font-bold text-espresso-900 tabular-nums transition-all cursor-pointer select-none"
          >
            {k}
          </button>
        ))}

        {allowDecimal ? (
          <button
            type="button"
            onClick={() => pushDigit('.')}
            className="min-h-[54px] rounded-2xl bg-cream-50 hover:bg-cream-200 active:scale-95 border border-stone-200/80 text-lg font-bold text-espresso-900 transition-all cursor-pointer select-none"
          >
            .
          </button>
        ) : (
          <button
            type="button"
            onClick={handleClear}
            className="min-h-[54px] rounded-2xl bg-cream-100 hover:bg-cream-200 active:scale-95 border border-stone-200/80 text-sm font-bold text-espresso-700 transition-all cursor-pointer select-none"
          >
            清除
          </button>
        )}

        <button
          type="button"
          onClick={() => pushDigit('0')}
          className="min-h-[54px] rounded-2xl bg-cream-50 hover:bg-cream-200 active:scale-95 border border-stone-200/80 text-lg font-bold text-espresso-900 tabular-nums transition-all cursor-pointer select-none"
        >
          0
        </button>

        <button
          type="button"
          onClick={handleBackspace}
          aria-label="退格"
          className="min-h-[54px] rounded-2xl bg-cream-100 hover:bg-cream-200 active:scale-95 border border-stone-200/80 text-espresso-700 flex items-center justify-center transition-all cursor-pointer select-none"
        >
          <Delete className="w-5 h-5" />
        </button>
      </div>

      {onSubmit && (
        <button
          type="button"
          onClick={onSubmit}
          className="mt-3 w-full min-h-[50px] rounded-2xl bg-espresso-900 hover:bg-espresso-700 text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          <CornerDownLeft className="w-4 h-4" />
          <span>{submitLabel}</span>
        </button>
      )}
    </div>
  );

  if (inline) return keypadBody;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-espresso-900/35 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      {keypadBody}
    </div>
  );
}

interface NumericInputProps {
  value: string | number;
  onChangeValue: (val: string) => void;
  label?: string;
  placeholder?: string;
  title?: string;
  subtitle?: string;
  maxLength?: number;
  allowDecimal?: boolean;
  maskInput?: boolean;
  quickAmounts?: number[];
  className?: string;
  prefix?: string;
  suffix?: string;
}

/**
 * Custom readOnly input that always opens our built-in VirtualNumericKeypad
 * instead of triggering the OS native mobile/tablet keyboard.
 */
export function NumericInput({
  value,
  onChangeValue,
  label,
  placeholder = '點擊輸入數字',
  title,
  subtitle,
  maxLength = 16,
  allowDecimal = false,
  maskInput = false,
  quickAmounts,
  className = '',
  prefix,
  suffix,
}: NumericInputProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(String(value ?? ''));

  useEffect(() => {
    if (!open) {
      setDraft(String(value ?? ''));
    }
  }, [value, open]);

  const handleOpen = () => {
    if (typeof value === 'number' && value === 0) {
      setDraft('');
    } else {
      setDraft(String(value ?? ''));
    }
    setOpen(true);
  };

  const handleConfirm = () => {
    const finalVal =
      typeof value === 'number' && draft === '' ? '0' : draft;
    onChangeValue(finalVal);
    setOpen(false);
  };

  const displayStr =
    String(value ?? '').length > 0
      ? maskInput
        ? '•'.repeat(String(value).length)
        : String(value)
      : '';

  return (
    <>
      <div className="w-full">
        {label && (
          <label className="block text-xs font-semibold text-espresso-700 mb-1.5">
            {label}
          </label>
        )}
        <button
          type="button"
          onClick={handleOpen}
          className={`w-full min-h-[46px] px-3.5 rounded-2xl border border-stone-200 bg-white hover:border-amberwarm-600/60 focus:outline-none focus:ring-2 focus:ring-amberwarm-600 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${className}`}
        >
          <span className="flex items-center gap-1.5 min-w-0">
            {prefix && <span className="text-xs font-bold text-espresso-400">{prefix}</span>}
            <span
              className={`text-sm font-bold tabular-nums truncate ${
                displayStr ? 'text-espresso-900' : 'text-espresso-400 font-normal'
              }`}
            >
              {displayStr || placeholder}
            </span>
          </span>
          <span className="flex items-center gap-1 text-[11px] font-semibold text-amberwarm-700 shrink-0">
            {suffix && <span className="text-espresso-400">{suffix}</span>}
            <ShieldCheck className="w-3.5 h-3.5 opacity-60" />
          </span>
        </button>
      </div>

      {open && (
        <VirtualNumericKeypad
          value={draft}
          onChange={setDraft}
          onSubmit={handleConfirm}
          onClose={() => setOpen(false)}
          title={title || label || '數字輸入'}
          subtitle={subtitle}
          maxLength={maxLength}
          allowDecimal={allowDecimal}
          maskInput={maskInput}
          quickAmounts={quickAmounts}
        />
      )}
    </>
  );
}
