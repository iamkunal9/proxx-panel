import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

const base = (size: number): SVGProps<SVGSVGElement> => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  'aria-hidden': true,
  focusable: false,
});

/** Spend & usage: rising bars. */
export function IconSpend({ size = 20, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M3 3v18h18" />
      <path d="M7 16v-3" />
      <path d="M11 16V9" />
      <path d="M15 16v-5" />
      <path d="M19 16V6" />
    </svg>
  );
}

/** Model groups: stacked layers. */
export function IconLayers({ size = 20, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="m12 2 9 5-9 5-9-5 9-5z" />
      <path d="m3 12 9 5 9-5" />
      <path d="m3 17 9 5 9-5" />
    </svg>
  );
}

/** Pricing: price tag. */
export function IconTag({ size = 20, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z" />
      <circle cx="7.5" cy="7.5" r="1.5" fill="currentColor" />
    </svg>
  );
}

export function IconArrowUp({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="m18 15-6-6-6 6" />
    </svg>
  );
}

export function IconArrowDown({ size = 16, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

/** Requests: a list of exchanged messages. */
export function IconRequests({ size = 20, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M4 6h10" />
      <path d="M4 12h16" />
      <path d="M4 18h12" />
      <path d="m17 3 3 3-3 3" />
      <path d="m19 15-3 3 3 3" />
    </svg>
  );
}

/** Updates: circular arrow with a down arrow. */
export function IconUpdate({ size = 20, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M21 12a9 9 0 1 1-2.64-6.36" />
      <path d="M21 3v6h-6" />
      <path d="M12 8v7" />
      <path d="m9 12 3 3 3-3" />
    </svg>
  );
}

/** Device login: a phone with a check mark. */
export function IconDevice({ size = 20, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <rect x="6" y="2" width="12" height="20" rx="2" />
      <path d="m9.5 12 2 2 3.5-4" />
      <path d="M11 18h2" />
    </svg>
  );
}

/** Decision & embedding models: points in a vector space. */
export function IconVector({ size = 20, ...props }: IconProps) {
  return (
    <svg {...base(size)} {...props}>
      <path d="M4 20 20 4" />
      <path d="M14 4h6v6" />
      <circle cx="7" cy="9" r="1.5" />
      <circle cx="15" cy="16" r="1.5" />
      <circle cx="10" cy="15" r="1.5" />
    </svg>
  );
}
