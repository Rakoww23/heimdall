import type { SVGProps } from "react";

// Stems follow currentColor so the mark works on light and dark surfaces; the bridge and eye keep
// the Bifröst palette (see HEIMDALL.md).
export function HeimdallMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="24 20 72 80" xmlns="http://www.w3.org/2000/svg">
      <g fill="none" strokeWidth="5.4">
        <path d="M34 47 Q60 28 86 47" stroke="var(--color-bifrost-violet)" />
        <path d="M34 52 Q60 33 86 52" stroke="var(--color-bifrost-blue)" />
        <path d="M34 57 Q60 38 86 57" stroke="var(--color-bifrost-cyan)" />
        <path d="M34 62 Q60 43 86 62" stroke="var(--color-bifrost-emerald)" />
        <path d="M34 67 Q60 48 86 67" stroke="var(--color-bifrost-amber)" />
      </g>
      <rect x="24" y="20" width="17" height="80" rx="3" fill="currentColor" />
      <rect x="79" y="20" width="17" height="80" rx="3" fill="currentColor" />
      <path d="M48 78 Q60 68.5 72 78 Q60 87.5 48 78Z" fill="var(--color-bifrost-amber)" />
      <circle cx="60" cy="78" r="3.1" fill="var(--color-bifrost-night)" />
    </svg>
  );
}
