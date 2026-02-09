import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
  WsException,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { UseGuards, UsePipes, ValidationPipe } from '@nestjs/common';
import { EventPattern } from '@nestjs/microservices';
import { WsJwtAuthGuard } from '../auth/ws-jwt.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChatService } from './chat.service';
import { RedisService } from '../redis/redis.service';
import { NatsService } from '../nats/nats.service';
import type { User } from '@prisma/client';
import { SendMessageDto } from './dto/send-message.dto';
import { JoinConversationDto } from './dto/join-conversation.dto';
import { TypingDto } from './dto/typing.dto';
import { AddReactionDto } from './dto/add-reaction.dto';
import { MessageReadDto } from './dto/message-read.dto';
import { SearchMessagesDto } from './dto/search-messages.dto';
import { GetMessagesDto } from './dto/get-messages.dto';

@WebSocketGateway({
  cors: {
    origin: '*',
  },
  transports: ['websocket'],
})
@UseGuards(WsJwtAuthGuard)
@UsePipes(new ValidationPipe({ transform: true }))
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  constructor(
    private chatService: ChatService,
    private redisService: RedisService,
    private natsService: NatsService,
  ) {}

  async handleConnection(client: Socket) {
    try {
      const user = (client as any).user as User;

      if (!user) {
        client.disconnect();
        return;
      }

      // Store socket mapping in Redis
      await this.redisService.setUserOnline(user.id, client.id);
      await this.redisService.setSocketMapping(
        user.id,
        client.id,
        process.env.HOSTNAME || 'server-1',
      );

      // Get user's conversations and join rooms
      const conversations = await this.chatService.getConversations(user.id);
      conversations.forEach((conv) => {
        client.join(`conversation:${conv.id}`);
      });

      // Notify online status
      this.natsService.publishPresenceEvent(user.id, 'online');

      console.log(`User ${user.username} connected with socket ${client.id}`);
    } catch (error) {
      console.error('Connection error:', error);
      client.disconnect();
    }
  }

  async handleDisconnect(client: Socket) {
    try {
      const user = (client as any).user as User;

      if (user) {
        await this.redisService.setUserOffline(user.id);
        await this.redisService.removeSocketMapping(user.id);

        // Notify offline status
        this.natsService.publishPresenceEvent(user.id, 'offline');

        console.log(`User ${user.username} disconnected`);
      }
    } catch (error) {
      console.error('Disconnect error:', error);
    }
  }

  @SubscribeMessage('joinConversation')
  async handleJoinConversation(
    @MessageBody() data: JoinConversationDto,
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: User,
  ) {
    try {
      // Verify user is member of conversation
      await this.chatService.getUserConversationStatus(
        data.conversationId,
        user.id,
      );

      client.join(`conversation:${data.conversationId}`);

      return { success: true, conversationId: data.conversationId };
    } catch (error) {
      throw new WsException(error.message);
    }
  }

  @SubscribeMessage('sendMessage')
  async handleSendMessage(
    @MessageBody() data: SendMessageDto,
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: User,
  ) {
    try {
      // Verify user is member of conversation
      await this.chatService.getUserConversationStatus(
        data.conversationId,
        user.id,
      );

      const message = {
        id: `temp-${Date.now()}-${Math.random()}`, // Temporary ID
        conversationId: data.conversationId,
        senderId: user.id,
        content: data.content,
        type: data.type || 'TEXT',
        replyToId: data.replyToId || null,
        createdAt: new Date().toISOString(),
        sender: {
          id: user.id,
          username: user.username,
          avatar: user.avatar,
        },
      };

      // Push to Redis queue for batching
      await this.redisService.pushMessageToQueue(data.conversationId, message);

      // Invalidate cache
      await this.redisService.invalidateMessageCache(data.conversationId);

      // Publish to NATS for multi-server sync
      this.natsService.publishMessage(
        `chat.message.${data.conversationId}`,
        message,
      );

      // Emit to local room (will be handled by NATS subscribers on all servers)
      return { success: true, message };
    } catch (error) {
      throw new WsException(error.message);
    }
  }

  @SubscribeMessage('typing')
  async handleTyping(
    @MessageBody() data: TypingDto,
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: User,
  ) {
    try {
      // Verify user is member of conversation
      await this.chatService.getUserConversationStatus(
        data.conversationId,
        user.id,
      );

      const typingEvent = {
        userId: user.id,
        username: user.username,
        conversationId: data.conversationId,
        isTyping: data.isTyping,
      };

      // Publish to NATS (not saved to DB)
      this.natsService.publishTypingEvent(data.conversationId, typingEvent);

      return { success: true };
    } catch (error) {
      throw new WsException(error.message);
    }
  }

  @SubscribeMessage('messageRead')
  async handleMessageRead(
    @MessageBody() data: MessageReadDto,
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: User,
  ) {
    try {
      await this.chatService.updateReadReceipt(data.messageId, user.id);

      const message = await this.chatService.prisma.message.findUnique({
        where: { id: data.messageId },
        select: { conversationId: true, senderId: true },
      });

      if (message) {
        const readEvent = {
          messageId: data.messageId,
          userId: user.id,
          conversationId: message.conversationId,
        };

        this.natsService.publishMessageRead(message.conversationId, readEvent);
      }

      return { success: true };
    } catch (error) {
      throw new WsException(error.message);
    }
  }

  @SubscribeMessage('addReaction')
  async handleAddReaction(
    @MessageBody() data: AddReactionDto,
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: User,
  ) {
    try {
      const reaction = await this.chatService.addReaction(
        data.messageId,
        user.id,
        data.emoji,
      );

      const message = await this.chatService.prisma.message.findUnique({
        where: { id: data.messageId },
        select: { conversationId: true },
      });

      if (message) {
        const reactionEvent = {
          messageId: data.messageId,
          userId: user.id,
          emoji: data.emoji,
          conversationId: message.conversationId,
          reaction,
        };

        this.natsService.publishReaction(message.conversationId, reactionEvent);
      }

      return { success: true, reaction };
    } catch (error) {
      throw new WsException(error.message);
    }
  }

  @SubscribeMessage('getMessages')
  async handleGetMessages(
    @MessageBody() data: GetMessagesDto,
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: User,
  ) {
    try {
      await this.chatService.getUserConversationStatus(
        data.conversationId,
        user.id,
      );

      const result = await this.chatService.getMessages(
        data.conversationId,
        data.page,
        data.limit,
      );

      return result;
    } catch (error) {
      throw new WsException(error.message);
    }
  }

  @SubscribeMessage('searchMessages')
  async handleSearchMessages(
    @MessageBody() data: SearchMessagesDto,
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: User,
  ) {
    try {
      await this.chatService.getUserConversationStatus(
        data.conversationId,
        user.id,
      );

      const messages = await this.chatService.searchMessages(
        data.conversationId,
        data.query,
      );

      return { messages };
    } catch (error) {
      throw new WsException(error.message);
    }
  }

  @SubscribeMessage('heartbeat')
  async handleHeartbeat(
    @ConnectedSocket() client: Socket,
    @CurrentUser() user: User,
  ) {
    await this.redisService.updateHeartbeat(user.id);
    return { success: true };
  }

  // NATS Event Handlers - Subscribe to events from other servers
  @EventPattern('chat.message.*')
  handleMessageEvent(data: any) {
    // Broadcast to Socket.io room
    this.server
      .to(`conversation:${data.conversationId}`)
      .emit('newMessage', data);
  }

  @EventPattern('typing.*')
  handleTypingEvent(data: any) {
    // Broadcast typing indicator to room
    this.server
      .to(`conversation:${data.conversationId}`)
      .emit('userTyping', data);
  }

  @EventPattern('presence.*')
  handlePresenceEvent(data: any) {
    // Broadcast user online/offline status
    this.server.emit('userPresence', data);
  }

  @EventPattern('message.read.*')
  handleReadEvent(data: any) {
    // Broadcast read receipt
    this.server
      .to(`conversation:${data.conversationId}`)
      .emit('messageRead', data);
  }

  @EventPattern('reaction.*')
  handleReactionEvent(data: any) {
    // Broadcast reaction
    this.server
      .to(`conversation:${data.conversationId}`)
      .emit('reactionAdded', data);
  }
}
