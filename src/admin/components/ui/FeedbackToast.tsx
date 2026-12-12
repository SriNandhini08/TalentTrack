import React from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import type { FeedbackMessage } from '../../types';

interface FeedbackToastStackProps {
  messages: FeedbackMessage[];
  onDismiss: (id: string) => void;
}

export const FeedbackToastStack: React.FC<FeedbackToastStackProps> = ({
  messages,
  onDismiss,
}) => {
  if (messages.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2 sm:right-6 sm:bottom-6"
      aria-live="polite"
    >
      {messages.map((msg) => {
        const isError = msg.type === 'error';
        const isSuccess = msg.type === 'success';
        return (
          <div
            key={msg.id}
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border bg-white p-4 shadow-lg ${
              isError
                ? 'border-red-200'
                : isSuccess
                  ? 'border-emerald-200'
                  : 'border-zinc-200'
            }`}
            role="status"
          >
            <div className="mt-0.5 shrink-0">
              {isError ? (
                <AlertCircle className="h-4 w-4 text-red-600" aria-hidden="true" />
              ) : isSuccess ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
              ) : (
                <Info className="h-4 w-4 text-zinc-700" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-zinc-900">{msg.title}</p>
              {msg.description && (
                <p className="mt-0.5 text-xs leading-relaxed text-zinc-600">{msg.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(msg.id)}
              className="shrink-0 rounded p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700"
              aria-label="Dismiss message"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
