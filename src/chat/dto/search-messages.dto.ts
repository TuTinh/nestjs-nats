import { IsString } from 'class-validator';

export class SearchMessagesDto {
  @IsString()
  conversationId: string;

  @IsString()
  query: string;
}
