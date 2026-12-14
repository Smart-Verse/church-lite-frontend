export interface CommunityGroup {
  id: string;
  name: string;
  description?: string | null;
  image?: string | null;
  visibility: 'PUBLIC' | 'PRIVATE';
  createdByProfileId: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  membership?: CommunityGroupMembership;
}

export interface CommunityGroupMembership {
  groupId: string;
  status: 'ACTIVE' | 'PENDING' | 'REJECTED';
  role: 'MEMBER' | 'MODERATOR' | 'ADMIN';
}

export interface CommunityGroupMember {
  id: string;
  memberId?: string;
  groupId: string;
  profileId: string;
  role: CommunityGroupMembership['role'];
  active: boolean;
  joinedAt: string;
  displayName?: string;
  username?: string | null;
  image?: string | null;
}
