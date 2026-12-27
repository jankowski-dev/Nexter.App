import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Drawer } from '@/components/ui/drawer';
import { InlineStatus } from '@/components/ui/inline-status';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import type {
  HealthMeasurement,
  HealthMeasurementUpdateRequest,
  HealthMeasurementUpsertRequest,
  HealthProfile,
  HealthProfileUpdateRequest,
} from '@nexter/contracts';
import { useState, type FormEvent } from 'react';
import { fmtDayShort, isValidIsoDate } from './health-dates';
import { decimalInput, formatNumber, parseDecimal } from './health-format';
import { HealthIcon } from './health-icons';

const CIRC_FIELDS = [
  { key: 'waistCm', label: 'Талия, см' },
  { key: 'chestCm', label: 'Грудь, см' },
  { key: 'hipsCm', label: 'Бёдра, см' },
  { key: 'armCm', label: 'Плечо, см' },
] as const;

type CircKey = (typeof CIRC_FIELDS)[number]['key'];

export interface MeasurementDraft {
  date: string;
  weightKg: string;
  sleepHours: string;
  waistCm: string;
  chestCm: string;
  hipsCm: string;
  armCm: string;
  note: string;
}

export type MeasurementSubmit =
  | { mode: 'put'; date: string; body: HealthMeasurementUpsertRequest }
  | { mode: 'patch'; originalDate: string; body: HealthMeasurementUpdateRequest };

export function emptyMeasurementDraft(today: string): MeasurementDraft {
  return {
    date: today,
    weightKg: '',
    sleepHours: '',
    waistCm: '',
    chestCm: '',
    hipsCm: '',
    armCm: '',
    note: '',
  };
}

export function measurementToDraft(record: HealthMeasurement): MeasurementDraft {
  return {
    date: record.date,
    weightKg: decimalInput(record.weightKg),
    sleepHours: decimalInput(record.sleepHours),
    waistCm: decimalInput(record.waistCm),
    chestCm: decimalInput(record.chestCm),
    hipsCm: decimalInput(record.hipsCm),
    armCm: decimalInput(record.armCm),
    note: record.note ?? '',
  };
}

function validateMeasurementDraft(
  draft: MeasurementDraft,
  today: string,
):
  | { error: string }
  | {
      error: null;
      weightKg: number;
      values: Partial<Record<CircKey | 'sleepHours', number | null>>;
    } {
  if (!draft.date || !isValidIsoDate(draft.date)) {
    return { error: 'Укажите корректную дату замера.' };
  }
  if (draft.date > today) {
    return { error: 'Дата замера не может быть позже сегодняшней.' };
  }
  const weightKg = parseDecimal(draft.weightKg);
  if (weightKg === null || Number.isNaN(weightKg)) {
    return { error: 'Укажите вес числом.' };
  }
  if (weightKg < 20 || weightKg > 400) {
    return { error: 'Вес должен быть от 20 до 400 кг.' };
  }

  const values: Partial<Record<CircKey | 'sleepHours', number | null>> = {};

  const sleep = parseDecimal(draft.sleepHours);
  if (sleep !== null) {
    if (Number.isNaN(sleep)) return { error: 'Сон должен быть числом.' };
    if (sleep < 0 || sleep > 24) return { error: 'Сон должен быть от 0 до 24 часов.' };
    values.sleepHours = sleep;
  }

  for (const field of CIRC_FIELDS) {
    const parsed = parseDecimal(draft[field.key]);
    if (parsed === null) continue;
    if (Number.isNaN(parsed)) return { error: `${field.label}: укажите число.` };
    if (parsed <= 0 || parsed > 300) {
      return { error: `${field.label}: значение должно быть больше 0 и не более 300.` };
    }
    values[field.key] = parsed;
  }

  if (draft.note.trim().length > 1000) {
    return { error: 'Заметка не должна превышать 1000 символов.' };
  }

  return { error: null, weightKg, values };
}

export function buildMeasurementSubmit(
  draft: MeasurementDraft,
  original: HealthMeasurement | null,
  selectedExisting: HealthMeasurement | null,
  today: string,
): { error: string } | { error: null; submit: MeasurementSubmit } {
  const validated = validateMeasurementDraft(draft, today);
  if (validated.error !== null) return { error: validated.error };

  const originalDate = original?.date ?? null;
  const note = draft.note.trim();

  if (originalDate && draft.date !== originalDate) {
    // Move to another date: omit blank optional fields so the existing target/source values survive.
    const body: HealthMeasurementUpdateRequest = {
      date: draft.date,
      weightKg: validated.weightKg,
    };
    if (validated.values.sleepHours !== undefined) body.sleepHours = validated.values.sleepHours;
    for (const field of CIRC_FIELDS) {
      const value = validated.values[field.key];
      if (value !== undefined) body[field.key] = value;
    }
    if (note) body.note = note;
    return { error: null, submit: { mode: 'patch', originalDate, body } };
  }

  const body: HealthMeasurementUpsertRequest = { weightKg: validated.weightKg };
  const sleep = validated.values.sleepHours;
  if (original) {
    // Editing a stored measurement: a blank optional field is an explicit clear
    // (`null`), while the API keeps omitted fields unchanged.
    body.sleepHours = sleep !== undefined ? sleep : null;
    for (const field of CIRC_FIELDS) {
      const value = validated.values[field.key];
      body[field.key] = value !== undefined ? value : null;
    }
    body.note = note ? note : null;
  } else {
    // New measurement on an occupied date: blank fields preserve the target values.
    body.sleepHours = sleep !== undefined ? sleep : (selectedExisting?.sleepHours ?? null);
    for (const field of CIRC_FIELDS) {
      const value = validated.values[field.key];
      body[field.key] = value !== undefined ? value : (selectedExisting?.[field.key] ?? null);
    }
    body.note = note ? note : (selectedExisting?.note ?? null);
  }
  return { error: null, submit: { mode: 'put', date: draft.date, body } };
}

export function MeasurementDrawer({
  open,
  keyId,
  today,
  initialDate,
  existing,
  lookupByDate,
  busy,
  serverError,
  onClose,
  onSubmit,
}: {
  open: boolean;
  keyId: string;
  today: string;
  initialDate: string;
  existing: HealthMeasurement | null;
  lookupByDate: (date: string) => HealthMeasurement | null;
  busy: boolean;
  serverError: string | null;
  onClose: () => void;
  onSubmit: (submit: MeasurementSubmit) => void;
}) {
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={existing ? `Изменить замер · ${fmtDayShort(existing.date)}` : 'Добавить замер'}
      description="Здоровье · замеры тела"
      size="md"
      panelClassName="health-drawer health-drawer--narrow"
      bodyClassName="health-drawer-body"
      footer={null}
    >
      <MeasurementForm
        key={keyId}
        today={today}
        initialDate={initialDate}
        existing={existing}
        lookupByDate={lookupByDate}
        busy={busy}
        serverError={serverError}
        onCancel={onClose}
        onSubmit={onSubmit}
      />
    </Drawer>
  );
}

function MeasurementForm({
  today,
  initialDate,
  existing,
  lookupByDate,
  busy,
  serverError,
  onCancel,
  onSubmit,
}: {
  today: string;
  initialDate: string;
  existing: HealthMeasurement | null;
  lookupByDate: (date: string) => HealthMeasurement | null;
  busy: boolean;
  serverError: string | null;
  onCancel: () => void;
  onSubmit: (submit: MeasurementSubmit) => void;
}) {
  const [draft, setDraft] = useState<MeasurementDraft>(() =>
    existing
      ? measurementToDraft(existing)
      : { ...emptyMeasurementDraft(today), date: initialDate || today },
  );
  const [localError, setLocalError] = useState<string | null>(null);

  function patch(next: Partial<MeasurementDraft>): void {
    setDraft((current) => ({ ...current, ...next }));
    setLocalError(null);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    const result = buildMeasurementSubmit(draft, existing, lookupByDate(draft.date), today);
    if (result.error !== null) {
      setLocalError(result.error);
      return;
    }
    onSubmit(result.submit);
  }

  const shownError = localError ?? serverError;
  const overwriteWarning =
    Boolean(lookupByDate(draft.date)) && (!existing || existing.date !== draft.date);

  return (
    <form className="health-form" onSubmit={submit} noValidate>
      <div className="health-form-grid health-form-grid--2">
        <div className="health-field">
          <span>Дата</span>
          <DatePicker
            value={draft.date}
            onChange={(value) => patch({ date: value || today })}
            label="Дата замера"
            max={today}
          />
        </div>
        <label className="health-field">
          <span>Вес, кг *</span>
          <Input
            value={draft.weightKg}
            onChange={(event) => patch({ weightKg: event.target.value })}
            placeholder="82,6"
            inputMode="decimal"
            aria-label="Вес, кг"
            autoFocus
          />
        </label>
      </div>

      <div className="health-form-grid health-form-grid--2">
        <label className="health-field">
          <span>Сон, ч</span>
          <Input
            value={draft.sleepHours}
            onChange={(event) => patch({ sleepHours: event.target.value })}
            placeholder="7,4"
            inputMode="decimal"
            aria-label="Сон, часов"
          />
        </label>
        {CIRC_FIELDS.map((field) => (
          <label className="health-field" key={field.key}>
            <span>{field.label}</span>
            <Input
              value={draft[field.key]}
              onChange={(event) => patch({ [field.key]: event.target.value })}
              placeholder={
                field.key === 'waistCm'
                  ? '90'
                  : field.key === 'chestCm'
                    ? '101'
                    : field.key === 'hipsCm'
                      ? '99'
                      : '35'
              }
              inputMode="decimal"
              aria-label={field.label}
            />
          </label>
        ))}
      </div>

      <label className="health-field">
        <span>Заметка</span>
        <Textarea
          rows={2}
          value={draft.note}
          onChange={(event) => patch({ note: event.target.value })}
          placeholder="Необязательно: самочувствие, контекст замера"
          aria-label="Заметка к замеру"
        />
      </label>

      {overwriteWarning ? (
        <InlineStatus tone="warning">
          На выбранную дату уже есть замер — сохранение обновит его.
        </InlineStatus>
      ) : null}

      {shownError ? (
        <div role="alert">
          <InlineStatus tone="danger">{shownError}</InlineStatus>
        </div>
      ) : null}

      <div className="health-soft-note">
        <HealthIcon name="info" className="h-4 w-4" />
        <span>
          {existing
            ? 'Пустые поля сна, обхватов и заметки будут очищены у сохранённого замера.'
            : overwriteWarning
              ? 'Если замер на эту дату уже есть, он обновится. Пустые поля сна и обхватов сохранят его прежние значения.'
              : 'Поля сна, обхватов и заметки необязательны.'}
        </span>
      </div>

      <div className="health-drawer-footer health-drawer-footer--form">
        <Button variant="ghost" disabled={busy} onClick={onCancel}>
          Отмена
        </Button>
        <Button variant="primary" type="submit" disabled={busy}>
          <HealthIcon name="check" />
          {busy ? 'Сохраняю…' : 'Сохранить замер'}
        </Button>
      </div>
    </form>
  );
}

interface GoalField {
  key:
    | 'kcal'
    | 'proteinG'
    | 'fatG'
    | 'carbsG'
    | 'sleepHours'
    | 'weightGoalKg'
    | 'startWeightKg'
    | 'waterMl';
  label: string;
  suffix: string;
  integer: boolean;
  min: number;
  max: number;
  nullable?: boolean;
  hint?: string;
}

const GOAL_FIELDS: readonly GoalField[] = [
  { key: 'kcal', label: 'Калории', suffix: 'ккал', integer: true, min: 500, max: 20_000 },
  { key: 'proteinG', label: 'Белки', suffix: 'г', integer: true, min: 0, max: 1000 },
  { key: 'fatG', label: 'Жиры', suffix: 'г', integer: true, min: 0, max: 1000 },
  { key: 'carbsG', label: 'Углеводы', suffix: 'г', integer: true, min: 0, max: 1000 },
  { key: 'sleepHours', label: 'Сон', suffix: 'ч', integer: false, min: 0, max: 24 },
  { key: 'weightGoalKg', label: 'Целевой вес', suffix: 'кг', integer: false, min: 20, max: 400 },
  {
    key: 'startWeightKg',
    label: 'Стартовый вес',
    suffix: 'кг',
    integer: false,
    min: 20,
    max: 400,
    nullable: true,
    hint: 'Необязательно: от него считается прогресс к цели.',
  },
  { key: 'waterMl', label: 'Вода', suffix: 'мл', integer: true, min: 0, max: 20_000 },
];

export function GoalsDrawer({
  open,
  profile,
  busy,
  serverError,
  onClose,
  onSubmit,
}: {
  open: boolean;
  profile: HealthProfile | null;
  busy: boolean;
  serverError: string | null;
  onClose: () => void;
  onSubmit: (body: HealthProfileUpdateRequest) => void;
}) {
  const [draft, setDraft] = useState<Record<GoalField['key'], string>>(() => goalsDraft(profile));
  const [localError, setLocalError] = useState<string | null>(null);

  function patch(key: GoalField['key'], value: string): void {
    setDraft((current) => ({ ...current, [key]: value }));
    setLocalError(null);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    const body: HealthProfileUpdateRequest = {};
    for (const field of GOAL_FIELDS) {
      const raw = draft[field.key].trim();
      if (!raw) {
        if (field.nullable) {
          (body as Record<string, number | null>)[field.key] = null;
          continue;
        }
        setLocalError(`Укажите значение: ${field.label.toLowerCase()}.`);
        return;
      }
      const parsed = parseDecimal(raw);
      if (parsed === null || Number.isNaN(parsed)) {
        setLocalError(`${field.label}: укажите число.`);
        return;
      }
      if (field.integer && !Number.isInteger(parsed)) {
        setLocalError(`${field.label}: нужно целое число.`);
        return;
      }
      if (parsed < field.min || parsed > field.max) {
        setLocalError(
          `${field.label}: значение должно быть от ${formatNumber(field.min, 0)} до ${formatNumber(field.max, 0)} ${field.suffix}.`,
        );
        return;
      }
      (body as Record<string, number | null>)[field.key] = parsed;
    }
    if (Object.keys(body).length === 0) {
      setLocalError('Нет изменений для сохранения.');
      return;
    }
    onSubmit(body);
  }

  const shownError = localError ?? serverError;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Цели и ориентиры"
      description="Здоровье · профиль"
      size="md"
      panelClassName="health-drawer health-drawer--narrow"
      bodyClassName="health-drawer-body"
    >
      {!profile ? (
        <div className="health-empty-inline">
          <b>Профиль не загружен</b>
          <span>Попробуйте открыть форму ещё раз после загрузки статистики.</span>
        </div>
      ) : (
        <form className="health-form" onSubmit={submit} noValidate>
          <div className="health-soft-note">
            <HealthIcon name="target" className="h-4 w-4" />
            <span>
              Цели используются для прогресса веса, сна и средних показателей питания в статистике.
              Это ориентиры, а не медицинские рекомендации.
            </span>
          </div>

          <div className="health-form-grid health-form-grid--2">
            {GOAL_FIELDS.map((field) => (
              <label className="health-field" key={field.key}>
                <span>
                  {field.label}, {field.suffix}
                  {field.nullable ? ' · необязательно' : ''}
                </span>
                <Input
                  value={draft[field.key]}
                  onChange={(event) => patch(field.key, event.target.value)}
                  placeholder={field.nullable ? 'Не задан' : undefined}
                  inputMode={field.integer ? 'numeric' : 'decimal'}
                  aria-label={`${field.label}, ${field.suffix}`}
                />
                {field.hint ? <small className="health-field-hint">{field.hint}</small> : null}
              </label>
            ))}
          </div>

          {shownError ? (
            <div role="alert">
              <InlineStatus tone="danger">{shownError}</InlineStatus>
            </div>
          ) : null}

          <div className="health-drawer-footer health-drawer-footer--form">
            <Button variant="ghost" disabled={busy} onClick={onClose}>
              Отмена
            </Button>
            <Button variant="primary" type="submit" disabled={busy}>
              <HealthIcon name="check" />
              {busy ? 'Сохраняю…' : 'Сохранить цели'}
            </Button>
          </div>
        </form>
      )}
    </Drawer>
  );
}

export function goalsDraft(profile: HealthProfile | null): Record<GoalField['key'], string> {
  const source = profile ?? {
    kcal: 2300,
    proteinG: 160,
    fatG: 75,
    carbsG: 240,
    sleepHours: 7.5,
    weightGoalKg: 82,
    startWeightKg: null,
    waterMl: 2000,
  };
  return {
    kcal: String(source.kcal),
    proteinG: String(source.proteinG),
    fatG: String(source.fatG),
    carbsG: String(source.carbsG),
    sleepHours: decimalInput(source.sleepHours),
    weightGoalKg: decimalInput(source.weightGoalKg),
    startWeightKg: source.startWeightKg === null ? '' : decimalInput(source.startWeightKg),
    waterMl: String(source.waterMl),
  };
}
