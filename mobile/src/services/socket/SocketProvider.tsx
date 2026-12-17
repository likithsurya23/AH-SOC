import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { Socket } from 'socket.io-client';
import { getSettingsSnapshot } from '@/features/settings/store/settings.store';
import { connectSocket, disconnectSocket } from './socket.client';

interface SocketContextValue {
  socket: Socket | null;
  isConnected: boolean;
  syncTick: number;
}

const SocketContext = createContext<SocketContextValue>({
  socket: null,
  isConnected: false,
  syncTick: 0,
});

export function SocketProvider({ children }: { children: React.ReactNode }) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const [syncTick, setSyncTick] = useState(0);
  const hadConnectedOnceRef = useRef(false);

  useEffect(() => {
    let active = true;
    let attachedSocket: Socket | null = null;

    const handleConnect = () => {
      if (!active) return;
      setIsConnected(true);
      if (hadConnectedOnceRef.current) {
        // Trigger missed-event resync on reconnection
        setSyncTick((t) => t + 1);
      } else {
        hadConnectedOnceRef.current = true;
      }
    };

    const handleDisconnect = () => {
      if (!active) return;
      setIsConnected(false);
    };

    void connectSocket().then((instance) => {
      if (!active || !instance) return;
      attachedSocket = instance;
      setSocket(instance);
      setIsConnected(instance.connected);
      if (instance.connected) {
        hadConnectedOnceRef.current = true;
      }
      instance.on('connect', handleConnect);
      instance.on('disconnect', handleDisconnect);
    });

    const appStateSub = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'active') {
          void connectSocket().then((instance) => {
            if (!active || !instance) return;
            setSyncTick((t) => t + 1);
          });
        }
      }
    );

    return () => {
      active = false;
      appStateSub.remove();
      if (attachedSocket) {
        attachedSocket.off('connect', handleConnect);
        attachedSocket.off('disconnect', handleDisconnect);
      }
      disconnectSocket();
      setSocket(null);
      setIsConnected(false);
    };
  }, []);

  return (
    <SocketContext.Provider value={{ socket, isConnected, syncTick }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket(): SocketContextValue {
  return useContext(SocketContext);
}

/**
 * Subscribe to one or more Socket.IO events on the single centralized connection,
 * and automatically resynchronize when the socket reconnects or the screen regains focus.
 */
export function useSocketSync(
  events: readonly string[],
  onEvent: (payload?: unknown) => void,
  onSync?: () => void
): SocketContextValue {
  const ctx = useSocket();
  const onEventRef = useRef(onEvent);
  const onSyncRef = useRef(onSync);
  const lastSeenSyncTickRef = useRef(ctx.syncTick);
  const hasFocusedOnceRef = useRef(false);

  onEventRef.current = onEvent;
  onSyncRef.current = onSync;

  const eventsKey = events.join('|');

  useEffect(() => {
    const sock = ctx.socket;
    if (!sock || events.length === 0) return;

    const handler = (payload?: unknown) => {
      onEventRef.current(payload);
    };

    for (const ev of events) {
      sock.on(ev, handler);
    }

    return () => {
      for (const ev of events) {
        sock.off(ev, handler);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.socket, eventsKey]);

  // Resync on socket reconnect or app foreground
  useEffect(() => {
    if (ctx.syncTick > lastSeenSyncTickRef.current) {
      lastSeenSyncTickRef.current = ctx.syncTick;
      onSyncRef.current?.();
    }
  }, [ctx.syncTick]);

  // Resync when switching back to a tab or reopening a screen
  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnceRef.current) {
        hasFocusedOnceRef.current = true;
        return;
      }
      onSyncRef.current?.();
    }, [])
  );

  // Fallback REST polling when Socket.IO is unavailable
  useEffect(() => {
    if (ctx.isConnected || !onSyncRef.current) return;
    const intervalSec = getSettingsSnapshot().refreshIntervalSeconds || 30;
    const timer = setInterval(() => {
      onSyncRef.current?.();
    }, intervalSec * 1000);
    return () => clearInterval(timer);
  }, [ctx.isConnected]);

  return ctx;
}
