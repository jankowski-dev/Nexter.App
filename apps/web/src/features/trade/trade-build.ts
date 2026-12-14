export interface QuoteBuildSteps<TQuoted, TBuilt> {
  quote: () => Promise<TQuoted>;
  build: (quoted: TQuoted) => Promise<TBuilt>;
  cancel: (quoted: TQuoted) => Promise<unknown>;
  isStale: () => boolean;
  isStepUpRequired: (error: unknown) => boolean;
  isBuildRetryable: (error: unknown) => boolean;
  askStepUp: () => Promise<void>;
  onQuoted: (quoted: TQuoted) => void;
  onBuilding: () => void;
}

export async function quoteAndBuildWithRecovery<TQuoted, TBuilt>(
  steps: QuoteBuildSteps<TQuoted, TBuilt>,
): Promise<{ quoted: TQuoted; built: TBuilt }> {
  let quoted = await steps.quote();

  for (let attempt = 0; attempt < 2; attempt += 1) {
    if (steps.isStale()) {
      await steps.cancel(quoted).catch(() => undefined);
      throw new Error('Отменено');
    }
    steps.onQuoted(quoted);
    steps.onBuilding();

    try {
      const built = await steps.build(quoted);
      if (steps.isStale()) {
        await steps.cancel(quoted).catch(() => undefined);
        throw new Error('Отменено');
      }
      return { quoted, built };
    } catch (err) {
      if (steps.isStale()) {
        await steps.cancel(quoted).catch(() => undefined);
        throw err;
      }
      const requiresStepUp = steps.isStepUpRequired(err);
      const retryable = steps.isBuildRetryable(err);
      if (!retryable || attempt === 1) {
        await steps.cancel(quoted).catch(() => undefined);
        throw err;
      }
      if (requiresStepUp) {
        try {
          await steps.askStepUp();
        } catch (stepUpError) {
          await steps.cancel(quoted).catch(() => undefined);
          throw stepUpError;
        }
      }
      await steps.cancel(quoted).catch(() => undefined);
      quoted = await steps.quote();
    }
  }

  throw new Error('Не удалось собрать обмен');
}
