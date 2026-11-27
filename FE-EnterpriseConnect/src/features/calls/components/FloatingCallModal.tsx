import React, { useRef, useEffect } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Minimize2,
  Maximize2,
  MonitorUp,
  ShieldCheck,
  User,
} from 'lucide-react';
import { useCallContext } from '../context/CallContext';
import { CallType } from '../types/calls.types';
import { Avatar } from '@/shared/components/Avatar';

export const FloatingCallModal: React.FC = () => {
  const {
    callStatus,
    callType,
    partnerInfo,
    callDuration,
    isMinimized,
    webRtc,
    remoteMediaState,
    endActiveCall,
    toggleMute,
    toggleCamera,
    toggleScreenShare,
    toggleMinimize,
    expandModal,
  } = useCallContext();

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const miniRemoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);

  // Bind local stream to video element
  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.muted = true;
      if (webRtc.localStream) {
        localVideoRef.current.srcObject = webRtc.localStream;
        localVideoRef.current.play().catch(() => {});
      }
    }
  }, [webRtc.localStream, isMinimized, webRtc.isCameraOn]);

  const hasLiveRemoteVideoTrack = Boolean(
    webRtc.remoteStream &&
    webRtc.remoteStream.getVideoTracks().length > 0 &&
    webRtc.remoteStream.getVideoTracks().some((t) => t.enabled && t.readyState === 'live' && !t.muted)
  );

  const isRemoteVideoActive =
    remoteMediaState.isCameraOn ||
    remoteMediaState.isScreenSharing ||
    hasLiveRemoteVideoTrack;

  // Bind remote stream to persistent audio element
  useEffect(() => {
    if (remoteAudioRef.current && webRtc.remoteStream) {
      remoteAudioRef.current.srcObject = webRtc.remoteStream;
      remoteAudioRef.current.play().catch((err) => {
        console.warn('[FloatingCallModal] Remote audio playback interrupted/blocked:', err);
      });
    }
  }, [webRtc.remoteStream, isMinimized]);

  // Bind remote stream to main video element
  useEffect(() => {
    const el = remoteVideoRef.current;
    if (el) {
      el.muted = true;
      if (webRtc.remoteStream && isRemoteVideoActive) {
        if (el.srcObject !== webRtc.remoteStream) {
          el.srcObject = webRtc.remoteStream;
        }
        el.play().catch((err) => {
          console.warn('[FloatingCallModal] Remote video play error:', err);
        });
      }
    }
  }, [webRtc.remoteStream, isRemoteVideoActive, remoteMediaState.isCameraOn, remoteMediaState.isScreenSharing, isMinimized]);

  // Bind remote stream to mini pip video element
  useEffect(() => {
    const el = miniRemoteVideoRef.current;
    if (el) {
      el.muted = true;
      if (webRtc.remoteStream && isRemoteVideoActive) {
        if (el.srcObject !== webRtc.remoteStream) {
          el.srcObject = webRtc.remoteStream;
        }
        el.play().catch((err) => {
          console.warn('[FloatingCallModal] Mini remote video play error:', err);
        });
      }
    }
  }, [webRtc.remoteStream, isRemoteVideoActive, remoteMediaState.isCameraOn, remoteMediaState.isScreenSharing, isMinimized]);

  // Only render during active/outgoing/ended states
  if (callStatus === 'idle' || callStatus === 'incoming') {
    return null;
  }

  const formatTime = (secs: number): string => {
    const m = Math.floor(secs / 60)
      .toString()
      .padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // ----------------------------------------------------
  // MODE 1: MINIMIZED FLOATING PIP WIDGET (Option A)
  // ----------------------------------------------------
  if (isMinimized) {
    return (
      <>
        <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
        <div className="fixed bottom-20 sm:bottom-6 right-6 z-[9990] w-72 rounded-2xl bg-[#07172b]/95 backdrop-blur-md border border-sky-500/40 shadow-2xl p-3 text-white animate-in slide-in-from-bottom-5 duration-200">
        <div className="flex items-center gap-3">
          {/* Mini video or avatar */}
          <div className="relative w-12 h-12 rounded-xl overflow-hidden bg-slate-800 shrink-0 border border-slate-700">
            <video
              ref={miniRemoteVideoRef}
              autoPlay
              playsInline
              muted
              className={isRemoteVideoActive ? 'w-full h-full object-cover' : 'hidden'}
            />
            <div className={isRemoteVideoActive ? 'hidden' : 'w-full h-full'}>
              <Avatar
                name={partnerInfo?.name || 'Đồng nghiệp'}
                src={partnerInfo?.avatarUrl || undefined}
                size="md"
                className="w-full h-full"
              />
            </div>
            {callStatus === 'connected' && (
              <div className="absolute top-1 right-1 w-2.5 h-2.5 bg-emerald-500 rounded-full ring-2 ring-[#07172b]" />
            )}
          </div>

          {/* Partner & status */}
          <div className="flex-1 min-w-0 cursor-pointer" onClick={expandModal}>
            <p className="text-sm font-semibold truncate text-white">
              {partnerInfo?.name || 'Đồng nghiệp'}
            </p>
            <p className="text-xs text-sky-400 font-mono">
              {callStatus === 'outgoing'
                ? 'Đang đổ chuông...'
                : callStatus === 'ended'
                ? 'Đã kết thúc'
                : formatTime(callDuration)}
            </p>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={toggleMute}
              className={`p-2 rounded-xl transition-all ${
                webRtc.isMuted
                  ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  : 'bg-slate-800/80 hover:bg-slate-700 text-slate-300'
              }`}
              title={webRtc.isMuted ? 'Bật Mic' : 'Tắt Mic'}
            >
              {webRtc.isMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <button
              onClick={() => endActiveCall()}
              className="p-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white shadow-md transition-all cursor-pointer"
              title="Kết thúc cuộc gọi"
            >
              <PhoneOff className="w-4 h-4" />
            </button>

            <button
              onClick={expandModal}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white transition-all cursor-pointer"
              title="Phóng to cửa sổ đàm thoại"
            >
              <Maximize2 className="w-4 h-4 text-sky-400" />
            </button>
          </div>
        </div>
      </div>
      </>
    );
  }

  // ----------------------------------------------------
  // MODE 2: FULL MODAL VIEW (Option A Expanded)
  // ----------------------------------------------------
  return (
    <>
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <div className="fixed inset-0 z-[9990] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-2 sm:p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl h-[640px] max-h-[92vh] rounded-3xl bg-[#07172b] border border-slate-700/80 shadow-2xl overflow-hidden flex flex-col">
        {/* TOP BAR */}
        <div className="flex items-center justify-between px-6 py-4 bg-gradient-to-b from-[#0b2447] to-transparent z-20">
          <div className="flex items-center gap-3">
            <div className="relative">
              <Avatar
                name={partnerInfo?.name || 'Đồng nghiệp'}
                src={partnerInfo?.avatarUrl || undefined}
                size="md"
              />
              <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-emerald-500 rounded-full border-2 border-[#07172b]" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                {partnerInfo?.name || 'Đồng nghiệp'}
                <span className="inline-flex items-center gap-1 text-[11px] font-normal text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                  <ShieldCheck className="w-3 h-3" />
                  E2E Encrypted
                </span>
              </h3>
              <div className="text-xs font-mono text-sky-400">
                {callStatus === 'outgoing'
                  ? 'Đang đổ chuông tới đối tác...'
                  : callStatus === 'ended'
                  ? 'Cuộc gọi kết thúc'
                  : `Đang đàm thoại • ${formatTime(callDuration)}`}
              </div>
            </div>
          </div>

          {/* Minimize / Floating PiP Button */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleMinimize}
              className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80 transition-all cursor-pointer flex items-center gap-1.5 text-xs font-semibold"
              title="Thu nhỏ thành cửa sổ nổi (PiP)"
            >
              <Minimize2 className="w-4 h-4 text-sky-400" />
              <span className="hidden sm:inline">Thu nhỏ PiP</span>
            </button>
          </div>
        </div>

        {/* MAIN STAGE (Remote Video or Big Avatar) */}
        <div className="relative flex-1 bg-[#040d1a] flex items-center justify-center overflow-hidden">
          {/* Persistent Remote Video Stage */}
          <video
            ref={remoteVideoRef}
            autoPlay
            playsInline
            muted
            onLoadedMetadata={() => remoteVideoRef.current?.play().catch(() => {})}
            className={
              isRemoteVideoActive
                ? `w-full h-full ${remoteMediaState.isScreenSharing ? 'object-contain bg-black' : 'object-cover'}`
                : 'hidden'
            }
          />

          {/* Fallback Audio Ripples & Avatar Stage */}
          <div
            className={
              isRemoteVideoActive
                ? 'hidden'
                : 'flex flex-col items-center justify-center text-center p-6 select-none'
            }
          >
            {/* Pulsing rings around avatar */}
            <div className="relative mb-6">
              <div className="absolute -inset-6 rounded-full bg-sky-500/10 animate-ping opacity-70" />
              <div className="absolute -inset-3 rounded-full border border-sky-500/20 animate-pulse" />
              <div className="relative w-32 h-32 rounded-full overflow-hidden border-2 border-sky-400/60 shadow-2xl bg-slate-800">
                <Avatar
                  name={partnerInfo?.name || 'Đồng nghiệp'}
                  src={partnerInfo?.avatarUrl || undefined}
                  size="xl"
                  className="w-full h-full text-3xl font-bold"
                />
              </div>
            </div>

            <h4 className="text-xl font-bold text-white mb-2">
              {partnerInfo?.name || 'Đồng nghiệp'}
            </h4>

            <div className="text-sm text-slate-400 max-w-sm">
              {callStatus === 'outgoing' && 'Đang kết nối tín hiệu qua máy chủ Relay ICE...'}
              {callStatus === 'connected' &&
                (callType === CallType.Video
                  ? 'Đối tác đang tắt camera hoặc chưa bật luồng hình ảnh'
                  : 'Cuộc gọi thoại WebRTC mã hóa chất lượng cao')}
              {callStatus === 'ended' && 'Cuộc gọi đã hoàn tất.'}
            </div>
          </div>

          {/* LOCAL VIDEO PiP (Top-Right Floating Thumbnail) */}
          <div className="absolute top-4 right-4 w-40 sm:w-48 h-28 sm:h-36 rounded-2xl overflow-hidden shadow-2xl border-2 border-sky-500/40 bg-slate-900/90 backdrop-blur-md z-30 group">
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              className={webRtc.isCameraOn ? 'w-full h-full object-cover -scale-x-100' : 'hidden'}
            />
            <div
              className={
                webRtc.isCameraOn
                  ? 'hidden'
                  : 'w-full h-full flex flex-col items-center justify-center text-slate-400 p-2 text-center'
              }
            >
              <User className="w-8 h-8 text-slate-500 mb-1" />
              <span className="text-[11px] text-slate-400">Camera của bạn tắt</span>
            </div>
            <div className="absolute bottom-1.5 left-2 px-2 py-0.5 rounded-md bg-black/60 text-[10px] text-slate-200 font-semibold backdrop-blur-sm">
              Bạn {webRtc.isMuted && '• Đã tắt mic'}
            </div>
          </div>
        </div>

        {/* BOTTOM DOCK CONTROLS */}
        <div className="px-6 py-5 bg-gradient-to-t from-[#040d1a] via-[#07172b] to-transparent flex items-center justify-center gap-3 sm:gap-5 z-20">
          {/* Mute Mic */}
          <button
            onClick={toggleMute}
            className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-semibold text-xs transition-all duration-200 cursor-pointer shadow-md ${
              webRtc.isMuted
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-500/30'
                : 'bg-slate-800/90 text-slate-200 hover:text-white hover:bg-slate-700 border border-slate-700/80'
            }`}
            title={webRtc.isMuted ? 'Mở lại micro' : 'Tắt tiếng micro'}
          >
            {webRtc.isMuted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5 text-emerald-400" />}
            <span className="hidden sm:inline">{webRtc.isMuted ? 'Bật Mic' : 'Tắt Mic'}</span>
          </button>

          {/* Toggle Camera */}
          <button
            onClick={toggleCamera}
            className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-semibold text-xs transition-all duration-200 cursor-pointer shadow-md ${
              !webRtc.isCameraOn
                ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-500/30'
                : 'bg-slate-800/90 text-slate-200 hover:text-white hover:bg-slate-700 border border-slate-700/80'
            }`}
            title={webRtc.isCameraOn ? 'Tắt camera' : 'Bật camera'}
          >
            {webRtc.isCameraOn ? <Video className="w-5 h-5 text-sky-400" /> : <VideoOff className="w-5 h-5" />}
            <span className="hidden sm:inline">{webRtc.isCameraOn ? 'Tắt Camera' : 'Bật Camera'}</span>
          </button>

          {/* Screen Share */}
          <button
            onClick={toggleScreenShare}
            className={`flex items-center gap-2 px-4 py-3 rounded-2xl font-semibold text-xs transition-all duration-200 cursor-pointer shadow-md ${
              webRtc.isScreenSharing
                ? 'bg-sky-500/30 text-sky-300 border border-sky-400 ring-2 ring-sky-500/50'
                : 'bg-slate-800/90 text-slate-200 hover:text-white hover:bg-slate-700 border border-slate-700/80'
            }`}
            title={webRtc.isScreenSharing ? 'Dừng chia sẻ màn hình' : 'Chia sẻ màn hình'}
          >
            <MonitorUp className="w-5 h-5 text-[#38bdf8]" />
            <span className="hidden sm:inline">
              {webRtc.isScreenSharing ? 'Dừng chia sẻ' : 'Chia sẻ màn hình'}
            </span>
          </button>

          {/* End Call Button */}
          <button
            onClick={() => endActiveCall()}
            className="flex items-center gap-2 px-6 py-3 rounded-2xl font-bold text-xs bg-rose-600 hover:bg-rose-500 active:scale-95 text-white shadow-xl shadow-rose-950/60 transition-all duration-200 hover:scale-105 cursor-pointer ml-2"
            title="Kết thúc đàm thoại"
          >
            <PhoneOff className="w-5 h-5" />
            <span>Kết thúc</span>
          </button>
        </div>
      </div>
    </div>
    </>
  );
};
