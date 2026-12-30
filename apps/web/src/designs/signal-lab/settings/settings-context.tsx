import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { SettingsV3GroupId, SettingsV3SectionId } from './settings-model';

export interface SettingsV3SaveAction {
  dirty: boolean;
  pending: boolean;
  saved: boolean;
  error: string | null;
  onSave: () => Promise<void>;
}

interface StoredSaveAction extends SettingsV3SaveAction {
  section: SettingsV3SectionId;
  token: object;
}

interface SaveSnapshot {
  section: SettingsV3SectionId;
  dirty: boolean;
  pending: boolean;
  saved: boolean;
  error: string | null;
}

type DraftNormalizer = (draft: Record<string, unknown>) => Record<string, unknown>;

type DraftsState = Partial<Record<SettingsV3SectionId, Record<string, unknown>>>;

interface SettingsV3ContextValue {
  drafts: DraftsState;
  getDraft: <T>(section: SettingsV3SectionId) => Partial<T>;
  patchDraft: (
    section: SettingsV3SectionId,
    patch: Record<string, unknown>,
    normalize?: DraftNormalizer,
  ) => void;
  clearDraft: (section: SettingsV3SectionId) => void;
  hasDrafts: boolean;
  openGroups: ReadonlySet<SettingsV3GroupId>;
  toggleGroup: (groupId: SettingsV3GroupId) => void;
  setAllGroupsOpen: (groups: readonly SettingsV3GroupId[], open: boolean) => void;
  resetOpenGroups: (initial?: readonly SettingsV3GroupId[]) => void;
  registerSaveAction: (
    section: SettingsV3SectionId | null,
    action: SettingsV3SaveAction | null,
    token: object,
  ) => void;
  getSaveAction: (section: SettingsV3SectionId) => SettingsV3SaveAction | null;
}

const SettingsV3Context = createContext<SettingsV3ContextValue | null>(null);

function cleanDraftRecord(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (entry === undefined) continue;
    if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
      const nested = cleanDraftRecord(entry as Record<string, unknown>);
      if (Object.keys(nested).length > 0) out[key] = nested;
    } else {
      out[key] = entry;
    }
  }
  return out;
}

function sameSnapshot(prev: SaveSnapshot | null, next: SaveSnapshot): boolean {
  return (
    prev !== null &&
    prev.section === next.section &&
    prev.dirty === next.dirty &&
    prev.pending === next.pending &&
    prev.saved === next.saved &&
    prev.error === next.error
  );
}

export function SettingsV3Provider({ children }: { children: ReactNode }) {
  const [drafts, setDrafts] = useState<DraftsState>({});
  const [openGroups, setOpenGroups] = useState<ReadonlySet<SettingsV3GroupId>>(() => new Set());
  const actionRef = useRef<StoredSaveAction | null>(null);
  const [snapshot, setSnapshot] = useState<SaveSnapshot | null>(null);

  const getDraft = useCallback(
    <T,>(section: SettingsV3SectionId): Partial<T> => (drafts[section] ?? {}) as Partial<T>,
    [drafts],
  );

  const patchDraft = useCallback(
    (section: SettingsV3SectionId, patch: Record<string, unknown>, normalize?: DraftNormalizer) => {
      setDrafts((current) => {
        const nextSection: Record<string, unknown> = { ...(current[section] ?? {}) };
        for (const [key, value] of Object.entries(patch)) {
          if (value === undefined) delete nextSection[key];
          else nextSection[key] = value;
        }
        const normalized = cleanDraftRecord(normalize ? normalize(nextSection) : nextSection);
        const nextDrafts: DraftsState = { ...current };
        if (Object.keys(normalized).length === 0) delete nextDrafts[section];
        else nextDrafts[section] = normalized;
        return nextDrafts;
      });
    },
    [],
  );

  const clearDraft = useCallback((section: SettingsV3SectionId) => {
    setDrafts((current) => {
      if (!current[section]) return current;
      const next = { ...current };
      delete next[section];
      return next;
    });
  }, []);

  const toggleGroup = useCallback((groupId: SettingsV3GroupId) => {
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  }, []);

  const setAllGroupsOpen = useCallback((groups: readonly SettingsV3GroupId[], open: boolean) => {
    setOpenGroups((current) => {
      const next = new Set(current);
      for (const groupId of groups) {
        if (open) next.add(groupId);
        else next.delete(groupId);
      }
      return next;
    });
  }, []);

  const resetOpenGroups = useCallback((initial: readonly SettingsV3GroupId[] = []) => {
    setOpenGroups((current) => {
      const next = new Set(initial);
      if (next.size === current.size && [...next].every((id) => current.has(id))) return current;
      return next;
    });
  }, []);

  const registerSaveAction = useCallback(
    (section: SettingsV3SectionId | null, action: SettingsV3SaveAction | null, token: object) => {
      if (!action || !section) {
        if (actionRef.current?.token !== token) return;
        actionRef.current = null;
        setSnapshot((prev) => (prev === null ? prev : null));
        return;
      }
      actionRef.current = { ...action, section, token };
      const next: SaveSnapshot = {
        section,
        dirty: action.dirty,
        pending: action.pending,
        saved: action.saved,
        error: action.error,
      };
      setSnapshot((prev) => (sameSnapshot(prev, next) ? prev : next));
    },
    [],
  );

  const getSaveAction = useCallback(
    (section: SettingsV3SectionId): SettingsV3SaveAction | null => {
      if (!snapshot || snapshot.section !== section) return null;
      return {
        dirty: snapshot.dirty,
        pending: snapshot.pending,
        saved: snapshot.saved,
        error: snapshot.error,
        onSave: async () => {
          await actionRef.current?.onSave();
        },
      };
    },
    [snapshot],
  );

  const hasDrafts = useMemo(
    () => Object.values(drafts).some((entry) => entry && Object.keys(entry).length > 0),
    [drafts],
  );

  const value = useMemo<SettingsV3ContextValue>(
    () => ({
      drafts,
      getDraft,
      patchDraft,
      clearDraft,
      hasDrafts,
      openGroups,
      toggleGroup,
      setAllGroupsOpen,
      resetOpenGroups,
      registerSaveAction,
      getSaveAction,
    }),
    [
      drafts,
      getDraft,
      patchDraft,
      clearDraft,
      hasDrafts,
      openGroups,
      toggleGroup,
      setAllGroupsOpen,
      resetOpenGroups,
      registerSaveAction,
      getSaveAction,
    ],
  );

  return <SettingsV3Context.Provider value={value}>{children}</SettingsV3Context.Provider>;
}

export function useSettingsV3(): SettingsV3ContextValue {
  const context = useContext(SettingsV3Context);
  if (!context) throw new Error('useSettingsV3 must be used inside SettingsV3Provider');
  return context;
}

export function useSettingsV3SectionDraft<T extends object>(
  section: SettingsV3SectionId,
  normalize?: (draft: Partial<T>) => Partial<T>,
): {
  draft: Partial<T>;
  patch: (patch: Partial<T>) => void;
  clear: () => void;
} {
  const { drafts, patchDraft, clearDraft } = useSettingsV3();
  const draft = (drafts[section] ?? {}) as Partial<T>;
  const patch = useCallback(
    (next: Partial<T>) => {
      patchDraft(
        section,
        next as Record<string, unknown>,
        normalize ? (raw) => normalize(raw as Partial<T>) as Record<string, unknown> : undefined,
      );
    },
    [normalize, patchDraft, section],
  );
  const clear = useCallback(() => {
    clearDraft(section);
  }, [clearDraft, section]);
  return { draft, patch, clear };
}

export function useSettingsV3SaveAction(
  section: SettingsV3SectionId,
  action: SettingsV3SaveAction,
): void {
  const { registerSaveAction } = useSettingsV3();
  const tokenRef = useRef<object>({});
  const actionRef = useRef(action);
  actionRef.current = action;
  const { dirty, pending, saved, error } = action;

  useEffect(() => {
    registerSaveAction(
      section,
      { dirty, pending, saved, error, onSave: () => actionRef.current.onSave() },
      tokenRef.current,
    );
  }, [registerSaveAction, section, dirty, pending, saved, error]);

  useEffect(
    () => () => {
      registerSaveAction(null, null, tokenRef.current);
    },
    [registerSaveAction],
  );
}
