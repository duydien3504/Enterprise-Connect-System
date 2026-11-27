import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
  type ReactNode,
} from 'react';
import {
  CallType,
  CallScope,
  type CallSessionDto,
  type IceServerDto,
} from '../types/calls.types';
import { callsApi } from '../api/callsApi';
import { callSignalRManager } from '@/core/signalr/callSignalRManager';
import { callSounds } from '../utils/callSoundEffects';
import { useWebRtcCall, type UseWebRtcCallReturn } from '../hooks/useWebRtcCall';
import { tokenStorage } from '@/core/storage/tokenStorage';
import { userResolver } from '@/features/chat/api/userResolver';

export type CallStatus = 'idle' | 'outgoing' | 'incoming' | 'connected' | 'ended';

export interface PartnerDisplayInfo {
  id: string;
  name: string;
  avatarUrl?: string | null;
}

export interface RemoteMediaState {
  isMuted: boolean;
  isCameraOn: boolean;
  isScreenSharing: boolean;
}

export interface CallContextType {
  callStatus: CallStatus;
  callType: CallType;
  activeSession: CallSessionDto | null;
  incomingSession: CallSessionDto | null;
  partnerInfo: PartnerDisplayInfo | null;
  remoteMediaState: RemoteMediaState;
  callDuration: number; // in seconds
  isMinimized: boolean;
  webRtc: UseWebRtcCallReturn;
  startCall: (
    conversationId: string,
    callType: CallType,
    participantIds: string[],
    partner?: PartnerDisplayInfo,
    scope?: CallScope
  ) => Promise<void>;
  acceptIncomingCall: () => Promise<void>;
  declineIncomingCall: (reason?: string) => Promise<void>;
  endActiveCall: (reason?: string) => Promise<void>;
  toggleMute: () => void;
  toggleCamera: () => void;
  toggleScreenShare: () => void;
  toggleMinimize: () => void;
  expandModal: () => void;
}

const CallContext = createContext<CallContextType | undefined>(undefined);

export const CallProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [callStatus, setCallStatus] = useState<CallStatus>('idle');
  const [callType, setCallType] = useState<CallType>(CallType.Voice);
  const [activeSession, setActiveSession] = useState<CallSessionDto | null>(null);
  const [incomingSession, setIncomingSession] = useState<CallSessionDto | null>(null);
  const [partnerInfo, setPartnerInfo] = useState<PartnerDisplayInfo | null>(null);
  const [remoteMediaState, setRemoteMediaState] = useState<RemoteMediaState>({
    isMuted: false,
    isCameraOn: false,
    isScreenSharing: false,
  });
  const [callDuration, setCallDuration] = useState(0);
  const [isMinimized, setIsMinimized] = useState(false);

  const webRtc = useWebRtcCall();
  const currentUserIdRef = useRef<string | null>(null);
  const activeSessionRef = useRef<CallSessionDto | null>(null);
  const partnerInfoRef = useRef<PartnerDisplayInfo | null>(null);
  const iceServersRef = useRef<IceServerDto[]>([]);

  activeSessionRef.current = activeSession;
  partnerInfoRef.current = partnerInfo;

  // Track current user
  useEffect(() => {
    const user = tokenStorage.getUser();
    currentUserIdRef.current = user?.id || null;
  }, []);

  // Duration Timer for Connected Calls
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    if (callStatus === 'connected') {
      timer = setInterval(() => {
        setCallDuration((prev) => prev + 1);
      }, 1000);
    } else {
      setCallDuration(0);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [callStatus]);

  // Load ICE servers on init or demand
  const getCachedOrFreshIceServers = useCallback(async (): Promise<IceServerDto[]> => {
    if (iceServersRef.current.length > 0) {
      return iceServersRef.current;
    }
    try {
      const servers = await callsApi.getIceServers();
      iceServersRef.current = servers;
      return servers;
    } catch {
      return [{ urls: ['stun:stun.l.google.com:19302'] }];
    }
  }, []);

  /**
   * 1. INITIATE OUTGOING CALL
   */
  const startCall = useCallback(
    async (
      conversationId: string,
      type: CallType,
      participantIds: string[],
      partner?: PartnerDisplayInfo,
      scope?: CallScope
    ) => {
      try {
        console.log('[CallContext] Starting outgoing call...', { conversationId, type, participantIds, scope });
        setCallStatus('outgoing');
        setCallType(type);
        // 1. Acquire local microphone / camera
        await webRtc.startLocalMedia(type);

        // 2. Fetch ICE Servers & initialize Peer Connection
        const iceServers = await getCachedOrFreshIceServers();
        const targetUserId = participantIds[0];

        setPartnerInfo(
          partner
            ? partner
            : {
                id: targetUserId || '',
                name: 'Đang kết nối...',
                avatarUrl: undefined,
              }
        );
        setIsMinimized(false);

        // Async resolve partner's latest full name and avatar from database
        if (targetUserId) {
          userResolver
            .resolveUser(targetUserId)
            .then((profile) => {
              if (profile && profile.fullName) {
                setPartnerInfo((prev) => ({
                  id: targetUserId,
                  name: profile.fullName || prev?.name || 'Đồng nghiệp',
                  avatarUrl: profile.avatarUrl ?? prev?.avatarUrl ?? null,
                }));
              }
            })
            .catch((err) => {
              console.warn('[CallContext] Failed to resolve target partner profile:', err);
            });
        }

        webRtc.createPeerConnection(iceServers, (candidate) => {
          if (targetUserId) {
            callSignalRManager.sendSignaling(targetUserId, 'candidate', {
              candidate,
              fromUserId: currentUserIdRef.current,
            });
          }
        });

        // 3. Call REST API to create session & notify callee
        const session = await callsApi.initiateCall({
          conversationId,
          callType: type,
          scope: scope || CallScope.Direct,
          participantIds,
        });

        setActiveSession(session);
        await callSignalRManager.joinCallRoom(session.id);
      } catch (err) {
        console.error('[CallContext] Failed to start call:', err);
        callSounds.stopAll();
        webRtc.cleanup();
        setCallStatus('idle');
        setActiveSession(null);
        alert('Không thể kết nối cuộc gọi. Vui lòng kiểm tra quyền micro/camera hoặc mạng.');
      }
    },
    [webRtc, getCachedOrFreshIceServers]
  );

  /**
   * 2. ACCEPT INCOMING CALL
   */
  const acceptIncomingCall = useCallback(async () => {
    if (!incomingSession) return;
    try {
      console.log('[CallContext] Accepting incoming call...', incomingSession.id);
      callSounds.stopAll();
      const currentCallType = ((incomingSession.callType ?? incomingSession.type ?? CallType.Voice) as CallType);
      setCallType(currentCallType);
      setActiveSession(incomingSession);
      setCallStatus('connected');

      // Acquire media tracks
      await webRtc.startLocalMedia(currentCallType);

      // Ensure partner profile is resolved
      const callerId = incomingSession.initiatorId;
      if (callerId && (!partnerInfoRef.current || !partnerInfoRef.current.avatarUrl || partnerInfoRef.current.name === 'Đồng nghiệp')) {
        userResolver
          .resolveUser(callerId)
          .then((profile) => {
            if (profile && profile.fullName) {
              setPartnerInfo({
                id: callerId,
                name: profile.fullName,
                avatarUrl: profile.avatarUrl || null,
              });
            }
          })
          .catch(() => {});
      }

      // Setup WebRTC Peer
      const iceServers = await getCachedOrFreshIceServers();

      webRtc.createPeerConnection(iceServers, (candidate) => {
        if (callerId) {
          callSignalRManager.sendSignaling(callerId, 'candidate', {
            candidate,
            fromUserId: currentUserIdRef.current,
          });
        }
      });

      // Join Call Room and Send Acceptance
      await callSignalRManager.joinCallRoom(incomingSession.id);
      await callsApi.respondCall(incomingSession.id, { accept: true });
      setIncomingSession(null);
    } catch (err) {
      console.error('[CallContext] Failed to accept incoming call:', err);
      callSounds.stopAll();
      webRtc.cleanup();
      setCallStatus('idle');
      setIncomingSession(null);
      setActiveSession(null);
    }
  }, [incomingSession, webRtc, getCachedOrFreshIceServers]);

  /**
   * 3. DECLINE INCOMING CALL
   */
  const declineIncomingCall = useCallback(
    async (reason = 'Người dùng bận') => {
      callSounds.stopAll();
      if (incomingSession) {
        try {
          await callsApi.respondCall(incomingSession.id, {
            accept: false,
            declineReason: reason,
          });
        } catch (err) {
          console.warn('[CallContext] Decline error:', err);
        }
      }
      setIncomingSession(null);
      setCallStatus('idle');
    },
    [incomingSession]
  );

  /**
   * 4. END ACTIVE CALL
   */
  const endActiveCall = useCallback(
    async (reason = 'Kết thúc cuộc gọi') => {
      console.log('[CallContext] Ending active call...');
      callSounds.stopAll();
      callSounds.playEndCallTone();

      const session = activeSessionRef.current;
      if (session) {
        try {
          await callsApi.endCall(session.id, reason);
          await callSignalRManager.leaveCallRoom(session.id);
        } catch (err) {
          console.warn('[CallContext] Error ending call on server:', err);
        }
      }

      webRtc.cleanup();
      setCallStatus('ended');

      setTimeout(() => {
        setCallStatus('idle');
        setActiveSession(null);
        setIncomingSession(null);
        setPartnerInfo(null);
        setRemoteMediaState({ isMuted: false, isCameraOn: false, isScreenSharing: false });
        setIsMinimized(false);
      }, 1500);
    },
    [webRtc]
  );

  /**
   * Helper: Trigger WebRTC SDP Renegotiation (Re-offer/Answer) when camera or screen share starts
   */
  const triggerRenegotiation = useCallback(async () => {
    const partnerId = partnerInfoRef.current?.id;
    if (!partnerId || !activeSessionRef.current) return;
    try {
      console.log('[CallContext] Triggering WebRTC SDP renegotiation with partner:', partnerId);
      const offer = await webRtc.createOffer();
      if (offer && offer.sdp) {
        await callSignalRManager.sendSignaling(partnerId, 'offer', {
          sdp: offer.sdp,
          fromUserId: currentUserIdRef.current,
        });
      }
    } catch (err) {
      console.warn('[CallContext] Renegotiation error:', err);
    }
  }, [webRtc]);

  /**
   * Hardware Controls with Media State Sync
   */
  const toggleMute = useCallback(() => {
    const isMuted = webRtc.toggleMute();
    if (activeSessionRef.current) {
      callsApi
        .updateMediaState(activeSessionRef.current.id, {
          isMuted,
          isCameraOn: webRtc.isCameraOn,
          isScreenSharing: webRtc.isScreenSharing,
        })
        .catch(() => {});
    }
  }, [webRtc]);

  const toggleCamera = useCallback(async () => {
    const isCameraOn = await webRtc.toggleCamera();
    if (activeSessionRef.current) {
      callsApi
        .updateMediaState(activeSessionRef.current.id, {
          isMuted: webRtc.isMuted,
          isCameraOn,
          isScreenSharing: webRtc.isScreenSharing,
        })
        .catch(() => {});
      // Renegotiate SDP so remote peer receives new camera track with full bitrate & codecs
      await triggerRenegotiation();
    }
  }, [webRtc, triggerRenegotiation]);

  const toggleScreenShare = useCallback(async () => {
    const isSharing = await webRtc.toggleScreenShare();
    if (activeSessionRef.current) {
      callsApi
        .updateMediaState(activeSessionRef.current.id, {
          isMuted: webRtc.isMuted,
          isCameraOn: webRtc.isCameraOn,
          isScreenSharing: isSharing,
        })
        .catch(() => {});
      // Renegotiate SDP so remote peer receives screen track with full resolution & bitrate
      await triggerRenegotiation();
    }
  }, [webRtc, triggerRenegotiation]);

  // Sync server and remote peer if screen sharing stops via browser native button
  useEffect(() => {
    if (!webRtc.isScreenSharing && activeSessionRef.current && callStatus === 'connected') {
      callsApi
        .updateMediaState(activeSessionRef.current.id, {
          isMuted: webRtc.isMuted,
          isCameraOn: webRtc.isCameraOn,
          isScreenSharing: false,
        })
        .catch(() => {});
      triggerRenegotiation();
    }
  }, [webRtc.isScreenSharing, webRtc.isMuted, webRtc.isCameraOn, callStatus, triggerRenegotiation]);

  const toggleMinimize = useCallback(() => {
    setIsMinimized((prev) => !prev);
  }, []);

  const expandModal = useCallback(() => {
    setIsMinimized(false);
  }, []);

  /**
   * SIGNALR REALTIME LISTENERS
   */
  useEffect(() => {
    // 1. Incoming Call Notification
    const unsubIncoming = callSignalRManager.onIncomingCall((session) => {
      console.log('[CallContext] Received IncomingCall event:', session);
      // If currently active, callee is busy
      if (activeSessionRef.current) {
        callsApi
          .respondCall(session.id, {
            accept: false,
            declineReason: 'Đang trong cuộc gọi khác',
          })
          .catch(() => {});
        return;
      }

      setIncomingSession(session);
      setCallStatus('incoming');
      const cType = ((session.callType ?? session.type ?? CallType.Voice) as CallType);
      setCallType(cType);

      // Callee immediately joins call room to receive CallEnded even while ringing
      callSignalRManager.joinCallRoom(session.id).catch(() => {});

      // Caller info placeholder
      const caller = session.participants?.find((p) => p.userId === session.initiatorId);
      const initialCallerName = caller?.fullName || session.initiatorName || 'Đang kết nối...';
      const initialCallerAvatar = caller?.avatarUrl || session.initiatorAvatar;

      setPartnerInfo({
        id: session.initiatorId,
        name: initialCallerName,
        avatarUrl: initialCallerAvatar,
      });

      // Query DB / Cache via userResolver to get EXACT full name & avatarUrl
      if (session.initiatorId) {
        userResolver
          .resolveUser(session.initiatorId)
          .then((profile) => {
            if (profile && profile.fullName) {
              setPartnerInfo({
                id: session.initiatorId,
                name: profile.fullName,
                avatarUrl: profile.avatarUrl || null,
              });
            }
          })
          .catch((err) => {
            console.warn('[CallContext] Failed to resolve incoming caller profile:', err);
          });
      }

      callSounds.startIncomingRing();
    });

    // 2. Callee Answered
    const unsubAnswered = callSignalRManager.onCallAnswered(async (callId, participantId, session) => {
      console.log('[CallContext] Received CallAnswered event:', { callId, participantId });
      callSounds.stopAll();
      setCallStatus('connected');
      setActiveSession(session);

      const myId = currentUserIdRef.current;

      // Ensure partner info is resolved on answer
      const remotePartnerId = session?.initiatorId === myId ? participantId : session?.initiatorId;
      if (remotePartnerId && (!partnerInfoRef.current || !partnerInfoRef.current.avatarUrl || partnerInfoRef.current.name === 'Đồng nghiệp' || partnerInfoRef.current.name === 'Đang kết nối...')) {
        userResolver
          .resolveUser(remotePartnerId)
          .then((profile) => {
            if (profile && profile.fullName) {
              setPartnerInfo((prev) => ({
                id: remotePartnerId,
                name: profile.fullName || prev?.name || 'Đồng nghiệp',
                avatarUrl: profile.avatarUrl ?? prev?.avatarUrl ?? null,
              }));
            }
          })
          .catch(() => {});
      }

      // CRITICAL: ONLY Caller creates and dispatches the WebRTC SDP Offer!
      // If current user is the callee who just answered (myId === participantId), DO NOT create offer.
      const isCaller = session?.initiatorId === myId || (participantId && participantId.toLowerCase() !== myId?.toLowerCase());

      if (!isCaller) {
        console.log('[CallContext] Callee received CallAnswered - standing by for Caller SDP Offer');
        return;
      }

      // Caller creates SDP Offer and sends to callee
      try {
        console.log('[CallContext] Caller creating SDP Offer for callee:', participantId);
        const offer = await webRtc.createOffer();
        if (offer && offer.sdp) {
          console.log('[CallContext] Sending WebRTC SDP Offer to callee:', participantId);
          await callSignalRManager.sendSignaling(participantId, 'offer', {
            sdp: offer.sdp,
            fromUserId: myId,
          });
        }
      } catch (err) {
        console.error('[CallContext] Failed to send offer on answer:', err);
      }
    });

    // 3. Callee Declined
    const unsubDeclined = callSignalRManager.onCallDeclined((callId, participantId, reason) => {
      console.log('[CallContext] CallDeclined event:', { callId, participantId, reason });
      callSounds.stopAll();
      callSounds.playEndCallTone();
      webRtc.cleanup();
      setCallStatus('ended');

      setTimeout(() => {
        setCallStatus('idle');
        setActiveSession(null);
        setIncomingSession(null);
        setPartnerInfo(null);
        setRemoteMediaState({ isMuted: false, isCameraOn: false, isScreenSharing: false });
        setIsMinimized(false);
      }, 1500);
    });

    // 4. Call Ended
    const unsubEnded = callSignalRManager.onCallEnded((callId, reason, duration) => {
      console.log('[CallContext] CallEnded event:', { callId, reason, duration });
      callSounds.stopAll();
      callSounds.playEndCallTone();
      webRtc.cleanup();

      // Immediately dismiss incoming dialog if it was for this call
      setIncomingSession(null);
      setCallStatus((prev) => (prev === 'incoming' || prev === 'outgoing' || prev === 'connected' ? 'ended' : prev));

      setTimeout(() => {
        setCallStatus('idle');
        setActiveSession(null);
        setIncomingSession(null);
        setPartnerInfo(null);
        setRemoteMediaState({ isMuted: false, isCameraOn: false, isScreenSharing: false });
        setIsMinimized(false);
      }, 1000);
    });

    // 5. WebRTC Signaling (Offer, Answer, Candidate)
    const unsubSignaling = callSignalRManager.onReceiveSignalingMessage(async (type, payload) => {
      console.log('[CallContext] Received signaling message:', type, payload);
      try {
        if (type === 'offer') {
          const offerSdp = payload.sdp || payload.offer?.sdp || payload.Sdp;
          const fromUserId = payload.fromUserId || payload.FromUserId;
          if (offerSdp && fromUserId) {
            console.log('[CallContext] Handling remote SDP Offer & generating Answer...');
            const answer = await webRtc.handleOfferAndCreateAnswer(offerSdp);
            if (answer && answer.sdp) {
              console.log('[CallContext] Sending WebRTC SDP Answer to caller:', fromUserId);
              await callSignalRManager.sendSignaling(fromUserId, 'answer', {
                sdp: answer.sdp,
                fromUserId: currentUserIdRef.current,
              });
            }
          }
        } else if (type === 'answer') {
          const answerSdp = payload.sdp || payload.answer?.sdp || payload.Sdp;
          if (answerSdp) {
            console.log('[CallContext] Handling remote SDP Answer...');
            await webRtc.handleAnswer(answerSdp);
          }
        } else if (type === 'candidate') {
          const candidateData =
            payload.candidate !== undefined && typeof payload.candidate === 'object'
              ? payload.candidate
              : payload;
          if (candidateData) {
            await webRtc.handleRemoteCandidate(candidateData);
          }
        }
      } catch (err) {
        console.error('[CallContext] Error handling signaling message:', err);
      }
    });

    // 6. Media State Changed (Realtime Hardware Camera / Screen Sync)
    const unsubMediaState = callSignalRManager.onMediaStateChanged(
      (callId, participantId, isMuted, isCameraOn, isScreenSharing) => {
        console.log('[CallContext] MediaStateChanged:', { callId, participantId, isMuted, isCameraOn, isScreenSharing });
        const myId = currentUserIdRef.current;
        if (!participantId || participantId.toLowerCase() !== myId?.toLowerCase()) {
          setRemoteMediaState({
            isMuted: Boolean(isMuted),
            isCameraOn: Boolean(isCameraOn),
            isScreenSharing: Boolean(isScreenSharing),
          });
        }
      }
    );

    return () => {
      unsubIncoming();
      unsubAnswered();
      unsubDeclined();
      unsubEnded();
      unsubSignaling();
      unsubMediaState();
    };
  }, [webRtc]);

  return (
    <CallContext.Provider
      value={{
        callStatus,
        callType,
        activeSession,
        incomingSession,
        partnerInfo,
        remoteMediaState,
        callDuration,
        isMinimized,
        webRtc,
        startCall,
        acceptIncomingCall,
        declineIncomingCall,
        endActiveCall,
        toggleMute,
        toggleCamera,
        toggleScreenShare,
        toggleMinimize,
        expandModal,
      }}
    >
      {children}
    </CallContext.Provider>
  );
};

export const useCallContext = (): CallContextType => {
  const context = useContext(CallContext);
  if (!context) {
    throw new Error('useCallContext must be used within a CallProvider');
  }
  return context;
};
