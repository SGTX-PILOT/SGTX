'use client'

/**
 * SGTX live AIS client (gateway convention).
 *
 * Connects to the ais-stream mini-service (port 3010) THROUGH the sandbox
 * gateway: the socket dials the current origin with path '/' and the
 * XTransformPort query parameter — never a direct http://localhost:3010 URL
 * (the browser can only reach the single exposed port).
 */

import { io, type Socket } from 'socket.io-client'

export interface AisVessel {
  mmsi: number | string
  name?: string
  lat: number
  lng: number
  speedKn?: number
  headingDeg?: number
  destination?: string
  source?: 'AIS_LIVE' | 'SYNTHETIC'
  navigationalStatus?: string
  updatedAt?: number | string
}

export interface AisStatus {
  connected: boolean
}

/**
 * Subscribe to live AIS vessel positions. Returns a disconnect function.
 * Never throws — connection failures are silently retried by socket.io.
 */
export function connectAis(
  onPositions: (vessels: AisVessel[]) => void,
  onStatus?: (status: AisStatus) => void,
): () => void {
  let socket: Socket | null = null
  try {
    socket = io({
      path: '/',
      query: { XTransformPort: '3010' },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 20,
    })

    socket.on('ais:positions', (d: { vessels?: AisVessel[] }) => {
      try {
        onPositions((d?.vessels ?? []).map((v) => ({ ...v, source: 'AIS_LIVE' as const })))
      } catch {
        /* consumer errors must not break the stream */
      }
    })

    if (onStatus) {
      socket.on('connect', () => onStatus({ connected: true }))
      socket.on('disconnect', () => onStatus({ connected: false }))
      socket.on('connect_error', () => onStatus({ connected: false }))
    }
  } catch {
    // socket.io-client itself never normally throws, but a broken environment
    // (e.g. no window) must not take the page down.
    onStatus?.({ connected: false })
  }

  return () => {
    try {
      socket?.close()
    } catch {
      /* already closed */
    }
  }
}
