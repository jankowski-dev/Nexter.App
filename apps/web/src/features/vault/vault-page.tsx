import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Drawer } from '@/components/ui/drawer';
import { Input } from '@/components/ui/input';
import { ErrorState, LoadingRows } from '@/components/ui/states';
import { Textarea } from '@/components/ui/textarea';
import { CopyIcon, EyeIcon } from '@/components/ui/icons';
import { createVaultItem, fetchVault, initializeVault, updateVaultItem } from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime } from '@/lib/format';
import { useStudioDesign } from '@/lib/design';
import { useConfirm } from '@/lib/confirm';
import { TitleSaveIcon } from '@/components/ui/save-status';
import { WorkspaceToolbar, type WorkspaceView } from '../workspace/workspace-toolbar';
import { WorkspaceHeader } from '../workspace/workspace-header';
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
        className="h-11 rounded-xl border-zinc-200 bg-white pl-9 pr-10 shadow-sm"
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

function safeUrl(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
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
  const [url, setUrl] = useState('');
  const [notes, setNotes] = useState('');
  const [itemError, setItemError] = useState<string | null>(null);
  const [revealed, setRevealed] = useState<string | null>(null);
  const [itemSaveState, setItemSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');
  const closeTimer = useRef<number | null>(null);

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

  const saveItemMutation = useMutation({
    mutationFn: async () => {
      if (!dataKey) throw new Error('Vault is locked');
      const payload = await encryptVaultItem(dataKey, {
        title: title.trim(),
        username: username.trim(),
        password,
        url: url.trim(),
        notes,
      });

      if (editing) {
        return updateVaultItem(editing.item.id, {
          ciphertext: payload.ciphertext,
          iv: payload.iv,
        });
      }

      return createVaultItem(payload);
    },
    onSuccess: () => {
      setItemSaveState('saved');
      invalidate();
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
      closeTimer.current = window.setTimeout(() => {
        closeItemDialog();
        setItemSaveState('idle');
      }, 2000);
    },
    onError: (err) => {
      setItemSaveState('idle');
      setItemError(
        err instanceof Error && err.message === 'VAULT_ITEM_TOO_LARGE'
          ? 'Запись слишком большая. Сократите текст заметок или другие поля.'
          : toRussianError(err, 'Не удалось сохранить запись'),
      );
    },
  });

  const archiveMutation = useMutation({
    mutationFn: (item: VaultItem) => updateVaultItem(item.id, { archived: true }),
    onSuccess: () => {
      setRevealed(null);
      setError(null);
      invalidate();
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось удалить запись')),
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
    setEditing(null);
    setTitle('');
    setUsername('');
    setPassword('');
    setUrl('');
    setNotes('');
    setItemError(null);
    setDialogOpen(true);
  }

  function openEdit(row: DecryptedItem) {
    setItemSaveState('idle');
    setEditing(row);
    setTitle(row.data.title);
    setUsername(row.data.username);
    setPassword(row.data.password);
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
    if (closeTimer.current) {
      window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
    setItemSaveState('idle');
    setDialogOpen(false);
    clearItemForm();
  }

  async function copyPassword(value: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      setError(null);
    } catch {
      setError('Не удалось скопировать пароль. Браузер запретил доступ к буферу.');
    }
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
    <div className="space-y-4">
      <WorkspaceHeader
        search={search}
        onSearch={onSearch}
        sorts={[
          { value: 'updated', label: 'По изменению' },
          { value: 'created', label: 'По созданию' },
        ]}
        sort={sort}
        onSort={changeSort}
      />
      <WorkspaceToolbar
        sectionTabs={sectionTabs}
        sorts={
          studio
            ? undefined
            : [
                { value: 'updated', label: 'По изменению' },
                { value: 'created', label: 'По созданию' },
              ]
        }
        sort={sort}
        onSort={changeSort}
        view={view}
        onView={setView}
        action={config && unlocked ? <Button onClick={openCreate}>Новая запись</Button> : undefined}
      />

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}
      {decryptFailures > 0 ? (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
          Не удалось расшифровать записей: {decryptFailures}. Возможно, они созданы с другим
          мастер-паролем или повреждены.
        </div>
      ) : null}

      {!config ? (
        <div className="w-full max-w-md space-y-2">
          <VaultPasswordInput
            label="Мастер-пароль"
            placeholder="Мастер-пароль"
            value={masterPassword}
            onChange={setMasterPassword}
            autoComplete="new-password"
            show={showMasterPassword}
            onToggle={() => setShowMasterPassword((value) => !value)}
          />
          <Input
            aria-label="Повторите пароль"
            placeholder="Повторите пароль"
            className="h-11 rounded-xl border-zinc-200 bg-white shadow-sm"
            type={showMasterPassword ? 'text' : 'password'}
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
          {unlockError ? <p className="text-sm text-red-700">{unlockError}</p> : null}
          <Button className="h-11 w-full" onClick={() => void setupVault()} disabled={busy}>
            {busy ? 'Создаю хранилище…' : 'Создать хранилище'}
          </Button>
        </div>
      ) : !unlocked ? (
        <div className="w-full max-w-md">
          <div className="flex flex-col gap-2 sm:flex-row">
            <VaultPasswordInput
              label="Мастер-пароль"
              placeholder="Мастер-пароль"
              value={masterPassword}
              onChange={setMasterPassword}
              autoComplete="current-password"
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
      ) : (
        <>
          {decrypted.length === 0 && decryptFailures === 0 ? (
            <Card>
              <CardTitle>Записей нет</CardTitle>
              <CardDescription>
                Добавьте первый пароль. Он будет зашифрован в браузере перед отправкой.
              </CardDescription>
              <Button className="mt-4" onClick={openCreate}>
                Новая запись
              </Button>
            </Card>
          ) : sortedItems.length === 0 ? (
            <Card>
              <CardTitle>Ничего не найдено</CardTitle>
              <CardDescription>Попробуйте другое название, логин или сайт.</CardDescription>
            </Card>
          ) : (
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
                  className={`p-3 transition-colors ${
                    studio ? 'hover:border-[#d8d2ff]' : 'hover:border-emerald-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border ${
                        studio
                          ? 'border-[#e6e0ff] bg-[#f1edff] text-[#6d4aff]'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-700'
                      }`}
                    >
                      <SafeIcon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="truncate text-base font-semibold text-zinc-900">
                          {row.data.title || 'Без названия'}
                        </div>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-zinc-500">
                        <span>{formatDateTime(row.item.updatedAt)}</span>
                        {row.data.url ? (
                          safeUrl(row.data.url) ? (
                            <a
                              className="truncate text-emerald-800 hover:text-emerald-700"
                              href={safeUrl(row.data.url) ?? undefined}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {row.data.url}
                            </a>
                          ) : (
                            <span className="truncate text-zinc-600">{row.data.url}</span>
                          )
                        ) : null}
                      </div>
                      {row.data.notes ? (
                        <p className="mt-1 line-clamp-1 text-xs text-zinc-600">{row.data.notes}</p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {row.data.username ? (
                        <span
                          className="mr-2 max-w-48 truncate font-mono text-xs text-zinc-600"
                          title={row.data.username}
                        >
                          {row.data.username}
                        </span>
                      ) : null}
                      <code className="rounded-lg border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-xs text-zinc-700">
                        {revealed === row.item.id ? row.data.password : '••••••••••••'}
                      </code>
                      <Button
                        variant="ghost"
                        className="h-8 w-8 p-0"
                        aria-label={revealed === row.item.id ? 'Скрыть пароль' : 'Показать пароль'}
                        title={revealed === row.item.id ? 'Скрыть' : 'Показать'}
                        onClick={() => setRevealed(revealed === row.item.id ? null : row.item.id)}
                      >
                        <EyeIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-8 w-8 p-0"
                        aria-label="Копировать пароль"
                        title="Копировать"
                        onClick={() => void copyPassword(row.data.password)}
                      >
                        <CopyIcon />
                      </Button>
                      <Button
                        variant="secondary"
                        className="h-8 px-3 text-xs"
                        onClick={() => openEdit(row)}
                      >
                        Изменить
                      </Button>
                      <Button
                        variant="ghost"
                        className="h-8 px-3 text-xs text-red-700"
                        onClick={async () => {
                          if (
                            await confirm({
                              title: 'Удалить запись?',
                              description: `Запись «${row.data.title}» будет удалена из хранилища.`,
                              confirmLabel: 'Удалить',
                              variant: 'danger',
                            })
                          ) {
                            archiveMutation.mutate(row.item);
                          }
                        }}
                        disabled={archiveMutation.isPending}
                      >
                        Удалить
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </>
      )}

      <Drawer
        open={dialogOpen}
        onClose={closeItemDialog}
        title={editing ? 'Изменить запись' : 'Новая запись'}
        titleIcon={
          <TitleSaveIcon state={itemSaveState}>
            <SafeIcon className="h-5 w-5 text-emerald-700" />
          </TitleSaveIcon>
        }
        description="Поля шифруются в браузере. Сервер получает только шифротекст."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={closeItemDialog}>
              Отмена
            </Button>
            <Button
              onClick={() => {
                setItemSaveState('saving');
                saveItemMutation.mutate();
              }}
              disabled={saveItemMutation.isPending || !title.trim()}
            >
              {saveItemMutation.isPending ? 'Шифрую…' : 'Сохранить'}
            </Button>
          </>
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
              <Input
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete="new-password"
                aria-label="Пароль"
                className="font-mono"
                maxLength={500}
              />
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
