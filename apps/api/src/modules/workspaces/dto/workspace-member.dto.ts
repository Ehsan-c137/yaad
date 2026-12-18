import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
} from 'class-validator';

export const WORKSPACE_ROLES = ['owner', 'member', 'viewer'] as const;
export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];

export const WORKSPACE_INVITE_ROLES = ['member', 'viewer'] as const;
export type WorkspaceInviteRole = (typeof WORKSPACE_INVITE_ROLES)[number];

export class AddMemberDto {
  @IsEmail({}, { message: 'Must be a valid email address' })
  @IsNotEmpty()
  email!: string;
  @IsOptional()
  @IsIn(WORKSPACE_ROLES, {
    message: `Role must be one of: ${WORKSPACE_ROLES.join(', ')}`,
  })
  role?: WorkspaceRole = 'member';
}

export class CreateInviteDto {
  @IsOptional()
  @IsIn(WORKSPACE_INVITE_ROLES, {
    message: `Invite role must be one of: ${WORKSPACE_INVITE_ROLES.join(', ')}`,
  })
  role?: WorkspaceInviteRole = 'member';
}

export class JoinWorkspaceDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  inviteToken?: string;
}

export interface WorkspaceInviteResponseDto {
  inviteToken: string;
  role: WorkspaceInviteRole;
  expiresAt: string;
}

export interface WorkspaceMemberResponseDto {
  id: string;
  userId: string;
  email: string;
  role: string;
  createdAt: Date;
  workspaceName?: string;
}
