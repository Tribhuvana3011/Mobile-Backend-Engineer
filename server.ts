import "dotenv/config";
import express, { Request, Response, NextFunction } from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import { MemoryStore } from "./store";
import { PulseError, PulseService } from "./pulse";

const app = express();
const store = new MemoryStore();
const pulse = new PulseService(store);
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || "local-only-change-me";
const DEV_OTP = "123456";

app.use(cors());
app.use(express.json());

type AuthRequest = Request & { userId?: string };

function auth(req: AuthRequest, res: Response, next: NextFunction) {
  const header = req.header("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as { sub: string };
    req.userId = decoded.sub;
    next();
  } catch {
    res.status(401).json({ error: "Authentication required" });
  }
}

function asyncRoute(fn: (req: AuthRequest, res: Response) => unknown) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    try {
      fn(req, res);
    } catch (error) {
      next(error);
    }
  };
}

app.get("/health", (_req, res) => res.json({ status: "ok" }));

app.post("/auth/otp/request", (req, res, next) => {
  try {
    const phone = String(req.body?.phone || "");
    if (!/^\+\d{10,15}$/.test(phone)) return res.status(400).json({ error: "Enter a valid phone number with country code" });
    if (![...store.users.values()].some(user => user.phone === phone)) {
      return res.status(404).json({ error: "Phone number is not seeded for this assessment" });
    }
    store.otps.set(phone, { code: DEV_OTP, expiresAt: Date.now() + 5 * 60 * 1000 });
    const payload: Record<string, unknown> = { message: "Mock OTP created" };
    if (process.env.NODE_ENV !== "production") payload.devCode = DEV_OTP;
    res.json(payload);
  } catch (e) { next(e); }
});

app.post("/auth/otp/verify", (req, res) => {
  const phone = String(req.body?.phone || "");
  const code = String(req.body?.code || "");
  const otp = store.otps.get(phone);
  if (!otp || otp.expiresAt < Date.now() || otp.code !== code) {
    return res.status(401).json({ error: "Invalid or expired OTP" });
  }
  store.otps.delete(phone);
  const user = [...store.users.values()].find(item => item.phone === phone)!;
  const token = jwt.sign({}, JWT_SECRET, { subject: user.id, expiresIn: "2h" });
  res.json({ token, user: { id: user.id, phone: user.phone } });
});

app.get("/wallet", auth, asyncRoute((req, res) => {
  res.json(pulse.wallet(req.userId!));
}));

app.post("/wallet/topups", auth, asyncRoute((req, res) => {
  res.json(pulse.topUp(req.userId!, Number(req.body?.amount)));
}));

app.get("/listeners", auth, (_req, res) => {
  res.json([...store.listeners.values()]);
});

app.post("/calls", auth, asyncRoute((req, res) => {
  const call = pulse.startCall(req.userId!, String(req.body?.listener_id || ""));
  res.status(201).json({
    id: call.id,
    listenerId: call.listenerId,
    status: call.status,
    balance: pulse.wallet(req.userId!).balance,
    elapsedSeconds: 0
  });
}));

app.post("/calls/:id/heartbeat", auth, asyncRoute((req, res) => {
  res.json(pulse.heartbeat(req.userId!, req.params.id));
}));

app.post("/calls/:id/end", auth, asyncRoute((req, res) => {
  res.json(pulse.endCall(req.userId!, req.params.id));
}));

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof PulseError) return res.status(error.status).json({ error: error.message });
  console.error(error);
  res.status(500).json({ error: "Internal server error" });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Pulse API listening on http://0.0.0.0:${PORT}`);
});
