import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ClientToServerMessage,
  DrawAction,
  GameConfig,
  GuestProfile,
  GuestSessionResponse,
  PublicRoomState,
  ServerToClientMessage,
} from '../shared/types.js';

export interface QueueState {
  active: boolean;
  waitingSeconds: number;
  eloRange: number;
  queuedPlayers: number;
  canAddBot: boolean;
}

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'info' | 'warning' | 'success';
}

const STORAGE_KEY_ID = 'kydai_guest_id';
const STORAGE_KEY_TOKEN = 'kydai_session_token';
const STORAGE_KEY_NICK = 'kydai_nickname';

export function useArcadeSocket() {
  const [profile, setProfile] = useState<GuestProfile | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [serverFullMessage, setServerFullMessage] = useState<string | null>(null);
  const [ccu, setCcu] = useState(1);
  const [maxCcu, setMaxCcu] = useState(100);
  const [pingMs, setPingMs] = useState(20);
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [room, setRoom] = useState<PublicRoomState | null>(null);
  const [secretWord, setSecretWord] = useState<string | null>(null);
  const [queueState, setQueueState] = useState<QueueState>({
    active: false,
    waitingSeconds: 0,
    eloRange: 120,
    queuedPlayers: 0,
    canAddBot: false,
  });
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const drawListenersRef = useRef<Set<(actions: DrawAction[], resetAll?: boolean) => void>>(
    new Set()
  );
  const profileRef = useRef<GuestProfile | null>(null);
  const tokenRef = useRef<string | null>(null);
  const unmountedRef = useRef(false);

  const pushToast = useCallback((message: string, tone: ToastItem['tone'] = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const sendWs = useCallback((msg: ClientToServerMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const connectSocket = useCallback(
    (gId: string, token: string) => {
      if (unmountedRef.current) return;
      if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
        return;
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (unmountedRef.current) {
          ws.close();
          return;
        }
        setConnected(true);
        setServerFullMessage(null);
        ws.send(JSON.stringify({ type: 'auth', guestId: gId, sessionToken: token }));

        if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
        pingIntervalRef.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping', clientTime: Date.now() }));
          }
        }, 5000);
      };

      ws.onmessage = (ev) => {
        let msg: ServerToClientMessage;
        try {
          msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'auth_ok':
            setProfile(msg.profile);
            profileRef.current = msg.profile;
            setCcu(msg.ccu);
            setMaxCcu(msg.maxCcu);
            break;
          case 'auth_error':
            pushToast(msg.message, 'warning');
            break;
          case 'server_full':
            setServerFullMessage(msg.message);
            setCcu(msg.ccu);
            setMaxCcu(msg.maxCcu);
            break;
          case 'pong': {
            const now = Date.now();
            const rtt = Math.max(1, now - msg.clientTime);
            setPingMs(Math.round(rtt / 2));
            setClockOffsetMs(msg.serverTime - now);
            setCcu(msg.ccu);
            break;
          }
          case 'queue_status':
            setQueueState({
              active: true,
              waitingSeconds: msg.waitingSeconds,
              eloRange: msg.eloRange,
              queuedPlayers: msg.queuedPlayers,
              canAddBot: msg.canAddBot,
            });
            break;
          case 'queue_cancelled':
            setQueueState((q) => ({ ...q, active: false }));
            break;
          case 'room_state':
            setQueueState((q) => ({ ...q, active: false }));
            setClockOffsetMs(msg.room.serverTime - Date.now());
            setRoom(msg.room);
            if (msg.room.game?.kind === 'draw' && msg.room.game.state.secretWord) {
              setSecretWord(msg.room.game.state.secretWord);
            } else if (msg.room.game?.kind !== 'draw') {
              setSecretWord(null);
            }
            break;
          case 'room_closed':
            setRoom(null);
            setSecretWord(null);
            pushToast(msg.reason, 'info');
            break;
          case 'draw_actions':
            for (const listener of drawListenersRef.current) {
              listener(msg.actions, msg.resetAll);
            }
            break;
          case 'chat_message':
            setRoom((prev) => {
              if (!prev || prev.roomId !== msg.roomId) return prev;
              if (prev.chat.some((c) => c.id === msg.message.id)) return prev;
              return {
                ...prev,
                chat: [...prev.chat.slice(-59), msg.message],
              };
            });
            break;
          case 'secret_word':
            setSecretWord(msg.word);
            break;
          case 'profile_updated':
            setProfile(msg.profile);
            profileRef.current = msg.profile;
            break;
          case 'error_toast':
            pushToast(msg.message, 'warning');
            break;
        }
      };

      ws.onclose = () => {
        setConnected(false);
        if (pingIntervalRef.current) {
          clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = null;
        }
        wsRef.current = null;

        if (!unmountedRef.current && profileRef.current && tokenRef.current) {
          if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
          reconnectTimerRef.current = setTimeout(() => {
            if (profileRef.current && tokenRef.current) {
              connectSocket(profileRef.current.guestId, tokenRef.current);
            }
          }, 1500);
        }
      };
    },
    [pushToast]
  );

  // Auto-resume guest session if stored locally
  useEffect(() => {
    unmountedRef.current = false;
    let storedId: string | null = null;
    let storedToken: string | null = null;
    let storedNick: string | null = null;
    try {
      storedId = localStorage.getItem(STORAGE_KEY_ID);
      storedToken = localStorage.getItem(STORAGE_KEY_TOKEN);
      storedNick = localStorage.getItem(STORAGE_KEY_NICK);
    } catch {
      // ignore
    }

    if (storedId && storedToken) {
      fetch('/api/guest/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guestId: storedId,
          sessionToken: storedToken,
          nickname: storedNick || 'Khách',
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: GuestSessionResponse | null) => {
          if (!data || unmountedRef.current) return;
          setProfile(data.profile);
          setSessionToken(data.sessionToken);
          profileRef.current = data.profile;
          tokenRef.current = data.sessionToken;
          try {
            localStorage.setItem(STORAGE_KEY_ID, data.profile.guestId);
            localStorage.setItem(STORAGE_KEY_TOKEN, data.sessionToken);
          } catch {
            // ignore
          }
          connectSocket(data.profile.guestId, data.sessionToken);
        })
        .catch(() => {});
    }

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (pingIntervalRef.current) clearInterval(pingIntervalRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connectSocket]);

  const loginAsGuest = useCallback(
    async (nickname: string, avatarId: string, avatarColor: string): Promise<boolean> => {
      try {
        const res = await fetch('/api/guest/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            guestId: profileRef.current?.guestId,
            sessionToken: tokenRef.current ?? undefined,
            nickname,
            avatarId,
            avatarColor,
          }),
        });
        if (!res.ok) return false;
        const data = (await res.json()) as GuestSessionResponse;
        setProfile(data.profile);
        setSessionToken(data.sessionToken);
        profileRef.current = data.profile;
        tokenRef.current = data.sessionToken;
        try {
          localStorage.setItem(STORAGE_KEY_ID, data.profile.guestId);
          localStorage.setItem(STORAGE_KEY_TOKEN, data.sessionToken);
          localStorage.setItem(STORAGE_KEY_NICK, data.profile.nickname);
        } catch {
          // ignore
        }
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          wsRef.current.send(
            JSON.stringify({
              type: 'auth',
              guestId: data.profile.guestId,
              sessionToken: data.sessionToken,
            })
          );
        } else {
          connectSocket(data.profile.guestId, data.sessionToken);
        }
        return true;
      } catch {
        pushToast('Không thể kết nối máy chủ.', 'warning');
        return false;
      }
    },
    [connectSocket, pushToast]
  );

  const subscribeDrawActions = useCallback(
    (cb: (actions: DrawAction[], resetAll?: boolean) => void) => {
      drawListenersRef.current.add(cb);
      return () => {
        drawListenersRef.current.delete(cb);
      };
    },
    []
  );

  const joinQueue = useCallback(
    (config: GameConfig) => {
      sendWs({ type: 'queue_join', config });
    },
    [sendWs]
  );

  const leaveQueue = useCallback(() => {
    setQueueState((q) => ({ ...q, active: false }));
    sendWs({ type: 'queue_leave' });
  }, [sendWs]);

  const addBotFromQueue = useCallback(() => {
    setQueueState((q) => ({ ...q, active: false }));
    sendWs({ type: 'queue_add_bot' });
  }, [sendWs]);

  const createRoom = useCallback(
    (config: GameConfig) => {
      sendWs({ type: 'room_create', config });
    },
    [sendWs]
  );

  const joinRoomByCode = useCallback(
    (roomCode: string) => {
      sendWs({ type: 'room_join', roomCode });
    },
    [sendWs]
  );

  const leaveRoom = useCallback(() => {
    setRoom(null);
    setSecretWord(null);
    sendWs({ type: 'room_leave' });
  }, [sendWs]);

  const startRoom = useCallback(() => {
    sendWs({ type: 'room_start' });
  }, [sendWs]);

  const voteRematch = useCallback(() => {
    sendWs({ type: 'room_rematch' });
  }, [sendWs]);

  const sendGameAction = useCallback(
    (payload: Record<string, unknown>) => {
      if (!room) return;
      sendWs({
        type: 'game_action',
        roomId: room.roomId,
        turnVersion: room.turnVersion,
        payload,
      });
    },
    [room, sendWs]
  );

  const sendDrawBatch = useCallback(
    (actions: DrawAction[]) => {
      if (!room) return;
      sendWs({ type: 'draw_batch', roomId: room.roomId, actions });
    },
    [room, sendWs]
  );

  const sendDrawUndo = useCallback(() => {
    if (!room) return;
    sendWs({ type: 'draw_undo', roomId: room.roomId });
  }, [room, sendWs]);

  const sendChat = useCallback(
    (text: string) => {
      if (!room) return;
      sendWs({ type: 'chat_send', roomId: room.roomId, text });
    },
    [room, sendWs]
  );

  const resignMatch = useCallback(() => {
    if (!room) return;
    sendWs({ type: 'resign', roomId: room.roomId });
  }, [room, sendWs]);

  return {
    profile,
    sessionToken,
    connected,
    serverFullMessage,
    ccu,
    maxCcu,
    pingMs,
    clockOffsetMs,
    room,
    secretWord,
    queueState,
    toasts,
    pushToast,
    dismissToast,
    loginAsGuest,
    subscribeDrawActions,
    joinQueue,
    leaveQueue,
    addBotFromQueue,
    createRoom,
    joinRoomByCode,
    leaveRoom,
    startRoom,
    voteRematch,
    sendGameAction,
    sendDrawBatch,
    sendDrawUndo,
    sendChat,
    resignMatch,
  };
}
