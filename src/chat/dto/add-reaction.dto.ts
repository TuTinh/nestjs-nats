import { IsString } from 'class-validator';

export class AddReactionDto {
  @IsString()
  messageId: string;

  @IsString()
  emoji: string;
}
