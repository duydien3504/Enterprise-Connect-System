export const CallType = {
  Voice: 1,
  Video: 2,
} as const;
export type CallType = (typeof CallType)[keyof typeof CallType];

export const CallScope = {
  Direct: 1,
  Group: 2,
} as const;
export type CallScope = (typeof CallScope)[keyof typeof CallScope];

export const CallStatus = {
  Initiated: 0,
  Ringing: 1,
  Ongoing: 2,
  Ended: 3,
  Declined: 4,
  Missed: 5,
} as const;
export type CallStatus = (typeof CallStatus)[keyof typeof CallStatus];

export const ParticipantStatus = {
  Inviting: 0,
  Ringing: 1,
  Joined: 2,
  Declined: 3,
  Left: 4,
  Missed: 5,
} as const;
export type ParticipantStatus = (typeof ParticipantStatus)[keyof typeof ParticipantStatus];

export interface CallParticipantDto {
  id: string;
  userId: string;
  fullName?: string;
  avatarUrl?: string;
  status: ParticipantStatus | number;
  isMuted: boolean;
  isCameraOn: boolean;
  isScreenSharing: boolean;
  joinTime?: string | null;
  leaveTime?: string | null;
}

export interface CallSessionDto {
  id: string;
  conversationId?: string | null;
  initiatorId: string;
  initiatorName?: string;
  initiatorAvatar?: string;
  type?: CallType | number;
  callType?: CallType | number;
  scope: CallScope | number;
  status: CallStatus | number;
  liveKitRoomName?: string | null;
  liveKitToken?: string | null;
  startTime?: string | null;
  connectedAt?: string | null;
  endTime?: string | null;
  durationSeconds?: number;
  endReason?: string | null;
  participants: CallParticipantDto[];
}

export interface InitiateCallPayload {
  conversationId?: string | null;
  callType: number;
  scope?: number;
  participantIds: string[];
}

export interface RespondCallPayload {
  accept: boolean;
  declineReason?: string;
}

export interface UpdateMediaStatePayload {
  isMuted?: boolean;
  isCameraOn?: boolean;
  isScreenSharing?: boolean;
}

export interface InviteParticipantsPayload {
  userIds: string[];
}

export interface IceServerDto {
  urls: string[];
  username?: string | null;
  credential?: string | null;
}
