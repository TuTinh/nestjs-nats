import { IsString, IsArray, ArrayMinSize } from 'class-validator';

export class AddMembersDto {
  @IsString()
  conversationId: string;

  @IsArray()
  @ArrayMinSize(1)
  @IsString({ each: true })
  userIds: string[];
}
