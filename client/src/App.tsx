import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import { ChatMessage, ClientGameState, RoomRules } from '@sam-loc/shared';
import {
  clearStoredSession,
  createGameSocket,
  getServerUrl,
  loadSavedProfile,
  loadStoredSession,
  saveProfile,
  saveStoredSession,
  setServerUrlOverride,
} from './utils/socket';
import { Lobby } from './components/Lobby';
import { WaitingRoom } from './components/WaitingRoom';
import { GameTable } from './components/GameTable';
import { RulesModal } from './components/RulesModal';

function getRoomCodeFromUrl(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('room') || '').trim().toUpperCase();
}

export const App: React.FC = () => {
  const savedProfile = loadSavedProfile();
  const [serverUrl, setServerUrl] = useState<string>(() => getServerUrl());
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [gameState, setGameState] = useState<ClientGameState | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const urlRoomCode = getRoomCodeFromUrl();

  const showTempActionError = useCallback((msg: string) => {
    setActionError(msg);
    setTimeout(() => {
      setActionError((curr) => (curr === msg ? null : curr));
    }, 3500);
  }, []);

  useEffect(() => {
    const socket = createGameSocket(serverUrl);
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      setLobbyError(null);

      // Attempt automatic rejoin if player had an active session in this tab
      const existing = loadStoredSession();
      if (existing) {
        socket.emit(
          'room:join',
          {
            roomCode: existing.roomCode,
            playerName: existing.playerName,
            avatar: existing.avatar,
            playerToken: existing.playerToken,
          },
          (res: { ok: boolean; roomCode?: string; playerToken?: string; error?: string }) => {
            if (!res?.ok) {
              clearStoredSession();
              setGameState(null);
            }
          }
        );
      }
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('connect_error', () => {
      setConnected(false);
    });

    socket.on('state:update', (nextState: ClientGameState) => {
      setGameState(nextState);
      setLoading(false);
    });

    socket.on('chat:message', (msg: ChatMessage) => {
      setGameState((prev) => {
        if (!prev) return prev;
        if (prev.chatMessages.some((m) => m.id === msg.id)) return prev;
        return {
          ...prev,
          chatMessages: [...prev.chatMessages.slice(-79), msg],
        };
      });
    });

    socket.on('room:kicked', (payload: { message?: string }) => {
      clearStoredSession();
      setGameState(null);
      setLobbyError(payload?.message || 'Bạn đã bị mời khỏi phòng.');
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [serverUrl]);

  const handleCreateRoom = (name: string, avatar: string, rules: RoomRules) => {
    const socket = socketRef.current;
    if (!socket || !connected) {
      setLobbyError('Chưa kết nối tới máy chủ WebSocket.');
      return;
    }
    setLoading(true);
    setLobbyError(null);
    saveProfile(name, avatar);

    socket.emit(
      'room:create',
      { playerName: name, avatar, rules },
      (res: { ok: boolean; roomCode?: string; playerToken?: string; error?: string }) => {
        setLoading(false);
        if (!res?.ok || !res.roomCode || !res.playerToken) {
          setLobbyError(res?.error || 'Không thể tạo phòng.');
          return;
        }
        saveStoredSession({
          roomCode: res.roomCode,
          playerToken: res.playerToken,
          playerName: name,
          avatar,
        });
        const newUrl = `${window.location.pathname}?room=${res.roomCode}`;
        window.history.replaceState({}, '', newUrl);
      }
    );
  };

  const handleJoinRoom = (roomCode: string, name: string, avatar: string) => {
    const socket = socketRef.current;
    if (!socket || !connected) {
      setLobbyError('Chưa kết nối tới máy chủ WebSocket.');
      return;
    }
    setLoading(true);
    setLobbyError(null);
    saveProfile(name, avatar);

    const stored = loadStoredSession();
    const tokenToUse = stored && stored.roomCode === roomCode ? stored.playerToken : undefined;

    socket.emit(
      'room:join',
      { roomCode, playerName: name, avatar, playerToken: tokenToUse },
      (res: { ok: boolean; roomCode?: string; playerToken?: string; error?: string }) => {
        setLoading(false);
        if (!res?.ok || !res.roomCode || !res.playerToken) {
          setLobbyError(res?.error || 'Không thể tham gia phòng.');
          return;
        }
        saveStoredSession({
          roomCode: res.roomCode,
          playerToken: res.playerToken,
          playerName: name,
          avatar,
        });
        const newUrl = `${window.location.pathname}?room=${res.roomCode}`;
        window.history.replaceState({}, '', newUrl);
      }
    );
  };

  const handleChangeServerUrl = (url: string) => {
    setServerUrlOverride(url);
    clearStoredSession();
    setGameState(null);
    setServerUrl(getServerUrl());
  };

  const handleLeaveRoom = () => {
    socketRef.current?.emit('room:leave');
    clearStoredSession();
    setGameState(null);
    window.history.replaceState({}, '', window.location.pathname);
  };

  const handleStartGame = () => {
    socketRef.current?.emit('game:start', (res: { ok: boolean; error?: string }) => {
      if (!res?.ok && res?.error) {
        showTempActionError(res.error);
      }
    });
  };

  const handleKickPlayer = (targetPlayerId: string) => {
    socketRef.current?.emit(
      'room:kick',
      { targetPlayerId },
      (res: { ok: boolean; error?: string }) => {
        if (!res?.ok && res?.error) {
          showTempActionError(res.error);
        }
      }
    );
  };

  const handleSamResponse = (action: 'sam' | 'pass') => {
    socketRef.current?.emit(
      'game:sam',
      { action },
      (res: { ok: boolean; error?: string }) => {
        if (!res?.ok && res?.error) {
          showTempActionError(res.error);
        }
      }
    );
  };

  const handlePlayCards = (cardIds: string[]) => {
    socketRef.current?.emit(
      'game:play',
      { cardIds },
      (res: { ok: boolean; error?: string }) => {
        if (!res?.ok && res?.error) {
          showTempActionError(res.error);
        }
      }
    );
  };

  const handlePassTurn = () => {
    socketRef.current?.emit('game:pass', (res: { ok: boolean; error?: string }) => {
      if (!res?.ok && res?.error) {
        showTempActionError(res.error);
      }
    });
  };

  const handleSendChat = (text: string) => {
    socketRef.current?.emit('chat:send', { text });
  };

  return (
    <>
      {!gameState ? (
        <Lobby
          connected={connected}
          serverUrl={serverUrl}
          initialName={savedProfile.playerName}
          initialAvatar={savedProfile.avatar}
          initialRoomCode={urlRoomCode}
          loading={loading}
          error={lobbyError}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onChangeServerUrl={handleChangeServerUrl}
          onOpenRules={() => setRulesOpen(true)}
        />
      ) : gameState.status === 'waiting' ? (
        <WaitingRoom
          state={gameState}
          onStartGame={handleStartGame}
          onLeaveRoom={handleLeaveRoom}
          onKickPlayer={handleKickPlayer}
          onSendChat={handleSendChat}
          onOpenRules={() => setRulesOpen(true)}
        />
      ) : (
        <GameTable
          state={gameState}
          onPlayCards={handlePlayCards}
          onPassTurn={handlePassTurn}
          onSamResponse={handleSamResponse}
          onNextRound={handleStartGame}
          onLeaveRoom={handleLeaveRoom}
          onSendChat={handleSendChat}
          onOpenRules={() => setRulesOpen(true)}
          actionError={actionError}
        />
      )}

      <RulesModal
        open={rulesOpen}
        onClose={() => setRulesOpen(false)}
        rules={gameState?.rules}
      />
    </>
  );
};

export default App;
