import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import * as Sentry from '@sentry/node';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { randomUUID } from 'node:crypto';
import { safeErrorForTelemetry } from './safe-error';

const statusCodes: Record<number, string> = {
  [HttpStatus.BAD_REQUEST]: 'VALIDATION_ERROR',
  [HttpStatus.UNAUTHORIZED]: 'AUTH_REQUIRED',
  [HttpStatus.FORBIDDEN]: 'FORBIDDEN',
  [HttpStatus.NOT_FOUND]: 'NOT_FOUND',
  [HttpStatus.CONFLICT]: 'CONFLICT',
  [HttpStatus.UNPROCESSABLE_ENTITY]: 'VALIDATION_ERROR',
  [HttpStatus.TOO_MANY_REQUESTS]: 'RATE_LIMITED',
  [HttpStatus.SERVICE_UNAVAILABLE]: 'INTERNAL_ERROR',
};

const contractCodes = new Set([
  'AUTH_REQUIRED',
  'INVALID_CREDENTIALS',
  'TOTP_REQUIRED',
  'TOTP_INVALID',
  'TOTP_REPLAY',
  'FORBIDDEN',
  'RATE_LIMITED',
  'VALIDATION_ERROR',
  'CONFLICT',
  'NOT_FOUND',
  'ASSET_SYMBOL_CONFLICT',
  'TOKEN_METADATA_FAILED',
  'INSUFFICIENT_LOTS',
  'NEGATIVE_BALANCE',
  'TRADE_ASSET_NOT_ALLOWED',
  'TRADE_GROUP_REQUIRED',
  'TRADE_GROUP_NOT_FOUND',
  'TRADE_GROUP_CLOSED',
  'TRADE_GROUP_ASSET_MISMATCH',
  'TRADE_AMOUNT_EXCEEDS_REMAINING',
  'TRADE_GROUP_DUST_TOO_LARGE',
  'TRADE_ACCOUNT_CHAIN_MISMATCH',
  'TRADE_IDEMPOTENCY_CONFLICT',
  'IMPORT_PARSE_ERROR',
  'IMPORT_MAPPING_ERROR',
  'IMPORT_RECONCILIATION_FAILED',
  'IMPORT_CONFLICT',
  'SWAP_DISABLED',
  'SWAP_EXECUTION_DISABLED',
  'SWAP_INSUFFICIENT_BALANCE',
  'SWAP_INSUFFICIENT_GAS_BALANCE',
  'SWAP_APPROVAL_REQUIRED',
  'SWAP_CHAIN_UNSUPPORTED',
  'SWAP_TOKEN_NOT_ALLOWED',
  'SWAP_QUOTE_FAILED',
  'SWAP_PROVIDER_ERROR',
  'SWAP_PROVIDER_UNAVAILABLE',
  'SWAP_RATE_LIMITED',
  'SWAP_VALIDATION_FAILED',
  'SWAP_PRICE_IMPACT_TOO_HIGH',
  'SWAP_STATE_INVALID',
  'SWAP_WALLET_NOT_ALLOWED',
  'SWAP_SELECTOR_NOT_CONFIGURED',
  'SWAP_SELECTOR_NOT_ALLOWED',
  'SWAP_BUILD_FAILED',
  'SWAP_SIMULATION_FAILED',
  'SWAP_GAS_TOO_HIGH',
  'SWAP_GAS_MISSING',
  'SWAP_STEP_UP_REQUIRED',
  'SWAP_APPROVAL_NOT_REQUIRED',
  'SWAP_APPROVAL_EXPIRED',
  'SWAP_CALLDATA_UNSUPPORTED',
  'SWAP_TOKEN_MISMATCH',
  'SWAP_RECIPIENT_MISMATCH',
  'SWAP_AMOUNT_MISMATCH',
  'SWAP_MIN_OUT_MISMATCH',
  'SWAP_EXECUTOR_NOT_ALLOWED',
  'SWAP_APPROVE_TARGET_NOT_ALLOWED',
  'SWAP_RECEIVER_MISMATCH',
  'SWAP_FEE_NOT_ALLOWED',
  'SWAP_PERMIT_NOT_ALLOWED',
  'SWAP_PARTIAL_FILL_NOT_ALLOWED',
  'SWAP_SIMPLE_MODE_NOT_ALLOWED',
  'SWAP_DEADLINE_INVALID',
  'SWAP_DEADLINE_PASSED',
  'SWAP_RPC_NOT_CONFIGURED',
  'SWAP_CLOSE_OUTPUT_NOT_CASH',
  'SWAP_CLOSE_ASSET_INVALID',
  'SWAP_CLOSE_GROUP_NOT_FOUND',
  'SWAP_CLOSE_GROUP_ASSET_MISMATCH',
  'SWAP_CLOSE_GROUP_CLOSED',
  'SWAP_CLOSE_GROUP_BUSY',
  'SWAP_CLOSE_AMOUNT_MISMATCH',
  'SWAP_CLOSE_GROUP_CHANGED',
  'SWAP_RECOVERY_STATE_INVALID',
  'SWAP_RECOVERY_BUILD_MISSING',
  'SWAP_RECOVERY_NOT_FOUND',
  'SWAP_RECOVERY_AMBIGUOUS',
  'SWAP_RECOVERY_MISMATCH',
  'RECONCILIATION_DISABLED',
  'RECONCILIATION_NO_ADDRESSES',
  'RECONCILIATION_FAILED',
  'BOT_DISABLED',
  'BOT_UNAUTHORIZED',
  'AI_NOT_CONFIGURED',
  'AI_PROVIDER_ERROR',
  'AI_RATE_LIMITED',
  'AI_UNAUTHORIZED',
  'AI_INVALID_RESPONSE',
  'BOT_STATIC_LIMIT_SINGLE_TOKEN',
  'BOT_STATIC_LIMIT_PRICES',
  'AUDIO_UNSUPPORTED',
  'AUDIO_TOO_LARGE',
  'SANDBOX_DISABLED',
  'SANDBOX_TOKEN_NOT_IN_FAVORITES',
  'SANDBOX_TOKEN_NOT_ELIGIBLE',
  'SANDBOX_RUN_NOT_FOUND',
  'SANDBOX_RUN_NOT_DRAFT',
  'SANDBOX_RUN_STATE_CHANGED',
  'SANDBOX_RUN_NO_TOKENS',
  'SANDBOX_RUN_CAPITAL_INVALID',
  'SANDBOX_RUN_NOT_RUNNING',
  'SANDBOX_RUN_NOT_PAUSED',
  'SANDBOX_RUN_NOT_ACTIVE',
  'SANDBOX_RUN_NOT_TERMINAL',
  'SANDBOX_RUN_TOKEN_NOT_FOUND',
  'SANDBOX_COVERAGE_MISSING',
  'SANDBOX_COVERAGE_PARTIAL',
  'SANDBOX_POSITION_NOT_FOUND',
  'PRESET_NOT_TESTED',
  'PRESET_SOURCE_RUN_INVALID',
  'SANDBOX_CLOSE_ALREADY_PENDING',
  'SANDBOX_REPORT_NOT_READY',
  'SANDBOX_REPLAY_NOT_FOUND',
  'SANDBOX_REPLAY_INVALID_STATUS',
  'SANDBOX_REPLAY_COVERAGE_MISSING',
  'SANDBOX_REPLAY_WINDOW_TOO_SHORT',
  'SANDBOX_REPLAY_TOKEN_NOT_FOUND',
  'SANDBOX_REPLAY_CAPITAL_INVALID',
  'SANDBOX_REPLAY_STATE_INVALID',
  'SANDBOX_REPLAY_NOT_COMPLETED',
  'SANDBOX_TOKEN_NOT_FOUND',
  'SANDBOX_TOKEN_DISABLED',
  'SANDBOX_TOKEN_EXISTS',
  'SANDBOX_TOKEN_KEY_INVALID',
  'SANDBOX_TOKEN_CONTRACT_MISMATCH',
  'HEALTH_DISABLED',
  'HEALTH_HABIT_ARCHIVED',
  'HEALTH_HABIT_FUTURE_DATE',
  'HEALTH_HABIT_NOT_SCHEDULED',
  'HEALTH_HABIT_SCHEDULE_EMPTY',
  'HEALTH_MEAL_FUTURE_DATE',
  'HEALTH_MEAL_LOCKED',
  'HEALTH_MEAL_NO_ALTERNATIVE',
  'HEALTH_MEAL_SLOT_INVALID',
  'HEALTH_MEASUREMENT_FUTURE_DATE',
  'HEALTH_MEASUREMENT_NOT_FOUND',
  'HEALTH_RANGE_TOO_LONG',
  'HEALTH_RECIPE_NOT_FOUND',
  'HEALTH_RECIPE_SLOT_MISMATCH',
  'HEALTH_WORKOUT_FUTURE_DATE',
  'HEALTH_WORKOUT_ITEM_NOT_FOUND',
  'HEALTH_WORKOUT_LOCKED',
  'HEALTH_WORKOUT_NO_ALTERNATIVE',
  'HEALTH_WORKOUT_PRESET_NOT_FOUND',
  'HEALTH_WORKOUT_REST_DAY',
  'FILE_TOO_LARGE',
  'FILE_EMPTY',
  'FILE_INVALID_DATA',
  'FILE_NAME_REQUIRED',
  'FILE_NAME_INVALID',
  'FILE_NAME_TAKEN',
  'FILE_CREATE_FAILED',
  'FILE_NOT_TRASHED',
  'FILE_TRASHED',
  'FILE_INLINE_FORBIDDEN',
  'FILES_QUOTA_EXCEEDED',
  'FOLDER_NOT_FOUND',
  'FOLDER_NAME_REQUIRED',
  'FOLDER_NAME_INVALID',
  'FOLDER_NAME_TAKEN',
  'FOLDER_CYCLE',
  'FOLDER_DEPTH_EXCEEDED',
  'FOLDER_CREATE_FAILED',
  'INTERNAL_ERROR',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function contractCodeForStatus(status: number): string {
  if (status === HttpStatus.UNAUTHORIZED) return 'INVALID_CREDENTIALS';
  if (status === HttpStatus.FORBIDDEN) return 'FORBIDDEN';
  if (status === HttpStatus.NOT_FOUND) return 'NOT_FOUND';
  if (status === HttpStatus.CONFLICT) return 'CONFLICT';
  if (status === HttpStatus.TOO_MANY_REQUESTS) return 'RATE_LIMITED';
  if (status >= 500) return 'INTERNAL_ERROR';
  return 'VALIDATION_ERROR';
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const reply = context.getResponse<FastifyReply>();
    const request = context.getRequest<FastifyRequest>();
    const requestId = request.id || randomUUID();

    const status =
      exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    let code = statusCodes[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'REQUEST_ERROR');
    let message = status >= 500 ? 'Internal server error' : 'Request failed';
    let details: unknown;

    if (exception instanceof HttpException) {
      const response = exception.getResponse();

      if (typeof response === 'string') {
        message = response;
      } else if (response && typeof response === 'object') {
        const record = response as Record<string, unknown>;

        if (typeof record.code === 'string') {
          code = record.code;
        }

        if (typeof record.message === 'string') {
          message = record.message;
        } else if (Array.isArray(record.message)) {
          code = 'VALIDATION_ERROR';
          message = 'Validation failed';
          details = record.message;
        }

        if (record.details !== undefined) {
          details = record.details;
        }
      }
    }

    if (!contractCodes.has(code)) {
      const reason = code;
      code = contractCodeForStatus(status);
      details = {
        ...(isPlainObject(details) ? details : {}),
        reason:
          isPlainObject(details) && typeof details.reason === 'string' ? details.reason : reason,
        ...(isPlainObject(details) || details === undefined ? {} : { originalDetails: details }),
      };
    }

    if (status >= 500) {
      const safe = safeErrorForTelemetry(exception);
      const expected = new Set([
        'SWAP_DISABLED',
        'SWAP_EXECUTION_DISABLED',
        'SWAP_PROVIDER_UNAVAILABLE',
        'SWAP_QUOTE_FAILED',
        'SWAP_BUILD_FAILED',
        'SWAP_RATE_LIMITED',
        'SWAP_SELECTOR_NOT_CONFIGURED',
      ]);

      if (expected.has(code)) {
        this.logger.warn(safe.message);
      } else {
        Sentry.captureException(safe);
        this.logger.error(safe.message, safe.stack);
      }
    }

    if (request.url.startsWith('/api/v1/')) {
      void reply.header('Cache-Control', 'no-store');
    }

    void reply.status(status).header('x-request-id', requestId).send({
      error: {
        code,
        message,
        details,
        requestId,
      },
    });
  }
}
