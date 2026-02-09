import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class MessageBatchScheduler implements OnModuleInit {
  constructor(
    @InjectQueue('message-batch') private messageBatchQueue: Queue,
    private configService: ConfigService,
  ) {}

  async onModuleInit() {
    const interval = this.configService.get('MESSAGE_BATCH_INTERVAL', 10000);

    // Add repeatable job
    await this.messageBatchQueue.add(
      'batch-messages',
      {},
      {
        repeat: {
          every: interval, // milliseconds
        },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );

    console.log(
      `Message batch scheduler initialized with ${interval}ms interval`,
    );
  }
}
