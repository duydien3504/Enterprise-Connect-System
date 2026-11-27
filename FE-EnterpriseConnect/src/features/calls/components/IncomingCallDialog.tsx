import React from 'react';
import { Phone, PhoneOff, Video } from 'lucide-react';
import { useCallContext } from '../context/CallContext';
import { CallType } from '../types/calls.types';
import { Avatar } from '@/shared/components/Avatar';

export const IncomingCallDialog: React.FC = () => {
  const { callStatus, incomingSession, partnerInfo, acceptIncomingCall, declineIncomingCall } =
    useCallContext();

  if (callStatus !== 'incoming' || !incomingSession) {
    return null;
  }

  const isVideo = incomingSession.callType === CallType.Video;

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative w-full max-w-sm rounded-3xl bg-gradient-to-b from-[#0b2447] to-[#07172b] p-8 text-center text-white shadow-2xl border border-sky-500/30 overflow-hidden">
        {/* Glow Effects */}
        <div className="absolute -top-12 -left-12 w-36 h-36 bg-sky-500/20 rounded-full blur-2xl pointer-events-none" />
        <div className="absolute -bottom-12 -right-12 w-36 h-36 bg-emerald-500/20 rounded-full blur-2xl pointer-events-none" />

        {/* Pulsing Avatar */}
        <div className="relative mx-auto mb-6 w-28 h-28 flex items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-sky-500/30 animate-ping opacity-75" />
          <div className="absolute -inset-2 rounded-full border-2 border-sky-400/40 animate-pulse" />
          <div className="relative w-24 h-24 rounded-full overflow-hidden border-2 border-sky-400 shadow-xl bg-slate-800">
            <Avatar
              name={partnerInfo?.name || 'Đồng nghiệp'}
              src={partnerInfo?.avatarUrl || undefined}
              size="xl"
              className="w-full h-full text-2xl font-bold"
            />
          </div>
        </div>

        {/* Caller Info */}
        <h3 className="text-xl font-bold text-white mb-1.5 truncate">
          {partnerInfo?.name || 'Đồng nghiệp'}
        </h3>
        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-400 text-xs font-semibold mb-6">
          {isVideo ? (
            <>
              <Video className="w-3.5 h-3.5 text-sky-400" />
              <span>Cuộc gọi video đến...</span>
            </>
          ) : (
            <>
              <Phone className="w-3.5 h-3.5 text-emerald-400" />
              <span>Cuộc gọi thoại đến...</span>
            </>
          )}
        </div>

        {/* Security badge */}
        <p className="text-[11px] text-slate-400 mb-8">
          Mã hóa đầu cuối Zero-Trust WebRTC
        </p>

        {/* Action Buttons */}
        <div className="flex items-center justify-center gap-6">
          {/* Decline */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              onClick={() => declineIncomingCall('Người dùng từ chối')}
              className="w-14 h-14 rounded-full bg-rose-600 hover:bg-rose-500 active:scale-95 text-white flex items-center justify-center shadow-lg shadow-rose-900/50 transition-all duration-200 hover:scale-105 cursor-pointer"
              title="Từ chối cuộc gọi"
            >
              <PhoneOff className="w-6 h-6" />
            </button>
            <span className="text-xs text-rose-300 font-medium">Từ chối</span>
          </div>

          {/* Accept */}
          <div className="flex flex-col items-center gap-1.5">
            <button
              onClick={acceptIncomingCall}
              className="w-16 h-16 rounded-full bg-emerald-600 hover:bg-emerald-500 active:scale-95 text-white flex items-center justify-center shadow-xl shadow-emerald-900/50 transition-all duration-200 hover:scale-105 cursor-pointer animate-bounce"
              title="Trả lời cuộc gọi"
            >
              {isVideo ? <Video className="w-7 h-7" /> : <Phone className="w-7 h-7" />}
            </button>
            <span className="text-xs text-emerald-300 font-bold">Trả lời</span>
          </div>
        </div>
      </div>
    </div>
  );
};
