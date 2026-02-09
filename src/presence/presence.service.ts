import { Injectable, OnModuleInit } from '@nestjs/common';
import { RedisService } from '../redis/redis.service';
import { Cron, CronExpression } from '@nestjs/schedule';

@Injectable()
export class PresenceService implements OnModuleInit {
  constructor(private redisService: RedisService) {}

  onModuleInit() {
    console.log('Presence service initialized');
  }

  async updateUserStatus(
    userId: string,
    status: 'online' | 'offline',
    socketId?: string,
  ) {
    if (status === 'online' && socketId) {
      await this.redisService.setUserOnline(userId, socketId);
    } else {
      await this.redisService.setUserOffline(userId);
    }
  }

  async getUserStatus(userId: string): Promise<boolean> {
    return this.redisService.isUserOnline(userId);
  }

  async getMultipleUserStatus(
    userIds: string[],
  ): Promise<Record<string, boolean>> {
    return this.redisService.getMultipleUserStatus(userIds);
  }

  async heartbeat(userId: string): Promise<void> {
    await this.redisService.updateHeartbeat(userId);
  }

  // Background job to cleanup stale connections every minute
  @Cron(CronExpression.EVERY_MINUTE)
  async cleanupStaleConnections() {
    try {
      await this.redisService.cleanupStaleConnections();
      console.log('Cleaned up stale connections');
    } catch (error) {
      console.error('Error cleaning up stale connections:', error);
    }
  }
}
