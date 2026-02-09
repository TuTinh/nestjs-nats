import { Module } from '@nestjs/common';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { ChatController } from './chat.controller';
import { AuthModule } from '../auth/auth.module';
import { QueueModule } from './queue.module';
import { MessageBatchScheduler } from './message-batch.scheduler';

@Module({
  imports: [AuthModule, QueueModule],
  providers: [ChatGateway, ChatService, MessageBatchScheduler],
  controllers: [ChatController],
  exports: [ChatService],
})
export class ChatModule {}
