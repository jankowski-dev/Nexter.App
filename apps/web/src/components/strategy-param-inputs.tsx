import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import type { BotStrategyTemplate } from '@nexter/contracts';

export function StrategyParamInputs({
  template,
  values,
  onChange,
  variant = 'default',
}: {
  template: BotStrategyTemplate;
  values: Record<string, string>;
  onChange: (key: string, value: string) => void;
  variant?: 'default' | 'sheet';
}) {
  if (variant === 'sheet') {
    return (
      <div className="robot-form-grid robot-form-grid--2">
        {template.paramFields.map((field) => (
          <label key={field.key} className="robot-field">
            <span className="robot-field-label">{field.label}</span>
            {field.type === 'boolean' ? (
              <span className="robot-switch-line">
                <span className="robot-switch-state">
                  {(values[field.key] ?? 'false') === 'true' ? 'Да' : 'Нет'}
                </span>
                <Switch
                  checked={(values[field.key] ?? 'false') === 'true'}
                  onChange={(checked) => onChange(field.key, checked ? 'true' : 'false')}
                  label={field.label}
                />
              </span>
            ) : (
              <span className="robot-field-control">
                <Input
                  className={field.unit ? 'ui2-unit-input robot-input-with-unit' : undefined}
                  type="number"
                  min={field.min}
                  max={field.max}
                  step={field.step ?? (field.integer ? 1 : 'any')}
                  value={values[field.key] ?? ''}
                  onChange={(event) => onChange(field.key, event.target.value)}
                />
                {field.unit ? <span className="robot-field-unit">{field.unit}</span> : null}
              </span>
            )}
            {field.hint ? <span className="robot-field-help">{field.hint}</span> : null}
          </label>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {template.paramFields.map((field) => (
        <label key={field.key} className="block text-sm text-zinc-600">
          {field.label}
          <div className="mt-1 flex items-center gap-2">
            {field.type === 'boolean' ? (
              <Select
                className="min-w-0 flex-1"
                value={values[field.key] ?? 'false'}
                onChange={(event) => onChange(field.key, event.target.value)}
              >
                <option value="false">Нет</option>
                <option value="true">Да</option>
              </Select>
            ) : (
              <Input
                type="number"
                min={field.min}
                max={field.max}
                step={field.step ?? (field.integer ? 1 : 'any')}
                value={values[field.key] ?? ''}
                onChange={(event) => onChange(field.key, event.target.value)}
              />
            )}
            {field.unit ? <span className="text-xs text-zinc-500">{field.unit}</span> : null}
          </div>
          {field.hint ? (
            <p className="mt-1 text-[11px] leading-4 text-zinc-500">{field.hint}</p>
          ) : null}
        </label>
      ))}
    </div>
  );
}
