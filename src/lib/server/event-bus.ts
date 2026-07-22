import { EventEmitter } from "node:events";

/**
 * Cross-module domain events. Each module's engine stays independent —
 * this bus is just the wiring so a change in one module can trigger a
 * reaction in another without them importing each other directly. See the
 * redesign doc §5 ("Cross-module data flow") for the full event table;
 * this prototype wires up the two highest-value flows:
 *
 *   shipment.delayed        -> schedule risk flagged on the linked activity
 *                            -> dependent commissioning tests marked blocked
 *   compliance.ncrRaised    -> commissioning tests on the same discipline
 *                              marked blocked (coarse: NCRs aren't tagged
 *                              to specific equipment yet, so this matches
 *                              on discipline rather than an equipmentId)
 *
 * A real deployment would put this on a durable queue; an in-process
 * EventEmitter is the right scope for a prototype answering "does the data
 * model support this reacting automatically," not "can it survive a
 * process restart mid-flight."
 */
export interface NexusEvents {
  "shipment.delayed": {
    shipmentId: string;
    projectId: string;
    itemName: string;
    equipmentId?: string;
    linkedActivityId?: string;
  };
  "shipment.resolved": {
    shipmentId: string;
    projectId: string;
    equipmentId?: string;
  };
  "compliance.ncrRaised": {
    deviationId: string;
    projectId: string;
    discipline: string;
    checkId: string;
  };
  "document.uploaded": {
    docId: string;
    projectId: string;
    classification: string;
  };
}

class NexusEventBus extends EventEmitter {
  emitTyped<K extends keyof NexusEvents>(event: K, payload: NexusEvents[K]): void {
    this.emit(event, payload);
  }
  onTyped<K extends keyof NexusEvents>(
    event: K,
    handler: (payload: NexusEvents[K]) => void | Promise<void>
  ): void {
    this.on(event, (payload) => {
      // Handlers may now be async (they call into the Mongo-backed
      // stores). Fire-and-forget with a catch so a rejected handler
      // promise doesn't become an unhandled rejection.
      void Promise.resolve(handler(payload)).catch((err) => {
        console.error(`[eventBus] handler for "${String(event)}" failed:`, err);
      });
    });
  }
}

// Survives Next.js dev-mode hot-reload (which otherwise re-evaluates this
// module and would silently create a second bus with no listeners on it)
// by pinning the instance on globalThis, same pattern used for DB singletons.
declare global {
  // eslint-disable-next-line no-var
  var __nexusEventBus: NexusEventBus | undefined;
}

export const eventBus: NexusEventBus = globalThis.__nexusEventBus ?? new NexusEventBus();
if (!globalThis.__nexusEventBus) {
  eventBus.setMaxListeners(50);
  globalThis.__nexusEventBus = eventBus;
}
