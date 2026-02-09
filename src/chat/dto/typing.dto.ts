import { IsString, IsBoolean } from 'class-validator';

export class TypingDto {
  @IsString()
  conversationId: string;

  @IsBoolean()
  isTyping: boolean;
}
