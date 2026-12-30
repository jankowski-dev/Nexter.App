import { Button } from '@/components/ui/button';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { useDesign } from '@/designs/provider';
import { toRussianError } from '@/lib/error-messages';
import {
  DEFAULT_ACCENT_COLORS,
  SIGNAL_ACCENTS,
  SIGNAL_ACCENT_OPTIONS,
  SIGNAL_DENSITY_OPTIONS,
  readAccentColors,
  readSignalPreferences,
  readTheme,
  subscribeSignalPreferences,
  subscribeUiPreference,
  writeAccentColors,
  writeSignalPreference,
  writeTheme,
  type AccentColors,
  type SignalAccent,
  type SignalDensity,
  type SignalPreferences,
  type ThemePreference,
} from '@/lib/ui-preferences';
import { useWallet } from '@/lib/wallet-context';
import { useSettings } from '@/features/settings/use-settings';
import { cn } from '@/lib/utils';
import { useEffect, useState } from 'react';
import { useSettingsV3, useSettingsV3SectionDraft } from '../settings-context';
import { buildInterfacePollPatch, type InterfacePollDraft } from '../settings-payloads';
import { normalizeInterfacePollDraft } from '../settings-drafts';
import type { SettingsV3GroupId } from '../settings-model';
import { SettingsV3Icon } from '../settings-icons';
import {
  SettingsV3Band,
  SettingsV3ChoiceGroup,
  SettingsV3Error,
  SettingsV3Field,
  SettingsV3Loading,
  SettingsV3StandardFields,
  settingsV3RowClass,
} from '../settings-ui';
import { groupOf, usePatchSettingsSave } from './section-helpers';

type ChainValue = 'bsc' | 'ethereum';
type ThemeValue = 'light' | 'dark';

export interface InterfaceSectionViewProps {
  designId: string;
  designs: ReadonlyArray<{ id: string; name: string }>;
  onSelectDesign: (id: string) => void;
  theme: ThemePreference;
  onThemeChange: (theme: ThemePreference) => void;
  preferences: SignalPreferences;
  onDensityChange: (value: SignalDensity) => void;
  onAccentChange: (value: SignalAccent) => void;
  onTickerChange: (value: boolean) => void;
  onLiveChange: (value: boolean) => void;
  onMotionChange: (value: boolean) => void;
  accentColors: AccentColors;
  colorsSaved: boolean;
  onAccentColorChange: (channel: keyof AccentColors, value: string) => void;
  onSaveColors: () => void;
  onResetColors: () => void;
  pollValues: Record<keyof InterfacePollDraft, string>;
  onPollChange: (key: keyof InterfacePollDraft, value: string) => void;
  chain: ChainValue;
  onChainChange: (chain: ChainValue) => void;
  openGroups: ReadonlySet<SettingsV3GroupId>;
  onToggleGroup: (groupId: SettingsV3GroupId) => void;
}

function designGlyph(id: string): 'signal' | 'lab' {
  return id === 'signal' ? 'signal' : 'lab';
}

function designSubtitle(id: string): string {
  if (id === 'signal') return 'Широкая навигация';
  if (id === 'signal-lab') return 'Узкий icon-rail';
  return '';
}

export function InterfaceSectionView({
  designId,
  designs,
  onSelectDesign,
  theme,
  onThemeChange,
  preferences,
  onDensityChange,
  onAccentChange,
  onTickerChange,
  onLiveChange,
  onMotionChange,
  accentColors,
  colorsSaved,
  onAccentColorChange,
  onSaveColors,
  onResetColors,
  pollValues,
  onPollChange,
  chain,
  onChainChange,
  openGroups,
  onToggleGroup,
}: InterfaceSectionViewProps) {
  const lookGroup = groupOf('interface', 'look');
  const toneGroup = groupOf('interface', 'tone');
  const behaviorGroup = groupOf('interface', 'behavior');
  const pollGroup = groupOf('interface', 'poll');
  const chainGroup = groupOf('interface', 'chain');
  const [designField, themeField] = lookGroup.fields;
  const [densityField, accentField, colorsField] = toneGroup.fields;
  const chainField = chainGroup.fields[0]!;
  const themeValue: ThemeValue = theme === 'signal-dark' ? 'dark' : 'light';

  return (
    <>
      <SettingsV3Band
        group={lookGroup}
        open={openGroups.has('look')}
        onToggle={() => onToggleGroup('look')}
      >
        <div className="sl-v3-stack-grid">
          <div
            data-field-id="design"
            className="sl-v3-stack-field sl-v3-stack-field--first sl-v3-stack-field--last"
          >
            <div className="sl-v3-field-label">{designField?.label}</div>
            <p className="sl-v3-field-help">{designField?.desc}</p>
            <div className="sl-v3-stack-ctl">
              <SettingsV3ChoiceGroup
                ariaLabel="Дизайн"
                value={designId}
                options={designs.map((item) => ({
                  value: item.id,
                  label: item.name,
                  sub: designSubtitle(item.id),
                  glyph: designGlyph(item.id),
                  ariaLabel: `Дизайн ${item.name}`,
                }))}
                onChange={onSelectDesign}
              />
            </div>
          </div>
          <div
            data-field-id="theme"
            className="sl-v3-stack-field sl-v3-stack-field--first sl-v3-stack-field--last"
          >
            <div className="sl-v3-field-label">{themeField?.label}</div>
            <p className="sl-v3-field-help">{themeField?.desc}</p>
            <div className="sl-v3-stack-ctl">
              <SettingsV3ChoiceGroup<ThemeValue>
                ariaLabel="Тема"
                value={themeValue}
                options={[
                  {
                    value: 'light',
                    label: 'Светлая',
                    sub: 'Signal Light',
                    icon: 'sun',
                    ariaLabel: 'Тема Светлая',
                  },
                  {
                    value: 'dark',
                    label: 'Тёмная',
                    sub: 'Signal Dark',
                    icon: 'moon',
                    ariaLabel: 'Тема Тёмная',
                  },
                ]}
                onChange={(next) => onThemeChange(next === 'dark' ? 'signal-dark' : 'signal')}
              />
            </div>
          </div>
        </div>
      </SettingsV3Band>

      <SettingsV3Band
        group={toneGroup}
        open={openGroups.has('tone')}
        onToggle={() => onToggleGroup('tone')}
      >
        <div className="sl-v3-fields">
          <SettingsV3Field
            id="density"
            label={densityField?.label}
            help={densityField?.desc}
            className={settingsV3RowClass(0, 3)}
          >
            <SegmentedControl
              value={preferences.density}
              ariaLabel="Плотность"
              options={SIGNAL_DENSITY_OPTIONS.map((option) => ({
                value: option.value,
                label: option.label,
              }))}
              onChange={onDensityChange}
            />
          </SettingsV3Field>
          <SettingsV3Field
            id="accent"
            label={accentField?.label}
            help={accentField?.desc}
            className={settingsV3RowClass(1, 3)}
          >
            <div className="sl-v3-swatches" role="group" aria-label="Акцент">
              {SIGNAL_ACCENT_OPTIONS.map((option) => {
                const palette = SIGNAL_ACCENTS[option];
                const active = preferences.accent === option;
                return (
                  <button
                    key={option}
                    type="button"
                    className={cn('sl-v3-swatch', active && 'is-active')}
                    style={{ background: palette.base }}
                    aria-label={`Акцент ${palette.label}`}
                    aria-pressed={active}
                    onClick={() => onAccentChange(option)}
                  >
                    {active ? <SettingsV3Icon name="check" size={12} /> : null}
                  </button>
                );
              })}
              <span className="sl-v3-swatch-name">{SIGNAL_ACCENTS[preferences.accent].label}</span>
            </div>
          </SettingsV3Field>
          <SettingsV3Field
            id="colors"
            label={colorsField?.label}
            help={colorsField?.desc}
            className={settingsV3RowClass(2, 3, 'sl-v3-field--colors')}
          >
            <div className="sl-v3-colors">
              <label className="sl-v3-color">
                <input
                  type="color"
                  aria-label="Позитивный цвет"
                  value={accentColors.positive}
                  style={{ background: accentColors.positive }}
                  onChange={(event) => onAccentColorChange('positive', event.target.value)}
                />
                <span>
                  <small>Позитив</small>
                  <code>{accentColors.positive.toUpperCase()}</code>
                </span>
              </label>
              <label className="sl-v3-color">
                <input
                  type="color"
                  aria-label="Негативный цвет"
                  value={accentColors.negative}
                  style={{ background: accentColors.negative }}
                  onChange={(event) => onAccentColorChange('negative', event.target.value)}
                />
                <span>
                  <small>Негатив</small>
                  <code>{accentColors.negative.toUpperCase()}</code>
                </span>
              </label>
              <Button
                variant="secondary"
                className="sl-v3-icon-btn"
                aria-label="Сохранить цвета"
                title="Сохранить цвета"
                onClick={onSaveColors}
              >
                <SettingsV3Icon name="save" size={14} />
              </Button>
              <Button
                variant="secondary"
                className="sl-v3-icon-btn"
                aria-label="Сбросить"
                title="Сбросить"
                onClick={onResetColors}
              >
                <SettingsV3Icon name="refresh" size={14} />
              </Button>
              <span className="sl-v3-sr-only" role="status" aria-live="polite">
                {colorsSaved ? 'Цвета сохранены' : ''}
              </span>
            </div>
          </SettingsV3Field>
        </div>
      </SettingsV3Band>

      <SettingsV3Band
        group={behaviorGroup}
        open={openGroups.has('behavior')}
        onToggle={() => onToggleGroup('behavior')}
      >
        <SettingsV3StandardFields
          fields={behaviorGroup.fields}
          values={{
            ticker: preferences.ticker === 'on',
            live: preferences.live === 'on',
            reduceMotion: preferences.motion === 'reduce',
          }}
          onChange={(field, value) => {
            if (field.key === 'ticker') onTickerChange(Boolean(value));
            else if (field.key === 'live') onLiveChange(Boolean(value));
            else if (field.key === 'reduceMotion') onMotionChange(Boolean(value));
          }}
        />
      </SettingsV3Band>

      <SettingsV3Band
        group={pollGroup}
        open={openGroups.has('poll')}
        onToggle={() => onToggleGroup('poll')}
      >
        <SettingsV3StandardFields
          fields={pollGroup.fields}
          values={pollValues}
          onChange={(field, value) =>
            onPollChange(field.key as keyof InterfacePollDraft, String(value))
          }
        />
      </SettingsV3Band>

      <SettingsV3Band
        group={chainGroup}
        open={openGroups.has('chain')}
        onToggle={() => onToggleGroup('chain')}
      >
        <div className="sl-v3-fields sl-v3-fields--single">
          <SettingsV3Field
            id="wallet-chain"
            label={chainField.label}
            help={chainField.desc}
            className="sl-v3-field--first sl-v3-field--last sl-v3-field--chain"
          >
            <SettingsV3ChoiceGroup<ChainValue>
              ariaLabel="Активная сеть"
              value={chain}
              options={[
                {
                  value: 'bsc',
                  label: 'BSC',
                  sub: 'Основная сеть',
                  icon: 'chain',
                },
                {
                  value: 'ethereum',
                  label: 'Ethereum',
                  sub: 'Вторая сеть',
                  icon: 'globe',
                },
              ]}
              onChange={onChainChange}
            />
          </SettingsV3Field>
        </div>
      </SettingsV3Band>
    </>
  );
}

export function InterfaceSection() {
  const settings = useSettings();
  const data = settings.data;
  const { draft, patch, clear } = useSettingsV3SectionDraft<InterfacePollDraft>(
    'interface',
    (current) => normalizeInterfacePollDraft(current, data),
  );
  const { openGroups, toggleGroup } = useSettingsV3();
  const design = useDesign();
  const wallet = useWallet();
  const [theme, setTheme] = useState<ThemePreference>(() => readTheme());
  const [preferences, setPreferences] = useState<SignalPreferences>(() => readSignalPreferences());
  const [accentColors, setAccentColors] = useState<AccentColors>(() => readAccentColors());
  const [colorsSaved, setColorsSaved] = useState(false);

  const saveState = usePatchSettingsSave({
    section: 'interface',
    settingsData: data,
    draft,
    clear,
    buildPatch: buildInterfacePollPatch,
    errorFallback: 'Не удалось сохранить интервалы обновления',
  });

  useEffect(() => subscribeUiPreference('nexter-theme', () => setTheme(readTheme())), []);
  useEffect(() => subscribeSignalPreferences(() => setPreferences(readSignalPreferences())), []);
  useEffect(() => {
    const sync = () => setAccentColors(readAccentColors());
    const unsubscribePositive = subscribeUiPreference('nexter-positive-color', sync);
    const unsubscribeNegative = subscribeUiPreference('nexter-negative-color', sync);
    return () => {
      unsubscribePositive();
      unsubscribeNegative();
    };
  }, []);

  if (settings.isPending) return <SettingsV3Loading label="Загружаю настройки…" />;
  if (settings.isError || !data) {
    return (
      <SettingsV3Error
        message={toRussianError(settings.error, 'Не удалось загрузить настройки интерфейса')}
        onRetry={() => void settings.refetch()}
      />
    );
  }

  const pollValues: Record<keyof InterfacePollDraft, string> = {
    dashboardPollSeconds: draft.dashboardPollSeconds ?? String(data.dashboardPollSeconds),
    portfolioPollSeconds: draft.portfolioPollSeconds ?? String(data.portfolioPollSeconds),
    watchlistPollSeconds: draft.watchlistPollSeconds ?? String(data.watchlistPollSeconds),
    reportsPollSeconds: draft.reportsPollSeconds ?? String(data.reportsPollSeconds),
  };

  return (
    <InterfaceSectionView
      designId={design.designId}
      designs={design.manifests.map((manifest) => ({ id: manifest.id, name: manifest.name }))}
      onSelectDesign={design.selectDesign}
      theme={theme}
      onThemeChange={(next) => {
        writeTheme(next);
        setTheme(next);
      }}
      preferences={preferences}
      onDensityChange={(value) => {
        writeSignalPreference('density', value);
        setPreferences(readSignalPreferences());
      }}
      onAccentChange={(value) => {
        writeSignalPreference('accent', value);
        setPreferences(readSignalPreferences());
      }}
      onTickerChange={(value) => {
        writeSignalPreference('ticker', value ? 'on' : 'off');
        setPreferences(readSignalPreferences());
      }}
      onLiveChange={(value) => {
        writeSignalPreference('live', value ? 'on' : 'off');
        setPreferences(readSignalPreferences());
      }}
      onMotionChange={(value) => {
        writeSignalPreference('motion', value ? 'reduce' : 'normal');
        setPreferences(readSignalPreferences());
      }}
      accentColors={accentColors}
      colorsSaved={colorsSaved}
      onAccentColorChange={(channel, value) => {
        setAccentColors((current) => ({ ...current, [channel]: value }));
        setColorsSaved(false);
      }}
      onSaveColors={() => {
        writeAccentColors(accentColors);
        setAccentColors(readAccentColors());
        setColorsSaved(true);
      }}
      onResetColors={() => {
        const defaults = { ...DEFAULT_ACCENT_COLORS };
        setAccentColors(defaults);
        writeAccentColors(defaults);
        setColorsSaved(true);
      }}
      pollValues={pollValues}
      onPollChange={(key, value) => {
        saveState.markEdited();
        patch({ [key]: value });
      }}
      chain={wallet.chain}
      onChainChange={wallet.selectChain}
      openGroups={openGroups}
      onToggleGroup={toggleGroup}
    />
  );
}
