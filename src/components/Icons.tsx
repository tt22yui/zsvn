import type { ReactNode } from 'react';

export type IconName =
  | 'folder'
  | 'file'
  | 'search'
  | 'refresh'
  | 'gear'
  | 'chev'
  | 'down'
  | 'check'
  | 'history'
  | 'lock'
  | 'plus'
  | 'x'
  | 'copy'
  | 'warn'
  | 'user'
  | 'clock'
  | 'cloud'
  | 'sun'
  | 'moon'
  | 'info'
  | 'switch'
  | 'dots';

const ICONS: Record<IconName, ReactNode> = {
  folder: (
    <path d="M1.8 4.3c0-.7.5-1.2 1.2-1.2h2.6l1.3 1.4h6.3c.7 0 1.2.6 1.2 1.3v5.9c0 .7-.5 1.3-1.2 1.3H3c-.7 0-1.2-.6-1.2-1.3z" />
  ),
  file: <path d="M4 1.8h4.4L12.5 6v8.2H4zM8.4 1.8V6h4.1" />,
  search: <path d="M11.2 7a4.2 4.2 0 1 1-8.4 0 4.2 4.2 0 0 1 8.4 0zM10.2 10.2 13.5 13.5" />,
  refresh: <path d="M13 6.2A5.2 5.2 0 1 0 13.1 10M13.4 2.9v3.4H10" />,
  gear: (
    <path d="M8 5.8a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4zM8 2.2v1.4M8 12.4v1.4M2.2 8h1.4M12.4 8h1.4M3.9 3.9l1 1M11.1 11.1l1 1M12.1 3.9l-1 1M4.9 11.1l-1 1" />
  ),
  chev: <path d="M4.5 6.5 8 10l3.5-3.5" />,
  down: <path d="M8 2.6v7.2M5 7l3 3 3-3M2.8 12.2h10.4" />,
  check: <path d="M3.2 8.4l3 3L12.8 5" />,
  history: <path d="M13.6 8a5.6 5.6 0 1 1-5.6-5.6M8 4.8V8l2.4 1.6" />,
  lock: <path d="M3.6 7h8.8v6.4H3.6zM5.6 7V5.4a2.4 2.4 0 0 1 4.8 0V7" />,
  plus: <path d="M8 3.4v9.2M3.4 8h9.2" />,
  x: <path d="M4 4l8 8M12 4l-8 8" />,
  copy: <path d="M5.5 5.5h8v8h-8zM10.5 5.5V3.7c0-.7-.6-1.2-1.3-1.2H3.7c-.7 0-1.2.5-1.2 1.2v5.5c0 .7.5 1.3 1.2 1.3h1.8" />,
  warn: <path d="M8 2.4 14 13H2zM8 6v3.2M8 11.2v.1" />,
  user: <path d="M10.6 5.6a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0zM3.2 13.4c.6-2.4 2.5-3.6 4.8-3.6s4.2 1.2 4.8 3.6" />,
  clock: <path d="M13.4 8A5.4 5.4 0 1 1 8 2.6M8 5v3.2l2 1.3" />,
  cloud: <path d="M4.6 11.8h6.8a2.4 2.4 0 0 0 .2-4.8 3.6 3.6 0 0 0-6.9-1A2.9 2.9 0 0 0 4.6 11.8z" />,
  sun: <path d="M8 4.6a3.4 3.4 0 1 0 0 6.8 3.4 3.4 0 0 0 0-6.8zM8 1.8v1.2M8 13v1.2M1.8 8h1.2M13 8h1.2M3.6 3.6l.9.9M11.5 11.5l.9.9M12.4 3.6l-.9.9M4.5 11.5l-.9.9" />,
  moon: <path d="M13.2 9.6A5.6 5.6 0 0 1 6.4 2.8 5.6 5.6 0 1 0 13.2 9.6z" />,
  info: <path d="M13.8 8A5.8 5.8 0 1 1 8 2.2 5.8 5.8 0 0 1 13.8 8zM8 7.2v3.4M8 5.2v.1" />,
  switch: <path d="M3 5h8.5M9.5 3 11.5 5 9.5 7M13 11H4.5M6.5 9 4.5 11l2 2" />,
  dots: (
    <>
      <circle cx="4" cy="8" r=".9" fill="currentColor" stroke="none" />
      <circle cx="8" cy="8" r=".9" fill="currentColor" stroke="none" />
      <circle cx="12" cy="8" r=".9" fill="currentColor" stroke="none" />
    </>
  ),
};

export function Icon({
  name,
  className = 'ic',
  size,
}: {
  name: IconName;
  className?: string;
  size?: number;
}) {
  return (
    <svg
      className={className}
      width={size ?? 14}
      height={size ?? 14}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

export function BrandMark({ size = 22 }: { size?: number }) {
  return (
    <span className="brand-mark" style={{ width: size, height: size }} aria-label="zsvn">
      <svg viewBox="0 0 16 16" width={size * 0.72} height={size * 0.72} fill="none" aria-hidden="true">
        <path d="M8 1.8v12.4" stroke="#4c8dff" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="8" cy="4" r="1.7" fill="#2fbf87" />
        <circle cx="8" cy="8" r="1.7" fill="#4c8dff" />
        <circle cx="8" cy="12" r="1.7" fill="#f0a043" />
      </svg>
    </span>
  );
}
