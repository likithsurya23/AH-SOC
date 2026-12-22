"""Authenticated WebSocket connection manager for live decoy interaction streaming."""

import logging
from typing import Any, Dict, List

from fastapi import WebSocket

logger = logging.getLogger("ah_server.realtime")


class ConnectionManager:
    """Tracks active WebSocket clients and broadcasts committed interaction events."""

    def __init__(self) -> None:
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket) -> None:
        await websocket.accept()
        self.active_connections.append(websocket)
        logger.info("WebSocket client connected (total=%d)", len(self.active_connections))

    def disconnect(self, websocket: WebSocket) -> None:
        if websocket in self.active_connections:
            self.active_connections.remove(websocket)
            logger.info("WebSocket client disconnected (total=%d)", len(self.active_connections))

    async def broadcast_json(self, message: Dict[str, Any]) -> None:
        """Broadcast JSON payload to all connected WebSocket clients."""
        stale: List[WebSocket] = []
        for connection in list(self.active_connections):
            try:
                await connection.send_json(message)
            except Exception:
                stale.append(connection)
        for conn in stale:
            self.disconnect(conn)


ws_manager = ConnectionManager()
