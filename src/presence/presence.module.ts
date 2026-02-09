import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PresenceService } from './presence.service';

@Module({
  imports: [ScheduleModule.forRoot()],
  providers: [PresenceService],
  exports: [PresenceService],
})
export class PresenceModule {}
