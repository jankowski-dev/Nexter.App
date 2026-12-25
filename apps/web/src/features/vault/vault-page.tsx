import { Button } from '@/components/ui/button';
import { Card, InfoHint } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Textarea } from '@/components/ui/textarea';
import { ChevronRightIcon, CopyIcon, EyeIcon, TrashIcon } from '@/components/ui/icons';
import { createVaultItem, fetchVault, initializeVault, updateVaultItem } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime } from '@/lib/format';
import { useSignalDesign, useStudioDesign } from '@/lib/design';
import { useConfirm } from '@/lib/confirm';
import { TitleSaveIcon } from '@/components/ui/save-status';
import { WorkspaceToolbar, type WorkspaceView } from '../workspace/workspace-toolbar';
import { WorkspaceHeader } from '../workspace/workspace-header';
import { useRuntimeSettings } from '../settings/use-settings';
import { filterBySearch } from '@/lib/search';
import {
  createSalt,
  decryptVaultItem,
  deriveMasterKey,
  encryptVaultItem,
  generateDataKey,
  generatePassword,
  unwrapDataKey,
  VAULT_ITERATIONS,
  wrapDataKey,
  type VaultItemData,
} from '@/lib/vault-crypto';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { VaultItem } from '@nexter/contracts';

interface DecryptedItem {
  item: VaultItem;
  data: VaultItemData;
}

function SafeIcon({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <circle cx="12" cy="12" r="4.2" />
      <path d="M12 8v1.2M12 14.8V16M8 12h1.2M14.8 12H16M6 20.5v1.5M18 20.5v1.5" />
    </svg>
  );
}

function VaultPasswordInput({
  label,
  placeholder,
  value,
  onChange,
  autoComplete,
  autoFocus = false,
  show,
  onToggle,
  onEnter,
}: {
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  autoFocus?: boolean;
  show: boolean;
  onToggle: () => void;
  onEnter?: () => void;
}) {
  return (
    <div className="relative flex-1">
      <SafeIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
      <Input
        aria-label={label}
        placeholder={placeholder ?? label}
        className="ui2-icon-input h-11 rounded-xl border-zinc-200 bg-white pl-9 pr-10 shadow-sm"
        type={show ? 'text' : 'password'}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') onEnter?.();
        }}
      />
      <button
        type="button"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
        onClick={onToggle}
        aria-label={show ? 'Скрыть пароль' : 'Показать пароль'}
      >
        <EyeIcon />
      </button>
    </div>
  );
}

export function VaultPage({
  search,
  onSearch,
  sectionTabs,
}: {
  search: string;
  onSearch: (value: string) => void;
  sectionTabs: ReactNode;
}) {
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const studio = useStudioDesign();
  const signal = useSignalDesign();
  const runtime = useRuntimeSettings();
  const [sort, setSort] = useState<'updated' | 'created'>('updated');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [view, setView] = useState<WorkspaceView>('list');
  const vault = useQuery({
    queryKey: ['vault'],
    queryFn: () => fetchVault(false),
  });
  const [dataKey, setDataKey] = useState<CryptoKey | null>(null);
  const [decrypted, setDecrypted] = useState<DecryptedItem[]>([]);
  const [decryptFailures, setDecryptFailures] = useState(0);
  const [masterPassword, setMasterPassword] = useState('');
  const [showMasterPassword, setShowMasterPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<DecryptedItem | null>(null);
  const [title, setTitle] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showItemPassword, setShowItemPassword] = useState(false);
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [itemError, setItemError] = useState<string | null>(null);
  const [itemSaveState, setItemSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const itemIdRef = useRef<string | null>(null);
  const savedSignatureRef = useRef<string | null>(null);
  const saveChainRef = useRef<Promise<unknown>>(Promise.resolve());
  const saveNowRef = useRef<() => Promise<boolean>>(() => Promise.resolve(true));

  useEffect(() => {
    if (!dataKey || !vault.data) {
      setDecrypted([]);
      setDecryptFailures(0);
      return;
    }

    let cancelled = false;

    void Promise.all(
      vault.data.items.map(async (item) => {
        try {
          return { item, data: await decryptVaultItem(dataKey, item.ciphertext, item.iv) };
        } catch {
          return null;
        }
      }),
    ).then((rows) => {
      if (cancelled) return;
      setDecrypted(rows.filter((row): row is DecryptedItem => row !== null));
      setDecryptFailures(rows.filter((row) => row === null).length);
    });

    return () => {
      cancelled = true;
    };
  }, [dataKey, vault.data]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['vault'] });
  };

  function currentItemData(): VaultItemData {
    return {
      title: title.trim(),
      username: username.trim(),
      password,
      url: url.trim(),
      notes,
    };
  }

  function enqueue<T>(action: () => Promise<T>): Promise<T> {
    const next = saveChainRef.current.then(action, action);
    saveChainRef.current = next.catch(() => undefined);
    return next;
  }

  async function runSave(): Promise<boolean> {
    if (!dataKey) return false;
    const data = currentItemData();

    if (!data.title) {
      if (itemIdRef.current) {
        setItemError('Название записи не может быть пустым.');
        setItemSaveState('error');
        return false;
      }
      return true;
    }

    const signature = JSON.stringify(data);
    if (signature === savedSignatureRef.current) {
      setItemSaveState('saved');
      return true;
    }

    setItemSaveState('saving');
    setItemError(null);

    try {
      const payload = await encryptVaultItem(dataKey, data);
      const saved = itemIdRef.current
        ? await updateVaultItem(itemIdRef.current, {
            ciphertext: payload.ciphertext,
            iv: payload.iv,
          })
        : await createVaultItem(payload);

      itemIdRef.current = saved.id;
      savedSignatureRef.current = signature;
      setEditing({ item: saved, data });
      setItemSaveState('saved');
      invalidate();
      return true;
    } catch (err) {
      setItemSaveState('error');
      setItemError(
        err instanceof Error && err.message === 'VAULT_ITEM_TOO_LARGE'
          ? 'Запись слишком большая. Сократите текст заметок или другие поля.'
          : toRussianError(err, 'Не удалось сохранить запись'),
      );
      return false;
    }
  }

  function saveNow(): Promise<boolean> {
    return enqueue(runSave);
  }

  saveNowRef.current = saveNow;

  useEffect(() => {
    if (!dialogOpen) return;
    const timer = window.setInterval(() => {
      if (itemIdRef.current || title.trim()) void saveNowRef.current();
    }, runtime.autosaveIntervalSeconds * 1000);
    return () => window.clearInterval(timer);
  }, [dialogOpen, runtime.autosaveIntervalSeconds, title]);

  const archiveMutation = useMutation({
    mutationFn: (item: VaultItem) => updateVaultItem(item.id, { archived: true }),
    onSuccess: () => {
      setError(null);
      invalidate();
      closeItemDialog();
    },
    onError: (err) => setItemError(toRussianError(err, 'Не удалось удалить запись')),
  });

  async function setupVault(): Promise<void> {
    setUnlockError(null);

    if (masterPassword.length < 12) {
      setUnlockError('Мастер-пароль должен содержать минимум 12 символов.');
      return;
    }

    if (masterPassword !== confirmPassword) {
      setUnlockError('Пароли не совпадают.');
      return;
    }

    setBusy(true);

    try {
      const salt = createSalt();
      const masterKey = await deriveMasterKey(masterPassword, salt, VAULT_ITERATIONS);
      const key = await generateDataKey();
      const wrapped = await wrapDataKey(key, masterKey);

      await initializeVault({
        salt,
        iterations: VAULT_ITERATIONS,
        wrappedKey: wrapped.ciphertext,
        wrappedKeyIv: wrapped.iv,
      });

      setDataKey(key);
      setMasterPassword('');
      setConfirmPassword('');
      invalidate();
    } catch (err) {
      setUnlockError(toRussianError(err, 'Не удалось создать хранилище'));
    } finally {
      setBusy(false);
    }
  }

  async function unlockVault(): Promise<void> {
    const config = vault.data?.config;
    if (!config) return;

    setUnlockError(null);
    setBusy(true);

    try {
      const masterKey = await deriveMasterKey(masterPassword, config.salt, config.iterations);
      const key = await unwrapDataKey(config.wrappedKey, config.wrappedKeyIv, masterKey);
      setDataKey(key);
      setMasterPassword('');
    } catch {
      setUnlockError('Неверный мастер-пароль.');
    } finally {
      setBusy(false);
    }
  }

  function openCreate() {
    setItemSaveState('idle');
    itemIdRef.current = null;
    savedSignatureRef.current = null;
    setEditing(null);
    setTitle('');
    setUsername('');
    setPassword('');
    setShowItemPassword(false);
    setUrl('');
    setNotes('');
    setItemError(null);
    setDialogOpen(true);
  }

  function openEdit(row: DecryptedItem) {
    setItemSaveState('idle');
    itemIdRef.current = row.item.id;
    savedSignatureRef.current = JSON.stringify(row.data);
    setEditing(row);
    setTitle(row.data.title);
    setUsername(row.data.username);
    setPassword(row.data.password);
    setShowItemPassword(false);
    setUrl(row.data.url);
    setNotes(row.data.notes);
    setItemError(null);
    setDialogOpen(true);
  }

  function clearItemForm(): void {
    setEditing(null);
    setTitle('');
    setUsername('');
    setPassword('');
    setUrl('');
    setNotes('');
    setItemError(null);
  }

  function closeItemDialog(): void {
    itemIdRef.current = null;
    savedSignatureRef.current = null;
    setItemSaveState('idle');
    setDialogOpen(false);
    clearItemForm();
  }

  async function attemptClose(): Promise<void> {
    const saved = await saveNow();
    if (saved) closeItemDialog();
  }

  async function copyPassword(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setItemError(null);
    } catch {
      setItemError('Не удалось скопировать пароль. Браузер запретил доступ к буферу.');
    }
  }

  async function confirmArchiveItem(): Promise<void> {
    if (!editing) return;
    const confirmed = await confirm({
      title: 'Удалить запись?',
      description: `Запись «${editing.data.title}» будет удалена из хранилища.`,
      confirmLabel: 'Удалить',
      variant: 'danger',
    });
    if (confirmed) archiveMutation.mutate(editing.item);
  }

  if (vault.isPending) {
    return <LoadingRows rows={5} />;
  }

  if (vault.isError) {
    return (
      <ErrorState
        message={toRussianError(vault.error, 'Не удалось загрузить хранилище')}
        onRetry={() => void vault.refetch()}
      />
    );
  }

  const config = vault.data?.config;
  const unlocked = Boolean(config && dataKey);
  const visibleItems = filterBySearch(decrypted, search, (row) => [
    row.data.title,
    row.data.username,
    row.data.url,
  ]);
  const sortedItems = [...visibleItems].sort((left, right) => {
    const field = sort === 'updated' ? 'updatedAt' : 'createdAt';
    return left.item[field].localeCompare(right.item[field]) * (direction === 'asc' ? 1 : -1);
  });

  function changeSort(next: 'updated' | 'created'): void {
    if (next === sort) {
      setDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSort(next);
    setDirection('asc');
  }

  return (
    <div className={signal ? 'ws-section' : 'space-y-4'}>
      <WorkspaceHeader
        search={search}
        onSearch={onSearch}
        sorts={[
          { value: 'updated', label: 'По изменению' },
          { value: 'created', label: 'По созданию' },
        ]}
        sort={sort}
        onSort={changeSort}
        view={view}
        onView={setView}
      />
      <WorkspaceToolbar
        sectionTabs={sectionTabs}
        view={view}
        onView={setView}
        action={config && unlocked ? <Button onClick={openCreate}>Новая запись</Button> : undefined}
      />

      {error ? (
        <div
          className={
            signal
              ? 'ws-inline-error'
              : 'rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700'
          }
        >
          {error}
        </div>
      ) : null}
      {decryptFailures > 0 ? (
        <div
          className={
            signal
              ? 'ws-inline-error'
              : 'rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800'
          }
        >
          Не удалось расшифровать записей: {decryptFailures}. Возможно, они созданы с другим
          мастер-паролем или повреждены.
        </div>
      ) : null}

      {signal && !config ? (
        <div className="ws-vault-stage">
          <div className="ws-vault-panel">
            <span className="ws-vault-mark setup">
              <SafeIcon className="h-6 w-6" />
            </span>
            <div className="ws-eyebrow">Секреты</div>
            <h2 className="ws-vault-title">Создайте хранилище</h2>
            <p className="ws-vault-sub">
              Придумайте мастер-пароль. Пароли шифруются в браузере и хранятся на сервере только в
              зашифрованном виде.
            </p>
            <div className="ws-vault-field">
              <VaultPasswordInput
                label="Мастер-пароль"
                placeholder="Мастер-пароль"
                value={masterPassword}
                onChange={setMasterPassword}
                autoComplete="off"
                show={showMasterPassword}
                onToggle={() => setShowMasterPassword((value) => !value)}
              />
            </div>
            <div className="ws-vault-field">
              <Input
                aria-label="Повторите пароль"
                placeholder="Повторите пароль"
                className="ws-input"
                type={showMasterPassword ? 'text' : 'password'}
                autoComplete="off"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
              />
            </div>
            {unlockError ? <p className="ws-vault-error">{unlockError}</p> : null}
            <Button className="ws-vault-submit" onClick={() => void setupVault()} disabled={busy}>
              {busy ? 'Создаю хранилище…' : 'Создать хранилище'}
            </Button>
            <div className="ws-vault-demo-strip">
              <SafeIcon className="h-3.5 w-3.5" />
              Мастер-пароль не сохраняется на сервере — не потеряйте его.
            </div>
          </div>
        </div>
      ) : null}

      {signal && config && !unlocked ? (
        <div className="ws-vault-stage">
          <div className="ws-vault-panel">
            <span className="ws-vault-mark">
              <SafeIcon className="h-6 w-6" />
            </span>
            <div className="ws-eyebrow">Секреты</div>
            <h2 className="ws-vault-title">Хранилище паролей</h2>
            <p className="ws-vault-sub">
              Введите мастер-пароль, чтобы расшифровать записи на этом устройстве.
            </p>
            <div className="ws-vault-field">
              <VaultPasswordInput
                label="Мастер-пароль"
                placeholder="Мастер-пароль"
                value={masterPassword}
                onChange={setMasterPassword}
                autoComplete="off"
                autoFocus
                show={showMasterPassword}
                onToggle={() => setShowMasterPassword((value) => !value)}
                onEnter={() => void unlockVault()}
              />
            </div>
            {unlockError ? <p className="ws-vault-error">{unlockError}</p> : null}
            <Button
              className="ws-vault-submit"
              onClick={() => void unlockVault()}
              disabled={busy || !masterPassword}
            >
              {busy ? 'Расшифровываю…' : 'Разблокировать'}
            </Button>
            <div className="ws-vault-demo-strip">
              <SafeIcon className="h-3.5 w-3.5" />
              Записи расшифровываются локально и не покидают браузер в открытом виде.
            </div>
          </div>
        </div>
      ) : null}

      {signal && config && unlocked ? (
        <div
          className={
            view === 'grid'
              ? 'secrets-collection ws-vault-grid'
              : 'secrets-collection ws-vault-list'
          }
        >
          {sortedItems.length === 0 ? (
            <div className="ws-empty">
              <SafeIcon className="h-6 w-6" />
              <b>Записей нет</b>
              <span>Добавьте первую запись кнопкой «Новая запись».</span>
            </div>
          ) : null}
          {sortedItems.map((row) => (
            <article
              key={row.item.id}
              className={`ws-vault-item ${view === 'grid' ? 'grid' : ''}`}
              onClick={() => openEdit(row)}
            >
              <div className="ws-vault-open">
                <span className="ws-vault-tile">
                  <SafeIcon className="h-5 w-5" />
                </span>
                <div className="ws-vault-main">
                  <span className="ws-vault-item-title">{row.data.title || 'Без названия'}</span>
                  <span className="ws-vault-login">{row.data.username || 'Логин не указан'}</span>
                  <span className="ws-vault-meta">
                    <span>{formatDateTime(row.item.updatedAt)}</span>
                    {row.data.url ? (
                      <>
                        <span className="sep">·</span>
                        <span>{row.data.url}</span>
                      </>
                    ) : null}
                  </span>
                </div>
              </div>
              <div className="ws-vault-actions">
                {row.data.password ? (
                  <button
                    type="button"
                    className="ws-icon-btn"
                    aria-label={`Копировать пароль ${row.data.title || ''}`.trim()}
                    title="Копировать пароль"
                    onClick={(event) => {
                      event.stopPropagation();
                      void copyPassword(row.data.password);
                    }}
                  >
                    <CopyIcon className="h-4 w-4" />
                  </button>
                ) : null}
                {row.data.url ? (
                  <span className="ws-vault-open-hint" aria-hidden="true">
                    <ChevronRightIcon className="h-4 w-4" />
                  </span>
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : null}

      {!signal && !config ? (
        <div className="ui2-vault-setup w-full max-w-md space-y-2">
          <VaultPasswordInput
            label="Мастер-пароль"
            placeholder="Мастер-пароль"
            value={masterPassword}
            onChange={setMasterPassword}
            autoComplete="off"
            show={showMasterPassword}
            onToggle={() => setShowMasterPassword((value) => !value)}
          />
          <Input
            aria-label="Повторите пароль"
            placeholder="Повторите пароль"
            className="h-11 rounded-xl border-zinc-200 bg-white shadow-sm"
            type={showMasterPassword ? 'text' : 'password'}
            autoComplete="off"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
          {unlockError ? <p className="text-sm text-red-700">{unlockError}</p> : null}
          <Button className="h-11 w-full" onClick={() => void setupVault()} disabled={busy}>
            {busy ? 'Создаю хранилище…' : 'Создать хранилище'}
          </Button>
        </div>
      ) : !signal && !unlocked ? (
        <div className="ui2-vault-unlock w-full max-w-md">
          <div className="flex flex-col gap-2 sm:flex-row">
            <VaultPasswordInput
              label="Мастер-пароль"
              placeholder="Мастер-пароль"
              value={masterPassword}
              onChange={setMasterPassword}
              autoComplete="off"
              autoFocus
              show={showMasterPassword}
              onToggle={() => setShowMasterPassword((value) => !value)}
              onEnter={() => void unlockVault()}
            />
            <Button
              className="h-11 w-full shrink-0 px-5 sm:w-auto"
              onClick={() => void unlockVault()}
              disabled={busy || !masterPassword}
            >
              {busy ? 'Расшифровываю…' : 'Разблокировать'}
            </Button>
          </div>
          {unlockError ? <p className="mt-2 text-sm text-red-700">{unlockError}</p> : null}
        </div>
      ) : !signal ? (
        <div
          className={
            view === 'grid'
              ? 'secrets-collection grid gap-3 sm:grid-cols-2 xl:grid-cols-3'
              : 'secrets-collection space-y-2'
          }
        >
          {sortedItems.map((row) => (
            <Card
              key={row.item.id}
              className={`ui2-secret-card group cursor-pointer p-4 transition-colors ${
                studio ? 'hover:border-[#d8d2ff]' : 'hover:border-emerald-300'
              }`}
              onClick={() => openEdit(row)}
            >
              <div
                className={
                  view === 'grid'
                    ? 'flex h-full flex-col items-start gap-3'
                    : 'flex items-center gap-3'
                }
              >
                <span
                  className={`ui2-secret-icon inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
                    studio
                      ? 'border-[#e6e0ff] bg-[#f1edff] text-[#6d4aff]'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                  }`}
                >
                  <SafeIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="ui2-note-title truncate text-base font-semibold text-zinc-900">
                    {row.data.title || 'Без названия'}
                  </div>
                  <div className="ui2-task-meta mt-1 truncate text-sm text-zinc-600">
                    {row.data.username || 'Логин не указан'}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-500">
                    <span>{formatDateTime(row.item.updatedAt)}</span>
                    {row.data.url ? <span className="truncate">{row.data.url}</span> : null}
                  </div>
                </div>
                <ChevronRightIcon className="shrink-0 text-zinc-300 transition-colors group-hover:text-zinc-500" />
              </div>
            </Card>
          ))}
        </div>
      ) : null}

      <Drawer
        open={dialogOpen}
        onClose={() => void attemptClose()}
        title={editing ? 'Изменить запись' : 'Новая запись'}
        titleIcon={
          <TitleSaveIcon state={itemSaveState}>
            <SafeIcon className="h-5 w-5 text-emerald-700" />
          </TitleSaveIcon>
        }
        titleAccessory={
          <InfoHint text="Поля шифруются в браузере. Сервер получает только шифротекст. Изменения сохраняются автоматически." />
        }
        titleClassName="text-xl"
        size="lg"
        hideCloseButton
        inert={archiveMutation.isPending}
        headerActions={
          editing ? (
            <>
              <Button
                variant="ghost"
                className="h-9 w-9 p-0"
                aria-label="Копировать пароль"
                title="Копировать пароль"
                onClick={() => void copyPassword(password)}
              >
                <CopyIcon className="h-5 w-5" />
              </Button>
              <Button
                variant="ghost"
                className="h-9 w-9 p-0 text-zinc-500 hover:text-red-700"
                aria-label="Удалить запись"
                title="Удалить"
                onClick={() => void confirmArchiveItem()}
                disabled={archiveMutation.isPending}
              >
                <TrashIcon className="h-5 w-5" />
              </Button>
            </>
          ) : null
        }
      >
        <div className="space-y-3">
          <label className="block text-sm text-zinc-600">
            Название
            <Input
              className="mt-1"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Например, Биржа или Сервис"
              maxLength={200}
            />
          </label>
          <label className="block text-sm text-zinc-600">
            Логин
            <Input
              className="mt-1"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="off"
              maxLength={200}
            />
          </label>
          <label className="block text-sm text-zinc-600">
            Пароль
            <div className="mt-1 flex gap-2">
              <div className="relative flex-1">
                <Input
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="off"
                  aria-label="Пароль"
                  className="ui2-icon-input-right pr-10 font-mono"
                  type={showItemPassword ? 'text' : 'password'}
                  maxLength={500}
                />
                <button
                  type="button"
                  onClick={() => setShowItemPassword((value) => !value)}
                  aria-label={showItemPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  title={showItemPassword ? 'Скрыть' : 'Показать'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
                >
                  <EyeIcon className="h-4 w-4" />
                </button>
              </div>
              <Button
                variant="secondary"
                onClick={() => setPassword(generatePassword())}
                type="button"
              >
                Сгенерировать
              </Button>
            </div>
          </label>
          <label className="block text-sm text-zinc-600">
            Ссылка
            <Input
              className="mt-1"
              value={url}
              onChange={(event) => setUrl(event.target.value)}
              placeholder="https://"
              autoComplete="off"
              maxLength={2000}
            />
          </label>
          <label className="block text-sm text-zinc-600">
            Заметки
            <Textarea
              className="mt-1"
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              maxLength={4000}
            />
          </label>
          {itemError ? <p className="text-sm text-red-700">{itemError}</p> : null}
        </div>
      </Drawer>
    </div>
  );
}
