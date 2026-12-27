import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const designsDir = join(repoRoot, 'apps/web/src/designs');
const DESIGN_ID_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;
const RESERVED_IDS = new Set(['signal', 'studio', 'ui2', 'ui-v2', 'legacy']);

const args = process.argv.slice(2);
if (args.includes('--help') || args.includes('-h') || args.length === 0) {
  console.log('Usage: pnpm design:new <slug>');
  console.log('');
  console.log(
    'Creates apps/web/src/designs/<slug>/ with manifest.json, index.tsx, styles.css and README.md.',
  );
  console.log('The slug must match ^[a-z][a-z0-9-]{0,31}$ and is reserved as the design id.');
  process.exit(args.length === 0 ? 1 : 0);
}

const slug = args[0].trim();
if (!DESIGN_ID_PATTERN.test(slug)) {
  console.error(`Invalid design slug "${slug}": expected ${DESIGN_ID_PATTERN}`);
  process.exit(1);
}
if (RESERVED_IDS.has(slug)) {
  console.error(`Design slug "${slug}" is reserved (built-in or removed theme id)`);
  process.exit(1);
}

const target = join(designsDir, slug);
if (existsSync(target)) {
  console.error(`Design directory already exists: apps/web/src/designs/${slug}`);
  process.exit(1);
}

const title = slug
  .split('-')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(' ');

mkdirSync(target, { recursive: true });

writeFileSync(
  join(target, 'manifest.json'),
  `${JSON.stringify(
    {
      id: slug,
      name: title,
      description: `Новый дизайн ${title}.`,
      version: '0.1.0',
      themes: ['light', 'dark'],
      themePreview: {
        light: { background: '#f5f5f4', surface: '#ffffff', accent: '#0f766e' },
        dark: { background: '#111827', surface: '#1f2937', accent: '#2dd4bf' },
      },
    },
    null,
    2,
  )}\n`,
  'utf8',
);

writeFileSync(
  join(target, 'index.tsx'),
  `import { Link } from '@tanstack/react-router';
import type { DesignAuthLayoutProps, DesignModule, DesignShellProps } from '../contract';
import './styles.css';

function Shell({ pathname, navigation, notifications, onLogout, children }: DesignShellProps) {
  return (
    <div className="nx-template-shell">
      <aside className="nx-template-rail">
        <nav aria-label="Основная навигация">
          {navigation.map((item) => {
            const active = pathname === item.to || pathname.startsWith(\`\${item.to}/\`);
            return (
              <Link key={item.to} to={item.to} className={active ? 'is-active' : undefined}>
                {item.label}
              </Link>
            );
          })}
        </nav>
        <button type="button" className="nx-template-logout" onClick={() => void onLogout()}>
          Выйти
        </button>
      </aside>
      <div className="nx-template-column">
        <header className="nx-template-topbar">{notifications}</header>
        <main id="main" className="nx-template-main">
          {children}
        </main>
      </div>
    </div>
  );
}

function AuthLayout({ children }: DesignAuthLayoutProps) {
  return <div className="nx-template-auth">{children}</div>;
}

export const design: DesignModule = {
  Shell,
  AuthLayout,
};
`,
  'utf8',
);

writeFileSync(
  join(target, 'styles.css'),
  `/* ${title}: all selectors must be scoped under the active design attribute. */
html[data-design='${slug}'] {
  --nx-bg: #f5f5f4;
  --nx-surface: #ffffff;
  --nx-surface-2: #fafaf9;
  --nx-surface-hover: #f1f5f9;
  --nx-border: #e7e5e4;
  --nx-border-strong: #d6d3d1;
  --nx-text: #1c1917;
  --nx-text-2: #44403c;
  --nx-text-3: #78716c;
  --nx-primary: #0f766e;
  --nx-primary-hover: #115e59;
  --nx-primary-soft: #ccfbf1;
  --nx-radius-sm: 8px;
  --nx-radius-md: 12px;
  --nx-radius-lg: 16px;
  --nx-shadow-card: 0 12px 30px -24px rgb(28 25 23 / 35%);
  --nx-font-sans: 'Inter', system-ui, sans-serif;
  --nx-font-mono: 'JetBrains Mono', ui-monospace, monospace;
}

html[data-design='${slug}'][data-theme='dark'] {
  --nx-bg: #111827;
  --nx-surface: #1f2937;
  --nx-surface-2: #172033;
  --nx-surface-hover: #273449;
  --nx-border: #334155;
  --nx-border-strong: #475569;
  --nx-text: #f1f5f9;
  --nx-text-2: #cbd5e1;
  --nx-text-3: #94a3b8;
  --nx-primary: #2dd4bf;
  --nx-primary-hover: #5eead4;
  --nx-primary-soft: #134e4a;
}

html[data-design='${slug}'] body {
  background: var(--nx-bg);
  color: var(--nx-text);
  font-family: var(--nx-font-sans);
}

html[data-design='${slug}'] .nx-template-shell {
  display: flex;
  min-height: 100dvh;
}

html[data-design='${slug}'] .nx-template-rail {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 220px;
  padding: 20px 16px;
  border-right: 1px solid var(--nx-border);
  background: var(--nx-surface);
}

html[data-design='${slug}'] .nx-template-rail nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

html[data-design='${slug}'] .nx-template-rail a {
  padding: 8px 10px;
  border-radius: var(--nx-radius-sm);
  color: var(--nx-text-2);
  text-decoration: none;
}

html[data-design='${slug}'] .nx-template-rail a.is-active {
  background: var(--nx-primary-soft);
  color: var(--nx-primary);
  font-weight: 600;
}

html[data-design='${slug}'] .nx-template-logout {
  margin-top: auto;
  padding: 8px 10px;
  border: 1px solid var(--nx-border);
  border-radius: var(--nx-radius-sm);
  background: transparent;
  color: var(--nx-text-2);
  cursor: pointer;
}

html[data-design='${slug}'] .nx-template-column {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}

html[data-design='${slug}'] .nx-template-topbar {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  padding: 0 24px;
  border-bottom: 1px solid var(--nx-border);
  background: var(--nx-surface);
}

html[data-design='${slug}'] .nx-template-main {
  flex: 1;
  min-width: 0;
  padding: 24px;
}

html[data-design='${slug}'] .nx-template-auth {
  min-height: 100dvh;
  padding: 32px 20px;
  background: var(--nx-bg);
  color: var(--nx-text);
}
`,
  'utf8',
);

writeFileSync(
  join(target, 'README.md'),
  `# Дизайн ${title} (\`${slug}\`)

Заготовка создана командой \`pnpm design:new ${slug}\`.

- \`manifest.json\` — метаданные и список тем.
- \`index.tsx\` — \`Shell\`, \`AuthLayout\` и при необходимости \`screens\`/\`Settings\`.
- \`styles.css\` — только селекторы под \`html[data-design='${slug}']\`.

Проверка: \`pnpm design:check\`. Dev-галерея: \`/_design\`.
`,
  'utf8',
);

console.log(`Created design "${slug}" in apps/web/src/designs/${slug}`);
console.log('Files: manifest.json, index.tsx, styles.css, README.md');
console.log(
  'Next: edit styles/index, run pnpm design:check, open /_design in dev, pick it in Settings → Interface.',
);
