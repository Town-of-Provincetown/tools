export function SuccessCheck({ className = 'w-4 h-4 text-[var(--open-ink)]' }: { className?: string }) {
  return (
    <svg
      className={`t-success-check ${className}`}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path className="t-check-path" d="M4.5 10.5 8.2 14.2 15.5 6.5" />
    </svg>
  );
}
