import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { SettingsService } from './settings.service';
import { TokenSettingsController } from './token-settings.controller';
import { TokenSettingsService } from './token-settings.service';

@Module({
  controllers: [SettingsController, TokenSettingsController],
  providers: [SettingsService, TokenSettingsService],
  exports: [SettingsService, TokenSettingsService],
})
export class SettingsModule {}
