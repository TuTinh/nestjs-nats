import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RedisService } from '../../redis/redis.service';
import { NatsService } from '../../nats/nats.service';

@Injectable()
@Processor('message-batch')
export class MessageBatchProcessor extends WorkerHost {
  private readonly logger = new Logger(MessageBatchProcessor.name);

  constructor(
    private prisma: PrismaService,
    private redis: RedisService,
    private nats: NatsService,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    this.logger.log('Processing message batch job');

    try {
      // Get all conversations with queued messages
      const conversationIds = await this.redis.getAllQueuedConversations();

      if (conversationIds.length === 0) {
        this.logger.log('No messages to batch');
        return { processed: 0 };
      }

      let totalProcessed = 0;

      for (const conversationId of conversationIds) {
        // Get all queued messages for this conversation
        const queuedMessages =
          await this.redis.getQueuedMessages(conversationId);

        if (queuedMessages.length === 0) continue;

        this.logger.log(
          `Batching ${queuedMessages.length} messages for conversation ${conversationId}`,
        );

        try {
          // Batch insert into database
          const createdMessages = await this.prisma.message.createManyAndReturn(
            {
              data: queuedMessages.map((msg) => ({
                conversationId: msg.conversationId,
                senderId: msg.senderId,
                content: msg.content,
                type: msg.type || 'TEXT',
                replyToId: msg.replyToId || null,
              })),
            },
          );

          // Clear the queue for this conversation
          await this.redis.clearQueuedMessages(conversationId);

          // Invalidate cache
          await this.redis.invalidateMessageCache(conversationId);

          // Map temporary IDs to real IDs and publish update
          const idMapping = queuedMessages.map((qMsg, index) => ({
            tempId: qMsg.id,
            realId: createdMessages[index].id,
            conversationId,
          }));

          // Publish messages persisted event via NATS
          this.nats.publishMessage('messages.persisted', {
            conversationId,
            count: createdMessages.length,
            idMapping,
          });

          totalProcessed += createdMessages.length;
        } catch (error) {
          this.logger.error(
            `Error batching messages for conversation ${conversationId}:`,
            error,
          );
          // Don't clear queue on error - will retry on next batch
        }
      }

      this.logger.log(
        `Batch job completed. Processed ${totalProcessed} messages`,
      );
      return { processed: totalProcessed };
    } catch (error) {
      this.logger.error('Error in batch processor:', error);
      throw error;
    }
  }
}
