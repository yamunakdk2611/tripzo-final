import Image from 'next/image';

export function Logo({ className = 'h-9' }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Image
        src="/icon.png"
        alt="Tripzo"
        width={36}
        height={36}
        className={`${className} w-auto`}
      />

      <span className="text-xl font-extrabold tracking-tight">Tripzo</span>
    </span>
  );
}
