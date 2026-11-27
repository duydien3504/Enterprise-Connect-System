import * as signalR from '@microsoft/signalr';
import { ENV } from '@/core/config/env';
import { tokenStorage } from '@/core/storage/tokenStorage';
import type { CallSessionDto, CallParticipantDto } from '@/features/calls/types/calls.types';

export type IncomingCallListener = (session: CallSessionDto) => void;
export type CallAnsweredListener = (callId: string, participantId: string, session: CallSessionDto) => void;
export type CallDeclinedListener = (callId: string, participantId: string, reason: string) => void;
export type CallEndedListener = (callId: string, reason: string, durationSeconds: number) => void;
export type MediaStateListener = (
  callId: string,
  participantId: string,
  isMuted?: boolean,
  isCameraOn?: boolean,
  isScreenSharing?: boolean
) => void;
export type ParticipantJoinedListener = (callId: string, participant: CallParticipantDto) => void;
export type ParticipantLeftListener = (callId: string, participantId: string) => void;
export type SignalingMessageListener = (type: string, payload: any) => void;

export class CallSignalRManager {
  private hub: signalR.HubConnection | null = null;
  private incomingListeners: Set<IncomingCallListener> = new Set();
  private answeredListeners: Set<CallAnsweredListener> = new Set();
  private declinedListeners: Set<CallDeclinedListener> = new Set();
  private endedListeners: Set<CallEndedListener> = new Set();
  private mediaStateListeners: Set<MediaStateListener> = new Set();
  private joinedListeners: Set<ParticipantJoinedListener> = new Set();
  private leftListeners: Set<ParticipantLeftListener> = new Set();
  private signalingListeners: Set<SignalingMessageListener> = new Set();
  private activeRoomIds: Set<string> = new Set();

  public async connectCall(): Promise<signalR.HubConnection> {
    if (this.hub && this.hub.state === signalR.HubConnectionState.Connected) {
      return this.hub;
    }

    this.hub = new signalR.HubConnectionBuilder()
      .withUrl(ENV.SIGNALR.CALL_HUB, {
        accessTokenFactory: () => tokenStorage.getAccessToken() || '',
        transport: signalR.HttpTransportType.WebSockets | signalR.HttpTransportType.LongPolling,
      })
      .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
      .configureLogging(signalR.LogLevel.Warning)
      .build();

    // Register Call Events from backend ICallClient
    this.hub.on('IncomingCall', (session: CallSessionDto) => {
      this.incomingListeners.forEach((l) => l(session));
    });

    this.hub.on('CallAnswered', (callId: string, participantId: string, session: CallSessionDto) => {
      this.answeredListeners.forEach((l) => l(callId, participantId, session));
    });

    this.hub.on('CallDeclined', (callId: string, participantId: string, reason: string) => {
      this.declinedListeners.forEach((l) => l(callId, participantId, reason));
    });

    this.hub.on('CallEnded', (callId: string, reason: string, durationSeconds: number) => {
      this.endedListeners.forEach((l) => l(callId, reason, durationSeconds));
    });

    this.hub.on(
      'MediaStateChanged',
      (
        callId: string,
        participantId: string,
        isMuted?: boolean,
        isCameraOn?: boolean,
        isScreenSharing?: boolean
      ) => {
        this.mediaStateListeners.forEach((l) =>
          l(callId, participantId, isMuted, isCameraOn, isScreenSharing)
        );
      }
    );

    this.hub.on('ParticipantJoined', (callId: string, participant: CallParticipantDto) => {
      this.joinedListeners.forEach((l) => l(callId, participant));
    });

    this.hub.on('ParticipantLeft', (callId: string, participantId: string) => {
      this.leftListeners.forEach((l) => l(callId, participantId));
    });

    this.hub.on('ReceiveSignalingMessage', (type: string, payload: any) => {
      this.signalingListeners.forEach((l) => l(type, payload));
    });

    this.hub.onreconnected(async () => {
      for (const roomId of this.activeRoomIds) {
        try {
          await this.hub?.invoke('JoinCallRoom', roomId);
        } catch (err) {
          console.warn('[CallSignalR] Failed to rejoin call room on reconnect:', roomId, err);
        }
      }
    });

    try {
      await this.hub.start();
      console.log('[CallSignalR] Connected to CallHub successfully');
      return this.hub;
    } catch (err) {
      console.warn('[CallSignalR] Connection to CallHub failed:', err);
      throw err;
    }
  }

  public async disconnectCall(): Promise<void> {
    if (this.hub) {
      await this.hub.stop();
      this.hub = null;
      this.activeRoomIds.clear();
    }
  }

  public async joinCallRoom(callId: string): Promise<void> {
    if (!callId) return;
    this.activeRoomIds.add(callId);
    if (this.hub && this.hub.state === signalR.HubConnectionState.Connected) {
      try {
        await this.hub.invoke('JoinCallRoom', callId);
      } catch (err) {
        console.warn('[CallSignalR] Failed to invoke JoinCallRoom:', err);
      }
    }
  }

  public async leaveCallRoom(callId: string): Promise<void> {
    if (!callId) return;
    this.activeRoomIds.delete(callId);
    if (this.hub && this.hub.state === signalR.HubConnectionState.Connected) {
      try {
        await this.hub.invoke('LeaveCallRoom', callId);
      } catch (err) {
        console.warn('[CallSignalR] Failed to invoke LeaveCallRoom:', err);
      }
    }
  }

  public async sendSignaling(targetUserId: string, type: string, payload: any): Promise<void> {
    if (this.hub && this.hub.state === signalR.HubConnectionState.Connected) {
      try {
        await this.hub.invoke('SendSignaling', targetUserId, type, payload);
      } catch (err) {
        console.warn('[CallSignalR] Failed to invoke SendSignaling:', err);
      }
    }
  }

  public onIncomingCall(listener: IncomingCallListener): () => void {
    this.incomingListeners.add(listener);
    return () => this.incomingListeners.delete(listener);
  }

  public onCallAnswered(listener: CallAnsweredListener): () => void {
    this.answeredListeners.add(listener);
    return () => this.answeredListeners.delete(listener);
  }

  public onCallDeclined(listener: CallDeclinedListener): () => void {
    this.declinedListeners.add(listener);
    return () => this.declinedListeners.delete(listener);
  }

  public onCallEnded(listener: CallEndedListener): () => void {
    this.endedListeners.add(listener);
    return () => this.endedListeners.delete(listener);
  }

  public onMediaStateChanged(listener: MediaStateListener): () => void {
    this.mediaStateListeners.add(listener);
    return () => this.mediaStateListeners.delete(listener);
  }

  public onParticipantJoined(listener: ParticipantJoinedListener): () => void {
    this.joinedListeners.add(listener);
    return () => this.joinedListeners.delete(listener);
  }

  public onParticipantLeft(listener: ParticipantLeftListener): () => void {
    this.leftListeners.add(listener);
    return () => this.leftListeners.delete(listener);
  }

  public onReceiveSignalingMessage(listener: SignalingMessageListener): () => void {
    this.signalingListeners.add(listener);
    return () => this.signalingListeners.delete(listener);
  }
}

export const callSignalRManager = new CallSignalRManager();

