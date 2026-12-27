import {
  fetchAiSettings,
  fetchSettings,
  testAiConnection,
  updateAiSettings,
  updateSettings,
} from '@/lib/api';
import { toRussianError } from '@/lib/error-messages';
import { formatDateTime } from '@/lib/format';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AUDIO_MAX_MB_MAX, AUDIO_MAX_MB_MIN, type AiTestResponse } from '@nexter/contracts';
import { SetRow, SignalError, SignalIcon, SignalLoading, SignalNote } from './signal-settings-ui';

const models = [
  { value: 'deepseek-flash', label: 'DeepSeek Flash — быстрая' },
  { value: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro — глубже' },
  { value: 'deepseek-chat', label: 'DeepSeek Chat (legacy)' },
  { value: 'deepseek-reasoner', label: 'DeepSeek Reasoner (legacy)' },
];

export function AiSettingsPage() {
  const queryClient = useQueryClient();
  const settings = useQuery({ queryKey: ['ai-settings'], queryFn: fetchAiSettings });
  const generalSettings = useQuery({ queryKey: ['settings'], queryFn: fetchSettings });
  const [enabled, setEnabled] = useState(false);
  const [model, setModel] = useState('deepseek-flash');
  const [reasoning, setReasoning] = useState<'fast' | 'reasoning'>('fast');
  const [temperature, setTemperature] = useState('0.30');
  const [maxTokens, setMaxTokens] = useState('2000');
  const [fallbackToRaw, setFallbackToRaw] = useState(true);
  const [apiKey, setApiKey] = useState('');
  const [audioMaxMb, setAudioMaxMb] = useState('');
  const [audioDirty, setAudioDirty] = useState(false);
  const [test, setTest] = useState<AiTestResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!settings.data) return;
    setEnabled(settings.data.enabled);
    setModel(settings.data.model);
    setReasoning(settings.data.reasoning);
    setTemperature(String(settings.data.temperature));
    setMaxTokens(String(settings.data.maxTokens));
    setFallbackToRaw(settings.data.fallbackToRaw);
    setDirty(false);
  }, [settings.data]);

  useEffect(() => {
    if (!generalSettings.data) return;
    setAudioMaxMb(String(generalSettings.data.audioMaxMb));
    setAudioDirty(false);
  }, [generalSettings.data]);

  const save = useMutation({
    mutationFn: () =>
      updateAiSettings({
        enabled,
        model,
        reasoning,
        temperature: Number(temperature),
        maxTokens: Number(maxTokens),
        fallbackToRaw,
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(['ai-settings'], data);
      setApiKey('');
      setError(null);
      setDirty(false);
      setNotice(
        data.enabled ? 'Настройки ИИ сохранены.' : 'Настройки сохранены, но модуль выключен.',
      );
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось сохранить настройки ИИ')),
  });

  const testMutation = useMutation({
    mutationFn: testAiConnection,
    onSuccess: (data) => {
      setTest(data);
      setError(null);
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось проверить подключение')),
  });

  const removeKey = useMutation({
    mutationFn: () => updateAiSettings({ clearApiKey: true }),
    onSuccess: (data) => {
      queryClient.setQueryData(['ai-settings'], data);
      setTest(null);
      setDirty(false);
      setNotice('API-ключ удалён.');
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось удалить ключ')),
  });

  const saveAudioLimit = useMutation({
    mutationFn: (value: number) => updateSettings({ audioMaxMb: value }),
    onSuccess: (data) => {
      queryClient.setQueryData(['settings'], data);
      setAudioDirty(false);
      setError(null);
      setNotice('Лимит аудио сохранён.');
    },
    onError: (err) => setError(toRussianError(err, 'Не удалось сохранить лимит аудио')),
  });

  function saveAudio() {
    const value = Number(audioMaxMb);
    if (!Number.isInteger(value) || value < AUDIO_MAX_MB_MIN || value > AUDIO_MAX_MB_MAX) {
      setError(
        `Лимит аудио должен быть целым числом от ${AUDIO_MAX_MB_MIN} до ${AUDIO_MAX_MB_MAX} МБ.`,
      );
      return;
    }
    saveAudioLimit.mutate(value);
  }

  function touch() {
    setDirty(true);
    setNotice(null);
    setTest(null);
    setError(null);
  }

  if (settings.isPending) {
    return (
      <>
        <h2>DeepSeek</h2>
        <SignalLoading label="Загружаю настройки DeepSeek…" />
      </>
    );
  }
  if (settings.isError || !settings.data) {
    return (
      <>
        <h2>DeepSeek</h2>
        <SignalError
          message={toRussianError(settings.error, 'Не удалось загрузить настройки ИИ')}
          onRetry={() => void settings.refetch()}
        />
      </>
    );
  }
  const data = settings.data;
  return (
    <>
      <h2>DeepSeek</h2>
      {error ? (
        <div className="fa-inline-note warn" role="alert" style={{ marginBottom: 10 }}>
          <SignalIcon name="info" size={14} />
          <span>{error}</span>
        </div>
      ) : null}
      {notice ? (
        <div className="fa-inline-note" style={{ marginBottom: 10 }}>
          <SignalIcon name="check" size={14} />
          <span>{notice}</span>
        </div>
      ) : null}

      <SetRow
        noBorder
        title="Подключение"
        desc="Провайдер DeepSeek. Ключ шифруется на сервере и никогда не возвращается в интерфейс."
      >
        <span className={`fa-badge ${data.enabled ? 'pos' : 'neutral'}`}>
          {data.enabled ? 'Модуль включён' : 'Модуль выключен'}
        </span>
        <span className={`fa-badge ${data.hasApiKey ? 'pos' : 'neutral'}`}>
          {data.hasApiKey ? 'Ключ сохранён' : 'Ключ не задан'}
        </span>
      </SetRow>

      <SetRow title="API-ключ" desc="Хранится зашифрованным на сервере; новый ключ заменяет старый">
        <input
          className="fa-input"
          style={{ width: 220 }}
          type="password"
          aria-label="API-ключ"
          autoComplete="off"
          value={apiKey}
          onChange={(event) => {
            setApiKey(event.target.value);
            touch();
          }}
          placeholder={data.hasApiKey ? 'Сохранён — введите новый' : 'sk-...'}
        />
      </SetRow>

      <SetRow title="ИИ-модуль" desc="Обработка заметок и аудио через DeepSeek">
        <label
          className="fa-small"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}
        >
          <input
            type="checkbox"
            aria-label="Включить ИИ-модуль"
            checked={enabled}
            onChange={(event) => {
              setEnabled(event.target.checked);
              touch();
            }}
          />
          Включить ИИ-модуль
        </label>
      </SetRow>

      <SetRow title="Модель" desc="Используется для заметок и расшифровки">
        <select
          className="fa-select"
          aria-label="Модель DeepSeek"
          value={model}
          onChange={(event) => {
            setModel(event.target.value);
            touch();
          }}
        >
          {models.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </select>
      </SetRow>

      <SetRow title="Режим" desc="Режим рассуждения использует DeepSeek V4 Pro">
        <select
          className="fa-select"
          aria-label="Режим мышления"
          value={reasoning}
          onChange={(event) => {
            setReasoning(event.target.value as 'fast' | 'reasoning');
            touch();
          }}
        >
          <option value="fast">Быстрый</option>
          <option value="reasoning">Рассуждение</option>
        </select>
      </SetRow>

      <SetRow title="Temperature" desc="0–2. Чем выше, тем вариативнее ответы модели">
        <input
          className="fa-input"
          style={{ width: 110 }}
          type="number"
          min={0}
          max={2}
          step={0.05}
          aria-label="Temperature"
          value={temperature}
          onChange={(event) => {
            setTemperature(event.target.value);
            touch();
          }}
        />
      </SetRow>

      <SetRow title="Максимум токенов ответа" desc="256–8192 токенов на один запрос">
        <input
          className="fa-input"
          style={{ width: 130 }}
          type="number"
          min={256}
          max={8192}
          step={128}
          aria-label="Максимум токенов ответа"
          value={maxTokens}
          onChange={(event) => {
            setMaxTokens(event.target.value);
            touch();
          }}
        />
      </SetRow>

      <SetRow
        title="Резервный режим"
        desc="Если ИИ недоступен — сохранить сырой транскрипт; иначе аудиозаметка не создастся, а ошибка останется в журнале"
      >
        <label
          className="fa-small"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 7, cursor: 'pointer' }}
        >
          <input
            type="checkbox"
            aria-label="Если ИИ недоступен — сохранить сырой транскрипт"
            checked={fallbackToRaw}
            onChange={(event) => {
              setFallbackToRaw(event.target.checked);
              touch();
            }}
          />
          Сохранить сырой транскрипт
        </label>
      </SetRow>

      <div className="fa-main-action-bar" style={{ marginTop: 12 }}>
        <button
          type="button"
          className="fa-btn primary"
          onClick={() => save.mutate()}
          disabled={save.isPending}
        >
          <SignalIcon name="check" size={13} />
          {save.isPending ? 'Сохраняю…' : 'Сохранить'}
        </button>
        <button
          type="button"
          className="fa-btn"
          onClick={() => testMutation.mutate()}
          disabled={testMutation.isPending || !data.hasApiKey || !data.enabled || dirty}
          title={
            dirty
              ? 'Сначала сохраните изменения'
              : !data.enabled
                ? 'Включите модуль и сохраните'
                : !data.hasApiKey
                  ? 'Сначала сохраните API-ключ'
                  : undefined
          }
        >
          {testMutation.isPending ? 'Проверяю…' : 'Проверить подключение'}
        </button>
        {data.hasApiKey ? (
          <button
            type="button"
            className="fa-btn"
            style={{ color: 'var(--danger)' }}
            onClick={() => removeKey.mutate()}
            disabled={removeKey.isPending}
          >
            Удалить ключ
          </button>
        ) : null}
        <span className="fa-small fa-muted">
          {dirty ? 'Есть несохранённые изменения' : `Обновлено ${formatDateTime(data.updatedAt)}`}
        </span>
      </div>

      {test ? (
        <div className={`fa-inline-note${test.ok ? '' : ' warn'}`} style={{ marginTop: 10 }}>
          <SignalIcon name={test.ok ? 'check' : 'info'} size={14} />
          <span>
            {test.ok
              ? `Подключение работает · ${test.latencyMs} мс · ${test.model}`
              : `Ошибка: ${test.error ?? 'неизвестная'}`}
          </span>
        </div>
      ) : null}

      <SetRow
        title="Аудио"
        desc="Максимальный размер аудиофайла для Viber-бота. Проверяется по исходному размеру аудио, а не по base64-копии. Допустимо от 1 до 20 МБ."
      >
        {generalSettings.isPending ? (
          <SignalLoading label="Загружаю лимит…" />
        ) : generalSettings.isError || !generalSettings.data ? (
          <SignalError
            message={toRussianError(generalSettings.error, 'Не удалось загрузить лимит аудио')}
            onRetry={() => void generalSettings.refetch()}
          />
        ) : (
          <>
            <input
              className="fa-input"
              style={{ width: 110 }}
              type="number"
              min={AUDIO_MAX_MB_MIN}
              max={AUDIO_MAX_MB_MAX}
              step={1}
              aria-label="Максимальный размер, МБ"
              value={audioMaxMb}
              onChange={(event) => {
                setAudioMaxMb(event.target.value);
                setAudioDirty(true);
                setError(null);
                setNotice(null);
              }}
            />
            <span className="fa-small fa-muted">МБ</span>
            <button
              type="button"
              className="fa-btn primary sm"
              onClick={saveAudio}
              disabled={saveAudioLimit.isPending || !audioDirty}
            >
              {saveAudioLimit.isPending ? 'Применяю…' : 'Применить лимит'}
            </button>
            <span className="fa-small fa-muted">
              {audioDirty
                ? 'Есть несохранённые изменения'
                : `Обновлено ${formatDateTime(generalSettings.data.updatedAt)}`}
            </span>
          </>
        )}
      </SetRow>

      <SetRow
        title="Что будет использовать ИИ"
        desc="Сейчас модуль готовит только аудиозаметки: расшифровка приходит из Viber-бота, ИИ делает summary и Markdown, оригинал аудио прикрепляется к заметке."
      />

      <div style={{ marginTop: 12 }}>
        <SignalNote>
          DeepSeek используется в Workspace → Заметки для улучшения текста и в аудио-заметках для
          расшифровки. Ключ хранится зашифрованным на сервере.
        </SignalNote>
      </div>
    </>
  );
}
