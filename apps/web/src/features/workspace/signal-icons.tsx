import type { SVGProps } from 'react';

export type SignalIconName =
  | 'calendar'
  | 'list'
  | 'grid'
  | 'filter'
  | 'sortAsc'
  | 'sortDesc'
  | 'chevronDown'
  | 'chevron'
  | 'chevronLeft'
  | 'chevronRight'
  | 'arrowLeft'
  | 'arrowRight'
  | 'plus'
  | 'check'
  | 'close'
  | 'trash'
  | 'pencil'
  | 'search'
  | 'clock'
  | 'paperclip'
  | 'download'
  | 'upload'
  | 'folderDown'
  | 'image'
  | 'file'
  | 'fileText'
  | 'music'
  | 'archive'
  | 'braces'
  | 'folder'
  | 'bookmark'
  | 'bookmarkFilled'
  | 'shield'
  | 'shieldLock'
  | 'lock'
  | 'lockOpen'
  | 'key'
  | 'copy'
  | 'eye'
  | 'eyeOff'
  | 'sparkles'
  | 'play'
  | 'pause'
  | 'undo'
  | 'info'
  | 'warning'
  | 'task'
  | 'notebook'
  | 'refresh'
  | 'grip';

const PATHS: Record<SignalIconName, React.ReactNode> = {
  calendar: (
    <>
      <rect x="4" y="5.5" width="16" height="14" rx="2.2" />
      <path d="M4 10h16M8 3.5v4M16 3.5v4" />
    </>
  ),
  list: (
    <>
      <path d="M8.5 6.5h11.5M8.5 12h11.5M8.5 17.5h11.5" />
      <path d="M4.2 6.5h.01M4.2 12h.01M4.2 17.5h.01" strokeWidth="2.2" />
    </>
  ),
  grid: (
    <>
      <rect x="4" y="4" width="6.4" height="6.4" rx="1.6" />
      <rect x="13.6" y="4" width="6.4" height="6.4" rx="1.6" />
      <rect x="4" y="13.6" width="6.4" height="6.4" rx="1.6" />
      <rect x="13.6" y="13.6" width="6.4" height="6.4" rx="1.6" />
    </>
  ),
  filter: <path d="M4 6.5h16M7 12h10M10 17.5h4" />,
  sortAsc: <path d="M7.5 19V5M4 8.5L7.5 5 11 8.5M16.5 5v14M13 15.5l3.5 3.5 3.5-3.5" />,
  sortDesc: <path d="M7.5 5v14M4 15.5L7.5 19 11 15.5M16.5 19V5M13 8.5L16.5 5 20 8.5" />,
  chevronDown: <path d="M6 9.5l6 6 6-6" />,
  chevron: <path d="M9.5 6l6 6-6 6" />,
  chevronLeft: <path d="M14.5 6l-6 6 6 6" />,
  chevronRight: <path d="M9.5 6l6 6-6 6" />,
  arrowLeft: <path d="M19.5 12H4.5M10.5 6l-6 6 6 6" />,
  arrowRight: <path d="M4.5 12h15M13.5 6l6 6-6 6" />,
  plus: <path d="M12 5.5v13M5.5 12h13" />,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  trash: <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9L18 7M10 11v5M14 11v5" />,
  pencil: (
    <>
      <path d="M4 20l4.5-1L19 8.5 15.5 5 5 15.5z" />
      <path d="M13.5 7l3.5 3.5" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l4.5 4.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  paperclip: (
    <path d="M19.5 11.5l-8 8a4.8 4.8 0 0 1-6.8-6.8l8.3-8.3a3.2 3.2 0 0 1 4.6 4.6l-8 8a1.7 1.7 0 0 1-2.4-2.4l7.2-7.2" />
  ),
  download: <path d="M12 4v12M7.5 11.5L12 16l4.5-4.5M4 16v3.5h16V16" />,
  upload: <path d="M12 16V4M7.5 8.5L12 4l4.5 4.5M4 16v3.5h16V16" />,
  folderDown: (
    <>
      <path d="M3.5 7A2 2 0 0 1 5.5 5h4l2 2.5h7a2 2 0 0 1 2 2V10" />
      <path d="M12 20v-7.5M9 15.5l3-3 3 3" />
      <path d="M3.5 10.5v7a2 2 0 0 0 2 2h6" />
    </>
  ),
  image: (
    <>
      <rect x="3.5" y="5" width="17" height="14" rx="2.2" />
      <circle cx="9" cy="10" r="1.5" />
      <path d="M4.5 17l5-5 3.5 3.5 2.5-2 4 4" />
    </>
  ),
  file: (
    <>
      <path d="M6 3.5h8l4 4v13H6z" />
      <path d="M14 3.5v4.5h4.5" />
    </>
  ),
  fileText: (
    <>
      <path d="M6 3.5h8l4 4v13H6z" />
      <path d="M14 3.5v4.5h4.5" />
      <path d="M9 12.5h6M9 16h4.5" />
    </>
  ),
  music: (
    <>
      <path d="M9 18V5.5l10-2V16" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="16.5" cy="16" r="2.5" />
    </>
  ),
  archive: (
    <>
      <rect x="3.5" y="4.5" width="17" height="4.5" rx="1.4" />
      <path d="M5 9v9.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V9M10 13h4" />
    </>
  ),
  braces: (
    <path d="M8.5 4c-2 0-2.5 1.4-2.5 3.2V10c0 1.2-.8 1.8-2 2 1.2.2 2 .8 2 2v2.8C6 18.6 6.5 20 8.5 20M15.5 4c2 0 2.5 1.4 2.5 3.2V10c0 1.2.8 1.8 2 2-1.2.2-2 .8-2 2v2.8c0 1.8-.5 3.2-2.5 3.2" />
  ),
  folder: (
    <path d="M3.5 7A2 2 0 0 1 5.5 5h4l2 2.5h7a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
  ),
  bookmark: <path d="M7 4.5h10V20l-5-3.2L7 20z" />,
  bookmarkFilled: <path d="M7 4.5h10V20l-5-3.2L7 20z" fill="currentColor" />,
  shield: (
    <>
      <path d="M12 3.5l7 2.5v5.5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </>
  ),
  shieldLock: (
    <>
      <path d="M12 3.5l7 2.5v5.5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z" />
      <rect x="9.5" y="11" width="5" height="4.2" rx="1" />
      <path d="M10.6 11V9.9a1.4 1.4 0 0 1 2.8 0V11" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.2" />
      <path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 7 0v2.7" />
    </>
  ),
  lockOpen: (
    <>
      <rect x="5" y="10.5" width="14" height="9.5" rx="2.2" />
      <path d="M8.5 10.5V7.8a3.5 3.5 0 0 1 6.6-1.4" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="3.5" />
      <path d="M10.5 12.5L19 4M15.5 7.5l2.5 2.5M13 10l2 2" />
    </>
  ),
  copy: (
    <>
      <rect x="8" y="8" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h8" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12s3.6-6 9.5-6 9.5 6 9.5 6-3.6 6-9.5 6-9.5-6-9.5-6z" />
      <circle cx="12" cy="12" r="2.6" />
    </>
  ),
  eyeOff: (
    <path d="M4 4l16 16M9.8 5.7A9.8 9.8 0 0 1 12 5.5c5.9 0 9.5 6 9.5 6a16.5 16.5 0 0 1-3.1 3.8M6.4 7.7A16.6 16.6 0 0 0 2.5 11.5s3.6 6 9.5 6c1.2 0 2.3-.2 3.3-.6" />
  ),
  sparkles: (
    <>
      <path d="M11 4l1.4 3.8L16 9.2l-3.6 1.4L11 14.4 9.6 10.6 6 9.2l3.6-1.4z" />
      <path d="M18 13.5l.8 2.1 2.2.9-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.9z" />
      <path d="M5.5 16.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z" />
    </>
  ),
  play: <path d="M8 5.5l10 6.5-10 6.5z" />,
  pause: <path d="M8 5.5v13M16 5.5v13" />,
  undo: (
    <>
      <path d="M9 7L4.5 11.5 9 16" />
      <path d="M5 11.5h9a5 5 0 0 1 0 10h-2" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v6M12 7.5h.01" />
    </>
  ),
  warning: (
    <>
      <path d="M12 4l8.5 15h-17z" />
      <path d="M12 10v4M12 16.6h.01" />
    </>
  ),
  task: (
    <>
      <rect x="5" y="4.5" width="14" height="16" rx="2.2" />
      <path d="M9 4.5h6v2.6H9z" />
      <path d="M9 12.5l2 2 4-4.2" />
    </>
  ),
  notebook: (
    <>
      <path d="M6.5 4h11a1.5 1.5 0 0 1 1.5 1.5v13a1.5 1.5 0 0 1-1.5 1.5h-11z" />
      <path d="M6.5 4v16M4.5 8h2M4.5 12h2M4.5 16h2" />
      <path d="M10.5 9h5M10.5 12.5h5" />
    </>
  ),
  refresh: (
    <>
      <path d="M20 12a8 8 0 0 1-13.7 5.7M4 12a8 8 0 0 1 13.7-5.7" />
      <path d="M18 3.5v3.8h-3.8M6 20.5v-3.8h3.8" />
    </>
  ),
  grip: (
    <>
      <circle cx="9" cy="7" r="1" fill="currentColor" />
      <circle cx="15" cy="7" r="1" fill="currentColor" />
      <circle cx="9" cy="12" r="1" fill="currentColor" />
      <circle cx="15" cy="12" r="1" fill="currentColor" />
      <circle cx="9" cy="17" r="1" fill="currentColor" />
      <circle cx="15" cy="17" r="1" fill="currentColor" />
    </>
  ),
};

export function SignalIcon({
  name,
  size = 16,
  className,
  ...rest
}: { name: SignalIconName; size?: number; className?: string } & Omit<
  SVGProps<SVGSVGElement>,
  'name'
>) {
  return (
    <svg
      className={`ws-ic ${className ?? ''}`}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {PATHS[name]}
    </svg>
  );
}
