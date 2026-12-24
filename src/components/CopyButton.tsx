import { Check, Copy } from 'lucide-react';

interface CopyButtonProps {
  targetId: string;
  label?: string;
  ariaLabel: string;
  variant?: 'default' | 'marigold' | 'cobalt' | 'ghost' | 'paper';
}

export function CopyButton({
  targetId,
  label,
  ariaLabel,
  variant = 'default',
}: CopyButtonProps) {
  const commandProps = {
    command: '--copy',
    commandfor: targetId,
  } as Record<string, string>;

  return (
    <span className="copy-wrap">
      <button
        type="button"
        className={`btn copy-btn btn--${variant}`}
        aria-label={label ? undefined : ariaLabel}
        {...commandProps}
      >
        <span className="copy-icon copy-icon--idle" aria-hidden="true">
          <Copy size={16} strokeWidth={2.5} />
        </span>
        <span className="copy-icon copy-icon--done" aria-hidden="true">
          <Check size={16} strokeWidth={3} />
        </span>
        {label ? <span>{label}</span> : null}
      </button>
      <span className="copy-tip" role="status" />
    </span>
  );
}
