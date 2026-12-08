import { describe, expect, it } from 'vitest';
import { TASK_TIME_MINUTES } from './time-field';

describe('TimeField', () => {
  it('offers minutes in ten-minute steps only', () => {
    expect(TASK_TIME_MINUTES).toEqual(['00', '10', '20', '30', '40', '50']);
  });
});
