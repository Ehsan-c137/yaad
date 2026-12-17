import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateDirectConversationDto {
  @IsString()
  @IsNotEmpty()
  targetUserId!: string;
}

export class CreateConversationDto {
  @IsIn(['group', 'workspace'])
  type!: 'group' | 'workspace';
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  title!: string;
  @IsOptional()
  @IsString()
  workspaceId?: string;
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  memberIds!: string[];
}

export class MarkReadDto {
  @IsString()
  @IsNotEmpty()
  lastReadMessageId!: string;
}

export class GetMessagesQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class ConversationMemberParamsDto {
  @IsString()
  @IsNotEmpty()
  conversationId!: string;
  @IsString()
  @IsNotEmpty()
  memberUserId!: string;
}

export class AddConversationMemberDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;
  @IsOptional()
  @IsIn(['owner', 'admin', 'member'])
  role?: 'admin' | 'member' | 'owner';
}

export class UpdateConversationMemberRoleDto {
  @IsIn(['owner', 'admin', 'member'])
  role!: 'admin' | 'member' | 'owner';
}
