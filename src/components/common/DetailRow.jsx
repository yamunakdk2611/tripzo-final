export function DetailRow({ label, children }) {
  return (
    <div className="flex items-start justify-between gap-6 py-3 text-sm">
      <dt className="font-semibold text-[#020522]/60">{label}</dt>
      <dd className="text-right font-bold text-[#12326B]">{children}</dd>
    </div>
  );
}
