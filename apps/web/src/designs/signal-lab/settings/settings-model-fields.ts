import type {
  SettingsV3Field,
  SettingsV3FieldKind,
  SettingsV3FieldOption,
  SettingsV3GroupId,
} from './settings-model';

function field(
  id: string,
  kind: SettingsV3FieldKind,
  key: string,
  label: string,
  desc: string,
  extra: Partial<SettingsV3Field> = {},
): SettingsV3Field {
  return { id, kind, key, label, desc, ...extra };
}

function num(
  id: string,
  key: string,
  label: string,
  desc: string,
  suffix: string,
  extra: Partial<SettingsV3Field> = {},
): SettingsV3Field {
  return field(id, 'num', key, label, desc, { suffix, inputMode: 'numeric', ...extra });
}

function dec(
  id: string,
  key: string,
  label: string,
  desc: string,
  suffix: string,
  extra: Partial<SettingsV3Field> = {},
): SettingsV3Field {
  return field(id, 'num', key, label, desc, { suffix, inputMode: 'decimal', ...extra });
}

function toggle(
  id: string,
  key: string,
  label: string,
  desc: string,
  extra: Partial<SettingsV3Field> = {},
): SettingsV3Field {
  return field(id, 'toggle', key, label, desc, extra);
}

const MODEL_OPTIONS: readonly SettingsV3FieldOption[] = [
  { value: 'deepseek-flash', label: 'DeepSeek Flash — быстрая' },
  { value: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro — глубже' },
  { value: 'deepseek-chat', label: 'DeepSeek Chat (legacy)' },
  { value: 'deepseek-reasoner', label: 'DeepSeek Reasoner (legacy)' },
];

const CHART_OPTIONS: readonly SettingsV3FieldOption[] = [
  { value: '30', label: '30 дней' },
  { value: '90', label: '90 дней' },
  { value: '180', label: '180 дней' },
  { value: '365', label: '365 дней' },
];

const HISTORY_OPTIONS: readonly SettingsV3FieldOption[] = [
  { value: '6', label: '6 часов' },
  { value: '12', label: '12 часов' },
  { value: '24', label: '24 часа' },
  { value: '48', label: '48 часов' },
];

const VIBER_FREQUENCY_OPTIONS: readonly SettingsV3FieldOption[] = [
  { value: 'instant', label: 'Сразу' },
  { value: 'hourly', label: 'Раз в час' },
  { value: 'daily', label: 'Раз в день' },
];

const AI_REASONING_OPTIONS: readonly SettingsV3FieldOption[] = [
  { value: 'fast', label: 'Быстро' },
  { value: 'reasoning', label: 'Рассуждения' },
];

export const SETTINGS_V3_GROUP_FIELDS: Readonly<
  Record<SettingsV3GroupId, readonly SettingsV3Field[]>
> = {
  time: [
    field(
      'timezone',
      'text',
      'timezone',
      'Часовой пояс',
      'IANA-идентификатор, например Europe/Minsk.',
      {
        ariaLabel: 'Часовой пояс (IANA)',
        suffix: 'IANA',
      },
    ),
  ],
  purchase: [
    toggle(
      'include-gas',
      'includeGasInCostBasis',
      'Включать газ в стоимость покупки',
      'Газ входит в стоимость новых покупок; прошлые сделки не меняются.',
    ),
  ],
  look: [
    field(
      'design',
      'design',
      'design',
      'Дизайн',
      'Оформление оболочки и навигации. Signal всегда остаётся запасным вариантом.',
    ),
    field('theme', 'theme', 'theme', 'Тема', 'Светлая — Signal Light, тёмная — Signal Dark.'),
  ],
  tone: [
    field('density', 'density', 'density', 'Плотность', 'Ритм строк, карточек и отступов страниц.'),
    field(
      'accent',
      'accent',
      'accent',
      'Акцент',
      'Цвет главного действия, активных вкладок и фокуса.',
    ),
    field(
      'colors',
      'colors',
      'colors',
      'Цвета данных',
      'Позитив и негатив для чисел, шкал и кнопок.',
    ),
  ],
  behavior: [
    toggle(
      'ticker',
      'ticker',
      'Тикер в шапке',
      'Бегущая строка курсов криптовалют в верхней панели.',
    ),
    toggle(
      'live',
      'live',
      'Автообновление котировок',
      'Автоматически обновлять котировки в тикере шапки.',
    ),
    toggle(
      'reduce-motion',
      'reduceMotion',
      'Уменьшить анимации',
      'Отключить переходы и анимации модалок и панелей.',
    ),
  ],
  poll: [
    num(
      'poll-dashboard',
      'dashboardPollSeconds',
      'Дашборд',
      '5–300 секунд. Как часто обновляется Dashboard.',
      'сек',
      { ariaLabel: 'Интервал дашборда' },
    ),
    num(
      'poll-portfolio',
      'portfolioPollSeconds',
      'Портфель',
      '5–300 секунд. Текущие цены и стоимость портфеля.',
      'сек',
      { ariaLabel: 'Интервал портфеля' },
    ),
    num(
      'poll-watchlist',
      'watchlistPollSeconds',
      'Токены',
      '5–600 секунд. Список токенов и котировки.',
      'сек',
      { ariaLabel: 'Интервал токенов' },
    ),
    num(
      'poll-reports',
      'reportsPollSeconds',
      'Статистика',
      '5–600 секунд. Отчёты и графики.',
      'сек',
      { ariaLabel: 'Интервал статистики' },
    ),
  ],
  chain: [
    field(
      'wallet-chain',
      'chain',
      'chain',
      'Активная сеть',
      'BSC — основная сеть, Ethereum — вторая. Переключатель также доступен в шапке.',
    ),
  ],
  deadlines: [
    num(
      'task-reminder',
      'taskReminderLeadMinutes',
      'Напоминание заранее',
      '1–60 минут. Используется ботом Viber.',
      'мин',
      { ariaLabel: 'Напоминание заранее' },
    ),
    field(
      'task-time',
      'time',
      'taskDefaultDueTime',
      'Время задачи по умолчанию',
      'Формат HH:MM. Применяется к новым задачам.',
      { ariaLabel: 'Время задачи по умолчанию' },
    ),
  ],
  'notes-store': [
    num(
      'autosave',
      'autosaveIntervalSeconds',
      'Интервал автосохранения',
      '5–60 секунд. Общий для заметок и задач.',
      'сек',
      { ariaLabel: 'Интервал автосохранения' },
    ),
  ],
  swap: [
    num(
      'swap-default',
      'swapDefaultSlippageBps',
      'Проскальзывание по умолчанию',
      '10–200 bps. Отклонение цены; 50 bps = 0,50%.',
      'bps',
      { ariaLabel: 'Slippage по умолчанию' },
    ),
    num(
      'swap-max',
      'swapMaxSlippageBps',
      'Максимальное проскальзывание',
      '50–500 bps. Не меньше значения по умолчанию.',
      'bps',
      { ariaLabel: 'Максимальный slippage' },
    ),
    num(
      'swap-impact',
      'swapMaxPriceImpactBps',
      'Влияние на цену',
      '50–500 bps. Лимит price impact от плохих маршрутов.',
      'bps',
      { ariaLabel: 'Максимальный price impact' },
    ),
    dec(
      'swap-gas',
      'swapMaxGasUsd',
      'Максимальный газ',
      '1–50 USD. Своп дороже будет отклонён.',
      '$',
      {
        ariaLabel: 'Максимальный gas',
      },
    ),
    num(
      'swap-ttl',
      'swapQuoteTtlSeconds',
      'TTL котировки',
      '5–30 секунд. Сколько живёт котировка до сборки.',
      'сек',
      { ariaLabel: 'TTL котировки' },
    ),
  ],
  market: [
    num(
      'dex-refresh',
      'marketQuoteIntervalSeconds',
      'Обновление DEX-котировок',
      '30–3600 секунд. Влияет на цену в портфеле и PL.',
      'сек',
    ),
    num(
      'cg-refresh',
      'marketCoinGeckoIntervalSeconds',
      'Обновление CoinGecko',
      '60–86400 секунд. 7д / 30д / 1г и капитализация.',
      'сек',
    ),
    dec(
      'min-liquidity',
      'marketMinLiquidityUsd',
      'Минимальная ликвидность пула',
      'Ниже — больше токенов, но риск тонких пулов.',
      '$',
    ),
    field(
      'chart-days',
      'seg',
      'chartDefaultDays',
      'Период графика по умолчанию',
      'Период истории для графиков токенов и портфеля.',
      { options: CHART_OPTIONS },
    ),
    field(
      'history-refresh',
      'select',
      'chartHistoryRefreshHours',
      'Обновление истории',
      '6–48 часов. Один внешний запрос на токен за период.',
      { options: HISTORY_OPTIONS },
    ),
  ],
  tokens: [
    field(
      'tokens-buy',
      'select',
      'buyGroupId',
      'Группа для покупки',
      'Кнопка «Купить» и серверная проверка покупки.',
    ),
    field(
      'tokens-robots',
      'select',
      'robotGroupId',
      'Группа для роботов',
      'Список токенов нового бота и серверная проверка.',
    ),
  ],
  robot: [
    num(
      'robot-tick',
      'botTickIntervalSeconds',
      'Интервал тика',
      '15–3600 секунд. Скорость реакции стратегий.',
      'сек',
    ),
    num(
      'robot-quote-age',
      'botQuoteMaxAgeSeconds',
      'Максимальный возраст котировки',
      '60–3600 секунд. Старше — робот пропускает сигнал.',
      'сек',
    ),
    dec(
      'robot-budget',
      'botDefaultBudgetUsd',
      'Бюджет нового бота',
      'Значение по умолчанию, минимум 100 USD.',
      'USD',
    ),
    num(
      'robot-positions',
      'botDefaultMaxPositions',
      'Максимум позиций',
      '1–20 одновременно открытых позиций.',
      'поз.',
    ),
    num(
      'robot-size',
      'botDefaultPositionSizePct',
      'Размер позиции',
      '1–100% бюджета на одну позицию.',
      '%',
    ),
    num('robot-fee', 'botDefaultFeeBps', 'Комиссия', '0–500 bps.', 'bps'),
    num('robot-slippage', 'botDefaultSlippageBps', 'Slippage', '0–500 bps.', 'bps'),
    num('robot-loss', 'botDefaultDailyLossPct', 'Дневной лимит убытка', '0–100% бюджета.', '%'),
    num(
      'robot-cooldown',
      'botDefaultCooldownMinutes',
      'Пауза после сделки',
      '0–1440 минут.',
      'мин',
    ),
  ],
  capital: [],
  rates: [],
  inapp: [
    toggle(
      'notify-bot-stopped',
      'notifyBotStopped',
      'Остановка робота',
      'Ошибка стратегии или автоматическая остановка.',
    ),
    toggle(
      'notify-trades',
      'notifyTradesClosed',
      'Закрытие сделок',
      'Ручное или ончейн-закрытие и автоматическая продажа робота. В уведомлении будет PL.',
    ),
    toggle(
      'notify-positions',
      'notifyPositionsClosed',
      'Закрытие всех позиций робота',
      'Ручное или авто-закрытие всех позиций робота.',
    ),
    num(
      'notify-poll',
      'notificationsPollSeconds',
      'Интервал проверки списка',
      '5–600 секунд. Частота проверки уведомлений.',
      'сек',
      { ariaLabel: 'Интервал обновления списка' },
    ),
  ],
  viber: [
    toggle(
      'viber-enabled',
      'viberNotificationsEnabled',
      'Уведомления в Viber',
      'Главный переключатель канала. In-app — отдельно.',
      { ariaLabel: 'Отправлять уведомления в Viber' },
    ),
    toggle(
      'viber-trades',
      'viberTradeClosedEnabled',
      'Закрытие сделок',
      'Ручные и ончейн-закрытия, автоматические продажи роботов. В сообщении будет PL.',
      { ariaLabel: 'Закрытие сделок' },
    ),
    toggle(
      'viber-bots',
      'viberBotStoppedEnabled',
      'Остановка робота',
      'Ошибка стратегии, параметров или остановка.',
      { ariaLabel: 'Остановка робота' },
    ),
    toggle(
      'viber-capital',
      'viberCapitalChangeEnabled',
      'Изменение капитала',
      'Алерт при изменении дневного капитала на 5%.',
      { ariaLabel: 'Изменение капитала' },
    ),
    field(
      'viber-frequency',
      'seg',
      'viberFrequency',
      'Частота доставки',
      '«Раз в час» и «Раз в день» — события в сводку.',
      { options: VIBER_FREQUENCY_OPTIONS, ariaLabel: 'Частота доставки' },
    ),
    field(
      'viber-digest',
      'time',
      'viberDigestTime',
      'Время дайджеста',
      'Локальное время; используется при частоте «Раз в день».',
      { ariaLabel: 'Время дайджеста' },
    ),
  ],
  'ai-model': [
    toggle('ai-enabled', 'enabled', 'ИИ-модуль', 'Обработка заметок и аудио через DeepSeek.', {
      ariaLabel: 'Включить ИИ-модуль',
    }),
    field(
      'ai-key',
      'password',
      'apiKey',
      'Новый API-ключ',
      'Ключ сохранён на сервере. Новый\u00a0ключ\u00a0заменит\u00a0старый.',
      { ariaLabel: 'API-ключ', placeholder: 'sk-...' },
    ),
    field(
      'ai-model-select',
      'select',
      'model',
      'Модель',
      'Используется для заметок и расшифровки аудио.',
      { options: MODEL_OPTIONS, ariaLabel: 'Модель DeepSeek' },
    ),
    field(
      'ai-reasoning',
      'seg',
      'reasoning',
      'Режим',
      'Рассуждения DeepSeek V4 Pro отвечают дольше.',
      { options: AI_REASONING_OPTIONS, ariaLabel: 'Режим' },
    ),
  ],
  'ai-params': [
    num(
      'ai-temp',
      'temperature',
      'Температура',
      '0–2. Меньше — стабильнее, больше — вариативнее.',
      '0–2',
      { inputMode: 'decimal' },
    ),
    num('ai-tokens', 'maxTokens', 'Максимум токенов', '256–8192 токенов на один запрос.', 'ток.'),
    toggle(
      'ai-fallback',
      'fallbackToRaw',
      'Сохранить сырой транскрипт',
      'Если ИИ недоступен — сохранить текст аудио.',
      { ariaLabel: 'Если ИИ недоступен — сохранить сырой транскрипт' },
    ),
  ],
  'ai-audio': [
    num(
      'ai-audio-mb',
      'audioMaxMb',
      'Максимальный размер аудио',
      'Проверяется по размеру файла, а не base64-копии.',
      'МБ',
    ),
  ],
  export: [],
  import: [],
  password: [],
  lock: [
    field(
      'autolock',
      'select',
      'autolock',
      'Автоблокировка',
      'Блокировать приложение после бездействия.',
      { ariaLabel: 'Таймаут автоблокировки' },
    ),
  ],
  sessions: [],
};
