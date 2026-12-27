import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { toRussianError } from '@/lib/error-messages';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import type {
  HealthMealPlanDay,
  HealthMealSlot,
  HealthMealSlotPatchRequest,
  HealthMealStatus,
} from '@nexter/contracts';
import {
  fetchHealthCatalog,
  fetchHealthMealPlanDay,
  fetchHealthProfile,
  patchHealthMealSlot,
  rerollHealthMealPlanDay,
  rerollHealthMealSlot,
} from './health-api';
import { formatNumber, percent, plural } from './health-format';
import { HealthIcon } from './health-icons';
import { healthKeys } from './health-queries';
import { RecipeDrawer, RecipeLibraryDrawer, recipeMacroText } from './health-recipe-drawers';
import {
  HealthDayNav,
  HealthNotice,
  HealthProgress,
  MEAL_SLOT_ICON,
  MEAL_SLOT_TONE,
  MEAL_STATUS_LABEL,
  useHealthNotice,
} from './health-ui';
import { HealthSectionFrame } from './health-frame';
import { fmtDateDots } from './health-dates';
import { useHealthDaySelection, useHealthToday } from './health-today';
import { cn } from '@/lib/utils';

type NutritionDrawer =
  | { type: 'library'; swapSlot: HealthMealSlot | null }
  | { type: 'recipe'; recipeId: string; backToLibrary: boolean; swapSlot: HealthMealSlot | null }
  | null;

function emptyTotals(): { kcal: number; proteinG: number; fatG: number; carbsG: number } {
  return { kcal: 0, proteinG: 0, fatG: 0, carbsG: 0 };
}

function addRecipeTotals(
  target: { kcal: number; proteinG: number; fatG: number; carbsG: number },
  recipe: { kcal: number; proteinG: number; fatG: number; carbsG: number },
): void {
  target.kcal += recipe.kcal;
  target.proteinG += recipe.proteinG;
  target.fatG += recipe.fatG;
  target.carbsG += recipe.carbsG;
}

export function HealthNutritionPage() {
  const queryClient = useQueryClient();
  const today = useHealthToday();
  const [date, setDate] = useHealthDaySelection();
  const [drawer, setDrawer] = useState<NutritionDrawer>(null);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const notice = useHealthNotice();

  const catalogQuery = useQuery({
    queryKey: healthKeys.catalog,
    queryFn: fetchHealthCatalog,
    staleTime: 5 * 60_000,
  });
  const profileQuery = useQuery({
    queryKey: healthKeys.profile,
    queryFn: fetchHealthProfile,
    staleTime: 30_000,
  });
  const dayQuery = useQuery({
    queryKey: healthKeys.nutritionDay(date),
    queryFn: () => fetchHealthMealPlanDay(date),
    placeholderData: (previous) => previous,
  });

  const catalog = catalogQuery.data ?? null;
  const profile = profileQuery.data ?? null;
  const day = dayQuery.data ?? null;

  const slotLabel = (slot: HealthMealSlot): string =>
    catalog?.mealSlots.find((item) => item.id === slot)?.label ?? slot;
  const recipeById = useMemo(
    () => new Map((catalog?.recipes ?? []).map((recipe) => [recipe.id, recipe])),
    [catalog],
  );

  function storeDay(next: HealthMealPlanDay): void {
    queryClient.setQueryData(healthKeys.nutritionDay(next.date), next);
    void queryClient.invalidateQueries({ queryKey: ['health', 'statistics'] });
  }

  const rerollDayMutation = useMutation({
    mutationFn: () => rerollHealthMealPlanDay(date),
    onSuccess: (next) => {
      storeDay(next);
      notice.showSuccess('День собран заново');
    },
    onError: (error) => notice.showError(toRussianError(error, 'Не удалось собрать день заново')),
  });

  const rerollSlotMutation = useMutation({
    mutationFn: (slot: HealthMealSlot) => rerollHealthMealSlot(date, slot),
    onSuccess: (next, slot) => {
      storeDay(next);
      const entry = next.entries.find((item) => item.slot === slot);
      const recipe = entry ? recipeById.get(entry.recipeId) : undefined;
      notice.showSuccess(`${slotLabel(slot)}: ${recipe?.title ?? 'блюдо обновлено'}`);
    },
    onError: (error) => notice.showError(toRussianError(error, 'Не удалось заменить блюдо')),
  });

  const patchSlotMutation = useMutation({
    mutationFn: (variables: { slot: HealthMealSlot; body: HealthMealSlotPatchRequest }) =>
      patchHealthMealSlot(date, variables.slot, variables.body),
    onSuccess: (next, variables) => {
      storeDay(next);
      const slot = variables.slot;
      if (variables.body.recipeId) {
        const recipe = recipeById.get(variables.body.recipeId);
        notice.showSuccess(
          `Поставлено в план: ${slotLabel(slot)}${recipe ? ` · ${recipe.title}` : ''}`,
        );
        setDrawerError(null);
        setDrawer(null);
      } else if (variables.body.status === 'done') {
        notice.showSuccess(`Готово: ${slotLabel(slot)}`);
      } else if (variables.body.status === 'skipped') {
        notice.showSuccess(`Пропущено: ${slotLabel(slot)}`);
      } else if (variables.body.status === 'planned') {
        notice.showSuccess(`${slotLabel(slot)} возвращено в план`);
      }
    },
    onError: (error) => {
      const message = toRussianError(error, 'Не удалось обновить приём пищи');
      if (drawer) setDrawerError(message);
      else notice.showError(message);
    },
  });

  const dayRerollPending = rerollDayMutation.isPending;
  const patchPending = patchSlotMutation.isPending;
  const pendingSlot = patchPending ? patchSlotMutation.variables?.slot : null;
  const pendingRerollSlot = rerollSlotMutation.isPending ? rerollSlotMutation.variables : null;
  const dayLocked = Boolean(
    day?.entries.some((entry) => entry.status === 'done' || entry.status === 'skipped'),
  );
  const isFuture = date > today;
  const pickingRecipeId =
    patchSlotMutation.isPending && patchSlotMutation.variables?.body.recipeId
      ? patchSlotMutation.variables.body.recipeId
      : null;

  const actions = (
    <Button
      variant="secondary"
      disabled={!catalog}
      onClick={() => {
        setDrawerError(null);
        setDrawer({ type: 'library', swapSlot: null });
      }}
    >
      <HealthIcon name="book" />
      Все рецепты
    </Button>
  );

  const loading = catalogQuery.isPending || profileQuery.isPending || dayQuery.isPending;
  const loadError = catalogQuery.error ?? profileQuery.error ?? dayQuery.error;

  function retryAll(): void {
    if (catalogQuery.isError) void catalogQuery.refetch();
    if (profileQuery.isError) void profileQuery.refetch();
    if (dayQuery.isError) void dayQuery.refetch();
  }

  function renderContent() {
    if (loading) return <LoadingRows rows={6} />;
    if (loadError || !catalog || !profile || !day) {
      return (
        <ErrorState
          message={toRussianError(loadError, 'Не удалось загрузить план питания')}
          onRetry={retryAll}
        />
      );
    }

    const entriesBySlot = new Map(day.entries.map((entry) => [entry.slot, entry]));
    const consumed = emptyTotals();
    const planned = emptyTotals();
    const slots = catalog.mealSlots.map((slotInfo) => {
      const entry = entriesBySlot.get(slotInfo.id) ?? null;
      const recipe = entry ? (recipeById.get(entry.recipeId) ?? null) : null;
      const status: HealthMealStatus = entry?.status ?? 'planned';
      if (recipe && status !== 'skipped') addRecipeTotals(planned, recipe);
      if (recipe && status === 'done') addRecipeTotals(consumed, recipe);
      return { slotInfo, entry, recipe, status };
    });

    const macros = [
      { key: 'proteinG' as const, label: 'Белки', tone: 'sage' },
      { key: 'fatG' as const, label: 'Жиры', tone: 'peach' },
      { key: 'carbsG' as const, label: 'Углеводы', tone: 'lav' },
    ];

    const recipeDrawer = drawer?.type === 'recipe' ? drawer : null;
    const libraryDrawer = drawer?.type === 'library' ? drawer : null;
    const recipe = recipeDrawer ? (recipeById.get(recipeDrawer.recipeId) ?? null) : null;
    const recipeEntry = recipeDrawer
      ? day.entries.find((entry) => entry.recipeId === recipeDrawer.recipeId)
      : undefined;

    return (
      <>
        <Card className="health-summary" aria-label="Итоги дня по питанию">
          <div className="health-summary-main">
            <div className="health-eyebrow">Калории за день</div>
            <div className="health-big-value">
              {formatNumber(consumed.kcal, 0)} <small>/ {formatNumber(profile.kcal, 0)} ккал</small>
            </div>
            <HealthProgress
              value={percent(consumed.kcal, profile.kcal)}
              tone="sage"
              label="Калории за день"
            />
            <div className="health-summary-foot">
              <span>съедено {formatNumber(consumed.kcal, 0)}</span>
              <span>план {formatNumber(planned.kcal, 0)}</span>
              <span>цель {formatNumber(profile.kcal, 0)}</span>
            </div>
          </div>
          <div className="health-macro-grid">
            {macros.map((macro) => (
              <div key={macro.key} className="health-macro-tile">
                <div className="health-macro-top">
                  <span>{macro.label}</span>
                  <b>
                    {formatNumber(consumed[macro.key], 0)} <small>г</small>
                  </b>
                </div>
                <HealthProgress
                  value={percent(consumed[macro.key], profile[macro.key])}
                  tone={macro.tone}
                  label={macro.label}
                />
                <div className="health-macro-sub">
                  план {formatNumber(planned[macro.key], 0)} г · цель{' '}
                  {formatNumber(profile[macro.key], 0)} г
                </div>
              </div>
            ))}
          </div>
        </Card>

        <div className="health-meal-grid">
          {slots.map(({ slotInfo, recipe: slotRecipe, status }) => {
            const slot = slotInfo.id;
            const tone = MEAL_SLOT_TONE[slot];
            const slotBusy = pendingSlot === slot || pendingRerollSlot === slot;
            if (!slotRecipe) {
              return (
                <Card
                  key={slot}
                  className="health-meal-card"
                  data-meal-slot={slot}
                  data-meal-status={status}
                >
                  <div className="health-meal-head">
                    <span className={cn('health-tile', `health-tone-${tone}`)}>
                      <HealthIcon name={MEAL_SLOT_ICON[slot]} className="h-4 w-4" />
                    </span>
                    <span className="health-meal-slot">{slotInfo.label}</span>
                    <Badge tone="neutral">Нет рецепта</Badge>
                  </div>
                  <p className="health-muted">
                    Для этого приёма пищи пока нет рецепта. Выберите блюдо из библиотеки.
                  </p>
                  <div className="health-card-actions">
                    <Button
                      variant="secondary"
                      disabled={slotBusy}
                      onClick={() => {
                        if (slotBusy) return;
                        setDrawerError(null);
                        setDrawer({ type: 'library', swapSlot: slot });
                      }}
                    >
                      Заменить
                    </Button>
                  </div>
                </Card>
              );
            }

            const done = status === 'done';
            const skipped = status === 'skipped';
            const statusTone = done ? 'success' : skipped ? 'neutral' : 'info';
            const tags = slotRecipe.tags.slice(0, 3);
            const ingredients = slotRecipe.ingredients
              .slice(0, 3)
              .map((item) => item.name)
              .join(' · ');

            const updateStatus = (next: HealthMealStatus) => {
              if (slotBusy) return;
              if (isFuture && next !== 'planned') return;
              patchSlotMutation.mutate({ slot, body: { status: next } });
            };

            return (
              <Card
                key={slot}
                className={cn('health-meal-card', done && 'is-done', skipped && 'is-skipped')}
                data-meal-slot={slot}
                data-recipe-id={slotRecipe.id}
                data-meal-status={status}
              >
                <div className="health-meal-head">
                  <span className={cn('health-tile', `health-tone-${tone}`)}>
                    <HealthIcon name={MEAL_SLOT_ICON[slot]} className="h-4 w-4" />
                  </span>
                  <span className="health-meal-slot">{slotInfo.label}</span>
                  <Badge tone={statusTone}>{MEAL_STATUS_LABEL[status]}</Badge>
                </div>

                <button
                  type="button"
                  className="health-meal-main"
                  aria-label={`Открыть рецепт ${slotRecipe.title}`}
                  onClick={() =>
                    setDrawer({
                      type: 'recipe',
                      recipeId: slotRecipe.id,
                      backToLibrary: false,
                      swapSlot: null,
                    })
                  }
                >
                  <span className="health-meal-title">{slotRecipe.title}</span>
                  <span className="health-meal-meta">
                    <HealthIcon name="clock" className="h-3.5 w-3.5" />
                    {recipeMacroText(slotRecipe)}
                  </span>
                  {tags.length ? (
                    <span className="health-tag-row">
                      {tags.map((tag) => (
                        <span key={tag} className="health-tag">
                          {tag}
                        </span>
                      ))}
                    </span>
                  ) : null}
                  <span className="health-meal-ing">
                    {ingredients}
                    {slotRecipe.ingredients.length > 3 ? '…' : ''}
                  </span>
                </button>

                <div className="health-card-actions">
                  <Button
                    variant="ghost"
                    title="Следующий подходящий рецепт"
                    disabled={slotBusy || done || skipped}
                    onClick={() => rerollSlotMutation.mutate(slot)}
                  >
                    <HealthIcon name="refresh" />
                    Другое блюдо
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={slotBusy || done || skipped}
                    onClick={() => {
                      setDrawerError(null);
                      setDrawer({ type: 'library', swapSlot: slot });
                    }}
                  >
                    Заменить
                  </Button>
                  <span className="health-spacer" />
                  {done ? (
                    <>
                      <Button
                        variant="info"
                        aria-pressed={true}
                        title="Вернуть в план"
                        disabled={slotBusy}
                        onClick={() => updateStatus('planned')}
                      >
                        <HealthIcon name="check" />
                        Съедено
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={slotBusy}
                        onClick={() => updateStatus('planned')}
                      >
                        Вернуть в план
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant={skipped ? 'ghost' : 'primary'}
                        disabled={slotBusy || isFuture}
                        title={isFuture ? 'Будущий день — только планирование' : undefined}
                        onClick={() => updateStatus('done')}
                      >
                        <HealthIcon name="check" />
                        Готово
                      </Button>
                      {skipped ? (
                        <Button
                          variant="ghost"
                          disabled={slotBusy}
                          onClick={() => updateStatus('planned')}
                        >
                          Вернуть в план
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          disabled={slotBusy || isFuture}
                          title={isFuture ? 'Будущий день — только планирование' : undefined}
                          onClick={() => updateStatus('skipped')}
                        >
                          Пропустить
                        </Button>
                      )}
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>

        <div className="health-soft-note">
          <HealthIcon name="info" className="h-4 w-4" />
          <span>
            План на {fmtDateDots(date)}: {slots.filter((item) => item.recipe).length} из{' '}
            {catalog.mealSlots.length}{' '}
            {plural(catalog.mealSlots.length, 'приём', 'приёма', 'приёмов')} пищи. Данные не
            являются медицинской рекомендацией.
          </span>
        </div>

        <RecipeLibraryDrawer
          key={`library-${libraryDrawer ? (libraryDrawer.swapSlot ?? 'all') : 'closed'}`}
          open={libraryDrawer !== null}
          swapSlot={libraryDrawer?.swapSlot ?? null}
          catalog={catalog}
          currentRecipeId={
            libraryDrawer?.swapSlot
              ? (entriesBySlot.get(libraryDrawer.swapSlot)?.recipeId ?? null)
              : null
          }
          pickingRecipeId={pickingRecipeId}
          busy={patchPending}
          error={drawerError}
          onClearError={() => setDrawerError(null)}
          onClose={() => {
            setDrawerError(null);
            setDrawer(null);
          }}
          onOpenRecipe={(recipeId) => {
            setDrawerError(null);
            setDrawer({
              type: 'recipe',
              recipeId,
              backToLibrary: true,
              swapSlot: libraryDrawer?.swapSlot ?? null,
            });
          }}
          onPickRecipe={(picked) => {
            if (patchPending) return;
            setDrawerError(null);
            const slot = libraryDrawer?.swapSlot ?? picked.slot;
            patchSlotMutation.mutate({ slot, body: { recipeId: picked.id } });
          }}
        />

        <RecipeDrawer
          open={recipeDrawer !== null}
          recipe={recipe}
          slotLabel={
            recipeDrawer?.swapSlot
              ? slotLabel(recipeDrawer.swapSlot)
              : recipe
                ? slotLabel(recipe.slot)
                : ''
          }
          date={date}
          backToLibrary={recipeDrawer?.backToLibrary ?? false}
          busy={patchPending}
          error={drawerError}
          onClose={() => {
            setDrawerError(null);
            setDrawer(null);
          }}
          onBackToLibrary={() => {
            setDrawerError(null);
            setDrawer({ type: 'library', swapSlot: recipeDrawer?.swapSlot ?? null });
          }}
          onPutInPlan={(picked) => {
            if (patchPending) return;
            setDrawerError(null);
            const slot = recipeDrawer?.swapSlot ?? recipeEntry?.slot ?? picked.slot;
            patchSlotMutation.mutate({ slot, body: { recipeId: picked.id } });
          }}
        />
      </>
    );
  }

  return (
    <HealthSectionFrame activeTab="nutrition" actions={actions}>
      <div className="health-stack">
        <HealthNotice notice={notice.notice} onDismiss={notice.clear} />
        <div className="health-toolbar-row">
          <HealthDayNav date={date} today={today} onChange={setDate} />
          <div className="health-toolbar-actions">
            {isFuture ? (
              <span className="health-future-note" data-health-future-note="true">
                <HealthIcon name="info" className="h-3.5 w-3.5" />
                Будущий день — только планирование
              </span>
            ) : null}
            <Button
              variant="secondary"
              disabled={loading || dayRerollPending || dayLocked || !day}
              title={
                dayLocked ? 'Есть отмеченные приёмы пищи — сначала верните их в план' : undefined
              }
              onClick={() => {
                if (dayRerollPending || dayLocked) return;
                rerollDayMutation.mutate();
              }}
            >
              <HealthIcon name="refresh" />
              {dayRerollPending ? 'Собираю…' : 'Собрать день заново'}
            </Button>
          </div>
        </div>
        {renderContent()}
      </div>
    </HealthSectionFrame>
  );
}
