import React, { useState, useEffect, useCallback } from 'react';
import {
  Phone,
  Video,
  PhoneCall,
  PhoneIncoming,
  PhoneOutgoing,
  PhoneMissed,
  RotateCcw,
  Clock,
  ShieldCheck,
  Search,
} from 'lucide-react';
import { callsApi } from '../api/callsApi';
import { CallType, CallStatus, type CallSessionDto } from '../types/calls.types';
import { useCallContext } from '../context/CallContext';
import { Avatar } from '@/shared/components/Avatar';
import { tokenStorage } from '@/core/storage/tokenStorage';
import { userResolver, type UserBasicProfile } from '@/features/chat/api/userResolver';

export const CallsModule: React.FC = () => {
  const [history, setHistory] = useState<CallSessionDto[]>([]);
  const [resolvedUsers, setResolvedUsers] = useState<Map<string, UserBasicProfile>>(new Map());
  const [isLoading, setIsLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'missed' | 'video' | 'voice'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const { startCall } = useCallContext();
  const currentUser = tokenStorage.getUser();

  const loadHistory = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await callsApi.getCallHistory(0, 50);
      const list = Array.isArray(data) ? data : [];
      setHistory(list);

      // Batch resolve all partner IDs in history
      const partnerIds = list
        .map((item) => {
          if (item.initiatorId === currentUser?.id) {
            return item.participants?.find((p) => p.userId !== currentUser?.id)?.userId;
          }
          return item.initiatorId;
        })
        .filter(Boolean) as string[];

      if (partnerIds.length > 0) {
        userResolver.resolveUsers(partnerIds).then((map) => {
          setResolvedUsers(map);
        });
      }
    } catch (err) {
      console.warn('[CallsModule] Failed to load call history:', err);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const formatDuration = (seconds?: number) => {
    if (!seconds || seconds <= 0) return '00:00';
    const m = Math.floor(seconds / 60)
      .toString()
      .padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const formatTimestamp = (dateStr?: string | null) => {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const isToday =
        date.getDate() === now.getDate() &&
        date.getMonth() === now.getMonth() &&
        date.getFullYear() === now.getFullYear();

      const time = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      return isToday ? `Hôm nay, ${time}` : `${date.toLocaleDateString([], { day: '2-digit', month: '2-digit' })}, ${time}`;
    } catch {
      return dateStr;
    }
  };

  // Filtered list
  const filteredHistory = history.filter((item) => {
    const isVideo = (item.callType ?? item.type) === CallType.Video;
    const isMissed = item.status === CallStatus.Missed;

    if (filter === 'missed' && !isMissed) return false;
    if (filter === 'video' && !isVideo) return false;
    if (filter === 'voice' && isVideo) return false;

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const partnerName = item.initiatorName || 'Đồng nghiệp';
      return partnerName.toLowerCase().includes(query);
    }
    return true;
  });

  const handleRedial = (session: CallSessionDto, type: CallType) => {
    const partnerId =
      session.initiatorId === currentUser?.id
        ? session.participants?.find((p) => p.userId !== currentUser?.id)?.userId || session.initiatorId
        : session.initiatorId;

    if (!partnerId) return;

    const profile = resolvedUsers.get(partnerId.toLowerCase());
    startCall(session.conversationId || '', type, [partnerId], {
      id: partnerId,
      name: profile?.fullName || session.initiatorName || 'Đồng nghiệp',
      avatarUrl: profile?.avatarUrl || session.initiatorAvatar,
    });
  };

  return (
    <div className="flex-1 flex flex-col bg-[#071e3d] text-slate-100 h-full overflow-hidden">
      {/* Header */}
      <header className="px-6 py-4 bg-[#0b2447] border-b border-slate-700/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-sky-600 to-indigo-600 flex items-center justify-center text-white shadow-md">
            <PhoneCall className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              Lịch Sử Cuộc Gọi WebRTC
              <span className="inline-flex items-center gap-1 text-[11px] font-normal text-emerald-400 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                <ShieldCheck className="w-3 h-3" />
                Zero-Trust
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Đàm thoại âm thanh HD & Video E2E mã hóa bảo mật cấp doanh nghiệp
            </p>
          </div>
        </div>

        <button
          onClick={loadHistory}
          disabled={isLoading}
          className="self-start sm:self-auto flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-sky-400' : ''}`} />
          <span>Làm mới</span>
        </button>
      </header>

      {/* Subheader Filters & Search */}
      <div className="px-6 py-3 bg-[#07172b]/80 border-b border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shrink-0">
        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 bg-slate-900/80 p-1 rounded-xl border border-slate-800">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'missed', label: 'Cuộc gọi nhỡ' },
              { id: 'video', label: 'Video Call' },
              { id: 'voice', label: 'Thoại Audio' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                filter === tab.id
                  ? 'bg-[#0052cc] text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo tên đồng nghiệp..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-900 border border-slate-700/80 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-sky-500 transition-all"
          />
        </div>
      </div>

      {/* Call List */}
      <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
        {isLoading && history.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-slate-400 gap-3">
            <RotateCcw className="w-8 h-8 animate-spin text-sky-400" />
            <p className="text-xs">Đang tải nhật ký cuộc gọi...</p>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center text-slate-400">
            <div className="w-16 h-16 rounded-2xl bg-slate-850 border border-slate-700/60 flex items-center justify-center mb-3 text-slate-500">
              <PhoneCall className="w-8 h-8" />
            </div>
            <h4 className="text-sm font-bold text-slate-200 mb-1">Không có cuộc gọi nào</h4>
            <p className="text-xs text-slate-400 max-w-sm">
              Bạn có thể bắt đầu cuộc gọi thoại hoặc video trực tiếp từ cuộc hội thoại trong tab Tin nhắn.
            </p>
          </div>
        ) : (
          filteredHistory.map((call) => {
            const isOutgoing = call.initiatorId === currentUser?.id;
            const isVideo = (call.callType ?? call.type) === CallType.Video;
            const isMissed = call.status === CallStatus.Missed;
            const isDeclined = call.status === CallStatus.Declined;

            const partnerId = isOutgoing
              ? call.participants?.find((p) => p.userId !== currentUser?.id)?.userId || call.initiatorId
              : call.initiatorId;
            const profile = partnerId ? resolvedUsers.get(partnerId.toLowerCase()) : undefined;
            const partnerName = profile?.fullName || call.initiatorName || 'Đồng nghiệp';
            const partnerAvatar = profile?.avatarUrl || call.initiatorAvatar;

            return (
              <div
                key={call.id}
                className="group flex items-center justify-between p-3.5 rounded-2xl bg-slate-900/60 hover:bg-slate-800/80 border border-slate-800 hover:border-slate-700 transition-all duration-150"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  {/* Avatar with Type Icon Badge */}
                  <div className="relative shrink-0">
                    <Avatar
                      name={partnerName}
                      src={partnerAvatar || undefined}
                      size="md"
                    />
                    <div
                      className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full flex items-center justify-center text-white border-2 border-slate-900 ${
                        isMissed
                          ? 'bg-rose-500'
                          : isOutgoing
                          ? 'bg-sky-500'
                          : 'bg-emerald-500'
                      }`}
                    >
                      {isMissed ? (
                        <PhoneMissed className="w-2.5 h-2.5" />
                      ) : isOutgoing ? (
                        <PhoneOutgoing className="w-2.5 h-2.5" />
                      ) : (
                        <PhoneIncoming className="w-2.5 h-2.5" />
                      )}
                    </div>
                  </div>

                  {/* Call Details */}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white truncate">
                        {partnerName}
                      </span>
                      {isVideo ? (
                        <span className="inline-flex items-center gap-1 text-[10px] text-sky-400 bg-sky-500/10 border border-sky-500/20 px-1.5 py-0.5 rounded">
                          <Video className="w-3 h-3" />
                          Video
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-1.5 py-0.5 rounded">
                          <Phone className="w-3 h-3" />
                          Thoại
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatTimestamp(call.startTime)}
                      </span>
                      <span>•</span>
                      <span
                        className={
                          isMissed
                            ? 'text-rose-400 font-medium'
                            : isDeclined
                            ? 'text-amber-400 font-medium'
                            : 'text-slate-300'
                        }
                      >
                        {isMissed
                          ? 'Cuộc gọi nhỡ'
                          : isDeclined
                          ? 'Đã từ chối'
                          : `Thời lượng: ${formatDuration(call.durationSeconds)}`}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Redial Actions */}
                <div className="flex items-center gap-2 opacity-80 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => handleRedial(call, CallType.Voice)}
                    className="p-2.5 rounded-xl bg-slate-800 hover:bg-emerald-600/20 text-slate-300 hover:text-emerald-400 border border-slate-700 transition-all cursor-pointer"
                    title="Gọi lại thoại"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleRedial(call, CallType.Video)}
                    className="p-2.5 rounded-xl bg-slate-800 hover:bg-sky-600/20 text-slate-300 hover:text-sky-400 border border-slate-700 transition-all cursor-pointer"
                    title="Gọi lại video"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
