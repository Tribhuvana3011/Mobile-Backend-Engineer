import { randomUUID } from "node:crypto";
import { Call, MemoryStore } from "./store";

export class PulseError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export class PulseService {
  constructor(private store: MemoryStore, private now: () => number = () => Date.now()) {}

  wallet(userId: string) {
    const user = this.store.userById(userId);
    if (!user) throw new PulseError(404, "User not found");
    return { balance: user.balance, currency: "INR" };
  }

  topUp(userId: string, amount: number) {
    const user = this.store.userById(userId);
    if (!user) throw new PulseError(404, "User not found");
    if (!Number.isInteger(amount) || amount <= 0 || amount > 10000) {
      throw new PulseError(400, "Amount must be a whole number between 1 and 10000");
    }
    user.balance += amount;
    return this.wallet(userId);
  }

  startCall(userId: string, listenerId: string): Call {
    const user = this.store.userById(userId);
    if (!user) throw new PulseError(404, "User not found");
    const existing = this.store.activeCallFor(userId);
    if (existing) return existing;
    if (!this.store.listeners.has(listenerId)) throw new PulseError(404, "Listener not found");
    if (user.balance < 1) throw new PulseError(402, "Please top up at least ₹1 before calling");

    // Debit the first started minute at connection time.
    user.balance -= 1;
    const call: Call = {
      id: randomUUID(),
      callerId: userId,
      listenerId,
      startedAt: this.now(),
      endedAt: null,
      status: "connected",
      billedMinutes: 1
    };
    this.store.calls.set(call.id, call);
    return call;
  }

  heartbeat(userId: string, callId: string) {
    const call = this.getOwnedCall(userId, callId);
    if (call.status === "ended") return this.callSnapshot(call);

    const elapsedSeconds = Math.max(0, Math.floor((this.now() - call.startedAt) / 1000));
    const requiredMinutes = Math.max(1, Math.ceil(elapsedSeconds / 60));
    const additionalMinutes = requiredMinutes - call.billedMinutes;
    const user = this.store.userById(userId)!;

    if (additionalMinutes > 0) {
      if (user.balance < additionalMinutes) {
        // Do not debit an unaffordable minute. End at the last paid boundary.
        call.status = "ended";
        call.endedAt = this.now();
        return this.callSnapshot(call);
      }
      user.balance -= additionalMinutes;
      call.billedMinutes = requiredMinutes;
    }

    return this.callSnapshot(call);
  }

  endCall(userId: string, callId: string) {
    const call = this.getOwnedCall(userId, callId);
    if (call.status === "connected") {
      call.status = "ended";
      call.endedAt = this.now();
    }
    return this.callSnapshot(call);
  }

  private getOwnedCall(userId: string, callId: string) {
    const call = this.store.calls.get(callId);
    if (!call || call.callerId !== userId) throw new PulseError(404, "Call not found");
    return call;
  }

  private callSnapshot(call: Call) {
    const user = this.store.userById(call.callerId)!;
    const endTime = call.endedAt ?? this.now();
    return {
      id: call.id,
      listenerId: call.listenerId,
      status: call.status,
      elapsedSeconds: Math.max(0, Math.floor((endTime - call.startedAt) / 1000)),
      balance: user.balance,
      billedMinutes: call.billedMinutes
    };
  }
}
