export type User = { id: string; phone: string; balance: number };
export type Listener = { id: string; name: string };
export type CallStatus = "connected" | "ended";
export type Call = {
  id: string;
  callerId: string;
  listenerId: string;
  startedAt: number;
  endedAt: number | null;
  status: CallStatus;
  billedMinutes: number;
};

export class MemoryStore {
  users = new Map<string, User>();
  listeners = new Map<string, Listener>();
  calls = new Map<string, Call>();
  otps = new Map<string, { code: string; expiresAt: number }>();

  constructor() {
    this.reset();
  }

  reset() {
    this.users.clear();
    this.listeners.clear();
    this.calls.clear();
    this.otps.clear();
    this.users.set("+910000000001", {
      id: "caller_seed",
      phone: "+910000000001",
      balance: 0
    });
    this.listeners.set("listener_asha", {
      id: "listener_asha",
      name: "Asha"
    });
  }

  userById(id: string) {
    return [...this.users.values()].find(user => user.id === id);
  }

  activeCallFor(callerId: string) {
    return [...this.calls.values()].find(
      call => call.callerId === callerId && call.status === "connected"
    );
  }
}
