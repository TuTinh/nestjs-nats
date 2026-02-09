import { Injectable, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ClientProxy,
  ClientProxyFactory,
  Transport,
} from '@nestjs/microservices';

@Injectable()
export class NatsService implements OnModuleInit {
  private client: ClientProxy;

  constructor(private configService: ConfigService) {
    this.client = ClientProxyFactory.create({
      transport: Transport.NATS,
      options: {
        servers: [this.configService.get('NATS_URL')],
      },
    } as any); // Type assertion to bypass TypeScript check
  }

  async onModuleInit() {
    await this.client.connect();
  }

  // Publish message event to NATS
  publishMessage(pattern: string, data: any): void {
    this.client.emit(pattern, data);
  }

  // Publish typing event
  publishTypingEvent(conversationId: string, data: any): void {
    this.publishMessage(`typing.${conversationId}`, data);
  }

  // Publish user presence event
  publishPresenceEvent(userId: string, status: 'online' | 'offline'): void {
    this.publishMessage(`presence.${userId}`, { userId, status });
  }

  // Publish message read event
  publishMessageRead(conversationId: string, data: any): void {
    this.publishMessage(`message.read.${conversationId}`, data);
  }

  // Publish reaction event
  publishReaction(conversationId: string, data: any): void {
    this.publishMessage(`reaction.${conversationId}`, data);
  }

  getClient(): ClientProxy {
    return this.client;
  }
}
