/** Cumulative byte counters reported by transports that track wire traffic. */
export interface NetByteStats {
  sentBytes: number;
  receivedBytes: number;
}

/**
 * Transport abstraction decoupling client/server network sessions from Colyseus / Socket.io / mock links
 * (GAME_SPEC §9.1).
 */
export interface NetTransport {
  /** True while the underlying socket/link is open and able to send. */
  readonly connected: boolean;
  /** Send a message of `type` with JSON-serializable `data`. */
  send(type: string, data: unknown): void;
  /** Register a message listener; returns an unsubscribe function. */
  onMessage(handler: (type: string, data: unknown) => void): () => void;
  /** Register a permanent close/leave listener; returns an unsubscribe function. */
  onClose(handler: (code?: number, reason?: string) => void): () => void;
  /** Optional transient drop listener (e.g. Colyseus `onDrop`). */
  onDrop?(handler: () => void): () => void;
  /** Optional reconnection listener (e.g. Colyseus `onReconnect`). */
  onReconnect?(handler: () => void): () => void;
  /** Close the transport cleanly. */
  close(): void;
  /** Optional byte statistics for bandwidth diagnostics (`P12-I06`). */
  getByteStats?(): Readonly<NetByteStats>;
}
