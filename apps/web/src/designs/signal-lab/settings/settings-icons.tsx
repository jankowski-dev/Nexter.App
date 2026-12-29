import type { SettingsV3IconName } from './settings-model';

const ICON_PATHS: Record<SettingsV3IconName, string> = {
  sliders:
    '<path d="M4 7h9M18 7h2M4 12h4M13 12h7M4 17h11"/><circle cx="15.5" cy="7" r="2.1"/><circle cx="10.5" cy="12" r="2.1"/><circle cx="17.5" cy="17" r="2.1"/>',
  palette:
    '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.4 0 2.3-1 2.3-2.2 0-.6-.2-1.1-.5-1.5-.3-.4-.5-.9-.5-1.4 0-1.2 1-2.1 2.2-2.1h1.8a3.2 3.2 0 0 0 3.2-3.2c0-3.8-3.8-6.6-8.5-6.6z"/><circle cx="7.8" cy="11.6" r=".9" fill="currentColor"/><circle cx="10.2" cy="7.8" r=".9" fill="currentColor"/><circle cx="14.2" cy="7.6" r=".9" fill="currentColor"/>',
  tasks:
    '<path d="M9 6h11M9 12h11M9 18h11"/><path d="m3.5 6 1.2 1.2L7.5 4.5M3.5 12l1.2 1.2L7.5 10.5M3.5 18l1.2 1.2L7.5 16.5"/>',
  notes:
    '<path d="M6 4h10.5A2.5 2.5 0 0 1 19 6.5V20H8.5A2.5 2.5 0 0 1 6 17.5V4Z"/><path d="M9 4v16M12 8h4M12 12h4"/>',
  trading:
    '<path d="M4 19V5M4 19h16"/><path d="m7 15 3.5-4 3 2.5L20 7"/><path d="M16.5 7H20v3.5"/>',
  banknote:
    '<rect x="3" y="6" width="18" height="12" rx="2.2"/><circle cx="12" cy="12" r="2.6"/><path d="M6.5 9.5h.01M17.5 14.5h.01"/>',
  bell: '<path d="M18 8.5a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  ai: '<path d="M11 4l1.4 3.8L16 9.2l-3.6 1.4L11 14.4 9.6 10.6 6 9.2l3.6-1.4z"/><path d="M18 13.5l.8 2.1 2.2.9-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.9z"/><path d="M5.5 16.5l.6 1.6 1.6.6-1.6.6-.6 1.6-.6-1.6-1.6-.6 1.6-.6z"/>',
  download: '<path d="M12 3.5v11"/><path d="m7.5 10 4.5 4.5 4.5-4.5"/><path d="M5 20.5h14"/>',
  shield:
    '<path d="M12 3.5l7 2.5v5.5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
  globe:
    '<circle cx="12" cy="12" r="8"/><path d="M4 12h16M12 4c2.5 2.3 2.5 13.7 0 16M12 4c-2.5 2.3-2.5 13.7 0 16"/>',
  droplet: '<path d="M12 3.5c3.2 3.6 5.5 6.4 5.5 9.6a5.5 5.5 0 0 1-11 0c0-3.2 2.3-6 5.5-9.6Z"/>',
  activity: '<path d="M3 12h4l2.5-6 5 12 2.5-6h4"/>',
  refresh:
    '<path d="M20 12a8 8 0 0 1-13.7 5.7M4 12a8 8 0 0 1 13.7-5.7"/><path d="M18 3.5v3.8h-3.8M6 20.5v-3.8h3.8"/>',
  chain: '<path d="m12 3 7 6-7 12L5 9z"/><path d="m5 9 7 4 7-4M12 13v8"/>',
  layers:
    '<path d="M12 3.5l8.5 4.6L12 12.7 3.5 8.1z"/><path d="M3.5 12.2 12 16.8l8.5-4.6M3.5 16l8.5 4.6L20.5 16"/>',
  robot:
    '<rect x="4.5" y="7" width="15" height="11.5" rx="3"/><path d="M12 3.5V7M8.5 12h.01M15.5 12h.01M9.5 15.5h5"/>',
  market:
    '<path d="M7 4v3M7 17v3M17 4v3M17 15v5"/><rect x="4.5" y="7" width="5" height="10" rx="1.2"/><rect x="14.5" y="7" width="5" height="8" rx="1.2"/>',
  accounts: '<rect x="4" y="5.5" width="16" height="13" rx="2.5"/><path d="M4 10h16M8 15h4"/>',
  chat: '<path d="M4 5.5h16v11H9l-5 4z"/><path d="M8 10h8M8 13h5"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8-8M16 7l2 2M14 9l2 2"/>',
  wave: '<path d="M4 10v4M8 6v12M12 9v6M16 4v16M20 8v8"/>',
  laptop: '<rect x="4" y="5" width="16" height="11" rx="2"/><path d="M2 20h20"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v2"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  chevronDown: '<path d="m6 9.5 6 6 6-6"/>',
  upload:
    '<path d="M12 15.5V4.5M8.5 8 12 4.5 15.5 8"/><path d="M4.5 14.5v3A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5v-3"/>',
  copy: '<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  zap: '<path d="m13 2-9 12h7l-1 8 9-12h-7z"/>',
  shieldCheck:
    '<path d="M12 3.5 19 6v5.2c0 4.4-2.8 7.6-7 9.3-4.2-1.7-7-4.9-7-9.3V6l7-2.5Z"/><path d="m9 12 2 2 4-4.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/>',
  moon: '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v6M12 7.5h.01"/>',
  wallet: '<rect x="3.5" y="6" width="17" height="13" rx="3"/><path d="M3.5 10h17M16 14.5h1.5"/>',
  monitor: '<rect x="3.5" y="4.5" width="17" height="12" rx="2"/><path d="M8 20h8M12 16.5V20"/>',
};

export function SettingsV3Icon({
  name,
  size = 16,
  className,
}: {
  name: SettingsV3IconName;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.65}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] ?? ICON_PATHS.info }}
    />
  );
}
