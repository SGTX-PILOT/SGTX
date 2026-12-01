// SGTX Vessel Tracking — AIS Stream Integration
// Uses aisstream.io WebSocket API for real-time vessel position tracking
// Blueprint ref: §12 (Physical Execution), §20 (Transport Engines)

export interface AISVesselPosition {
  mmsi: string;
  imo?: string;
  name?: string;
  lat: number;
  lng: number;
  heading?: number;
  speed?: number;
  destination?: string;
  eta?: string;
  timestamp: string;
}

export class AISService {
  private ws: WebSocket | null = null;
  private apiKey: string;
  private onPosition: (pos: AISVesselPosition) => void;
  private connected: boolean = false;

  constructor(apiKey: string, onPosition: (pos: AISVesselPosition) => void) {
    this.apiKey = apiKey;
    this.onPosition = onPosition;
  }

  async connect(shipMMSIs: string[]): Promise<boolean> {
    const wsUrl = "wss://stream.aisstream.io/v0/stream";
    this.ws = new WebSocket(wsUrl);

    return new Promise((resolve) => {
      if (!this.ws) return resolve(false);

      this.ws.onopen = () => {
        this.connected = true;
        this.ws?.send(JSON.stringify({
          Apikey: this.apiKey,
          ShipMmsis: shipMMSIs,
        }));
        resolve(true);
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data?.MessageType === "PositionReport") {
            const pos = data.PositionReport;
            this.onPosition({
              mmsi: String(data.ShipID || pos.UserID),
              lat: pos.Latitude,
              lng: pos.Longitude,
              heading: pos.TrueHeading,
              speed: pos.Sog,
              timestamp: new Date().toISOString(),
            });
          }
        } catch { /* ignore malformed */ }
      };

      this.ws.onerror = () => { this.connected = false; };
      this.ws.onclose = () => { this.connected = false; };
    });
  }

  disconnect() {
    this.ws?.close();
    this.ws = null;
    this.connected = false;
  }

  isConnected(): boolean {
    return this.connected;
  }
}
