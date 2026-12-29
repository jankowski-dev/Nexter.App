import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { SelectMenu } from '@/components/ui/select-menu';
import { Switch } from '@/components/ui/switch';
import { TimePicker } from '@/components/ui/time-picker';
import { cn } from '@/lib/utils';
import type { MouseEvent as ReactMouseEvent, ReactNode } from 'react';
import type { SettingsV3SaveAction } from './settings-context';
import { SettingsV3Icon } from './settings-icons';
import type {
  SettingsV3Field,
  SettingsV3Group,
  SettingsV3IconName,
  SettingsV3Section,
  SettingsV3SectionId,
} from './settings-model';

export interface SettingsV3HeaderProps {
  title: string;
  sections: readonly SettingsV3Section[];
  activeSection: SettingsV3SectionId;
  allCollapsed: boolean;
  onToggleAll: () => void;
  onNavigate: (section: SettingsV3SectionId) => void;
  saveAction: SettingsV3SaveAction | null;
}

export function SettingsV3Header({
  title,
  sections,
  activeSection,
  allCollapsed,
  onToggleAll,
  onNavigate,
  saveAction,
}: SettingsV3HeaderProps) {
  function handleTabClick(
    event: ReactMouseEvent<HTMLAnchorElement>,
    sectionId: SettingsV3SectionId,
  ): void {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    onNavigate(sectionId);
  }

  return (
    <header className="sl-v3-command">
      <div className="sl-v3-command-top">
        <h1 className="sl-v3-title">{title}</h1>
        <div className="sl-v3-command-slot">
          <button type="button" className="sl-v3-toggle-all" onClick={onToggleAll}>
            <SettingsV3Icon name="layers" size={14} />
            <span>{allCollapsed ? 'Развернуть все' : 'Свернуть все'}</span>
          </button>
          {saveAction ? (
            <>
              {saveAction.error ? (
                <span role="alert" className="sl-v3-save-status sl-v3-save-error">
                  {saveAction.error}
                </span>
              ) : saveAction.saved ? (
                <span role="status" aria-live="polite" className="sl-v3-save-status sl-v3-save-ok">
                  Сохранено
                </span>
              ) : !saveAction.dirty && !saveAction.pending ? (
                <span className="sl-v3-save-status sl-v3-save-idle">Нет изменений</span>
              ) : null}
              <Button
                variant="primary"
                className="sl-v3-save-btn"
                disabled={saveAction.pending || !saveAction.dirty}
                aria-busy={saveAction.pending ? true : undefined}
                onClick={() => void saveAction.onSave()}
              >
                <SettingsV3Icon name="save" size={14} />
                {saveAction.pending ? 'Сохраняю…' : 'Сохранить настройки'}
              </Button>
            </>
          ) : null}
        </div>
      </div>
      <nav className="sl-v3-tabs" aria-label="Разделы настроек">
        {sections.map((section) => {
          const active = section.id === activeSection;
          return (
            <a
              key={section.id}
              href={section.path}
              className={cn('sl-v3-tab', active && 'is-active')}
              aria-current={active ? 'page' : undefined}
              data-section={section.id}
              onClick={(event) => handleTabClick(event, section.id)}
            >
              <span className="sl-v3-tab-ico">
                <SettingsV3Icon name={section.icon} size={17} />
              </span>
              <span className="sl-v3-tab-copy">
                <b>{section.label}</b>
                <small>{section.short}</small>
              </span>
            </a>
          );
        })}
      </nav>
    </header>
  );
}

export function SettingsV3Band({
  group,
  open,
  onToggle,
  children,
}: {
  group: SettingsV3Group;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const bodyId = `sl-v3-band-body-${group.id}`;
  return (
    <article
      className={cn('sl-v3-band', `tone-${group.tone}`, !open && 'is-collapsed')}
      data-group-id={group.id}
    >
      <button
        type="button"
        className="sl-v3-band-head"
        aria-expanded={open}
        aria-controls={bodyId}
        onClick={onToggle}
      >
        <span className="sl-v3-band-ico">
          <SettingsV3Icon name={group.icon} size={16} />
        </span>
        <span className="sl-v3-band-copy">
          <b>{group.title}</b>
          <small>{group.hint}</small>
        </span>
        <span className="sl-v3-chev" aria-hidden="true">
          <SettingsV3Icon name="chevronDown" size={20} />
        </span>
      </button>
      <div
        id={bodyId}
        className="sl-v3-band-body"
        aria-hidden={open ? undefined : true}
        inert={open ? undefined : true}
      >
        <div className="sl-v3-band-inner">
          <div className="sl-v3-band-content">{children}</div>
        </div>
      </div>
    </article>
  );
}

export function settingsV3RowClass(index: number, total: number, extra?: string): string {
  const classes: string[] = [];
  if (index < 2) classes.push('sl-v3-field--first');
  const lastRow = total % 2 === 1 ? index === total - 1 : index >= total - 2;
  if (lastRow) classes.push('sl-v3-field--last');
  if (extra) classes.push(extra);
  return classes.join(' ');
}

export function SettingsV3Field({
  label,
  help,
  children,
  className,
  controlClassName,
  id,
}: {
  label: ReactNode;
  help?: ReactNode;
  children: ReactNode;
  className?: string;
  controlClassName?: string;
  id?: string;
}) {
  return (
    <div className={cn('sl-v3-field', className)} data-field-id={id}>
      <div className="sl-v3-field-copy">
        <div className="sl-v3-field-label">{label}</div>
        {help ? <p className="sl-v3-field-help">{help}</p> : null}
      </div>
      <div className={cn('sl-v3-field-ctl', controlClassName)}>{children}</div>
    </div>
  );
}

export interface SettingsV3ChoiceOption<T extends string> {
  value: T;
  label: string;
  sub?: string;
  icon?: SettingsV3IconName;
  glyph?: 'signal' | 'lab';
  ariaLabel?: string;
}

export function SettingsV3ChoiceGroup<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  disabled = false,
  className,
}: {
  ariaLabel: string;
  value: T;
  options: ReadonlyArray<SettingsV3ChoiceOption<T>>;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('sl-v3-choice-row', className)} role="group" aria-label={ariaLabel}>
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            className={cn('sl-v3-choice', active && 'is-active')}
            aria-pressed={active}
            aria-label={option.ariaLabel}
            disabled={disabled}
            onClick={() => onChange(option.value)}
          >
            {option.glyph ? (
              <span
                className={cn('sl-v3-choice-glyph', `sl-v3-choice-glyph--${option.glyph}`)}
                aria-hidden="true"
              >
                <i />
                <i />
                <i />
              </span>
            ) : option.icon ? (
              <span className="sl-v3-choice-ico" aria-hidden="true">
                <SettingsV3Icon name={option.icon} size={15} />
              </span>
            ) : null}
            <span className="sl-v3-choice-copy">
              <b>{option.label}</b>
              {option.sub ? <small>{option.sub}</small> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function SettingsV3Status({
  tone = 'info',
  children,
  className,
}: {
  tone?: 'info' | 'success' | 'error' | 'loading';
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn('sl-v3-status', `is-${tone}`, className)}
      role={tone === 'error' ? 'alert' : 'status'}
      aria-live={tone === 'error' ? undefined : 'polite'}
    >
      {children}
    </div>
  );
}

export function SettingsV3Loading({ label = 'Загружаю…' }: { label?: string }) {
  return (
    <div className="sl-v3-status is-loading" role="status">
      {label}
    </div>
  );
}

export function SettingsV3Error({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="sl-v3-status is-error" role="alert">
      <span className="sl-v3-status-text">{message}</span>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          Повторить
        </Button>
      ) : null}
    </div>
  );
}

export interface SettingsV3StandardValues {
  [key: string]: string | boolean | undefined;
}

export function SettingsV3StandardFields({
  fields,
  values,
  onChange,
  extras,
  fieldDisabled,
  disabled = false,
  single = false,
  className,
}: {
  fields: readonly SettingsV3Field[];
  values: SettingsV3StandardValues;
  onChange: (field: SettingsV3Field, value: string | boolean) => void;
  extras?: Partial<Record<string, ReactNode>>;
  fieldDisabled?: Partial<Record<string, boolean>>;
  disabled?: boolean;
  single?: boolean;
  className?: string;
}) {
  const total = fields.length;
  if (total === 0) return null;
  return (
    <div
      className={cn('sl-v3-fields', (single || total === 1) && 'sl-v3-fields--single', className)}
    >
      {fields.map((field, index) => {
        const value = values[field.key];
        const extra = extras?.[field.id];
        return (
          <SettingsV3Field
            key={field.id}
            id={field.id}
            label={field.label}
            help={field.desc}
            className={settingsV3RowClass(index, total)}
            controlClassName={extra ? 'sl-v3-field-ctl--inline' : undefined}
          >
            <SettingsV3FieldControl
              field={field}
              value={value}
              onChange={onChange}
              disabled={disabled || Boolean(fieldDisabled?.[field.id])}
            />
            {extra ? <span className="sl-v3-inline-actions">{extra}</span> : null}
          </SettingsV3Field>
        );
      })}
    </div>
  );
}

export function SettingsV3FieldControl({
  field,
  value,
  onChange,
  disabled = false,
}: {
  field: SettingsV3Field;
  value: string | boolean | undefined;
  onChange: (field: SettingsV3Field, value: string | boolean) => void;
  disabled?: boolean;
}) {
  const label = field.ariaLabel ?? field.label;
  switch (field.kind) {
    case 'num':
      return (
        <span className="sl-v3-ctl">
          <Input
            className="ui-input sl-v3-num-input"
            type="text"
            inputMode={field.inputMode ?? 'numeric'}
            aria-label={label}
            value={String(value ?? '')}
            disabled={disabled}
            onChange={(event) => onChange(field, event.target.value)}
          />
          {field.suffix ? <span className="sl-v3-unit">{field.suffix}</span> : null}
        </span>
      );
    case 'text':
      return (
        <Input
          className="ui-input sl-v3-text-input"
          type="text"
          aria-label={label}
          value={String(value ?? '')}
          disabled={disabled}
          onChange={(event) => onChange(field, event.target.value)}
        />
      );
    case 'password':
      return (
        <Input
          className="ui-input sl-v3-text-input sl-v3-password-input"
          type="password"
          aria-label={label}
          placeholder={field.placeholder}
          value={String(value ?? '')}
          disabled={disabled}
          onChange={(event) => onChange(field, event.target.value)}
        />
      );
    case 'toggle':
      return (
        <Switch
          checked={Boolean(value)}
          label={label}
          disabled={disabled}
          onChange={(checked) => onChange(field, checked)}
        />
      );
    case 'seg':
      return (
        <SegmentedControl
          value={String(value ?? '')}
          ariaLabel={label}
          options={(field.options ?? []).map((option) => ({
            value: option.value,
            label: option.label,
          }))}
          onChange={(next) => onChange(field, next)}
        />
      );
    case 'select':
      return (
        <SelectMenu
          value={String(value ?? '')}
          options={field.options ?? []}
          ariaLabel={label}
          disabled={disabled}
          onChange={(next) => onChange(field, next)}
        />
      );
    case 'time':
      return (
        <TimePicker
          value={String(value ?? '')}
          ariaLabel={label}
          disabled={disabled}
          onChange={(next) => onChange(field, next)}
        />
      );
    default:
      return null;
  }
}
