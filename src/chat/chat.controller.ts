import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ChatService } from './chat.service';
import type { User } from '@prisma/client';
import { CreateConversationDto } from './dto/create-conversation.dto';
import { AddMembersDto } from './dto/add-members.dto';

@Controller('chat')
@UseGuards(JwtAuthGuard)
export class ChatController {
  constructor(private chatService: ChatService) {}

  @Get('conversations')
  async getConversations(@CurrentUser() user: User) {
    return this.chatService.getConversations(user.id);
  }

  @Post('conversations')
  async createConversation(
    @CurrentUser() user: User,
    @Body() dto: CreateConversationDto,
  ) {
    return this.chatService.createConversation(
      user.id,
      dto.type,
      dto.memberIds,
      dto.name,
      dto.avatar,
    );
  }

  @Get('conversations/:id/messages')
  async getMessages(
    @CurrentUser() user: User,
    @Param('id') conversationId: string,
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 50,
  ) {
    // Verify membership
    await this.chatService.getUserConversationStatus(conversationId, user.id);

    return this.chatService.getMessages(conversationId, page, limit);
  }

  @Post('conversations/:id/members')
  async addMembers(
    @CurrentUser() user: User,
    @Param('id') conversationId: string,
    @Body() dto: AddMembersDto,
  ) {
    return this.chatService.addMembersToGroup(
      conversationId,
      user.id,
      dto.userIds,
    );
  }

  @Delete('conversations/:id/members/:userId')
  async removeMember(
    @CurrentUser() user: User,
    @Param('id') conversationId: string,
    @Param('userId') memberIdToRemove: string,
  ) {
    return this.chatService.removeMemberFromGroup(
      conversationId,
      user.id,
      memberIdToRemove,
    );
  }

  @Get('messages/search')
  async searchMessages(
    @CurrentUser() user: User,
    @Query('conversationId') conversationId: string,
    @Query('query') query: string,
  ) {
    // Verify membership
    await this.chatService.getUserConversationStatus(conversationId, user.id);

    return this.chatService.searchMessages(conversationId, query);
  }
}
