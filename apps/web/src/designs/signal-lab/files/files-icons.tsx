import { useId } from 'react';
import type { FileKind } from '@nexter/contracts';

export interface FlatFileMeta {
  family: string;
  bg: string;
  fold: string;
  label: string;
}

export const FLAT_FILE_META: Readonly<Record<FileKind, FlatFileMeta>> = {
  pdf: { family: 'red', bg: '#e11d2e', fold: '#b91423', label: 'PDF' },
  doc: { family: 'blue', bg: '#0077c8', fold: '#005f9f', label: 'DOC' },
  sheet: { family: 'green', bg: '#00b87a', fold: '#009361', label: 'XLSX' },
  text: { family: 'taupe', bg: '#877d6b', fold: '#6b6253', label: 'TXT' },
  json: { family: 'cyan', bg: '#0097a9', fold: '#007787', label: 'JSON' },
  image: { family: 'violet', bg: '#7c3aed', fold: '#632bc4', label: 'IMAGE' },
  audio: { family: 'raspberry', bg: '#d81b60', fold: '#ad154c', label: 'AUDIO' },
  video: { family: 'indigo', bg: '#4f46e5', fold: '#3f37b8', label: 'VIDEO' },
  archive: { family: 'amber', bg: '#f45a00', fold: '#cc4b00', label: 'ZIP' },
  other: { family: 'slate', bg: '#516079', fold: '#3f4c61', label: 'FILE' },
};

const GLASS_BACK_PATH =
  'M6 12.5A5.5 5.5 0 0 1 11.5 7H25C29.2 7 31.8 8.3 34.2 11.2L35.6 12.9C36.3 13.7 37.1 14.5 38 15H84.5A5.5 5.5 0 0 1 90 20.5V83.5A5.5 5.5 0 0 1 84.5 89H11.5A5.5 5.5 0 0 1 6 83.5V12.5Z';
const GLASS_POCKET_PATH =
  'M7 38.5A5.5 5.5 0 0 1 12.5 33H83.5A5.5 5.5 0 0 1 89 38.5V83.5A5.5 5.5 0 0 1 83.5 89H12.5A5.5 5.5 0 0 1 7 83.5V38.5Z';

export interface GlassFolderIconProps {
  open?: boolean;
  size?: number;
  className?: string;
}

/**
 * Approved glass folder artwork (`vb-glass-ref-v3`): single purple palette,
 * 84×82 silhouette, high translucent pocket, soft inner shadow, 1/2 sheets.
 * Every instance gets unique gradient/filter ids via `useId`.
 */
export function GlassFolderIcon({ open = false, size = 84, className }: GlassFolderIconProps) {
  const raw = useId();
  const uid = `vbi${raw.replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const classes = [
    'vb-ic',
    'vb-ic3d',
    open ? 'vb-ic-folder-open' : 'vb-ic-folder-closed',
    'vb-ic-folder-glass',
    className ?? '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      className={classes}
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      data-icon={open ? 'folder-open' : 'folder-closed'}
      data-style="vb-ic3d-v1"
      data-folder-style="vb-glass-ref-v3"
      data-icon-w="84"
      data-icon-h="82"
      data-radius="5.5"
      data-sheet-radius="4.5"
      data-tab-rise="8"
      data-tab-width="32"
      data-panel-top="33"
      data-variant="purple"
      data-family="purple"
    >
      <defs>
        <linearGradient id={`${uid}-back`} x1=".1" y1="0" x2=".85" y2="1">
          <stop offset="0" stopColor="#8f7dff" />
          <stop offset=".5" stopColor="#705cf0" />
          <stop offset="1" stopColor="#5a45d8" />
        </linearGradient>
        <linearGradient id={`${uid}-front`} x1=".12" y1="0" x2=".82" y2="1">
          <stop offset="0" stopColor="#9283ff" stopOpacity=".78" />
          <stop offset=".5" stopColor="#7c6bf2" stopOpacity=".84" />
          <stop offset="1" stopColor="#6655e4" stopOpacity=".9" />
        </linearGradient>
        <linearGradient id={`${uid}-shade`} x1="0" y1="0" x2="0" y2="1">
          <stop offset=".4" stopColor="#2a186f" stopOpacity="0" />
          <stop offset="1" stopColor="#2a186f" stopOpacity=".22" />
        </linearGradient>
        <linearGradient id={`${uid}-paper`} x1=".1" y1="0" x2=".2" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset=".6" stopColor="#f6f3ff" />
          <stop offset="1" stopColor="#eae6ff" />
        </linearGradient>
        <linearGradient id={`${uid}-paper2`} x1=".1" y1="0" x2=".2" y2="1">
          <stop offset="0" stopColor="#f3f0ff" />
          <stop offset="1" stopColor="#e1dbff" />
        </linearGradient>
        <linearGradient id={`${uid}-sheen`} x1="0" y1="0" x2=".9" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".16" />
          <stop offset=".5" stopColor="#fff" stopOpacity=".02" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${uid}-rim`} x1="0" y1="0" x2="1" y2=".35">
          <stop offset="0" stopColor="#fff" stopOpacity=".55" />
          <stop offset=".55" stopColor="#fff" stopOpacity=".16" />
          <stop offset="1" stopColor="#fff" stopOpacity=".04" />
        </linearGradient>
        <radialGradient id={`${uid}-gloss`} cx=".42" cy=".38" r=".62">
          <stop offset="0" stopColor="#fff" stopOpacity=".32" />
          <stop offset=".6" stopColor="#fff" stopOpacity=".08" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <filter id={`${uid}-shadow`} x="-22%" y="-20%" width="144%" height="146%">
          <feDropShadow dx="0" dy="4" stdDeviation="3.2" floodColor="#2a186f" floodOpacity=".32" />
        </filter>
      </defs>
      <g filter={`url(#${uid}-shadow)`}>
        <g data-part="back">
          <path d={GLASS_BACK_PATH} fill={`url(#${uid}-back)`} />
          <path d={GLASS_BACK_PATH} fill={`url(#${uid}-shade)`} opacity=".45" />
          <path
            d="M11.5 8.3H25C28.9 8.3 31.2 9.5 33.4 12L34.9 13.7C35.6 14.5 36.5 15.2 37.5 16H84.5"
            fill="none"
            stroke={`url(#${uid}-rim)`}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </g>
        {open ? (
          <g data-part="paper" data-sheet="back">
            <rect x="21" y="23.5" width="56" height="44" rx="4.5" fill={`url(#${uid}-paper2)`} />
          </g>
        ) : null}
        <g data-part="paper">
          <rect x="14.5" y="26" width="67" height="46" rx="4.5" fill={`url(#${uid}-paper)`} />
        </g>
        <g data-part="pocket" transform={open ? 'translate(0 -3)' : undefined}>
          <path d={GLASS_POCKET_PATH} fill={`url(#${uid}-front)`} />
          <path d={GLASS_POCKET_PATH} fill={`url(#${uid}-sheen)`} />
          <ellipse cx="28" cy="40" rx="21" ry="5.5" fill={`url(#${uid}-gloss)`} />
          <path
            d="M8.6 38.5C8.8 36.1 10.8 34.5 13.2 34.5H82.8C85.2 34.5 87.2 36.1 87.4 38.5"
            fill="none"
            stroke={`url(#${uid}-rim)`}
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M21 84.5c14 1.8 40 1.8 54 0"
            fill="none"
            stroke="#fff"
            strokeOpacity=".13"
            strokeWidth="1.1"
            strokeLinecap="round"
          />
        </g>
      </g>
    </svg>
  );
}

function flatGlyph(kind: FileKind) {
  switch (kind) {
    case 'pdf':
      return (
        <>
          <rect x="34" y="18.5" width="28" height="4.4" rx="2.2" fill="#fff" />
          <rect x="37" y="27" width="22" height="4.4" rx="2.2" fill="#fff" />
          <rect x="35" y="35.5" width="26" height="4.4" rx="2.2" fill="#fff" />
        </>
      );
    case 'doc':
      return (
        <>
          <circle cx="35.8" cy="21" r="2.3" fill="#fff" />
          <rect x="41" y="18.8" width="22" height="4.4" rx="2.2" fill="#fff" />
          <circle cx="35.8" cy="30.3" r="2.3" fill="#fff" />
          <rect x="41" y="28.1" width="19" height="4.4" rx="2.2" fill="#fff" />
          <circle cx="35.8" cy="39.6" r="2.3" fill="#fff" />
          <rect x="41" y="37.4" width="16" height="4.4" rx="2.2" fill="#fff" />
        </>
      );
    case 'sheet':
      return (
        <>
          <rect
            x="34"
            y="18"
            width="28"
            height="23"
            rx="3.4"
            fill="none"
            stroke="#fff"
            strokeWidth="3.2"
          />
          <path d="M48 18v23M34 29.5h28" stroke="#fff" strokeWidth="3.2" />
        </>
      );
    case 'text':
      return (
        <>
          <rect x="34" y="18.5" width="28" height="4.4" rx="2.2" fill="#fff" />
          <rect x="34" y="27" width="28" height="4.4" rx="2.2" fill="#fff" />
          <rect x="34" y="35.5" width="21" height="4.4" rx="2.2" fill="#fff" />
          <rect x="34" y="44" width="14" height="4.4" rx="2.2" fill="#fff" />
        </>
      );
    case 'json':
      return (
        <>
          <path
            d="M43.5 17.5c-4.2 0-5.6 1.8-5.6 5v4.2c0 2.2-1.4 3.6-4.4 4.2 3 .6 4.4 2 4.4 4.2v4.2c0 3.2 1.4 5 5.6 5M52.5 17.5c4.2 0 5.6 1.8 5.6 5v4.2c0 2.2 1.4 3.6 4.4 4.2-3 .6-4.4 2-4.4 4.2v4.2c0 3.2-1.4 5-5.6 5"
            fill="none"
            stroke="#fff"
            strokeWidth="3.3"
            strokeLinecap="round"
          />
          <circle cx="48" cy="31" r="2.2" fill="#fff" />
        </>
      );
    case 'image':
      return (
        <>
          <rect
            x="34"
            y="18"
            width="28"
            height="23"
            rx="4"
            fill="none"
            stroke="#fff"
            strokeWidth="3.2"
          />
          <circle cx="41.5" cy="25.5" r="2.9" fill="#fff" />
          <path d="M37.5 39.5l7-8.5 5.4 5.6 3.6-3.4 6.5 6.3Z" fill="#fff" />
        </>
      );
    case 'audio':
      return (
        <>
          <circle cx="37.5" cy="40" r="4.6" fill="#fff" />
          <circle cx="56" cy="36.4" r="4.6" fill="#fff" />
          <path
            d="M42.1 40V23.2l18.5-3.6V36.4"
            fill="none"
            stroke="#fff"
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
          <path d="M42.1 28.8l18.5-3.6" fill="none" stroke="#fff" strokeWidth="3.4" />
        </>
      );
    case 'video':
      return (
        <>
          <circle cx="48" cy="30.5" r="15" fill="none" stroke="#fff" strokeWidth="3.3" />
          <path
            d="M44.2 22.8 57 30.5l-12.8 7.7Z"
            fill="#fff"
            stroke="#fff"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </>
      );
    case 'archive':
      return (
        <>
          <rect
            x="34"
            y="18"
            width="28"
            height="23.5"
            rx="4"
            fill="none"
            stroke="#fff"
            strokeWidth="3.2"
          />
          <path d="M34 26.5h28" stroke="#fff" strokeWidth="3.2" />
          <rect x="45.5" y="24" width="5" height="7.5" rx="2.2" fill="#fff" />
        </>
      );
    default:
      return (
        <>
          <circle cx="38" cy="30.5" r="3.3" fill="#fff" />
          <circle cx="48" cy="30.5" r="3.3" fill="#fff" />
          <circle cx="58" cy="30.5" r="3.3" fill="#fff" />
        </>
      );
  }
}

export interface FlatFileIconProps {
  kind: FileKind;
  size?: number;
  className?: string;
}

const FLAT_CARD_PATH =
  'M20.5 7H63L82 26V82.5A6.5 6.5 0 0 1 75.5 89H20.5A6.5 6.5 0 0 1 14 82.5V13.5A6.5 6.5 0 0 1 20.5 7Z';
const FLAT_FOLD_PATH = 'M63 7L82 26H69.5A6.5 6.5 0 0 1 63 19.5V7Z';

/** Approved flat file artwork (`vb-flat-v1`): solid colours, no gradients/filters/opacity. */
export function FlatFileIcon({ kind, size = 74, className }: FlatFileIconProps) {
  const meta = FLAT_FILE_META[kind] ?? FLAT_FILE_META.other;
  const key = FLAT_FILE_META[kind] ? kind : 'other';
  const fontSize = meta.label.length <= 4 ? 14.5 : 12.5;
  const classes = ['vb-ic', 'vb-ic-flat', `vb-ic-${key}`, className ?? '']
    .filter(Boolean)
    .join(' ');

  return (
    <svg
      className={classes}
      width={size}
      height={size}
      viewBox="0 0 96 96"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
      data-icon={key}
      data-style="vb-flat-v1"
      data-family={meta.family}
      data-label={meta.label}
      data-radius="6.5"
      data-fold="19"
      data-icon-w="68"
      data-icon-h="82"
    >
      <path data-part="card" d={FLAT_CARD_PATH} fill={meta.bg} />
      <path data-part="fold" d={FLAT_FOLD_PATH} fill={meta.fold} />
      <g data-part="glyph">{flatGlyph(key)}</g>
      <text
        data-part="label"
        x="48"
        y="81.5"
        textAnchor="middle"
        fontFamily="Inter, Arial, sans-serif"
        fontSize={fontSize}
        fontWeight="800"
        fill="#fff"
      >
        {meta.label}
      </text>
    </svg>
  );
}

const ICON_PATHS = {
  dashboard:
    '<rect x="3.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.6"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.6"/><rect x="13.5" y="13.5" width="7" height="7" rx="1.6"/>',
  folder:
    '<path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h4l2 2.5h6A2.5 2.5 0 0 1 20.5 10v7A2.5 2.5 0 0 1 18 19.5H6A2.5 2.5 0 0 1 3.5 17Z"/>',
  folderOpen:
    '<path d="M3.5 8V6.5A2 2 0 0 1 5.5 4.5h4l2 2.4h6a2 2 0 0 1 2 2V10"/><path d="M4.3 10h16.2a1 1 0 0 1 .96 1.28l-1.8 6.3a2 2 0 0 1-1.92 1.42H5.6a2 2 0 0 1-1.93-1.47L2.4 11.3A1 1 0 0 1 3.37 10Z"/>',
  folderPlus:
    '<path d="M3.5 7.5A2.5 2.5 0 0 1 6 5h4l2 2.5h6A2.5 2.5 0 0 1 20.5 10v7A2.5 2.5 0 0 1 18 19.5H6A2.5 2.5 0 0 1 3.5 17Z"/><path d="M12 11v5M9.5 13.5h5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  upload:
    '<path d="M12 16V4M7.5 8.5 12 4l4.5 4.5M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16"/>',
  download:
    '<path d="M12 4v12M7.5 11.5 12 16l4.5-4.5M4 17v1.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V17"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  chevronRight: '<path d="m9 5.5 6.5 6.5L9 18.5"/>',
  chevronLeft: '<path d="m15 5.5-6.5 6.5L15 18.5"/>',
  chevronDown: '<path d="m5.5 9 6.5 6.5L18.5 9"/>',
  arrowUp: '<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/>',
  arrowsUpDown: '<path d="m8 9 4-4 4 4M8 15l4 4 4-4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4Z"/><path d="M12 10v4.5M12 17.2v.2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8v.2"/>',
  file: '<path d="M6.5 3.5h7.5l4.5 4.5V20a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 20V5a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M14 3.5V8h4.5"/>',
  fileText:
    '<path d="M6.5 3.5h7.5l4.5 4.5V20a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 20V5a1.5 1.5 0 0 1 1.5-1.5Z"/><path d="M14 3.5V8h4.5M8 12h8M8 15.5h8M8 19h5"/>',
  image:
    '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><circle cx="8.7" cy="9.5" r="1.7"/><path d="m4.5 17 4.7-4.5 3.2 3 2.8-2.7 4.3 4.2"/>',
  music:
    '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>',
  video: '<rect x="3" y="5.5" width="13" height="13" rx="3"/><path d="m16 10 5-3v10l-5-3"/>',
  archive:
    '<rect x="3.5" y="4" width="17" height="5" rx="1.5"/><path d="M5 9v9.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V9M10 13h4"/>',
  braces:
    '<path d="M8.5 4C6.5 4 6 5.2 6 7v2.3c0 1.3-.7 2.2-2 2.7 1.3.5 2 1.4 2 2.7V17c0 1.8.5 3 2.5 3M15.5 4c2 0 2.5 1.2 2.5 3v2.3c0 1.3.7 2.2 2 2.7-1.3.5-2 1.4-2 2.7V17c0 1.8-.5 3-2.5 3"/>',
  sheet:
    '<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M3.5 9.5h17M3.5 14.5h17M9 9.5V20M15 9.5V20"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/>',
  star: '<path d="m12 3.6 2.6 5.4 5.9.8-4.3 4.2 1 5.9L12 17.1 6.8 19.9l1-5.9L3.5 9.8l5.9-.8Z"/>',
  trash:
    '<path d="M4.5 7h15M9 7V4.8h6V7M6.5 7l.9 12.2a1.5 1.5 0 0 0 1.5 1.3h6.2a1.5 1.5 0 0 0 1.5-1.3L17.5 7M10 11v5.5M14 11v5.5"/>',
  pencil:
    '<path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0 0-3L17 5a2.1 2.1 0 0 0-3 0L3.5 15.5V20Z"/><path d="m13.5 5.5 4.5 4.5"/>',
  move: '<path d="M3.5 8V6.5a2 2 0 0 1 2-2h3.8l2 2.4H18a2 2 0 0 1 2 2V10"/><path d="M3.5 11.5h9M9 8l3.5 3.5L9 15"/><path d="M5 13v5.5a1.5 1.5 0 0 0 1.5 1.5h7"/>',
  external:
    '<path d="M13 4.5h6.5V11M19 5 10.5 13.5"/><path d="M9 6.5H6A1.5 1.5 0 0 0 4.5 8v10A1.5 1.5 0 0 0 6 19.5h10a1.5 1.5 0 0 0 1.5-1.5v-3"/>',
  restore: '<path d="M4 10a8 8 0 1 1 2 6.5"/><path d="M4 5v5h5"/>',
  play: '<path d="M8 5.5v13l11-6.5Z" fill="currentColor" stroke="none"/>',
  pause:
    '<rect x="7" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none"/><rect x="13.5" y="5.5" width="3.5" height="13" rx="1" fill="currentColor" stroke="none"/>',
  hardDrive:
    '<rect x="3.5" y="5" width="17" height="14" rx="3"/><path d="M3.5 13h17M7 16.5h.2M11 16.5h.2"/><path d="M7 8.5h10"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  circleCheck: '<circle cx="12" cy="12" r="8.5"/><path d="m8.3 12.2 2.6 2.6 4.8-5.2"/>',
} as const;

export type FilesLineIconName = keyof typeof ICON_PATHS;

export interface FilesLineIconProps {
  name: FilesLineIconName;
  size?: number;
  className?: string;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

export function FilesLineIcon({ name, size = 16, className }: FilesLineIconProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      xmlns={SVG_NS}
      aria-hidden="true"
      focusable="false"
      dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] ?? ICON_PATHS.file }}
    />
  );
}
