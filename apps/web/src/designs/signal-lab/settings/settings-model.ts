import type { DesignScreenId } from '@/designs/screens';
import { SETTINGS_V3_GROUP_FIELDS } from './settings-model-fields';

export type SettingsV3IconName =
  | 'sliders'
  | 'palette'
  | 'tasks'
  | 'notes'
  | 'trading'
  | 'banknote'
  | 'bell'
  | 'ai'
  | 'download'
  | 'shield'
  | 'globe'
  | 'droplet'
  | 'activity'
  | 'refresh'
  | 'chain'
  | 'layers'
  | 'robot'
  | 'market'
  | 'accounts'
  | 'chat'
  | 'key'
  | 'wave'
  | 'laptop'
  | 'lock'
  | 'save'
  | 'check'
  | 'chevronDown'
  | 'upload'
  | 'copy'
  | 'x'
  | 'zap'
  | 'shieldCheck'
  | 'sun'
  | 'moon'
  | 'info'
  | 'wallet'
  | 'monitor';

export type SettingsV3SectionId =
  | 'general'
  | 'interface'
  | 'tasks'
  | 'notes'
  | 'trading'
  | 'finance'
  | 'notifications'
  | 'ai'
  | 'data'
  | 'access';

export type SettingsV3GroupId =
  | 'time'
  | 'purchase'
  | 'look'
  | 'tone'
  | 'behavior'
  | 'poll'
  | 'chain'
  | 'deadlines'
  | 'notes-store'
  | 'swap'
  | 'market'
  | 'tokens'
  | 'robot'
  | 'capital'
  | 'rates'
  | 'inapp'
  | 'viber'
  | 'ai-model'
  | 'ai-params'
  | 'ai-audio'
  | 'export'
  | 'import'
  | 'password'
  | 'lock'
  | 'sessions';

export type SettingsV3Tone = 'blue' | 'violet' | 'teal' | 'amber' | 'rose';
export type SettingsV3SectionPath =
  | '/settings/general'
  | '/settings/interface'
  | '/settings/tasks'
  | '/settings/notes'
  | '/settings/trading'
  | '/settings/finance'
  | '/settings/notifications'
  | '/settings/ai'
  | '/settings/data'
  | '/settings/security';
export type SettingsV3Layout = 'accounts' | 'rates' | 'password' | 'sessions' | 'export' | 'import';
export type SettingsV3FieldKind =
  | 'num'
  | 'text'
  | 'password'
  | 'toggle'
  | 'seg'
  | 'select'
  | 'time'
  | 'design'
  | 'theme'
  | 'density'
  | 'accent'
  | 'colors'
  | 'chain';

export interface SettingsV3FieldOption {
  value: string;
  label: string;
}

export interface SettingsV3Field {
  id: string;
  kind: SettingsV3FieldKind;
  key: string;
  label: string;
  desc: string;
  ariaLabel?: string;
  suffix?: string;
  options?: readonly SettingsV3FieldOption[];
  placeholder?: string;
  inputMode?: 'numeric' | 'decimal';
}

export interface SettingsV3Group {
  id: SettingsV3GroupId;
  title: string;
  hint: string;
  icon: SettingsV3IconName;
  tone: SettingsV3Tone;
  layout?: SettingsV3Layout;
  fields: readonly SettingsV3Field[];
}

export interface SettingsV3Section {
  id: SettingsV3SectionId;
  label: string;
  short: string;
  description: string;
  icon: SettingsV3IconName;
  path: SettingsV3SectionPath;
  screenId: DesignScreenId;
  groups: readonly SettingsV3Group[];
}

function group(
  id: SettingsV3GroupId,
  title: string,
  hint: string,
  icon: SettingsV3IconName,
  tone: SettingsV3Tone,
  layout?: SettingsV3Layout,
): SettingsV3Group {
  return {
    id,
    title,
    hint,
    icon,
    tone,
    ...(layout ? { layout } : {}),
    fields: SETTINGS_V3_GROUP_FIELDS[id],
  };
}

function section(
  id: SettingsV3SectionId,
  label: string,
  short: string,
  description: string,
  icon: SettingsV3IconName,
  path: SettingsV3SectionPath,
  screenId: DesignScreenId,
  groups: readonly SettingsV3Group[],
): SettingsV3Section {
  return { id, label, short, description, icon, path, screenId, groups };
}

export const SETTINGS_V3_SECTIONS: readonly SettingsV3Section[] = [
  section(
    'general',
    'Общие',
    'Время и покупки',
    'Часовой пояс и учёт газа в стоимости покупки.',
    'sliders',
    '/settings/general',
    'settings.general',
    [
      group(
        'time',
        'Время и регион',
        'Часовой пояс влияет на границы месяцев, снимки капитала и время дайджеста ViberBot.',
        'globe',
        'blue',
      ),
      group(
        'purchase',
        'Стоимость покупки',
        'Применяется к новым сделкам; история не пересчитывается.',
        'banknote',
        'teal',
      ),
    ],
  ),
  section(
    'interface',
    'Интерфейс',
    'Оформление и обновление',
    'Оформление, поведение и интервалы обновления данных.',
    'palette',
    '/settings/interface',
    'settings.interface',
    [
      group(
        'look',
        'Дизайн и тема',
        'Оболочка, навигация и светлая или тёмная тема.',
        'palette',
        'violet',
      ),
      group(
        'tone',
        'Плотность и цвет',
        'Ритм интерфейса, акцент и цвета роста и падения.',
        'droplet',
        'rose',
      ),
      group(
        'behavior',
        'Поведение',
        'Что показывать в шапке и как вести себя анимациям.',
        'activity',
        'teal',
      ),
      group(
        'poll',
        'Обновление данных',
        'Интервалы фоновых запросов в секундах для обновления данных.',
        'refresh',
        'blue',
      ),
      group(
        'chain',
        'Сеть кошелька',
        'Сеть для WalletConnect, on-chain свапов и ручных операций.',
        'chain',
        'amber',
      ),
    ],
  ),
  section(
    'tasks',
    'Задачи',
    'Напоминания и сроки',
    'Напоминание заранее и время новой задачи.',
    'tasks',
    '/settings/tasks',
    'settings.tasks',
    [
      group(
        'deadlines',
        'Сроки и напоминания',
        'Напоминания о задачах приходят через ViberBot.',
        'tasks',
        'amber',
      ),
    ],
  ),
  section(
    'notes',
    'Заметки',
    'Автосохранение заметок',
    'Автосохранение заметок и интервал хранения.',
    'notes',
    '/settings/notes',
    'settings.notes',
    [
      group(
        'notes-store',
        'Заметки и хранение',
        'Markdown хранится в безопасном подмножестве; интервал автосохранения общий для заметок и задач.',
        'notes',
        'amber',
      ),
    ],
  ),
  section(
    'trading',
    'Трейдинг',
    'Свопы, рынок и роботы',
    'Лимиты свопов, котировки и графики, группы токенов и значения новых роботов.',
    'trading',
    '/settings/trading',
    'settings.trading',
    [
      group(
        'swap',
        'Лимиты свопов',
        'Защита от плохих маршрутов и резких движений цены. Применяется к новым свопам.',
        'shield',
        'blue',
      ),
      group(
        'market',
        'Котировки и графики',
        'Интервалы фоновых обновлений, минимальная ликвидность пула и период графика.',
        'market',
        'amber',
      ),
      group(
        'tokens',
        'Группы токенов',
        'Откуда берутся списки токенов для кнопки «Купить» и новых роботов.',
        'layers',
        'violet',
      ),
      group(
        'robot',
        'Новый робот по умолчанию',
        'Стартовые значения для новых paper-роботов. Меняются в карточке конкретного робота.',
        'robot',
        'teal',
      ),
    ],
  ),
  section(
    'finance',
    'Финансы',
    'Капитал и курсы',
    'Какие счета входят в капитал и на Dashboard, и курсы валют для пересчёта.',
    'banknote',
    '/settings/finance',
    'settings.finance',
    [
      group(
        'capital',
        'Капитал и Dashboard',
        'Отметьте, какие счета учитывать в чистом капитале и показывать в блоке «Финансы» на Dashboard.',
        'accounts',
        'blue',
        'accounts',
      ),
      group(
        'rates',
        'Курсы для пересчёта',
        'Курсы валют для пересчёта счетов и капитала.',
        'globe',
        'amber',
        'rates',
      ),
    ],
  ),
  section(
    'notifications',
    'Оповещения',
    'В приложении и Viber',
    'События в приложении и доставка через ViberBot.',
    'bell',
    '/settings/notifications',
    'settings.notifications',
    [
      group(
        'inapp',
        'В приложении',
        'Колокольчик в верхней панели. События приходят независимо от Viber.',
        'bell',
        'blue',
      ),
      group(
        'viber',
        'ViberBot',
        'Что отправлять в Viber и как часто собирать события в дайджест.',
        'chat',
        'violet',
      ),
    ],
  ),
  section(
    'ai',
    'ИИ-функции',
    'DeepSeek',
    'DeepSeek: подключение, модель, параметры ответа и лимит аудио.',
    'ai',
    '/settings/ai',
    'settings.ai',
    [
      group(
        'ai-model',
        'Подключение и модель',
        'Ключ шифруется на сервере и не возвращается в интерфейс при чтении.',
        'key',
        'violet',
      ),
      group(
        'ai-params',
        'Параметры ответа',
        'Тон и длина ответа модели для заметок и расшифровок.',
        'sliders',
        'blue',
      ),
      group(
        'ai-audio',
        'Лимит аудио',
        'Максимальный размер аудиофайла для Viber-бота: от 1 до 20 МБ.',
        'wave',
        'teal',
      ),
    ],
  ),
  section(
    'data',
    'Данные',
    'Экспорт и импорт',
    'Экспорт файлов и импорт истории из Notion. Ничего не хранится в настройках, только действия.',
    'download',
    '/settings/data',
    'settings.data',
    [
      group(
        'export',
        'Экспорт',
        'Файл собирается на сервере и скачивается в браузер: CSV — для таблиц, JSON — для полного набора полей.',
        'download',
        'blue',
        'export',
      ),
      group(
        'import',
        'Импорт из Notion',
        'Перенос истории: счета, категории, операции и переводы. Импорт идёт с предпросмотром и откатом.',
        'upload',
        'teal',
        'import',
      ),
    ],
  ),
  section(
    'access',
    'Доступ',
    'Вход и сессии',
    'Пароль, PIN-блокировка, автоблокировка и активные сессии.',
    'shield',
    '/settings/security',
    'settings.security',
    [
      group(
        'password',
        'Пароль и восстановление',
        'Пароль от 12 символов; после смены остальные устройства отзываются.',
        'key',
        'blue',
        'password',
      ),
      group(
        'lock',
        'PIN и автоблокировка',
        'PIN и автоблокировка действуют только в этом браузере.',
        'lock',
        'amber',
      ),
      group(
        'sessions',
        'Активные сессии',
        'Устройства, на которых открыт Nexter. Отзывайте сессии, которые не узнаёте; текущая остаётся активной.',
        'laptop',
        'teal',
        'sessions',
      ),
    ],
  ),
];

const SECTION_BY_ID: Readonly<Record<SettingsV3SectionId, SettingsV3Section>> = Object.fromEntries(
  SETTINGS_V3_SECTIONS.map((item) => [item.id, item]),
) as Record<SettingsV3SectionId, SettingsV3Section>;

const SCREEN_TO_SECTION: Partial<Record<DesignScreenId, SettingsV3SectionId>> = {
  'settings.general': 'general',
  'settings.interface': 'interface',
  'settings.tasks': 'tasks',
  'settings.notes': 'notes',
  'settings.trading': 'trading',
  'settings.finance': 'finance',
  'settings.notifications': 'notifications',
  'settings.ai': 'ai',
  'settings.data': 'data',
  'settings.security': 'access',
};

const LEGACY_REDIRECTS: Partial<
  Record<
    DesignScreenId,
    {
      to: '/settings/trading' | '/settings/notifications' | '/settings/data';
      group: SettingsV3GroupId;
    }
  >
> = {
  'settings.market': { to: '/settings/trading', group: 'market' },
  'settings.tokens': { to: '/settings/trading', group: 'tokens' },
  'settings.bots': { to: '/settings/trading', group: 'robot' },
  'settings.viber': { to: '/settings/notifications', group: 'viber' },
  'settings.export': { to: '/settings/data', group: 'export' },
};

export function findSettingsV3Section(id: SettingsV3SectionId): SettingsV3Section {
  return SECTION_BY_ID[id];
}

export function resolveSettingsV3Section(
  screenId: DesignScreenId | null,
): SettingsV3SectionId | null {
  if (!screenId) return null;
  return SCREEN_TO_SECTION[screenId] ?? null;
}

export function settingsV3LegacyRedirect(screenId: DesignScreenId | null): {
  to: '/settings/trading' | '/settings/notifications' | '/settings/data';
  group: SettingsV3GroupId;
} | null {
  if (!screenId) return null;
  return LEGACY_REDIRECTS[screenId] ?? null;
}

export function groupBelongsToSection(groupId: string, section: SettingsV3SectionId): boolean {
  const config = SECTION_BY_ID[section];
  return config.groups.some((item) => item.id === groupId);
}

const SETTINGS_V3_PATHS: ReadonlySet<string> = new Set(
  SETTINGS_V3_SECTIONS.map((section) => section.path),
);

function normalizePathname(pathname: string): string {
  return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

/** Paths that keep V3 drafts inside the same provider (canonical sections + /settings redirect). */
export function isInternalSettingsV3Path(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return normalized === '/settings' || SETTINGS_V3_PATHS.has(normalized);
}

/**
 * Leaving V3 with real drafts must be confirmed everywhere except internal V3 section switches
 * (including legacy read-only paths under /settings/*, legacy redirects and external routes).
 */
export function shouldBlockSettingsV3Navigation({
  hasDrafts,
  currentPathname,
  nextPathname,
}: {
  hasDrafts: boolean;
  currentPathname: string;
  nextPathname: string;
}): boolean {
  if (!hasDrafts) return false;
  if (normalizePathname(currentPathname) === normalizePathname(nextPathname)) return false;
  return !isInternalSettingsV3Path(nextPathname);
}
