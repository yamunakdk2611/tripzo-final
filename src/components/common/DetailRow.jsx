export function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3 sm:gap-6 text-sm">
      <dt className="shrink-0 font-semibold text-[#17202A]/60">{label}</dt>
      <dd className="min-w-0 break-words text-right font-bold text-[#012438]">{children}</dd>
    </div>
  );
}
