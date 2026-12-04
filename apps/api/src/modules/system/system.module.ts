import { Module } from '@nestjs/common';
import { EvmRpcService } from '../swap/evm-rpc.service';
import { DataQualityService } from './data-quality.service';
import { SystemController } from './system.controller';
import { SystemService } from './system.service';

@Module({
  controllers: [SystemController],
  providers: [
    SystemService,
    DataQualityService,
    {
      provide: EvmRpcService,
      useFactory: () => new EvmRpcService(),
    },
  ],
})
export class SystemModule {}
