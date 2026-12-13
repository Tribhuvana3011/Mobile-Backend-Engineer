import { beforeEach, describe, expect, it } from "vitest";
import { MemoryStore } from "../src/store";
import { PulseService } from "../src/pulse";

describe("Pulse server-side billing", () => {
  let store: MemoryStore;
  let clock: number;
  let service: PulseService;

  beforeEach(() => {
    store = new MemoryStore();
    clock = 1_800_000_000_000;
    service = new PulseService(store, () => clock);
    store.users.get("+910000000001")!.balance = 5;
  });

  it("charges only once for multiple heartbeats in the same minute", () => {
    const call = service.startCall("caller_seed", "listener_asha");
    expect(service.wallet("caller_seed").balance).toBe(4); // first minute charged on connect

    clock += 15_000;
    expect(service.heartbeat("caller_seed", call.id).balance).toBe(4);
    clock += 15_000;
    expect(service.heartbeat("caller_seed", call.id).balance).toBe(4);
    clock += 15_000;
    expect(service.heartbeat("caller_seed", call.id).balance).toBe(4);
  });

  it("auto-ends when balance cannot cover the next started minute without extra debit", () => {
    store.users.get("+910000000001")!.balance = 1;
    const call = service.startCall("caller_seed", "listener_asha");
    expect(service.wallet("caller_seed").balance).toBe(0);

    clock += 61_000;
    const snapshot = service.heartbeat("caller_seed", call.id);
    expect(snapshot.status).toBe("ended");
    expect(snapshot.balance).toBe(0);
    expect(snapshot.billedMinutes).toBe(1);
  });

  it("returns the existing active call instead of starting a duplicate", () => {
    const first = service.startCall("caller_seed", "listener_asha");
    const second = service.startCall("caller_seed", "listener_asha");
    expect(second.id).toBe(first.id);
    expect(service.wallet("caller_seed").balance).toBe(4);
  });
});
