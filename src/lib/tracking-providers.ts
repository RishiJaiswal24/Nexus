import { ShipmentRecord, ShipmentStatus } from "@/lib/supply-chain-data";

/**
 * Module 4 fix #25 — the `trackingRef` field used to be stored on every
 * shipment and never actually used for anything. This module gives it a job:
 * a small connector abstraction that makes it explicit whether a shipment's
 * status is coming from a real carrier API integration or from a person
 * typing an update by hand. Nothing here is faked as "live tracking" — when
 * no carrier integration is configured (the common case in this build), the
 * provider says so plainly instead of pretending to poll a carrier.
 */

export type TrackingSourceMode = "carrier_api" | "manual";

export interface TrackingEvent {
  label: string;
  atIso?: string;
}

export interface TrackingSnapshot {
  /** Whether this reading came from a real carrier API call or from manual entry. */
  sourceMode: TrackingSourceMode;
  /** Human label for the UI, e.g. "Carrier API source (DHL)" or "Manual status source". */
  sourceLabel: string;
  status: ShipmentStatus;
  /** Optional carrier-native status string, only present for real API-backed providers. */
  carrierStatusText?: string;
  lastEvent?: TrackingEvent;
  /** True if this provider is a stub (no API key/integration configured yet). */
  isStub: boolean;
}

export interface TrackingProvider {
  readonly id: string;
  readonly displayName: string;
  /** Whether this provider is backed by a real, currently-configured carrier API. */
  readonly isLive: boolean;
  getStatus(shipment: ShipmentRecord): Promise<TrackingSnapshot>;
}

/**
 * The default provider for every shipment in this build: it reports exactly
 * what a person has entered (status + last update note), and is honest that
 * it is not polling any external system.
 */
class ManualProvider implements TrackingProvider {
  readonly id = "manual";
  readonly displayName = "Manual";
  readonly isLive = false;

  async getStatus(shipment: ShipmentRecord): Promise<TrackingSnapshot> {
    return {
      sourceMode: "manual",
      sourceLabel: "Manual status source",
      status: shipment.status,
      lastEvent: shipment.lastUpdateNote
        ? { label: shipment.lastUpdateNote }
        : undefined,
      isStub: false,
    };
  }
}

/**
 * Stub connector for DHL. No API credentials are configured in this build,
 * so it never claims to have live data — it clearly reports itself as an
 * unconfigured carrier-API source and falls back to the manual record.
 */
class DhlProvider implements TrackingProvider {
  readonly id = "dhl";
  readonly displayName = "DHL";
  readonly isLive = false; // becomes true once DHL_API_KEY (or similar) is wired up

  async getStatus(shipment: ShipmentRecord): Promise<TrackingSnapshot> {
    return {
      sourceMode: "carrier_api",
      sourceLabel: "Carrier API source (DHL) — not yet connected, showing manual record",
      status: shipment.status,
      lastEvent: shipment.lastUpdateNote ? { label: shipment.lastUpdateNote } : undefined,
      isStub: true,
    };
  }
}

/** Stub connector for FedEx — same honesty rule as DhlProvider. */
class FedexProvider implements TrackingProvider {
  readonly id = "fedex";
  readonly displayName = "FedEx";
  readonly isLive = false; // becomes true once a FedEx API integration is wired up

  async getStatus(shipment: ShipmentRecord): Promise<TrackingSnapshot> {
    return {
      sourceMode: "carrier_api",
      sourceLabel: "Carrier API source (FedEx) — not yet connected, showing manual record",
      status: shipment.status,
      lastEvent: shipment.lastUpdateNote ? { label: shipment.lastUpdateNote } : undefined,
      isStub: true,
    };
  }
}

const manualProvider = new ManualProvider();
const providersByCarrier: Record<string, TrackingProvider> = {
  dhl: new DhlProvider(),
  fedex: new FedexProvider(),
};

/**
 * Resolves which tracking provider applies to a shipment. A shipment is only
 * routed to a carrier connector if it has BOTH a recognized carrier name and
 * a tracking reference on file — otherwise it's a manual-record shipment.
 */
export function resolveTrackingProvider(shipment: ShipmentRecord): TrackingProvider {
  const carrierKey = shipment.carrier?.trim().toLowerCase();
  if (carrierKey && shipment.trackingRef) {
    const provider = providersByCarrier[carrierKey];
    if (provider) return provider;
  }
  return manualProvider;
}

export async function getTrackingSnapshot(shipment: ShipmentRecord): Promise<TrackingSnapshot> {
  const provider = resolveTrackingProvider(shipment);
  return provider.getStatus(shipment);
}
