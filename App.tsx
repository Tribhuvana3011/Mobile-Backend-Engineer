import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator, Alert, SafeAreaView, ScrollView, StatusBar,
  StyleSheet, Text, TextInput, TouchableOpacity, View
} from "react-native";

const API = process.env.EXPO_PUBLIC_API_URL || "http://localhost:4000";

type CallState = {
  id: string;
  status: "connected" | "ended";
  elapsedSeconds: number;
  balance: number;
};

export default function App() {
  const [phone, setPhone] = useState("+910000000001");
  const [code, setCode] = useState("123456");
  const [token, setToken] = useState("");
  const [balance, setBalance] = useState<number | null>(null);
  const [call, setCall] = useState<CallState | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Sign in with the seeded assessment account.");
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const response = await fetch(`${API}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Request failed");
    return data as T;
  }

  async function login() {
    setBusy(true);
    try {
      await request("/auth/otp/request", "POST", { phone });
      const result = await request<{ token: string }>("/auth/otp/verify", "POST", { phone, code });
      setToken(result.token);
      setMessage("Signed in successfully.");
    } catch (e) {
      Alert.alert("Login failed", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!token) return;
    request<{ balance: number }>("/wallet")
      .then(data => setBalance(data.balance))
      .catch(e => Alert.alert("Wallet error", e.message));
  }, [token]);

  async function topUp() {
    setBusy(true);
    try {
      const result = await request<{ balance: number }>("/wallet/topups", "POST", { amount: 5 });
      setBalance(result.balance);
      setMessage("₹5 added to your wallet.");
    } catch (e) {
      Alert.alert("Top-up failed", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function startCall() {
    if (busy || call?.status === "connected") return;
    setBusy(true);
    try {
      const result = await request<CallState & { id: string }>("/calls", "POST", { listener_id: "listener_asha" });
      setCall(result);
      setBalance(result.balance);
      setMessage("Connected to Asha. Media is mocked for this assessment.");
    } catch (e) {
      Alert.alert("Could not start call", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function heartbeat() {
    if (!call || call.status !== "connected") return;
    try {
      const result = await request<CallState>(`/calls/${call.id}/heartbeat`, "POST");
      setCall(result);
      setBalance(result.balance);
      if (result.status === "ended") {
        if (timer.current) clearInterval(timer.current);
        timer.current = null;
        setMessage("Call ended because the wallet could not cover the next minute.");
      }
    } catch (e) {
      setMessage(`Heartbeat failed: ${(e as Error).message}`);
    }
  }

  useEffect(() => {
    if (call?.status === "connected") {
      timer.current = setInterval(heartbeat, 15000);
      return () => {
        if (timer.current) clearInterval(timer.current);
        timer.current = null;
      };
    }
  }, [call?.id, call?.status]);

  async function endCall() {
    if (!call) return;
    setBusy(true);
    try {
      const result = await request<CallState>(`/calls/${call.id}/end`, "POST");
      setCall(result);
      setBalance(result.balance);
      setMessage("You ended the call.");
    } catch (e) {
      Alert.alert("End call failed", (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function formatTime(seconds: number) {
    const m = Math.floor(seconds / 60).toString().padStart(2, "0");
    const s = (seconds % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.brand}>pulse</Text>
        <Text style={styles.subtitle}>Talk. Connect. Keep it simple.</Text>

        {!token ? (
          <View style={styles.card}>
            <Text style={styles.heading}>Welcome back</Text>
            <Text style={styles.label}>Phone number</Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <Text style={styles.label}>Development OTP</Text>
            <TextInput style={styles.input} value={code} onChangeText={setCode} keyboardType="number-pad" />
            <Text style={styles.hint}>Mock OTP for the seeded caller: 123456</Text>
            <PrimaryButton title="Verify and sign in" onPress={login} disabled={busy} />
          </View>
        ) : (
          <>
            <View style={styles.balanceCard}>
              <Text style={styles.balanceLabel}>WALLET BALANCE</Text>
              <Text style={styles.balance}>₹{balance ?? "—"}</Text>
              <PrimaryButton title="Top up ₹5" onPress={topUp} disabled={busy || call?.status === "connected"} />
            </View>
            <View style={styles.card}>
              <Text style={styles.heading}>Your listener</Text>
              <View style={styles.listenerRow}>
                <View style={styles.avatar}><Text style={styles.avatarText}>A</Text></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.listenerName}>Asha</Text>
                  <Text style={styles.hint}>Available · Mock audio call</Text>
                </View>
                <Text style={styles.rate}>₹1/min</Text>
              </View>
              {call?.status === "connected" ? (
                <View style={styles.callPanel}>
                  <Text style={styles.connected}>● CONNECTED</Text>
                  <Text style={styles.elapsed}>{formatTime(call.elapsedSeconds)}</Text>
                  <Text style={styles.hint}>Elapsed time and balance are reported by the server.</Text>
                  <PrimaryButton title="End call" onPress={endCall} disabled={busy} danger />
                </View>
              ) : (
                <PrimaryButton title="Start call" onPress={startCall} disabled={busy || (balance ?? 0) < 1} />
              )}
            </View>
          </>
        )}
        {busy ? <ActivityIndicator style={{ marginTop: 14 }} color="#4f46e5" /> : null}
        <Text style={styles.message}>{message}</Text>
        <Text style={styles.footer}>Pulse assessment build · Media is mocked</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

function PrimaryButton({ title, onPress, disabled, danger }: {
  title: string; onPress: () => void; disabled?: boolean; danger?: boolean;
}) {
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} style={[
      styles.button, danger ? styles.danger : null, disabled ? styles.disabled : null
    ]}>
      <Text style={styles.buttonText}>{title}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#eef2ff" },
  container: { padding: 22, paddingTop: 34, flexGrow: 1 },
  brand: { fontSize: 38, fontWeight: "800", color: "#312e81", letterSpacing: -1 },
  subtitle: { color: "#64748b", marginBottom: 24, marginTop: 2 },
  card: { backgroundColor: "#fff", borderRadius: 22, padding: 20, marginBottom: 16, shadowColor: "#1e1b4b", shadowOpacity: 0.06, shadowRadius: 14, elevation: 2 },
  heading: { fontSize: 20, fontWeight: "700", color: "#1e293b", marginBottom: 16 },
  label: { fontSize: 13, fontWeight: "600", color: "#475569", marginBottom: 7 },
  input: { borderWidth: 1, borderColor: "#e2e8f0", borderRadius: 12, padding: 13, marginBottom: 14, color: "#0f172a" },
  hint: { color: "#64748b", fontSize: 12, lineHeight: 18, marginBottom: 12 },
  balanceCard: { backgroundColor: "#312e81", borderRadius: 22, padding: 20, marginBottom: 16 },
  balanceLabel: { color: "#c7d2fe", fontSize: 11, fontWeight: "700", letterSpacing: 1.3 },
  balance: { color: "#fff", fontSize: 36, fontWeight: "800", marginVertical: 8 },
  button: { backgroundColor: "#4f46e5", paddingVertical: 14, borderRadius: 13, alignItems: "center", marginTop: 5 },
  danger: { backgroundColor: "#dc2626" },
  disabled: { opacity: 0.45 },
  buttonText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  listenerRow: { flexDirection: "row", alignItems: "center", marginBottom: 16 },
  avatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: "#e0e7ff", alignItems: "center", justifyContent: "center", marginRight: 12 },
  avatarText: { color: "#3730a3", fontWeight: "800", fontSize: 20 },
  listenerName: { fontSize: 16, fontWeight: "700", color: "#1e293b" },
  rate: { color: "#4338ca", fontWeight: "700" },
  callPanel: { backgroundColor: "#f8fafc", borderRadius: 16, padding: 16, alignItems: "center" },
  connected: { color: "#059669", fontSize: 11, fontWeight: "800", letterSpacing: 1 },
  elapsed: { fontSize: 40, fontWeight: "800", color: "#0f172a", marginVertical: 8 },
  message: { color: "#475569", textAlign: "center", lineHeight: 19, marginTop: 10 },
  footer: { color: "#94a3b8", textAlign: "center", fontSize: 11, marginTop: "auto", paddingTop: 26 }
});
