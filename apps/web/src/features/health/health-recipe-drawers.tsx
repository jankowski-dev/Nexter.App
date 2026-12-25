import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Drawer } from '@/components/ui/drawer';
import { FilterTabs } from '@/components/ui/filter-tabs';
import { InlineStatus } from '@/components/ui/inline-status';
import { Input } from '@/components/ui/input';
import { useMemo, useState } from 'react';
import type { HealthCatalog, HealthMealSlot, HealthRecipe } from '@nexter/contracts';
import { formatNumber, plural } from './health-format';
import { fmtDayShort } from './health-dates';
import { HealthEmptyInline } from './health-ui';
import { HealthIcon } from './health-icons';
import { cn } from '@/lib/utils';

export function recipeMacroText(recipe: HealthRecipe): string {
  return `${recipe.timeMin} мин · ${formatNumber(recipe.kcal, 0)} ккал · Б ${formatNumber(recipe.proteinG, 0)} · Ж ${formatNumber(recipe.fatG, 0)} · У ${formatNumber(recipe.carbsG, 0)}`;
}

export function RecipeLibraryDrawer({
  open,
  swapSlot,
  catalog,
  currentRecipeId,
  pickingRecipeId,
  busy,
  error,
  onClearError,
  onClose,
  onOpenRecipe,
  onPickRecipe,
}: {
  open: boolean;
  swapSlot: HealthMealSlot | null;
  catalog: HealthCatalog | null;
  currentRecipeId: string | null;
  pickingRecipeId: string | null;
  busy: boolean;
  error: string | null;
  onClearError: () => void;
  onClose: () => void;
  onOpenRecipe: (recipeId: string) => void;
  onPickRecipe: (recipe: HealthRecipe) => void;
}) {
  const [query, setQuery] = useState('');
  const [slotFilter, setSlotFilter] = useState<'all' | HealthMealSlot>('all');
  const [tagFilter, setTagFilter] = useState('all');

  const slotLabel = (slot: HealthMealSlot): string =>
    catalog?.mealSlots.find((item) => item.id === slot)?.label ?? slot;

  const tags = useMemo(() => {
    const unique = new Set<string>();
    (catalog?.recipes ?? []).forEach((recipe) => recipe.tags.forEach((tag) => unique.add(tag)));
    return Array.from(unique);
  }, [catalog]);

  const recipes = catalog?.recipes ?? [];
  const filtered = recipes.filter((recipe) => {
    if (swapSlot) {
      if (recipe.slot !== swapSlot) return false;
    } else if (slotFilter !== 'all' && recipe.slot !== slotFilter) {
      return false;
    }
    if (tagFilter !== 'all' && !recipe.tags.includes(tagFilter)) return false;
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    const haystack = `${recipe.title} ${recipe.tags.join(' ')} ${recipe.ingredients
      .map((item) => item.name)
      .join(' ')}`.toLowerCase();
    return haystack.includes(needle);
  });

  const slotOptions = [
    { value: 'all' as const, label: 'Все' },
    ...(catalog?.mealSlots.map((slot) => ({ value: slot.id, label: slot.label })) ?? []),
  ];
  const tagOptions = [
    { value: 'all', label: 'Все теги' },
    ...tags.map((tag) => ({ value: tag, label: tag })),
  ];

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={swapSlot ? `Заменить: ${slotLabel(swapSlot)}` : 'Все рецепты'}
      description={swapSlot ? 'Замена блюда' : 'Библиотека рецептов'}
      size="md"
      panelClassName="health-drawer"
      bodyClassName="health-drawer-body"
      footer={
        <span className="health-drawer-count">
          {filtered.length} {plural(filtered.length, 'рецепт', 'рецепта', 'рецептов')}
          {swapSlot ? ` · ${slotLabel(swapSlot)}` : ''}
        </span>
      }
    >
      {error ? <InlineStatus tone="danger">{error}</InlineStatus> : null}
      <div className="health-drawer-tools">
        <div className="health-search-wrap">
          <HealthIcon name="search" className="health-search-icon" />
          <Input
            type="search"
            value={query}
            onChange={(event) => {
              onClearError();
              setQuery(event.target.value);
            }}
            placeholder="Поиск по рецептам и ингредиентам"
            aria-label="Поиск по рецептам"
            className="ui2-icon-input"
          />
        </div>
        {swapSlot ? null : (
          <FilterTabs
            value={slotFilter}
            options={slotOptions}
            onChange={(value) => {
              onClearError();
              setSlotFilter(value);
            }}
            ariaLabel="Слот приёма пищи"
          />
        )}
        <FilterTabs
          value={tagFilter}
          options={tagOptions}
          onChange={(value) => {
            onClearError();
            setTagFilter(value);
          }}
          ariaLabel="Теги рецептов"
        />
      </div>

      {filtered.length === 0 ? (
        <HealthEmptyInline
          icon="search"
          title="Рецепты не найдены"
          description="Измените поисковый запрос, слот или тег."
        />
      ) : (
        <div className="health-lib-list">
          {filtered.map((recipe) => {
            const isCurrent = swapSlot !== null && recipe.id === currentRecipeId;
            const picking = pickingRecipeId === recipe.id;
            return (
              <div
                key={recipe.id}
                className={cn('health-lib-row', isCurrent && 'is-current')}
                data-recipe-id={recipe.id}
              >
                <button
                  type="button"
                  className="health-lib-main"
                  disabled={busy}
                  aria-label={`Открыть рецепт ${recipe.title}`}
                  onClick={() => onOpenRecipe(recipe.id)}
                >
                  <span className="health-lib-title-row">
                    <span className="health-lib-title">{recipe.title}</span>
                    <Badge tone="info">{slotLabel(recipe.slot)}</Badge>
                    {isCurrent ? <Badge>Текущее</Badge> : null}
                  </span>
                  <span className="health-lib-meta">{recipeMacroText(recipe)}</span>
                  <span className="health-tag-row">
                    {recipe.tags.slice(0, 4).map((tag) => (
                      <span key={tag} className="health-tag">
                        {tag}
                      </span>
                    ))}
                  </span>
                </button>
                <div className="health-lib-side">
                  {swapSlot ? (
                    <Button
                      variant={isCurrent ? 'secondary' : 'primary'}
                      disabled={isCurrent || busy}
                      onClick={() => onPickRecipe(recipe)}
                    >
                      {isCurrent ? 'Выбрано' : picking ? 'Выбираю…' : 'Выбрать'}
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => onPickRecipe(recipe)}
                    >
                      {picking ? 'Сохраняю…' : 'В план'}
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Drawer>
  );
}

export function RecipeDrawer({
  open,
  recipe,
  slotLabel,
  date,
  backToLibrary,
  busy,
  error,
  onClose,
  onBackToLibrary,
  onPutInPlan,
}: {
  open: boolean;
  recipe: HealthRecipe | null;
  slotLabel: string;
  date: string;
  backToLibrary: boolean;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onBackToLibrary: () => void;
  onPutInPlan: (recipe: HealthRecipe) => void;
}) {
  const footer = recipe ? (
    <div className="health-drawer-footer">
      {backToLibrary ? (
        <Button variant="ghost" disabled={busy} onClick={onBackToLibrary}>
          <HealthIcon name="chevronLeft" />К рецептам
        </Button>
      ) : null}
      <span className="health-foot-spacer" />
      <Button variant="primary" disabled={busy} onClick={() => onPutInPlan(recipe)}>
        <HealthIcon name="plus" />
        {busy ? 'Сохраняю…' : 'Поставить в план'}
      </Button>
    </div>
  ) : undefined;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      title={recipe ? recipe.title : 'Рецепт не найден'}
      description={recipe ? `Рецепт · ${slotLabel}` : 'Рецепт'}
      size="md"
      panelClassName="health-drawer"
      bodyClassName="health-drawer-body"
      footer={footer}
    >
      {error ? <InlineStatus tone="danger">{error}</InlineStatus> : null}
      {!recipe ? (
        <HealthEmptyInline title="Рецепт не найден" description="Рецепт отсутствует в каталоге." />
      ) : (
        <>
          <div className="health-meta-grid health-meta-grid--5">
            <div className="health-meta-tile">
              <span>
                <HealthIcon name="clock" className="h-3.5 w-3.5" /> Время
              </span>
              <b>{formatNumber(recipe.timeMin, 0)} мин</b>
            </div>
            <div className="health-meta-tile">
              <span>
                <HealthIcon name="flame" className="h-3.5 w-3.5" /> Калории
              </span>
              <b>{formatNumber(recipe.kcal, 0)} ккал</b>
            </div>
            <div className="health-meta-tile">
              <span>Белки</span>
              <b>{formatNumber(recipe.proteinG, 0)} г</b>
            </div>
            <div className="health-meta-tile">
              <span>Жиры</span>
              <b>{formatNumber(recipe.fatG, 0)} г</b>
            </div>
            <div className="health-meta-tile">
              <span>Углеводы</span>
              <b>{formatNumber(recipe.carbsG, 0)} г</b>
            </div>
          </div>

          <div className="health-tag-row">
            <Badge tone="info">{slotLabel}</Badge>
            {recipe.tags.map((tag) => (
              <span key={tag} className="health-tag">
                {tag}
              </span>
            ))}
          </div>

          <section className="health-drawer-section">
            <h3>Ингредиенты</h3>
            <ul className="health-ing-list">
              {recipe.ingredients.map((ingredient) => (
                <li key={`${ingredient.name}-${ingredient.qty}`}>
                  <span>{ingredient.name}</span>
                  <b>{ingredient.qty}</b>
                </li>
              ))}
            </ul>
          </section>

          <section className="health-drawer-section">
            <h3>Приготовление</h3>
            <ol className="health-step-list">
              {recipe.steps.map((step, index) => (
                <li key={`${index}-${step}`}>
                  <span className="health-step-num">{index + 1}</span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>
          </section>

          <div className="health-soft-note">
            <HealthIcon name="info" className="h-4 w-4" />
            <span>
              Рецепт для плана на {fmtDayShort(date)}. Не является медицинской рекомендацией.
            </span>
          </div>
        </>
      )}
    </Drawer>
  );
}
