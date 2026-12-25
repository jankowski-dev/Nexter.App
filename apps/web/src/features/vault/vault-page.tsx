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
import {
  WorkspaceToolbar,
  WorkspaceViewToggle,
  type WorkspaceView,
} from '../workspace/workspace-toolbar';
import { WorkspaceHeader } from '../workspace/workspace-header';
import { WorkspaceMenu } from '../workspace/workspace-menu';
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
import { createPortal } from 'react-dom';
import type { VaultItem } from '@nexter/contracts';
import { SignalIcon } from '../workspace/signal-icons';
import { SignalConfirm, useSignalKeyHandler } from '../workspace/signal-overlays';
import { hostOf, plural, stampLabel } from '../workspace/signal-utils';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';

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

function strengthOf(password: string): { score: number; label: string } {
  if (!password) return { score: 0, label: '—' };
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  const groups = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  if (groups >= 2) score += 1;
  if (groups >= 3) score += 1;
  if (groups >= 4) score += 1;
  if (password.length < 8 || groups <= 1) score = Math.min(score, 1);
  const level = score >= 5 ? 3 : score >= 3 ? 2 : 1;
  return {
    score: level,
    label: level === 3 ? 'Надёжный' : level === 2 ? 'Средний' : 'Слабый',
  };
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
  const [signalConfirmArchive, setSignalConfirmArchive] = useState(false);
  const itemIdRef = useRef<string | null>(null);
  const savedSignatureRef = useRef<string | null>(null);
  const saveChainRef = useRef<Promise<unknown>>(Promise.resolve());
  const saveNowRef = useRef<() => Promise<boolean>>(() => Promise.resolve(true));
  const dirtyRef = useRef(false);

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
      dirtyRef.current = false;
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
      dirtyRef.current = false;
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

  useEffect(() => {
    if (!signal || !dialogOpen || !dirtyRef.current) return;
    if (!title.trim() && !itemIdRef.current) return;
    const timer = window.setTimeout(() => {
      if (dirtyRef.current) void saveNowRef.current();
    }, 700);
    return () => window.clearTimeout(timer);
  }, [signal, dialogOpen, title, username, password, url, notes]);

  useEffect(() => {
    if (!signal || itemSaveState !== 'saved') return;
    const timer = window.setTimeout(() => {
      setItemSaveState((current) => (current === 'saved' ? 'idle' : current));
    }, 2000);
    return () => window.clearTimeout(timer);
  }, [signal, itemSaveState]);

  const archiveMutation = useMutation({
    mutationFn: (item: VaultItem) => updateVaultItem(item.id, { archived: true }),
    onSuccess: () => {
      setError(null);
      setSignalConfirmArchive(false);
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

  function lockVault(): void {
    setDataKey(null);
    setMasterPassword('');
    setConfirmPassword('');
    setUnlockError(null);
    setMasterPassword('');
    setShowMasterPassword(false);
    closeItemDialog();
  }

  function markDirty(): void {
    dirtyRef.current = true;
  }

  function openCreate() {
    setItemSaveState('idle');
    itemIdRef.current = null;
    savedSignatureRef.current = null;
    dirtyRef.current = false;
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
    dirtyRef.current = false;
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
    dirtyRef.current = false;
    setItemSaveState('idle');
    setDialogOpen(false);
    setConfirmPassword('');
    clearItemForm();
  }

  async function attemptClose(): Promise<void> {
    const saved = await saveNow();
    if (saved) closeItemDialog();
  }

  useBodyScrollLock(signal && dialogOpen);
  useSignalKeyHandler(signal && dialogOpen && !signalConfirmArchive, (event) => {
    if (event.key !== 'Escape') return false;
    void attemptClose();
    return true;
  });

  async function copyPassword(value: string): Promise<void> {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setItemError(null);
    } catch {
      setItemError('Не удалось скопировать пароль. Браузер запретил доступ к буферу.');
    }
  }

  async function confirmArchiveItem(): Promise<void> {
    if (!editing) return;
    if (signal) {
      setSignalConfirmArchive(true);
      return;
    }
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

  function toggleDirection(): void {
    setDirection((current) => (current === 'asc' ? 'desc' : 'asc'));
  }

  if (signal) {
    const updateLabel = (row: DecryptedItem) => stampLabel(row.item.updatedAt);
    const passwordStrength = strengthOf(password);
    const persisted = Boolean(itemIdRef.current || editing);
    const saveTx =
      itemSaveState === 'saving'
        ? 'Сохраняю…'
        : itemSaveState === 'saved'
          ? 'Сохранено'
          : 'Автосохранение';
    const saveIc =
      itemSaveState === 'saving' ? (
        <span className="ws-spinner" />
      ) : (
        <SignalIcon name={itemSaveState === 'saved' ? 'check' : 'pencil'} size={13} />
      );
    const mode = !config ? 'setup' : unlocked ? 'unlocked' : 'locked';

    return (
      <div className={`fa-page ws-page ws-page-vault ws-vault-mode-${mode}`}>
        <WorkspaceHeader search={search} onSearch={onSearch} controls={<></>} />
        <WorkspaceToolbar
          sectionTabs={sectionTabs}
          action={
            unlocked ? (
              <button
                type="button"
                className="ws-btn primary"
                aria-label="Новая запись"
                onClick={openCreate}
              >
                <SignalIcon name="plus" size={15} />
                <span>Новая запись</span>
              </button>
            ) : null
          }
        />

        {error ? (
          <p className="ws-inline-error" role="alert">
            {error}
          </p>
        ) : null}
        {decryptFailures > 0 ? (
          <p className="ws-inline-error" role="alert">
            <SignalIcon name="warning" size={14} />
            Не удалось расшифровать записей: {decryptFailures}. Возможно, они созданы с другим
            мастер-паролем или повреждены.
          </p>
        ) : null}

        {!config ? (
          <div className="ws-vault-stage">
            <div className="ws-vault-panel" role="form" aria-label="Создание хранилища">
              <div className="ws-vault-mark setup">
                <SignalIcon name="shield" size={26} />
              </div>
              <div className="eyebrow">Секреты</div>
              <h2 className="ws-vault-title">Новое хранилище</h2>
              <p className="ws-vault-sub">
                Придумайте мастер-пароль. Минимум 12 символов. Пароли шифруются в браузере и
                хранятся на сервере только в зашифрованном виде.
              </p>
              <div className="ws-vault-warning">
                <SignalIcon name="info" size={14} />
                <span>Мастер-пароль не хранится на сервере — не потеряйте его.</span>
              </div>
              <div className="ws-vault-field">
                <div className="ws-vault-input-wrap">
                  <SignalIcon name="lock" size={16} />
                  <input
                    type={showMasterPassword ? 'text' : 'password'}
                    value={masterPassword}
                    onChange={(event) => {
                      setMasterPassword(event.target.value);
                      if (unlockError) setUnlockError(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void setupVault();
                    }}
                    placeholder="Мастер-пароль"
                    aria-label="Мастер-пароль"
                    autoComplete="off"
                  />
                  <button
                    type="button"
                    className="ws-vault-eye"
                    aria-label={showMasterPassword ? 'Скрыть пароль' : 'Показать пароль'}
                    title={showMasterPassword ? 'Скрыть' : 'Показать'}
                    onClick={() => setShowMasterPassword((value) => !value)}
                  >
                    <SignalIcon name={showMasterPassword ? 'eyeOff' : 'eye'} size={16} />
                  </button>
                </div>
              </div>
              <div className="ws-vault-field">
                <div className="ws-vault-input-wrap">
                  <SignalIcon name="lock" size={16} />
                  <input
                    type={showMasterPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void setupVault();
                    }}
                    placeholder="Повторите пароль"
                    aria-label="Повторите пароль"
                    autoComplete="off"
                  />
                </div>
              </div>
              {unlockError ? (
                <p className="ws-vault-error" role="alert">
                  {unlockError}
                </p>
              ) : null}
              <button
                type="button"
                className="ws-btn primary ws-vault-submit"
                disabled={busy}
                onClick={() => void setupVault()}
              >
                {busy ? (
                  <>
                    <span className="ws-spinner" />
                    <span>Создаю хранилище…</span>
                  </>
                ) : (
                  'Создать хранилище'
                )}
              </button>
            </div>
            <div className="ws-vault-demo-strip">
              <SignalIcon name="shield" size={14} /> Пароли шифруются в браузере (AES-GCM) и не
              покидают его в открытом виде.
            </div>
          </div>
        ) : null}

        {config && !unlocked ? (
          <div className="ws-vault-stage">
            <div className="ws-vault-panel" role="form" aria-label="Разблокировка хранилища">
              <div className="ws-vault-mark">
                <SignalIcon name="shieldLock" size={26} />
              </div>
              <div className="eyebrow">Секреты</div>
              <h2 className="ws-vault-title">Хранилище паролей</h2>
              <p className="ws-vault-sub">
                Введите мастер-пароль, чтобы расшифровать записи на этом устройстве.
              </p>
              <div className="ws-vault-field">
                <div className="ws-vault-input-wrap">
                  <SignalIcon name="lock" size={16} />
                  <input
                    type={showMasterPassword ? 'text' : 'password'}
                    value={masterPassword}
                    onChange={(event) => {
                      setMasterPassword(event.target.value);
                      if (unlockError) setUnlockError(null);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void unlockVault();
                    }}
                    placeholder="Мастер-пароль"
                    aria-label="Мастер-пароль"
                    autoComplete="off"
                    autoFocus
                  />
                  <button
                    type="button"
                    className="ws-vault-eye"
                    aria-label={showMasterPassword ? 'Скрыть пароль' : 'Показать пароль'}
                    title={showMasterPassword ? 'Скрыть' : 'Показать'}
                    onClick={() => setShowMasterPassword((value) => !value)}
                  >
                    <SignalIcon name={showMasterPassword ? 'eyeOff' : 'eye'} size={16} />
                  </button>
                </div>
              </div>
              {unlockError ? (
                <p className="ws-vault-error" role="alert">
                  {unlockError}
                </p>
              ) : null}
              <button
                type="button"
                className="ws-btn primary ws-vault-submit"
                disabled={busy || !masterPassword}
                onClick={() => void unlockVault()}
              >
                {busy ? (
                  <>
                    <span className="ws-spinner" />
                    <span>Расшифровываю…</span>
                  </>
                ) : (
                  'Разблокировать'
                )}
              </button>
              <div className="ws-vault-hint">
                <SignalIcon name="info" size={14} />
                <span>
                  Мастер-пароль не хранится на сервере — записи расшифровываются локально.
                </span>
              </div>
            </div>
            <div className="ws-vault-demo-strip">
              <SignalIcon name="shield" size={14} /> Записи расшифровываются локально и не покидают
              браузер в открытом виде.
            </div>
          </div>
        ) : null}

        {config && unlocked ? (
          <>
            <div className="ws-vault-strip">
              <div className="ws-vault-strip-main">
                <span className="ws-vault-strip-ic">
                  <SignalIcon name="shield" size={21} />
                </span>
                <div className="ws-vault-strip-copy">
                  <div className="ws-vault-strip-title">Хранилище паролей</div>
                  <div className="ws-vault-strip-meta">
                    <span className="ws-badge ready">
                      <SignalIcon name="lockOpen" size={11} /> Разблокировано
                    </span>
                    <span>{`${decrypted.length} ${plural(decrypted.length, 'запись', 'записи', 'записей')}`}</span>
                  </div>
                </div>
              </div>
              <button type="button" className="ws-btn" onClick={lockVault}>
                <SignalIcon name="lock" size={14} />
                <span>Заблокировать</span>
              </button>
            </div>
            <div className="ws-vault-toolbar">
              <div className="ws-controls ws-vault-controls">
                <WorkspaceMenu
                  label="Сортировка"
                  signalIcon="sortAsc"
                  icon={null}
                  value={sort}
                  options={[
                    { value: 'updated' as const, label: 'По изменению' },
                    { value: 'created' as const, label: 'По созданию' },
                  ]}
                  onChange={changeSort}
                />
                <button
                  type="button"
                  className="ws-icon-btn ws-dir-btn"
                  data-dir={direction}
                  aria-label={direction === 'asc' ? 'По возрастанию' : 'По убыванию'}
                  title={direction === 'asc' ? 'По возрастанию' : 'По убыванию'}
                  onClick={toggleDirection}
                >
                  <SignalIcon name={direction === 'asc' ? 'sortAsc' : 'sortDesc'} size={15} />
                </button>
                <WorkspaceViewToggle value={view} onChange={setView} />
              </div>
            </div>
            {sortedItems.length ? (
              <div className={view === 'grid' ? 'ws-vault-grid' : 'ws-vault-list'}>
                {sortedItems.map((row) => {
                  const host = hostOf(row.data.url);
                  return (
                    <article
                      key={row.item.id}
                      className={`ws-vault-item ${view === 'grid' ? 'grid' : ''}`}
                      data-vault-id={row.item.id}
                    >
                      <button
                        type="button"
                        className="ws-vault-open"
                        aria-label={`Открыть запись ${row.data.title || 'Без названия'}`}
                        onClick={() => openEdit(row)}
                      >
                        <span className="ws-vault-tile">
                          <SignalIcon name="key" size={17} />
                        </span>
                        <span className="ws-vault-main">
                          <span className="ws-vault-item-title">
                            {row.data.title || 'Без названия'}
                          </span>
                          <span className="ws-vault-login">
                            {row.data.username || 'Логин не указан'}
                          </span>
                          <span className="ws-vault-meta">
                            {host ? (
                              <>
                                <span>{host}</span>
                                <span className="sep">·</span>
                              </>
                            ) : null}
                            <span>{updateLabel(row)}</span>
                          </span>
                        </span>
                      </button>
                      <span className="ws-vault-actions">
                        {row.data.password ? (
                          <button
                            type="button"
                            className="ws-icon-btn"
                            aria-label="Копировать пароль"
                            title="Копировать пароль"
                            onClick={(event) => {
                              event.stopPropagation();
                              void copyPassword(row.data.password);
                            }}
                          >
                            <SignalIcon name="copy" size={15} />
                          </button>
                        ) : null}
                        <span className="ws-vault-chev" aria-hidden="true">
                          <SignalIcon name="chevron" size={16} />
                        </span>
                      </span>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="fa-empty ws-empty">
                <SignalIcon name="shield" size={22} />
                <b>{decrypted.length === 0 ? 'Хранилище пусто' : 'Ничего не найдено'}</b>
                <span>
                  {decrypted.length === 0
                    ? 'Добавьте первую запись — логин, пароль и заметку.'
                    : 'Измените поисковый запрос.'}
                </span>
                {decrypted.length === 0 ? (
                  <button type="button" className="ws-btn primary" onClick={openCreate}>
                    <SignalIcon name="plus" size={14} />
                    <span>Новая запись</span>
                  </button>
                ) : null}
              </div>
            )}
          </>
        ) : null}

        {dialogOpen
          ? createPortal(
              <div className="ws-layer ws-vault-layer">
                <div
                  className="ws-scrim"
                  onClick={() => {
                    if (!archiveMutation.isPending) void attemptClose();
                  }}
                />
                <aside
                  className="ws-drawer ws-vault-drawer"
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="wsVaultDrawerLabel"
                  tabIndex={-1}
                >
                  <header className="ws-vault-drawer-head">
                    <div className="ws-vault-drawer-head-left">
                      <span className="ws-vault-drawer-mark">
                        <SignalIcon name="shield" size={18} />
                      </span>
                      <div className="ws-vault-drawer-titles">
                        <span className="eyebrow" id="wsVaultDrawerLabel">
                          Хранилище
                        </span>
                        <h2 className="ws-vault-drawer-title">
                          {persisted ? 'Изменить запись' : 'Новая запись'}
                        </h2>
                      </div>
                      <span
                        className={`ws-save ${itemSaveState}`}
                        data-ws-save-state={itemSaveState}
                      >
                        <span className="ws-save-ic">{saveIc}</span>
                        <span className="ws-save-tx">{saveTx}</span>
                      </span>
                    </div>
                    <div className="ws-drawer-head-actions">
                      {persisted ? (
                        <button
                          type="button"
                          className="ws-icon-btn"
                          aria-label="Копировать пароль"
                          title="Копировать пароль"
                          onClick={() => void copyPassword(password)}
                        >
                          <SignalIcon name="copy" size={16} />
                        </button>
                      ) : null}
                      {persisted ? (
                        <button
                          type="button"
                          className="ws-icon-btn danger"
                          aria-label="Удалить запись"
                          title="Удалить"
                          disabled={archiveMutation.isPending}
                          onClick={() => void confirmArchiveItem()}
                        >
                          <SignalIcon name="trash" size={16} />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="ws-icon-btn ws-drawer-x"
                        aria-label="Закрыть"
                        title="Закрыть"
                        onClick={() => void attemptClose()}
                      >
                        <SignalIcon name="close" size={17} />
                      </button>
                    </div>
                  </header>
                  <div className="ws-drawer-body ws-scroll-region">
                    <label className="ws-field">
                      <span className="ws-field-label">Название</span>
                      <input
                        className="ws-input"
                        type="text"
                        value={title}
                        onChange={(event) => {
                          setTitle(event.target.value);
                          if (itemError && event.target.value.trim()) setItemError(null);
                          markDirty();
                        }}
                        placeholder="Например, Биржа или Сервис"
                        aria-label="Название"
                        autoComplete="off"
                        maxLength={200}
                        autoFocus={!persisted}
                      />
                    </label>
                    <label className="ws-field">
                      <span className="ws-field-label">Логин</span>
                      <input
                        className="ws-input"
                        type="text"
                        value={username}
                        onChange={(event) => {
                          setUsername(event.target.value);
                          markDirty();
                        }}
                        placeholder="Логин или e-mail"
                        aria-label="Логин"
                        autoComplete="off"
                        maxLength={200}
                      />
                    </label>
                    <div className="ws-vault-pass-block">
                      <div className="ws-field-label">Пароль</div>
                      <div className="ws-vault-pass-row">
                        <SignalIcon name="key" size={15} />
                        <input
                          type={showItemPassword ? 'text' : 'password'}
                          className="ws-vault-pass-input"
                          value={password}
                          onChange={(event) => {
                            setPassword(event.target.value);
                            markDirty();
                          }}
                          aria-label="Пароль"
                          autoComplete="off"
                          spellCheck={false}
                          maxLength={500}
                        />
                        <button
                          type="button"
                          className="ws-vault-eye"
                          aria-label={showItemPassword ? 'Скрыть пароль' : 'Показать пароль'}
                          title={showItemPassword ? 'Скрыть' : 'Показать'}
                          onClick={() => setShowItemPassword((value) => !value)}
                        >
                          <SignalIcon name={showItemPassword ? 'eyeOff' : 'eye'} size={16} />
                        </button>
                        <button
                          type="button"
                          className="ws-icon-btn"
                          aria-label="Копировать пароль"
                          title="Копировать пароль"
                          onClick={() => void copyPassword(password)}
                        >
                          <SignalIcon name="copy" size={15} />
                        </button>
                      </div>
                      <div
                        className="ws-strength"
                        data-ws-strength={passwordStrength.score}
                        data-ws-strength-label={passwordStrength.label}
                      >
                        <div className="ws-strength-bars">
                          <i className={passwordStrength.score >= 1 ? 'on' : ''} />
                          <i className={passwordStrength.score >= 2 ? 'on' : ''} />
                          <i className={passwordStrength.score >= 3 ? 'on' : ''} />
                        </div>
                        <span className="ws-strength-label">{passwordStrength.label}</span>
                      </div>
                      <button
                        type="button"
                        className="ws-btn soft sm ws-vault-generate"
                        onClick={() => {
                          setPassword(generatePassword(20));
                          markDirty();
                        }}
                      >
                        <SignalIcon name="refresh" size={14} />
                        <span>Сгенерировать</span>
                      </button>
                    </div>
                    <label className="ws-field">
                      <span className="ws-field-label">Ссылка</span>
                      <input
                        className="ws-input"
                        type="text"
                        value={url}
                        onChange={(event) => {
                          setUrl(event.target.value);
                          markDirty();
                        }}
                        placeholder="https://"
                        aria-label="Ссылка"
                        autoComplete="off"
                        maxLength={2000}
                      />
                    </label>
                    <label className="ws-field">
                      <span className="ws-field-label">Заметка</span>
                      <textarea
                        className="ws-textarea"
                        rows={4}
                        value={notes}
                        onChange={(event) => {
                          setNotes(event.target.value);
                          markDirty();
                        }}
                        aria-label="Заметки"
                        maxLength={4000}
                      />
                    </label>
                    <p
                      className={`ws-inline-error ws-vault-error ${itemError ? '' : 'ws-hidden'}`}
                      role="alert"
                    >
                      {itemError ?? ''}
                    </p>
                  </div>
                  <footer className="ws-drawer-foot">
                    <span className="ws-foot-hint">
                      <SignalIcon name="info" size={13} /> Автосохранение при вводе и закрытии
                    </span>
                    <button
                      type="button"
                      className="ws-btn primary"
                      onClick={() => void attemptClose()}
                    >
                      {persisted ? 'Готово' : 'Сохранить'}
                    </button>
                  </footer>
                </aside>
              </div>,
              document.body,
            )
          : null}

        <SignalConfirm
          open={signalConfirmArchive}
          title="Удалить запись?"
          description={`Запись «${editing?.data.title || 'Без названия'}» будет удалена из хранилища.`}
          confirmLabel="Удалить"
          cancelLabel="Отмена"
          busy={archiveMutation.isPending}
          error={itemError}
          onConfirm={() => {
            if (editing) archiveMutation.mutate(editing.item);
          }}
          onCancel={() => setSignalConfirmArchive(false)}
        />
      </div>
    );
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
      ) : !unlocked ? (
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
      )}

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
              onChange={(event) => {
                setTitle(event.target.value);
                markDirty();
              }}
              placeholder="Например, Биржа или Сервис"
              maxLength={200}
            />
          </label>
          <label className="block text-sm text-zinc-600">
            Логин
            <Input
              className="mt-1"
              value={username}
              onChange={(event) => {
                setUsername(event.target.value);
                markDirty();
              }}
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
                  onChange={(event) => {
                    setPassword(event.target.value);
                    markDirty();
                  }}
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
                onClick={() => {
                  setPassword(generatePassword());
                  markDirty();
                }}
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
              onChange={(event) => {
                setUrl(event.target.value);
                markDirty();
              }}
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
              onChange={(event) => {
                setNotes(event.target.value);
                markDirty();
              }}
              maxLength={4000}
            />
          </label>
          {itemError ? <p className="text-sm text-red-700">{itemError}</p> : null}
        </div>
      </Drawer>
    </div>
  );
}
