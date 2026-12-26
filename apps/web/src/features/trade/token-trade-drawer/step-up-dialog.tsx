import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export function StepUpDialog({
  stepUpCode,
  stepUpError,
  setStepUpCode,
  confirmStepUp,
  cancelStepUp,
}: {
  stepUpCode: string;
  stepUpError: string | null;
  setStepUpCode: (value: string) => void;
  confirmStepUp: () => Promise<void>;
  cancelStepUp: () => void;
}) {
  return (
    <div className="dialog-overlay-enter fixed inset-0 z-[70] flex items-center justify-center bg-zinc-900/40 p-4">
      <div className="dialog-panel-enter w-full max-w-sm rounded-2xl border border-zinc-200 bg-white p-5 shadow-2xl">
        <h3 className="text-lg font-semibold text-zinc-900">Подтвердите TOTP</h3>
        <p className="mt-1 text-sm text-zinc-500">
          Для этой суммы нужен свежий код двухфакторной аутентификации.
        </p>
        <Input
          className="mt-3 font-mono tracking-[0.3em]"
          inputMode="numeric"
          autoComplete="off"
          maxLength={6}
          value={stepUpCode}
          onChange={(event) => setStepUpCode(event.target.value.replace(/\D/g, ''))}
          aria-label="Код TOTP"
        />
        {stepUpError ? <p className="mt-2 text-sm text-red-700">{stepUpError}</p> : null}
        <div className="mt-4 flex gap-2">
          <Button onClick={() => void confirmStepUp()} disabled={stepUpCode.length !== 6}>
            Подтвердить
          </Button>
          <Button variant="ghost" onClick={cancelStepUp}>
            Отмена
          </Button>
        </div>
      </div>
    </div>
  );
}
