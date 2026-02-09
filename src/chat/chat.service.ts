import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { ConversationType, MemberRole, User } from '@prisma/client';

@Injectable()
export class ChatService {
  constructor(
    public prisma: PrismaService,
    private redis: RedisService,
  ) {}

  async createConversation(
    userId: string,
    type: ConversationType,
    memberIds: string[],
    name?: string,
    avatar?: string,
  ) {
    // For direct conversations, ensure only 2 members
    if (type === ConversationType.DIRECT && memberIds.length !== 1) {
      throw new Error('Direct conversation must have exactly 2 members');
    }

    // Add creator to member list if not already included
    const allMemberIds = Array.from(new Set([userId, ...memberIds]));

    // Check if direct conversation already exists
    if (type === ConversationType.DIRECT) {
      const existing = await this.prisma.conversation.findFirst({
        where: {
          type: ConversationType.DIRECT,
          members: {
            every: {
              userId: { in: allMemberIds },
            },
          },
        },
        include: {
          members: {
            include: { user: true },
          },
          messages: {
            take: 1,
            orderBy: { createdAt: 'desc' },
          },
        },
      });

      if (existing) {
        return existing;
      }
    }

    const conversation = await this.prisma.conversation.create({
      data: {
        type,
        name,
        avatar,
        members: {
          create: allMemberIds.map((memberId, index) => ({
            userId: memberId,
            role: index === 0 ? MemberRole.ADMIN : MemberRole.MEMBER,
          })),
        },
      },
      include: {
        members: {
          include: { user: true },
        },
      },
    });

    return conversation;
  }

  async addMembersToGroup(
    conversationId: string,
    userId: string,
    newMemberIds: string[],
  ) {
    // Check if user is admin of the group
    const member = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId,
        },
      },
    });

    if (!member || member.role !== MemberRole.ADMIN) {
      throw new ForbiddenException('Only admins can add members');
    }

    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });

    if (!conversation) {
      throw new Error('Conversation not found');
    }

    if (conversation.type !== ConversationType.GROUP) {
      throw new Error('Can only add members to group conversations');
    }

    await this.prisma.conversationMember.createMany({
      data: newMemberIds.map((memberId) => ({
        conversationId,
        userId: memberId,
        role: MemberRole.MEMBER,
      })),
      skipDuplicates: true,
    });

    return this.prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        members: {
          include: { user: true },
        },
      },
    });
  }

  async removeMemberFromGroup(
    conversationId: string,
    userId: string,
    memberIdToRemove: string,
  ) {
    const member = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId,
        },
      },
    });

    if (!member || member.role !== MemberRole.ADMIN) {
      throw new ForbiddenException('Only admins can remove members');
    }

    await this.prisma.conversationMember.delete({
      where: {
        conversationId_userId: {
          conversationId,
          userId: memberIdToRemove,
        },
      },
    });

    return { success: true };
  }

  async getConversations(userId: string) {
    const conversations = await this.prisma.conversation.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      include: {
        members: {
          include: { user: true },
        },
        messages: {
          take: 1,
          orderBy: { createdAt: 'desc' },
          include: {
            sender: true,
          },
        },
      },
      orderBy: {
        updatedAt: 'desc',
      },
    });

    return conversations;
  }

  async getMessages(
    conversationId: string,
    page: number = 1,
    limit: number = 50,
  ) {
    // Check cache first
    const cached = await this.redis.getCachedMessages(conversationId);
    if (cached && page === 1) {
      return {
        messages: cached.slice(0, limit),
        page,
        hasMore: cached.length > limit,
      };
    }

    const skip = (page - 1) * limit;

    const messages = await this.prisma.message.findMany({
      where: {
        conversationId,
        deletedAt: null,
      },
      include: {
        sender: true,
        reactions: {
          include: { user: true },
        },
        replyTo: {
          include: { sender: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit + 1,
    });

    const hasMore = messages.length > limit;
    const result = messages.slice(0, limit);

    // Cache first page
    if (page === 1) {
      await this.redis.cacheConversationMessages(conversationId, result);
    }

    return {
      messages: result,
      page,
      hasMore,
    };
  }

  async updateReadReceipt(messageId: string, userId: string) {
    await this.prisma.messageReadReceipt.upsert({
      where: {
        messageId_userId: {
          messageId,
          userId,
        },
      },
      create: {
        messageId,
        userId,
      },
      update: {
        readAt: new Date(),
      },
    });

    // Update lastSeenAt for the conversation
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: { conversationId: true },
    });

    if (message) {
      await this.prisma.conversationMember.updateMany({
        where: {
          conversationId: message.conversationId,
          userId,
        },
        data: {
          lastSeenAt: new Date(),
        },
      });
    }

    return { success: true };
  }

  async addReaction(messageId: string, userId: string, emoji: string) {
    const reaction = await this.prisma.messageReaction.upsert({
      where: {
        messageId_userId_emoji: {
          messageId,
          userId,
          emoji,
        },
      },
      create: {
        messageId,
        userId,
        emoji,
      },
      update: {},
      include: {
        user: true,
      },
    });

    // Invalidate message cache
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: { conversationId: true },
    });

    if (message) {
      await this.redis.invalidateMessageCache(message.conversationId);
    }

    return reaction;
  }

  async removeReaction(messageId: string, userId: string, emoji: string) {
    await this.prisma.messageReaction.delete({
      where: {
        messageId_userId_emoji: {
          messageId,
          userId,
          emoji,
        },
      },
    });

    // Invalidate message cache
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: { conversationId: true },
    });

    if (message) {
      await this.redis.invalidateMessageCache(message.conversationId);
    }

    return { success: true };
  }

  async searchMessages(conversationId: string, query: string) {
    // Using PostgreSQL full-text search
    const messages = await this.prisma.$queryRaw`
      SELECT m.*, 
             json_build_object('id', u.id, 'username', u.username, 'avatar', u.avatar) as sender
      FROM messages m
      JOIN users u ON m."senderId" = u.id
      WHERE m."conversationId" = ${conversationId}
        AND m."deletedAt" IS NULL
        AND to_tsvector('english', m.content) @@ plainto_tsquery('english', ${query})
      ORDER BY m."createdAt" DESC
      LIMIT 50
    `;

    return messages;
  }

  async getUserConversationStatus(conversationId: string, userId: string) {
    const member = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: {
          conversationId,
          userId,
        },
      },
    });

    if (!member) {
      throw new NotFoundException('User is not a member of this conversation');
    }

    return member;
  }
}
