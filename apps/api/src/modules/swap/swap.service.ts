import { Inject, Injectable, Logger } from '@nestjs/common';
import type { Database } from '@nexter/db';
import type {
  SwapBalancesResponse,
  SwapBuildRequest,
  SwapBuildResponse,
  SwapConfigResponse,
  SwapOrderDetail,
  SwapOrdersQuery,
  SwapOrdersResponse,
  SwapPreview,
  SwapQuoteRequest,
  SwapResolveRequest,
  SwapSubmitRequest,
} from '@nexter/contracts';
import type { AuthContext } from '../auth/auth.types';
import { AccountsService } from '../accounting/accounts.service';
import { AssetsService } from '../accounting/assets.service';
import { PricingService } from '../accounting/pricing.service';
import { TradeIntentService } from '../accounting/trade-intent.service';
import { WatchedAddressesService } from '../reconciliation/watched-addresses.service';
import { SettingsService } from '../settings/settings.service';
import { AuditService } from '../../shared/audit/audit.service';
import { DB } from '../../shared/db/db.module';
import { EvmRpcService } from './evm-rpc.service';
import { KyberSwapClient } from './kyber-swap.client';
import { SwapTrackingService } from './swap-tracking.service';
import { SwapCloseGroups } from './swap-service/close-groups';
import { SwapBuildFailureRecorder } from './swap-service/build-failures';
import { SwapBuildOperations } from './swap-service/build';
import { SwapMarketImpact } from './swap-service/market-impact';
import { SwapOrderAccess } from './swap-service/order-access';
import { SwapOrderStateOperations } from './swap-service/order-state';
import { SwapOverviewOperations } from './swap-service/overview';
import { SwapPreviewOperations } from './swap-service/preview';
import { SwapProviderGuard } from './swap-service/provider-guard';
import { SwapQuoteOperations } from './swap-service/quote';
import { SwapReadyOperations } from './swap-service/ready';
import { SwapResolveOperations } from './swap-service/resolve';
import { SwapRouteCache } from './swap-service/route-cache';
import type { SwapMeta } from './swap-service/shared';

@Injectable()
export class SwapService {
  private readonly overview: SwapOverviewOperations;
  private readonly previews: SwapPreviewOperations;
  private readonly quotes: SwapQuoteOperations;
  private readonly builds: SwapBuildOperations;
  private readonly readiness: SwapReadyOperations;
  private readonly orderState: SwapOrderStateOperations;
  private readonly resolution: SwapResolveOperations;

  constructor(
    @Inject(DB) db: Database,
    kyber: KyberSwapClient,
    rpc: EvmRpcService,
    audit: AuditService,
    accounts: AccountsService,
    assets: AssetsService,
    pricing: PricingService,
    intents: TradeIntentService,
    settings: SettingsService,
    watched: WatchedAddressesService,
    tracking: SwapTrackingService,
  ) {
    const logger = new Logger(SwapService.name);
    const orderAccess = new SwapOrderAccess(db, audit, intents);
    const closeGroups = new SwapCloseGroups(db, assets, audit);
    const providerGuard = new SwapProviderGuard();
    const routeCache = new SwapRouteCache();
    const marketImpact = new SwapMarketImpact(assets, pricing);
    const buildFailures = new SwapBuildFailureRecorder(db, audit, logger);

    this.overview = new SwapOverviewOperations(settings, kyber, rpc);
    this.previews = new SwapPreviewOperations(
      kyber,
      settings,
      providerGuard,
      routeCache,
      marketImpact,
    );
    this.quotes = new SwapQuoteOperations(
      db,
      kyber,
      accounts,
      assets,
      settings,
      audit,
      orderAccess,
      closeGroups,
      providerGuard,
      routeCache,
      marketImpact,
    );
    this.builds = new SwapBuildOperations(
      db,
      kyber,
      rpc,
      audit,
      settings,
      watched,
      logger,
      orderAccess,
      closeGroups,
      providerGuard,
      buildFailures,
    );
    this.readiness = new SwapReadyOperations(db, rpc, audit, settings, orderAccess, closeGroups);
    this.orderState = new SwapOrderStateOperations(db, rpc, audit, orderAccess, closeGroups);
    this.resolution = new SwapResolveOperations(db, audit, tracking, orderAccess);
  }

  config(): Promise<SwapConfigResponse> {
    return this.overview.config();
  }

  balances(chain: string, wallet: string): Promise<SwapBalancesResponse> {
    return this.overview.balances(chain, wallet);
  }

  preview(input: SwapQuoteRequest): Promise<SwapPreview> {
    return this.previews.preview(input);
  }

  quote(userId: string, input: SwapQuoteRequest, meta: SwapMeta): Promise<SwapOrderDetail> {
    return this.quotes.quote(userId, input, meta);
  }

  build(auth: AuthContext, input: SwapBuildRequest, meta: SwapMeta): Promise<SwapBuildResponse> {
    return this.builds.build(auth, input, meta);
  }

  ready(auth: AuthContext, orderId: string, meta: SwapMeta): Promise<SwapBuildResponse> {
    return this.readiness.ready(auth, orderId, meta);
  }

  signing(auth: AuthContext, orderId: string, meta: SwapMeta): Promise<SwapOrderDetail> {
    return this.orderState.signing(auth, orderId, meta);
  }

  cancelSigning(auth: AuthContext, orderId: string, meta: SwapMeta): Promise<SwapOrderDetail> {
    return this.orderState.cancelSigning(auth, orderId, meta);
  }

  submit(
    auth: AuthContext,
    orderId: string,
    input: SwapSubmitRequest,
    meta: SwapMeta,
  ): Promise<SwapOrderDetail> {
    return this.orderState.submit(auth, orderId, input, meta);
  }

  cancel(userId: string, orderId: string, meta: SwapMeta): Promise<SwapOrderDetail> {
    return this.orderState.cancel(userId, orderId, meta);
  }

  list(userId: string, query: SwapOrdersQuery): Promise<SwapOrdersResponse> {
    return this.orderState.list(userId, query);
  }

  resolve(
    auth: AuthContext,
    orderId: string,
    input: SwapResolveRequest,
    meta: SwapMeta,
  ): Promise<void> {
    return this.resolution.resolve(auth, orderId, input, meta);
  }

  get(userId: string, orderId: string): Promise<SwapOrderDetail> {
    return this.orderState.get(userId, orderId);
  }
}
