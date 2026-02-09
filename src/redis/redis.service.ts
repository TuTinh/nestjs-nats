import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import Redis from 'ioredis';

@Injectable()
export class RedisService implements OnModuleDestroy {
  private readonly client: Redis;
  private readonly ONLINE_USERS_KEY = 'users:online';
  private readonly SOCKET_MAPPING_PREFIX = 'socket:mapping:';
  private readonly MESSAGE_QUEUE_PREFIX = 'message:queue:';
  private readonly CACHE_MESSAGES_PREFIX = 'cache:messages:';

  constructor(private configService: ConfigService) {
    this.client = new Redis({
      host: this.configService.get('REDIS_HOST'),
      port: this.configService.get('REDIS_PORT'),
      password: this.configService.get('REDIS_PASSWORD'),
    });
  }

  async onModuleDestroy() {
    await this.client.quit();
  }

  getClient(): Redis {
    return this.client;
  }

  // User Presence Management
  async setUserOnline(userId: string, socketId: string): Promise<void> {
    const timestamp = Date.now();
    await this.client
      .pipeline()
      .zadd(this.ONLINE_USERS_KEY, timestamp, userId)
      .set(`${this.SOCKET_MAPPING_PREFIX}${userId}`, socketId, 'EX', 3600) // 1 hour TTL
      .exec();
  }

  async setUserOffline(userId: string): Promise<void> {
    await this.client
      .pipeline()
      .zrem(this.ONLINE_USERS_KEY, userId)
      .del(`${this.SOCKET_MAPPING_PREFIX}${userId}`)
      .exec();
  }

  async isUserOnline(userId: string): Promise<boolean> {
    const score = await this.client.zscore(this.ONLINE_USERS_KEY, userId);
    if (!score) return false;

    const timestamp = parseInt(score);
    const now = Date.now();
    // Consider online if activity within last 30 seconds
    return now - timestamp < 30000;
  }

  async getMultipleUserStatus(
    userIds: string[],
  ): Promise<Record<string, boolean>> {
    const pipeline = this.client.pipeline();
    userIds.forEach((userId) => {
      pipeline.zscore(this.ONLINE_USERS_KEY, userId);
    });

    const results = await pipeline.exec();
    const now = Date.now();
    const statuses: Record<string, boolean> = {};

    if (!results) {
      return statuses;
    }

    userIds.forEach((userId, index) => {
      const score = results[index][1] as string | null;
      if (score) {
        const timestamp = parseInt(score);
        statuses[userId] = now - timestamp < 30000;
      } else {
        statuses[userId] = false;
      }
    });

    return statuses;
  }

  async updateHeartbeat(userId: string): Promise<void> {
    const timestamp = Date.now();
    await this.client.zadd(this.ONLINE_USERS_KEY, timestamp, userId);
  }

  // Socket Mapping Management
  async setSocketMapping(
    userId: string,
    socketId: string,
    serverId: string,
  ): Promise<void> {
    const key = `${this.SOCKET_MAPPING_PREFIX}${userId}`;
    const value = JSON.stringify({ socketId, serverId });
    await this.client.set(key, value, 'EX', 3600);
  }

  async getSocketsByUserId(userId: string): Promise<{
    socketId: string;
    serverId: string;
  } | null> {
    const key = `${this.SOCKET_MAPPING_PREFIX}${userId}`;
    const value = await this.client.get(key);
    return value ? JSON.parse(value) : null;
  }

  async removeSocketMapping(userId: string): Promise<void> {
    await this.client.del(`${this.SOCKET_MAPPING_PREFIX}${userId}`);
  }

  // Message Queue Buffer
  async pushMessageToQueue(
    conversationId: string,
    message: any,
  ): Promise<void> {
    const key = `${this.MESSAGE_QUEUE_PREFIX}${conversationId}`;
    await this.client.rpush(key, JSON.stringify(message));
  }

  async getQueuedMessages(conversationId: string): Promise<any[]> {
    const key = `${this.MESSAGE_QUEUE_PREFIX}${conversationId}`;
    const messages = await this.client.lrange(key, 0, -1);
    return messages.map((msg) => JSON.parse(msg));
  }

  async clearQueuedMessages(conversationId: string): Promise<void> {
    const key = `${this.MESSAGE_QUEUE_PREFIX}${conversationId}`;
    await this.client.del(key);
  }

  async getAllQueuedConversations(): Promise<string[]> {
    const pattern = `${this.MESSAGE_QUEUE_PREFIX}*`;
    const keys = await this.client.keys(pattern);
    return keys.map((key) => key.replace(this.MESSAGE_QUEUE_PREFIX, ''));
  }

  // Message Cache
  async cacheConversationMessages(
    conversationId: string,
    messages: any[],
    ttl: number = 300, // 5 minutes default
  ): Promise<void> {
    const key = `${this.CACHE_MESSAGES_PREFIX}${conversationId}`;
    await this.client.set(key, JSON.stringify(messages), 'EX', ttl);
  }

  async getCachedMessages(conversationId: string): Promise<any[] | null> {
    const key = `${this.CACHE_MESSAGES_PREFIX}${conversationId}`;
    const cached = await this.client.get(key);
    return cached ? JSON.parse(cached) : null;
  }

  async invalidateMessageCache(conversationId: string): Promise<void> {
    const key = `${this.CACHE_MESSAGES_PREFIX}${conversationId}`;
    await this.client.del(key);
  }

  // Cleanup stale connections
  async cleanupStaleConnections(): Promise<void> {
    const threshold = Date.now() - 60000; // 1 minute ago
    await this.client.zremrangebyscore(
      this.ONLINE_USERS_KEY,
      '-inf',
      threshold,
    );
  }
}
