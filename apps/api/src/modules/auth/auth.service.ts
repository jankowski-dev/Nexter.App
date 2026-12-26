import { Inject, Injectable } from '@nestjs/common';
import type {
  AuthMeResponse,
  AuthStatusResponse,
  ChangePasswordRequest,
  LoginRequest,
  LoginResponse,
  PublicUser,
  RecoveryCodeRequest,
  RecoveryCodesResponse,
  RegenerateRecoveryCodesRequest,
  ResetPasswordRequest,
  SessionsResponse,
  SetupRequest,
  SetupResponse,
  StepUpResponse,
  TotpCodeRequest,
  TwoFactorSetupResponse,
} from '@nexter/contracts';
import type { Database } from '@nexter/db';
import type { FastifyRequest } from 'fastify';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { AccountingBootstrapService } from '../accounting/accounting-bootstrap.service';
import type { AuthContext } from './auth.types';
import { AuthThrottleService } from './auth-throttle.service';
import { CryptoService } from './crypto.service';
import { SessionService, type SessionTokens } from './session.service';
import { TotpService } from './totp.service';
import type { AuthResult } from './auth.shared';
import * as loginFlows from './auth.login';
import * as recoveryFlows from './auth.recovery';
import * as sessionFlows from './auth.sessions';
import * as setupFlows from './auth.setup';

export type { AuthResult } from './auth.shared';

@Injectable()
export class AuthService {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly crypto: CryptoService,
    private readonly totp: TotpService,
    private readonly sessions: SessionService,
    private readonly throttle: AuthThrottleService,
    private readonly audit: AuditService,
    private readonly accountingBootstrap: AccountingBootstrapService,
  ) {}

  async status(): Promise<AuthStatusResponse> {
    return setupFlows.status(this.db);
  }

  async setup(dto: SetupRequest, request: FastifyRequest): Promise<AuthResult<SetupResponse>> {
    return setupFlows.setup(
      this.db,
      this.crypto,
      this.sessions,
      this.throttle,
      this.audit,
      this.accountingBootstrap,
      dto,
      request,
    );
  }

  async login(dto: LoginRequest, request: FastifyRequest): Promise<AuthResult<LoginResponse>> {
    return loginFlows.login(
      this.db,
      this.crypto,
      this.sessions,
      this.throttle,
      this.audit,
      dto,
      request,
    );
  }

  async setupTotp(auth: AuthContext, request: FastifyRequest): Promise<TwoFactorSetupResponse> {
    return loginFlows.setupTotp(this.db, this.crypto, this.totp, this.audit, auth, request);
  }

  async enableTotp(
    auth: AuthContext,
    dto: TotpCodeRequest,
    request: FastifyRequest,
  ): Promise<AuthResult<{ user: PublicUser }>> {
    return loginFlows.enableTotp(
      this.db,
      this.crypto,
      this.totp,
      this.sessions,
      this.throttle,
      this.audit,
      auth,
      dto,
      request,
    );
  }

  async verifyTotp(
    auth: AuthContext,
    dto: TotpCodeRequest,
    request: FastifyRequest,
  ): Promise<AuthResult<{ user: PublicUser }>> {
    return loginFlows.verifyTotp(
      this.db,
      this.crypto,
      this.totp,
      this.sessions,
      this.throttle,
      this.audit,
      auth,
      dto,
      request,
    );
  }

  async verifyRecovery(
    auth: AuthContext,
    dto: RecoveryCodeRequest,
    request: FastifyRequest,
  ): Promise<AuthResult<{ user: PublicUser }>> {
    return recoveryFlows.verifyRecovery(
      this.db,
      this.crypto,
      this.sessions,
      this.throttle,
      this.audit,
      auth,
      dto,
      request,
    );
  }

  async logout(auth: AuthContext, request: FastifyRequest): Promise<void> {
    return sessionFlows.logout(this.db, this.sessions, this.audit, auth, request);
  }

  me(auth: AuthContext): AuthMeResponse {
    return sessionFlows.me(auth);
  }

  async listSessions(auth: AuthContext): Promise<SessionsResponse> {
    return sessionFlows.listSessions(this.sessions, auth);
  }

  async revokeSession(
    auth: AuthContext,
    sessionId: string,
    request: FastifyRequest,
  ): Promise<void> {
    return sessionFlows.revokeSession(this.db, this.audit, auth, sessionId, request);
  }

  async stepUp(
    auth: AuthContext,
    dto: TotpCodeRequest,
    request: FastifyRequest,
  ): Promise<StepUpResponse> {
    return loginFlows.stepUp(
      this.db,
      this.crypto,
      this.totp,
      this.throttle,
      this.audit,
      auth,
      dto,
      request,
    );
  }

  async changePassword(
    auth: AuthContext,
    dto: ChangePasswordRequest,
    request: FastifyRequest,
  ): Promise<SessionTokens> {
    return recoveryFlows.changePassword(
      this.db,
      this.crypto,
      this.sessions,
      this.throttle,
      this.audit,
      auth,
      dto,
      request,
    );
  }

  async resetPassword(
    dto: ResetPasswordRequest,
    request: FastifyRequest,
  ): Promise<RecoveryCodesResponse> {
    return recoveryFlows.resetPassword(
      this.db,
      this.crypto,
      this.sessions,
      this.throttle,
      this.audit,
      dto,
      request,
    );
  }

  async regenerateRecoveryCodes(
    auth: AuthContext,
    dto: RegenerateRecoveryCodesRequest,
    request: FastifyRequest,
  ): Promise<RecoveryCodesResponse> {
    return recoveryFlows.regenerateRecoveryCodes(
      this.db,
      this.crypto,
      this.throttle,
      this.audit,
      auth,
      dto,
      request,
    );
  }
}
