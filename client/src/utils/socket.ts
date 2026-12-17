import { io, Socket } from 'socket.io-client';

export interface StoredSession {
  roomCode: string;
  playerToken: string;
  playerName: string;
  avatar: string;
}

const SESSION_KEY = 'sam_loc_active_session';
const PROFILE_KEY = 'sam_loc_profile';
const SERVER_OVERRIDE_KEY = 'sam_loc_server_url';

export function getDefaultServerUrl(): string {
  const envUrl = (import.meta.env.VITE_SERVER_URL as string | undefined)?.trim();
  if (envUrl) return envUrl;
  if (typeof window !== 'undefined' && window.location.hostname !== 'localhost') {
    return window.location.origin;
  }
  return 'http://localhost:3001';
}

export function getServerUrl(): string {
  try {
    const override = localStorage.getItem(SERVER_OVERRIDE_KEY)?.trim();
    if (override) return override;
  } catch {
    // ignore
  }
  return getDefaultServerUrl();
}

export function setServerUrlOverride(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) {
      localStorage.setItem(SERVER_OVERRIDE_KEY, clean);
    } else {
      localStorage.removeItem(SERVER_OVERRIDE_KEY);
    }
  } catch {
    // ignore
  }
}

export function createGameSocket(serverUrl: string): Socket {
  return io(serverUrl, {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 12000,
  });
}

export function loadStoredSession(): StoredSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredSession;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredSession): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {
    // ignore
  }
}

export function clearStoredSession(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}

export function loadSavedProfile(): { playerName: string; avatar: string } {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return { playerName: '', avatar: '🐯' };
}

export function saveProfile(playerName: string, avatar: string): void {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ playerName, avatar }));
  } catch {
    // ignore
  }
}
