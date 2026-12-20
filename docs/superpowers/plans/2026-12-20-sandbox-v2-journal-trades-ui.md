# Sandbox V2 UI polish — journal workspace, icon toolbar, trades journal (local, not deployed)

**Trigger:** owner review of the deployed Sandbox V2 UI (2026-12-20) with four screenshots:

1. Journal landing (`Журнал экспериментов`) looks like a stub — improve the UI.
2. Report header actions (bookmark, `Заметка`, `Повторить`, `В архив`, `PDF`, `JSON`) — turn into icon buttons: less space, nicer.
3. Footer buttons (`В Файлы PDF`, `В Файлы JSON`, `Готово`) — move them up to the icon-button toolbar.
4. Trades section (`Сделки прогона`) — ugly, impossible to find anything; build a usable UI.

Owner asked to apply the small fixes immediately and keep the updated UI local first for review.

## Changes

### Report toolbar + footer (items 2–3)

- `apps/web/src/features/sandbox/sandbox-v2-report.tsx`:
  - `reportActions` is now a compact icon-only toolbar using shared UI Kit `Button` (`variant="secondary"`, `className="p-0"` → kit 32×32; bookmark stays ghost `p-0` active tone) with a 1px `.sandbox-v2-tool-divider` separating the favourite/notes/repeat/archive group from exports.
  - Buttons and icons: bookmark (`BookmarkIcon`), `Заметка` (`NotebookIcon`), `Повторить` (`RefreshIcon`), `Отменить` (`StopIcon`, danger, for queued/running), `В архив` (`ArchiveIcon`), `Скачать PDF` (`DocumentIcon`), `Скачать JSON` (`DataIcon`), `В Файлы PDF` (`FolderDownIcon`), `В Файлы JSON` (`FolderIcon`). Every button keeps `aria-label` + descriptive `title`; pending state swaps the icon for `RefreshIcon` with `animate-spin` and `aria-busy`.
  - Footer `.sandbox-v2-report-foot` removed entirely: save-to-files actions moved into the top toolbar; «Готово» was a duplicate of the top `‹ К журналу` back button; help line duplicated the page mode badge. Content now ends after the report sections.
- `apps/web/src/features/sandbox/sandbox-v2.css`: `.sandbox-v2-tool-divider` + icon-toolbar gap tweaks.

### Trades journal (item 4)

- `apps/web/src/features/sandbox/sandbox-v2-helpers.ts`: new `sandboxV2ExitReasonLabel(code)` mapping exit reason codes to readable Russian (`STRATEGY_SIGNAL_SELL → «Сигнал стратегии»`, `TREND_PULLBACK_TRAIL → «Трейлинг-стоп»`, etc.) with raw-code fallback; unit test added.
- `ReportTrades` rebuilt from a flat 9-column table into a trade journal:
  - summary strip with totals (Всего сделок, Прибыльных, Убыточных, Итог PL, Комиссии; Decimal arithmetic for totals);
  - shared `FilterTabs` (Все / Прибыльные / Убыточные / Открытые with counts) + `Input` search (token, strategy, reason label/code, trade id) + `Select` sort (new/old/PL desc/PL asc); filter changes reset pagination to 20;
  - each trade is a readable row card: token monogram + symbol + status badge + strategy; Вход/Выход legs with price (`$`), date/time, arrow; right-side PL pill (semantic success/danger soft tokens) + return % (Decimal `pnl / entryCostBasisUsd * 100`) + readable exit reason label with raw code in mono (raw code shown once when no translation exists);
  - empty filter state with «Сбросить фильтры»; pagination 20 + «Ещё» with «Показано X из Y» hint;
  - panel header glyph (`operations`), count badge, tokens-only CSS; responsive: 3-column grid at desktop, single-column stacked card at ≤1020px, compact paddings at ≤720px.

### Journal landing (item 1)

- `apps/web/src/features/sandbox/sandbox-v2-journal.tsx`:
  - header with shared glyph tile (`sandbox-v2-head-glyph`, primary-soft) before `Журнал экспериментов`; primary `Новый прогон` button gained `PlayIcon`;
  - four KPI `SandboxV2Kpi` cells now live inside one shared `Card.sandbox-v2-journal-stats` (4 hairline-divided cells with tone icon tiles, 21px mono values, gradient surface); `SandboxV2Kpi` renders a cell `div` instead of its own `Card`;
  - main content is a single `Card.sandbox-v2-journal-board`: header «История экспериментов» + hint + «Показано X из Y» pill; toolbar row (filters / search / sort / archive switch) on `surface-2` with hairline borders; run list as flat rows inside the board (same markup/testids/actions) with hover tint, failed row inset danger marker, return value as semantic soft pill, aligned metrics; empty/loading/error states sit inside the board without nested cards.
- `apps/web/src/features/sandbox/sandbox-v2-ui.tsx`: `SandboxV2Kpi` no longer wraps itself in `Card` (removed now-unused `Card` import); still used only by the journal.

## Tests and verification (local)

- `sandbox-v2-report.test.tsx`: asserts icon-button `aria-label`s (`Заметка`, `Повторить`, `В архив`, `Скачать PDF`, `Скачать JSON`, `В Файлы PDF`, `В Файлы JSON`), tool divider, no footer/`Готово`; trades section asserts summary strip, trade list/rows, filter/search/sort labels, readable reason label `Трейлинг-стоп` + raw code, pagination hint, no wide table.
- `sandbox-v2-journal.test.tsx`: asserts header glyph, unified KPI panel, history board and «Показано …».
- `sandbox-v2-helpers.test.ts`: exit reason label mapping/fallback.
- E2E `sandbox-v2.spec.ts`: checks icon action aria-labels visible in the report bar, opens Trades and verifies the new UI (screenshot `11b-report-trades.png`), filters «Убыточные» → empty state → reset, search `BTC` keeps the trade; mobile flow still checks `‹ К журналу` returns to the journal. Screenshots refreshed (journal, report overview with icon toolbar/no footer, trades, mobile report/journal) and reviewed in Studio + UI 2.0 at 1920×1080 and 390px.
- Web typecheck + build green; full web Vitest **501 passed / 105 files**; Playwright `sandbox-v2.spec.ts` 1/1; ESLint/Prettier clean.
- No API/schema/accounting/engine changes; 67 migrations unchanged. **Local only — not pushed/deployed**; production remains `0effa325-87c6-43d4-8bc3-9e7c0e790f12` (`4dfa25b`).
