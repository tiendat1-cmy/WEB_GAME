import React, { useState } from 'react';
import {
  BookOpen,
  LogIn,
  PlusCircle,
  Settings,
  Sliders,
  Sparkles,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { DEFAULT_ROOM_RULES, RoomRules } from '@sam-loc/shared';

interface LobbyProps {
  connected: boolean;
  serverUrl: string;
  initialName: string;
  initialAvatar: string;
  initialRoomCode: string;
  loading: boolean;
  error: string | null;
  onCreateRoom: (name: string, avatar: string, rules: RoomRules) => void;
  onJoinRoom: (roomCode: string, name: string, avatar: string) => void;
  onChangeServerUrl: (url: string) => void;
  onOpenRules: () => void;
}

const AVATARS = ['🐯', '🐉', '🦊', '🦁', '🐼', '🦅', '👑', '🃏'];

export const Lobby: React.FC<LobbyProps> = ({
  connected,
  serverUrl,
  initialName,
  initialAvatar,
  initialRoomCode,
  loading,
  error,
  onCreateRoom,
  onJoinRoom,
  onChangeServerUrl,
  onOpenRules,
}) => {
  const [name, setName] = useState(initialName);
  const [avatar, setAvatar] = useState(initialAvatar || '🐯');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [mode, setMode] = useState<'join' | 'create'>(initialRoomCode ? 'join' : 'create');
  const [rules, setRules] = useState<RoomRules>({ ...DEFAULT_ROOM_RULES });
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverInput, setServerInput] = useState(serverUrl);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateRoom(name.trim() || 'Người chơi', avatar, rules);
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    onJoinRoom(roomCode.trim().toUpperCase(), name.trim() || 'Người chơi', avatar);
  };

  const toggleRule = (key: keyof RoomRules) => {
    setRules((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="min-h-screen felt-table-bg flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-4xl">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-yellow-500 text-slate-950 font-black text-xl flex items-center justify-center shadow-lg">
              ♠
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                Sâm Lốc Online
              </h1>
              <p className="text-xs text-emerald-200/80">
                Bàn 4 người thời gian thực • Chơi ngay trên trình duyệt
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onOpenRules}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-black/40 hover:bg-black/60 border border-white/15 text-xs sm:text-sm font-medium text-emerald-100 transition"
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
              Luật chơi
            </button>

            <button
              type="button"
              onClick={() => setShowServerConfig((s) => !s)}
              title="Cấu hình máy chủ WebSocket"
              className={[
                'flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-medium transition',
                connected
                  ? 'bg-emerald-950/70 border-emerald-400/40 text-emerald-200'
                  : 'bg-rose-950/70 border-rose-400/40 text-rose-200',
              ].join(' ')}
            >
              {connected ? <Wifi className="w-3.5 h-3.5 text-emerald-400" /> : <WifiOff className="w-3.5 h-3.5 text-rose-400" />}
              <span className="hidden sm:inline">
                {connected ? 'Đã kết nối' : 'Đang kết nối...'}
              </span>
              <Settings className="w-3.5 h-3.5 opacity-70" />
            </button>
          </div>
        </div>

        {/* Optional Server URL override panel */}
        {showServerConfig && (
          <div className="mb-4 p-4 rounded-2xl bg-slate-900/90 border border-white/15 shadow-xl flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
            <div className="flex-1">
              <label className="block text-xs text-emerald-200/80 mb-1">
                Địa chỉ Backend WebSocket Server (Render / Railway / Localhost)
              </label>
              <input
                type="url"
                value={serverInput}
                onChange={(e) => setServerInput(e.target.value)}
                placeholder="https://sam-loc-server.onrender.com"
                className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white focus:outline-none focus:border-amber-400"
              />
            </div>
            <div className="flex gap-2 sm:self-end">
              <button
                type="button"
                onClick={() => {
                  onChangeServerUrl(serverInput);
                  setShowServerConfig(false);
                }}
                className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm transition"
              >
                Lưu & Kết nối
              </button>
            </div>
          </div>
        )}

        {/* Main Card */}
        <div className="bg-slate-900/85 backdrop-blur-xl border border-emerald-400/25 rounded-3xl shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-5">
          {/* Left: Profile */}
          <div className="lg:col-span-2 p-5 sm:p-6 bg-black/25 border-b lg:border-b-0 lg:border-r border-white/10 space-y-5">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300 mb-3 flex items-center gap-2">
                <Sparkles className="w-4 h-4" />
                Hồ sơ người chơi
              </h2>
              <label className="block text-xs text-slate-300 mb-1.5">Tên hiển thị</label>
              <input
                type="text"
                maxLength={20}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Nhập tên của bạn..."
                className="w-full px-3.5 py-2.5 rounded-xl bg-white/10 border border-white/15 text-white placeholder-white/40 text-sm focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-2">Chọn biểu tượng</label>
              <div className="grid grid-cols-4 gap-2">
                {AVATARS.map((av) => (
                  <button
                    key={av}
                    type="button"
                    onClick={() => setAvatar(av)}
                    className={[
                      'h-11 rounded-xl text-2xl flex items-center justify-center transition',
                      avatar === av
                        ? 'bg-amber-400/25 ring-2 ring-amber-400 scale-105'
                        : 'bg-white/5 hover:bg-white/15 border border-white/10',
                    ].join(' ')}
                  >
                    {av}
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-950/60 border border-emerald-500/20 p-3.5 text-xs text-emerald-100/80 space-y-1">
              <p className="font-semibold text-amber-300 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Chơi cùng bạn bè qua Internet
              </p>
              <p>
                Tạo phòng để nhận mã 6 ký tự và link mời trực tiếp. Tối đa 4 người chơi mỗi bàn, tự động lưu kết nối khi rớt mạng.
              </p>
            </div>
          </div>

          {/* Right: Create or Join */}
          <div className="lg:col-span-3 p-5 sm:p-6 flex flex-col">
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-black/35 border border-white/10 mb-5">
              <button
                type="button"
                onClick={() => setMode('create')}
                className={[
                  'flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition',
                  mode === 'create'
                    ? 'bg-emerald-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white',
                ].join(' ')}
              >
                <PlusCircle className="w-4 h-4" />
                Tạo phòng mới
              </button>
              <button
                type="button"
                onClick={() => setMode('join')}
                className={[
                  'flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-bold transition',
                  mode === 'join'
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white',
                ].join(' ')}
              >
                <LogIn className="w-4 h-4" />
                Vào bằng mã
              </button>
            </div>

            {error && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs sm:text-sm">
                {error}
              </div>
            )}

            {mode === 'join' ? (
              <form onSubmit={handleJoin} className="flex-1 flex flex-col justify-between space-y-5">
                <div className="space-y-3">
                  <label className="block text-xs text-slate-300">Nhập mã phòng (6 ký tự)</label>
                  <input
                    type="text"
                    maxLength={8}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                    placeholder="VD: A7K9P2"
                    className="w-full px-4 py-3.5 rounded-2xl bg-white/10 border border-white/20 text-center text-2xl font-black tracking-[0.25em] uppercase text-amber-300 placeholder-white/25 focus:outline-none focus:border-amber-400"
                  />
                  <p className="text-xs text-slate-400">
                    Hoặc mở trực tiếp đường link mời bạn bè gửi cho bạn.
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={!connected || loading || roomCode.trim().length < 3}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-400 hover:from-amber-300 hover:to-yellow-300 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-extrabold text-base shadow-lg transition"
                >
                  {loading ? 'Đang vào phòng...' : 'Tham gia bàn chơi'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleCreate} className="flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                    <Sliders className="w-3.5 h-3.5" />
                    Cấu hình luật phòng
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Mức cược (điểm/lá)</label>
                      <select
                        value={rules.baseStake}
                        onChange={(e) =>
                          setRules((r) => ({ ...r, baseStake: Number(e.target.value) }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                      >
                        <option value={1}>1 điểm / lá</option>
                        <option value={2}>2 điểm / lá</option>
                        <option value={5}>5 điểm / lá</option>
                        <option value={10}>10 điểm / lá</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Thời gian lượt</label>
                      <select
                        value={rules.turnDurationSec}
                        onChange={(e) =>
                          setRules((r) => ({ ...r, turnDurationSec: Number(e.target.value) }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                      >
                        <option value={15}>15 giây</option>
                        <option value={20}>20 giây</option>
                        <option value={30}>30 giây</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-400 mb-1">Bắt đầu trận</label>
                      <select
                        value={rules.minPlayersToStart}
                        onChange={(e) =>
                          setRules((r) => ({ ...r, minPlayersToStart: Number(e.target.value) }))
                        }
                        className="w-full px-3 py-2 rounded-xl bg-black/40 border border-white/15 text-sm text-white"
                      >
                        <option value={4}>Đủ 4 người (Chuẩn)</option>
                        <option value={3}>Từ 3 người</option>
                        <option value={2}>Từ 2 người (Test)</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {[
                      { key: 'allowThreeConsecutivePairs' as const, label: '3 đôi thông chặt Heo' },
                      { key: 'allowLowAceTwoStraight' as const, label: 'Sảnh A-2-3 và 2-3-4' },
                      { key: 'allowInstantWin' as const, label: 'Luật Ăn trắng đầu ván' },
                      { key: 'forbidEndingWithTwo' as const, label: 'Cấm về 2 (Thối 2)' },
                      { key: 'enforceDenBao' as const, label: 'Luật Đền Báo 1 lá' },
                    ].map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/5 border border-white/10 cursor-pointer hover:bg-white/10 transition"
                      >
                        <span className="text-slate-200">{item.label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(rules[item.key])}
                          onChange={() => toggleRule(item.key)}
                          className="accent-emerald-500 w-4 h-4"
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={!connected || loading}
                  className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-green-400 hover:from-emerald-400 hover:to-green-300 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-extrabold text-base shadow-lg transition"
                >
                  {loading ? 'Đang tạo phòng...' : 'Tạo phòng & Lấy mã mời'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
