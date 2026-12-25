import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import type { FinanceCategory, FinanceCategoryKind } from '@nexter/contracts';
import { createFinanceCategory, updateFinanceCategory } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { SIGNAL_CATEGORY_MODAL_HINT } from './signal-finance-helpers';
import {
  SIGNAL_CATEGORY_COLORS,
  SIGNAL_CATEGORY_ICONS,
  SignalError,
  SignalIcon,
  SignalModalFooter,
  SignalModalHead,
  SignalOverlay,
  isSignalIconName,
  signalCategoryColorValue,
  signalCategoryHex,
  useSignalModal,
  type SignalIconName,
} from './signal-finance-shared';

export function SignalFinanceCategoryModal({
  category,
  kind: initialKind = 'expense',
  categories = [],
  accountName = 'Основная карта',
  zIndex = 60,
  onClose,
  onSaved,
  onCreated,
}: {
  category?: FinanceCategory;
  kind?: FinanceCategoryKind;
  categories?: FinanceCategory[];
  accountName?: string;
  zIndex?: number;
  onClose: () => void;
  onSaved: () => void;
  onCreated?: (category: FinanceCategory) => void;
}) {
  const isEdit = Boolean(category);
  const [kind, setKind] = useState<'expense' | 'income'>(
    category?.kind === 'income'
      ? 'income'
      : category?.kind === 'expense'
        ? 'expense'
        : initialKind === 'income'
          ? 'income'
          : 'expense',
  );
  const [name, setName] = useState(category?.name ?? '');
  const [icon, setIcon] = useState<SignalIconName>(
    isEdit ? (category?.icon && isSignalIconName(category.icon) ? category.icon : 'grid') : 'cart',
  );
  const [color, setColor] = useState(
    isEdit
      ? signalCategoryColorValue(category?.color ?? null, 0)
      : SIGNAL_CATEGORY_COLORS[0]!.value,
  );
  const [archived, setArchived] = useState(Boolean(category?.archivedAt));
  const [touched, setTouched] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  useSignalModal(onClose);

  const trimmedName = name.trim();
  const duplicate =
    trimmedName.length > 0 &&
    categories.some(
      (item) =>
        item.kind === kind &&
        item.id !== category?.id &&
        item.name.toLowerCase() === trimmedName.toLowerCase(),
    );
  const nameError = !trimmedName
    ? 'Введите название категории'
    : duplicate
      ? 'Категория с таким названием уже есть'
      : null;
  const hex = signalCategoryHex(color, 0);

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (category) {
        return updateFinanceCategory(category.id, {
          name: trimmedName,
          color,
          icon,
          archived,
        });
      }
      return createFinanceCategory({
        name: trimmedName,
        kind,
        color,
        icon,
      });
    },
    onSuccess: (saved) => {
      onSaved();
      if (!category) onCreated?.(saved);
      onClose();
    },
    onError: (error) => {
      setApiError(toRussianError(error, 'Не удалось сохранить категорию'));
    },
  });

  function submit(): void {
    setTouched(true);
    if (nameError) return;
    setApiError(null);
    saveMutation.mutate();
  }

  const title = isEdit ? 'Изменить категорию' : 'Новая категория';

  return (
    <SignalOverlay onClose={onClose} zIndex={zIndex}>
      <div
        className="modal size-700 fin-modal fin-category-modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        data-modal-type="category"
      >
        <SignalModalHead
          title={title}
          identity={
            <span className="m-cat-icon lg" style={{ '--c': hex } as CSSProperties}>
              <SignalIcon name={icon} size={20} />
            </span>
          }
          onClose={onClose}
        />
        <div className="modal-body pad">
          <div className="m-body-grid cat-grid">
            <div className="m-form-col">
              <section className="m-section fin-cat-section" style={{ margin: 0 }}>
                {isEdit ? (
                  <div className="m-seg lg">
                    <button type="button" className="active" disabled>
                      {kind === 'income' ? 'Доход' : 'Расход'}
                    </button>
                  </div>
                ) : (
                  <div className="m-seg lg">
                    {(
                      [
                        ['expense', 'Расход'],
                        ['income', 'Доход'],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        className={kind === value ? 'active' : ''}
                        aria-pressed={kind === value}
                        onClick={() => {
                          setKind(value);
                          setTouched(false);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </section>
              <section className="m-section fin-cat-section">
                <label className="m-field">
                  <input
                    className={touched && nameError ? 'm-input has-error' : 'm-input'}
                    type="text"
                    autoComplete="off"
                    spellCheck={false}
                    value={name}
                    placeholder="Например, Подписки"
                    aria-label="Название категории"
                    maxLength={60}
                    autoFocus
                    onChange={(event) => {
                      setName(event.target.value);
                      setTouched(true);
                    }}
                    onBlur={() => setTouched(true)}
                  />
                  {touched && nameError ? <span className="m-error">{nameError}</span> : null}
                </label>
              </section>
              <section className="m-section fin-cat-section">
                <div className="m-field-label">Иконка</div>
                <div className="m-icon-grid">
                  {SIGNAL_CATEGORY_ICONS.map((iconName) => (
                    <button
                      key={iconName}
                      type="button"
                      className={icon === iconName ? 'm-icon-tile active' : 'm-icon-tile'}
                      aria-label={`Иконка ${iconName}`}
                      aria-pressed={icon === iconName}
                      onClick={() => setIcon(iconName)}
                    >
                      <SignalIcon name={iconName} size={18} />
                    </button>
                  ))}
                </div>
              </section>
              <section className="m-section fin-cat-section">
                <div className="m-field-label">Цвет</div>
                <div className="m-color-row">
                  {SIGNAL_CATEGORY_COLORS.map((swatch) => (
                    <button
                      key={swatch.value}
                      type="button"
                      className={
                        color === swatch.value ? 'm-color-swatch active' : 'm-color-swatch'
                      }
                      style={{ background: swatch.hex }}
                      aria-label={`Цвет ${swatch.hex}`}
                      aria-pressed={color === swatch.value}
                      onClick={() => setColor(swatch.value)}
                    >
                      {color === swatch.value ? <SignalIcon name="check" size={12} /> : null}
                    </button>
                  ))}
                </div>
              </section>
              {isEdit ? (
                <section className="m-section fin-cat-section">
                  <div className="m-switch-row">
                    <span className="m-field-label" style={{ margin: 0 }}>
                      Активность категории
                    </span>
                    <button
                      type="button"
                      className="switch"
                      role="switch"
                      aria-checked={!archived}
                      aria-label="Категория активна"
                      onClick={() => setArchived((value) => !value)}
                    >
                      <i />
                    </button>
                  </div>
                </section>
              ) : null}
              <SignalError error={apiError} />
            </div>
            <aside className="ticket-summary cat-preview-panel">
              <div className="summary-title">Предпросмотр</div>
              <div className="cat-live-preview">
                <span className="m-cat-icon xl" style={{ '--c': hex } as CSSProperties}>
                  <SignalIcon name={icon} size={26} />
                </span>
                <div>
                  <b>{trimmedName || 'Новая категория'}</b>
                  <small>
                    {kind === 'income' ? 'Доход' : 'Расход'}
                    {isEdit && archived ? ' · в архиве' : ''}
                  </small>
                </div>
              </div>
              <div className="summary-block">
                <div className="m-block-title">Так это выглядит в журнале</div>
                <div className="op-row cat-preview-row">
                  <span
                    className={`op-ic ${kind === 'income' ? 'income' : 'expense'}`}
                    style={{
                      background: `color-mix(in srgb, ${hex} 16%, white)`,
                      color: hex,
                    }}
                  >
                    <SignalIcon name={icon} size={14} />
                  </span>
                  <span className="op-main">
                    <b>{trimmedName || 'Название категории'}</b>
                    <small>
                      {kind === 'income' ? 'Доход' : 'Расход'} · {accountName} · Сегодня
                    </small>
                  </span>
                  <span className={`op-val ${kind === 'income' ? 'pos' : 'neg'}`}>
                    {kind === 'income' ? '+620,00' : '−120,00'} BYN
                  </span>
                </div>
              </div>
            </aside>
          </div>
        </div>
        <SignalModalFooter
          note={SIGNAL_CATEGORY_MODAL_HINT}
          onClose={onClose}
          onSubmit={submit}
          submitLabel={isEdit ? 'Сохранить категорию' : 'Создать категорию'}
          saving={saveMutation.isPending}
          disabled={Boolean(nameError)}
        />
      </div>
    </SignalOverlay>
  );
}
