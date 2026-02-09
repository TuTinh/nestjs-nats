import { IsString, IsOptional, IsNumber, Min } from 'class-validator';

export class GetMessagesDto {
  @IsString()
  conversationId: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @IsNumber()
  @Min(1)
  limit?: number = 50;
}
