export function Logo({ className = 'h-9' }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="#F47C52" />
        <path d="M10 46 27 20l9 13 6-8 12 21z" fill="#12326B" />
        <path d="m27 20 5 8-5 4-4-6z" fill="#fff" />
      </svg>
      <span className="text-xl font-extrabold tracking-tight">Tripzo</span>
    </span>
  );
}
