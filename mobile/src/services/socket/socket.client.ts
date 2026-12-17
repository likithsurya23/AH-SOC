import { io, Socket } from 'socket.io-client';
import { ENV } from '@/config/env';
import { getAuthToken } from '@/services/storage/secure-storage';

let socket: Socket | null = null;
let inFlightConnect: Promise<Socket | null> | null = null;

function getSocketOrigin(): string {
  return ENV.API_URL.replace(/\/api\/?$/, '');
}

export async function connectSocket(): Promise<Socket | null> {
  if (socket && socket.connected) {
    return socket;
  }

  if (inFlightConnect) {
    return inFlightConnect;
  }

  inFlightConnect = (async () => {
    const token = await getAuthToken();
    if (!token) {
      return null;
    }

    if (socket) {
      socket.auth = { token };
      if (!socket.connected) {
        socket.connect();
      }
      return socket;
    }

    socket = io(getSocketOrigin(), {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2000,
      reconnectionDelayMax: 15000,
    });

    return socket;
  })();

  try {
    return await inFlightConnect;
  } finally {
    inFlightConnect = null;
  }
}

export function disconnectSocket(): void {
  inFlightConnect = null;
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}

export function getSocket(): Socket | null {
  return socket;
}
