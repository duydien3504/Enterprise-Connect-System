import { apiClient } from '@/core/api/apiClient';
import { API_ENDPOINTS } from '@/core/api/endpoints';
import type {
  CallSessionDto,
  CallParticipantDto,
  InitiateCallPayload,
  RespondCallPayload,
  UpdateMediaStatePayload,
  IceServerDto,
} from '../types/calls.types';

export const callsApi = {
  /**
   * Khởi tạo cuộc gọi thoại hoặc video mới (POST /api/Calls/initiate)
   */
  initiateCall: async (payload: InitiateCallPayload): Promise<CallSessionDto> => {
    const { data } = await apiClient.post<CallSessionDto>(
      API_ENDPOINTS.CALLS.INITIATE,
      {
        conversationId: payload.conversationId || null,
        callType: payload.callType,
        scope: payload.scope || 1,
        participantIds: payload.participantIds,
      }
    );
    return data;
  },

  /**
   * Phản hồi cuộc gọi đến (POST /api/Calls/{id}/respond)
   */
  respondCall: async (callId: string, payload: RespondCallPayload): Promise<CallSessionDto> => {
    const { data } = await apiClient.post<CallSessionDto>(
      API_ENDPOINTS.CALLS.RESPOND(callId),
      payload
    );
    return data;
  },

  /**
   * Kết thúc cuộc gọi (POST /api/Calls/{id}/end)
   */
  endCall: async (callId: string, reason?: string): Promise<CallSessionDto> => {
    const { data } = await apiClient.post<CallSessionDto>(
      API_ENDPOINTS.CALLS.END(callId),
      { reason: reason || 'Cuộc gọi kết thúc bởi người dùng' }
    );
    return data;
  },

  /**
   * Cập nhật trạng thái Micro, Camera, Chia sẻ màn hình (PUT /api/Calls/{id}/media-state)
   */
  updateMediaState: async (
    callId: string,
    payload: UpdateMediaStatePayload
  ): Promise<CallParticipantDto> => {
    const { data } = await apiClient.put<CallParticipantDto>(
      API_ENDPOINTS.CALLS.MEDIA_STATE(callId),
      payload
    );
    return data;
  },

  /**
   * Mời thêm người dùng vào cuộc gọi (POST /api/Calls/{id}/invite)
   */
  inviteParticipants: async (callId: string, userIds: string[]): Promise<CallSessionDto> => {
    const { data } = await apiClient.post<CallSessionDto>(
      API_ENDPOINTS.CALLS.INVITE(callId),
      { userIds }
    );
    return data;
  },

  /**
   * Lấy lịch sử cuộc gọi (GET /api/Calls/history)
   */
  getCallHistory: async (skip = 0, take = 30): Promise<CallSessionDto[]> => {
    const { data } = await apiClient.get<CallSessionDto[]>(
      API_ENDPOINTS.CALLS.HISTORY,
      {
        params: { skip, take },
      }
    );
    return data;
  },

  /**
   * Lấy danh sách cấu hình ICE Server (GET /api/Calls/ice-servers)
   */
  getIceServers: async (): Promise<IceServerDto[]> => {
    try {
      const { data } = await apiClient.get<IceServerDto[]>(
        API_ENDPOINTS.CALLS.ICE_SERVERS
      );
      return data;
    } catch {
      // Fallback Google STUN servers if network error
      return [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
    }
  },
};
