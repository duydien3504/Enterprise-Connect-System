import { useState, useRef, useCallback, useEffect } from 'react';
import { CallType, type IceServerDto } from '../types/calls.types';

const DEFAULT_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

/**
 * Accurately retrieves the video transceiver from RTCPeerConnection
 */
const getVideoTransceiver = (pc: RTCPeerConnection): RTCRtpTransceiver | undefined => {
  return pc.getTransceivers().find(
    (t) =>
      t.receiver?.track?.kind === 'video' ||
      t.sender?.track?.kind === 'video' ||
      (t as any).mid === 'video'
  );
};

export interface UseWebRtcCallReturn {
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  isMuted: boolean;
  isCameraOn: boolean;
  isScreenSharing: boolean;
  iceConnectionState: RTCIceConnectionState;
  startLocalMedia: (callType: CallType) => Promise<MediaStream | null>;
  createPeerConnection: (
    iceServers: IceServerDto[],
    onIceCandidate: (candidate: RTCIceCandidate) => void
  ) => RTCPeerConnection;
  createOffer: () => Promise<RTCSessionDescriptionInit | null>;
  handleOfferAndCreateAnswer: (offerSdp: string) => Promise<RTCSessionDescriptionInit | null>;
  handleAnswer: (answerSdp: string) => Promise<void>;
  handleRemoteCandidate: (candidateInit: RTCIceCandidateInit) => Promise<void>;
  toggleMute: () => boolean;
  toggleCamera: () => Promise<boolean>;
  toggleScreenShare: () => Promise<boolean>;
  cleanup: () => void;
}

export const useWebRtcCall = (): UseWebRtcCallReturn => {
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isCameraOn, setIsCameraOn] = useState(false);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [iceConnectionState, setIceConnectionState] = useState<RTCIceConnectionState>('new');

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const screenTrackRef = useRef<MediaStreamTrack | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);

  // Keep localStreamRef synced
  useEffect(() => {
    localStreamRef.current = localStream;
  }, [localStream]);

  /**
   * Acquire Microphone and Camera tracks with graceful fallback
   */
  const startLocalMedia = useCallback(async (callType: CallType): Promise<MediaStream | null> => {
    try {
      const wantVideo = callType === CallType.Video;
      let stream: MediaStream;

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: wantVideo
            ? {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: 'user',
              }
            : false,
        });
      } catch (mediaErr) {
        if (wantVideo) {
          console.warn('[WebRTC] Camera access failed, falling back to Audio only', mediaErr);
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
            video: false,
          });
        } else {
          throw mediaErr;
        }
      }

      setLocalStream(stream);
      localStreamRef.current = stream;
      setIsCameraOn(stream.getVideoTracks().length > 0 && stream.getVideoTracks()[0].enabled);
      setIsMuted(!stream.getAudioTracks().some((t) => t.enabled));
      return stream;
    } catch (err) {
      console.error('[WebRTC] Failed to get user media:', err);
      return null;
    }
  }, []);

  /**
   * Create & configure RTCPeerConnection
   */
  const createPeerConnection = useCallback(
    (
      iceServersDto: IceServerDto[],
      onIceCandidate: (candidate: RTCIceCandidate) => void
    ): RTCPeerConnection => {
      // Close previous PC if any
      if (pcRef.current) {
        pcRef.current.close();
        pcRef.current = null;
      }

      const formattedIceServers: RTCIceServer[] =
        iceServersDto && iceServersDto.length > 0
          ? iceServersDto.map((s) => ({
              urls: s.urls,
              username: s.username || undefined,
              credential: s.credential || undefined,
            }))
          : DEFAULT_ICE_SERVERS;

      const pc = new RTCPeerConnection({
        iceServers: formattedIceServers,
        iceCandidatePoolSize: 2,
      });

      pcRef.current = pc;
      pendingCandidatesRef.current = [];

      // Handle ICE Candidates
      pc.onicecandidate = (event) => {
        if (event.candidate) {
          onIceCandidate(event.candidate);
        }
      };

      pc.oniceconnectionstatechange = () => {
        setIceConnectionState(pc.iceConnectionState);
        console.log('[WebRTC] ICE Connection State:', pc.iceConnectionState);
      };

      // Handle incoming remote media tracks
      pc.ontrack = (event) => {
        console.log('[WebRTC] Remote track received:', event.track.kind, event.track.id);
        if (!remoteStreamRef.current) {
          remoteStreamRef.current = new MediaStream();
        }
        const stream = remoteStreamRef.current;

        if (!stream.getTracks().some((t) => t.id === event.track.id)) {
          stream.addTrack(event.track);
        }

        const syncRemoteStreamState = () => {
          setRemoteStream(new MediaStream(stream.getTracks()));
        };

        event.track.onunmute = () => {
          console.log('[WebRTC] Remote track unmuted:', event.track.kind, event.track.id);
          syncRemoteStreamState();
        };

        event.track.onmute = () => {
          console.log('[WebRTC] Remote track muted:', event.track.kind, event.track.id);
          syncRemoteStreamState();
        };

        event.track.onended = () => {
          console.log('[WebRTC] Remote track ended:', event.track.kind, event.track.id);
          try {
            stream.removeTrack(event.track);
          } catch {}
          syncRemoteStreamState();
        };

        syncRemoteStreamState();
      };

      // Attach current local tracks to PC or pre-allocate transceivers
      const localAudio = localStreamRef.current?.getAudioTracks() || [];
      const localVideo = localStreamRef.current?.getVideoTracks() || [];

      if (localAudio.length > 0 && localStreamRef.current) {
        localAudio.forEach((track) => {
          try {
            pc.addTrack(track, localStreamRef.current!);
          } catch (e) {
            console.warn('[WebRTC] Error adding local audio track:', e);
          }
        });
      } else {
        pc.addTransceiver('audio', { direction: 'sendrecv' });
      }

      if (localVideo.length > 0 && localStreamRef.current) {
        localVideo.forEach((track) => {
          try {
            pc.addTrack(track, localStreamRef.current!);
          } catch (e) {
            console.warn('[WebRTC] Error adding local video track:', e);
          }
        });
      } else {
        pc.addTransceiver('video', { direction: 'sendrecv' });
      }

      return pc;
    },
    []
  );

  /**
   * Caller: Create Offer (also used for SDP Renegotiation when tracks change)
   */
  const createOffer = useCallback(async (): Promise<RTCSessionDescriptionInit | null> => {
    if (!pcRef.current) return null;
    try {
      if (pcRef.current.signalingState !== 'stable') {
        console.log('[WebRTC] Deferring createOffer, current signalingState:', pcRef.current.signalingState);
        return null;
      }

      pcRef.current.getTransceivers().forEach((t) => {
        if (t.direction !== 'sendrecv') {
          t.direction = 'sendrecv';
        }
      });

      // Synchronize video transceiver sender track before creating offer
      const vTransceiver = getVideoTransceiver(pcRef.current);
      const activeVideoTrack =
        screenTrackRef.current ||
        localStreamRef.current?.getVideoTracks().find((t) => t.enabled && t.readyState === 'live');

      if (vTransceiver && activeVideoTrack) {
        try {
          await vTransceiver.sender.replaceTrack(activeVideoTrack);
        } catch (e) {
          console.warn('[WebRTC] replaceTrack before offer error:', e);
        }
      }

      const offer = await pcRef.current.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      await pcRef.current.setLocalDescription(offer);
      return offer;
    } catch (err) {
      console.error('[WebRTC] Failed to create offer:', err);
      return null;
    }
  }, []);

  /**
   * Callee: Handle Offer and Create Answer (supports W3C Perfect Negotiation / Rollback)
   */
  const handleOfferAndCreateAnswer = useCallback(
    async (offerSdp: string): Promise<RTCSessionDescriptionInit | null> => {
      if (!pcRef.current) return null;
      try {
        // Rollback local offer if polite collision (glare) occurs
        if (pcRef.current.signalingState !== 'stable') {
          try {
            await pcRef.current.setLocalDescription({ type: 'rollback' });
          } catch (rbErr) {
            console.warn('[WebRTC] Rollback error:', rbErr);
          }
        }

        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription({
            type: 'offer',
            sdp: offerSdp,
          })
        );

        // Process any queued candidates
        while (pendingCandidatesRef.current.length > 0) {
          const candidate = pendingCandidatesRef.current.shift();
          if (candidate) {
            await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
          }
        }

        // Ensure all transceivers on callee are bidirectional (sendrecv)
        pcRef.current.getTransceivers().forEach((t) => {
          if (t.direction !== 'sendrecv') {
            t.direction = 'sendrecv';
          }
        });

        // If callee has local tracks, attach them to the matched transceiver senders
        if (localStreamRef.current || screenTrackRef.current) {
          const localAudioTracks = localStreamRef.current?.getAudioTracks() || [];
          const activeVideoTrack =
            screenTrackRef.current ||
            localStreamRef.current?.getVideoTracks().find((t) => t.enabled && t.readyState === 'live');

          const audioTransceiver = pcRef.current.getTransceivers().find((t) => t.receiver?.track?.kind === 'audio');
          const videoTransceiver = getVideoTransceiver(pcRef.current);

          if (audioTransceiver && localAudioTracks.length > 0) {
            await audioTransceiver.sender.replaceTrack(localAudioTracks[0]);
          }
          if (videoTransceiver && activeVideoTrack) {
            await videoTransceiver.sender.replaceTrack(activeVideoTrack);
          }
        }

        const answer = await pcRef.current.createAnswer();
        await pcRef.current.setLocalDescription(answer);
        return answer;
      } catch (err) {
        console.error('[WebRTC] Failed to handle offer and create answer:', err);
        return null;
      }
    },
    []
  );

  /**
   * Caller: Handle Answer from Callee
   */
  const handleAnswer = useCallback(async (answerSdp: string): Promise<void> => {
    if (!pcRef.current) return;
    try {
      if (pcRef.current.signalingState === 'have-local-offer') {
        await pcRef.current.setRemoteDescription(
          new RTCSessionDescription({
            type: 'answer',
            sdp: answerSdp,
          })
        );
      } else {
        console.log('[WebRTC] Ignoring answer; signalingState is:', pcRef.current.signalingState);
      }

      // Process any queued candidates
      while (pendingCandidatesRef.current.length > 0) {
        const candidate = pendingCandidatesRef.current.shift();
        if (candidate) {
          await pcRef.current.addIceCandidate(new RTCIceCandidate(candidate));
        }
      }
    } catch (err) {
      console.error('[WebRTC] Failed to handle answer:', err);
    }
  }, []);

  /**
   * Handle incoming remote ICE Candidate
   */
  const handleRemoteCandidate = useCallback(
    async (candidateInit: any): Promise<void> => {
      if (!candidateInit) return;
      const candidateObj =
        candidateInit.candidate && typeof candidateInit.candidate === 'object'
          ? candidateInit.candidate
          : candidateInit;

      if (!pcRef.current || !pcRef.current.remoteDescription) {
        pendingCandidatesRef.current.push(candidateObj);
        return;
      }
      try {
        await pcRef.current.addIceCandidate(new RTCIceCandidate(candidateObj));
      } catch (err) {
        console.warn('[WebRTC] Failed to add ICE candidate:', err);
      }
    },
    []
  );

  /**
   * Toggle Audio Mute
   */
  const toggleMute = useCallback((): boolean => {
    if (!localStreamRef.current) return false;
    const audioTracks = localStreamRef.current.getAudioTracks();
    if (audioTracks.length === 0) return false;

    const newMuted = audioTracks[0].enabled;
    audioTracks.forEach((t) => {
      t.enabled = !newMuted;
    });
    setIsMuted(newMuted);
    return newMuted;
  }, []);

  /**
   * Toggle Video Camera with instant replaceTrack
   */
  const toggleCamera = useCallback(async (): Promise<boolean> => {
    if (!pcRef.current) return false;
    const videoTracks = localStreamRef.current?.getVideoTracks() || [];
    const activeVideoTrack = videoTracks.find((t) => t.readyState === 'live');

    if (activeVideoTrack) {
      const willEnable = !activeVideoTrack.enabled;
      videoTracks.forEach((t) => {
        t.enabled = willEnable;
      });

      // Synchronize video transceiver sender track
      const vTransceiver = getVideoTransceiver(pcRef.current);
      if (vTransceiver) {
        try {
          await vTransceiver.sender.replaceTrack(willEnable ? activeVideoTrack : null);
        } catch (e) {
          console.warn('[WebRTC] replaceTrack error:', e);
        }
      }

      setIsCameraOn(willEnable);
      return willEnable;
    } else {
      // Stream currently has no active video track - request camera
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: 'user',
          },
        });
        const newTrack = videoStream.getVideoTracks()[0];

        if (localStreamRef.current) {
          // Clean up old ended video tracks
          localStreamRef.current.getVideoTracks().forEach((t) => {
            try {
              t.stop();
              localStreamRef.current?.removeTrack(t);
            } catch {}
          });
          localStreamRef.current.addTrack(newTrack);
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        } else {
          localStreamRef.current = videoStream;
          setLocalStream(videoStream);
        }

        const vTransceiver = getVideoTransceiver(pcRef.current);
        if (vTransceiver) {
          await vTransceiver.sender.replaceTrack(newTrack);
        } else {
          pcRef.current.addTrack(newTrack, localStreamRef.current);
        }

        setIsCameraOn(true);
        return true;
      } catch (err) {
        console.warn('[WebRTC] Failed to enable camera:', err);
        return false;
      }
    }
  }, []);

  /**
   * Toggle Screen Sharing
   */
  const toggleScreenShare = useCallback(async (): Promise<boolean> => {
    if (!pcRef.current) return false;

    if (isScreenSharing) {
      // Stop screen sharing and revert to camera if available
      if (screenTrackRef.current) {
        screenTrackRef.current.stop();
        screenTrackRef.current = null;
      }
      setIsScreenSharing(false);

      const vTransceiver = getVideoTransceiver(pcRef.current);
      if (vTransceiver) {
        const cameraTrack = localStreamRef.current?.getVideoTracks().find((t) => t.enabled);
        await vTransceiver.sender.replaceTrack(cameraTrack || null);
      }
      return false;
    }

    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });

      const screenTrack = screenStream.getVideoTracks()[0];
      screenTrackRef.current = screenTrack;

      // Replace existing video track in video transceiver
      const vTransceiver = getVideoTransceiver(pcRef.current);
      if (vTransceiver) {
        await vTransceiver.sender.replaceTrack(screenTrack);
      } else {
        pcRef.current.addTrack(screenTrack, localStreamRef.current || screenStream);
      }

      screenTrack.onended = async () => {
        setIsScreenSharing(false);
        screenTrackRef.current = null;
        if (pcRef.current) {
          const trans = getVideoTransceiver(pcRef.current);
          const cameraTrack = localStreamRef.current?.getVideoTracks().find((t) => t.enabled);
          if (trans) {
            await trans.sender.replaceTrack(cameraTrack || null);
          }
        }
      };

      setIsScreenSharing(true);
      return true;
    } catch (err) {
      console.warn('[WebRTC] Screen sharing cancelled or denied:', err);
      return false;
    }
  }, [isScreenSharing]);

  /**
   * Complete hardware cleanup: Stop 100% of audio and video tracks
   */
  const cleanup = useCallback(() => {
    console.log('[WebRTC] Cleaning up all hardware media tracks & peer connection...');

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (e) {
          console.warn('[WebRTC] Error stopping track:', e);
        }
      });
      localStreamRef.current = null;
    }

    if (remoteStreamRef.current) {
      remoteStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (e) {
          console.warn('[WebRTC] Error stopping remote track:', e);
        }
      });
      remoteStreamRef.current = null;
    }

    if (screenTrackRef.current) {
      try {
        screenTrackRef.current.stop();
      } catch (e) {
        console.warn('[WebRTC] Error stopping screen track:', e);
      }
      screenTrackRef.current = null;
    }

    if (pcRef.current) {
      try {
        pcRef.current.close();
      } catch (e) {
        console.warn('[WebRTC] Error closing peer connection:', e);
      }
      pcRef.current = null;
    }

    setLocalStream(null);
    setRemoteStream(null);
    setIsMuted(false);
    setIsCameraOn(false);
    setIsScreenSharing(false);
    setIceConnectionState('new');
    pendingCandidatesRef.current = [];
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      cleanup();
    };
  }, [cleanup]);

  return {
    localStream,
    remoteStream,
    isMuted,
    isCameraOn,
    isScreenSharing,
    iceConnectionState,
    startLocalMedia,
    createPeerConnection,
    createOffer,
    handleOfferAndCreateAnswer,
    handleAnswer,
    handleRemoteCandidate,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    cleanup,
  };
};
