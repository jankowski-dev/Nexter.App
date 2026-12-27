import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Switch } from '@/components/ui/switch';
import { useState } from 'react';
import { useDesign } from './provider';
import { DesignSwitcher } from './ui/design-picker';

export function DesignGalleryPage() {
  const { manifest, designId } = useDesign();
  const [segment, setSegment] = useState<'one' | 'two' | 'three'>('one');
  const [enabled, setEnabled] = useState(true);

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-4xl flex-col gap-6 p-6">
      <header className="flex flex-col gap-2">
        <span className="text-xs uppercase tracking-wide opacity-60">
          Design lab · только для dev
        </span>
        <h1 className="text-2xl font-semibold">Проверка дизайна {manifest.name}</h1>
        <p className="text-sm opacity-70">
          Активный id: <code>{designId}</code>. Страница показывает общие примитивы, которые дизайн
          должен оформлять через свои токены и CSS.
        </p>
      </header>

      <Card>
        <CardTitle>Выбор дизайна</CardTitle>
        <CardDescription>
          Переключение мгновенное: оболочка и стили меняются без перезагрузки.
        </CardDescription>
        <div className="mt-4">
          <DesignSwitcher />
        </div>
      </Card>

      <Card>
        <CardTitle>Кнопки и бейджи</CardTitle>
        <CardDescription>Варианты кнопок и статусные тона.</CardDescription>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button>Основная</Button>
          <Button variant="secondary">Вторичная</Button>
          <Button variant="ghost">Призрачная</Button>
          <Button variant="danger">Опасная</Button>
          <Badge tone="success">Успех</Badge>
          <Badge tone="warning">Внимание</Badge>
          <Badge tone="danger">Ошибка</Badge>
          <Badge tone="info">Инфо</Badge>
        </div>
      </Card>

      <Card>
        <CardTitle>Формы и контролы</CardTitle>
        <CardDescription>Поле ввода, сегменты и переключатель.</CardDescription>
        <div className="mt-4 flex flex-col gap-4">
          <Input aria-label="Демо-поле" placeholder="Введите значение" defaultValue="Nexter" />
          <SegmentedControl
            ariaLabel="Демо-сегменты"
            value={segment}
            onChange={setSegment}
            options={[
              { value: 'one', label: 'Один' },
              { value: 'two', label: 'Два' },
              { value: 'three', label: 'Три' },
            ]}
          />
          <div className="flex items-center gap-3 text-sm">
            <Switch checked={enabled} onChange={setEnabled} label="Демо-переключатель" />
            <span>{enabled ? 'Включено' : 'Выключено'}</span>
          </div>
        </div>
      </Card>
    </main>
  );
}
