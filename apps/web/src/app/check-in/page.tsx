"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  FormEvent,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  CircleAlert,
  ScanLine,
  Ticket,
  Users,
} from "lucide-react";
import { apiFetch } from "@/lib/api";

type Attendance = { total: number; checkedIn: number; remaining: number };
type VerifyResult = {
  status: "VALID";
  attendee: {
    name: string;
    registrationCode: string;
    eventName: string;
    ticketCategory: string;
    checkedInAt: string;
  };
};
function Scanner() {
  const search = useSearchParams();
  const eventId = search.get("eventId") || "";
  const [token, setToken] = useState("");
  const [result, setResult] = useState<VerifyResult["attendee"] | null>(null);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState<"INVALID" | "ALREADY_CHECKED_IN">("INVALID");
  const [attendance, setAttendance] = useState<Attendance | null>(null);
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const refreshAttendance = useCallback(async () => {
    if (!eventId) return;
    try {
      setAttendance(
        await apiFetch<Attendance>(
          `/events/${encodeURIComponent(eventId)}/attendance`,
        ),
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Could not load attendance",
      );
    }
  }, [eventId]);
  useEffect(() => {
    const timer = window.setTimeout(() => void refreshAttendance(), 0);
    return () => {
      window.clearTimeout(timer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, [refreshAttendance]);
  async function verify(rawToken: string) {
    const extracted = rawToken.startsWith("eventora://verify/")
      ? rawToken.slice("eventora://verify/".length)
      : rawToken;
    setError("");
    setErrorStatus("INVALID");
    setResult(null);
    try {
      const response = await apiFetch<VerifyResult>("/events/check-in/verify", {
        method: "POST",
        body: JSON.stringify(
          rawToken.startsWith("eventora://verify/") || extracted.length >= 32
            ? { token: extracted }
            : { ticketNumber: extracted },
        ),
      });
      setResult(response.attendee);
      setToken("");
      await refreshAttendance();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Ticket could not be verified";
      setErrorStatus(message.toLowerCase().includes("already been checked in") ? "ALREADY_CHECKED_IN" : "INVALID");
      setError(message);
      setResult(null);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (token.trim()) await verify(token.trim());
  }
  async function startCamera() {
    setCameraError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia)
        throw new Error("Camera access requires HTTPS or localhost.");
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) videoRef.current.srcObject = stream;
      setScanning(true);
      const Detector = (
        window as unknown as {
          BarcodeDetector?: new (options?: { formats: string[] }) => {
            detect: (
              source: HTMLVideoElement,
            ) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;
      if (!Detector) {
        setCameraError(
          "QR scanning is not supported in this browser. Paste the token from the QR code instead.",
        );
        return;
      }
      const detector = new Detector({ formats: ["qr_code"] });
      const scan = async () => {
        if (!streamRef.current || !videoRef.current) return;
        if (videoRef.current.readyState >= 2) {
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes[0]?.rawValue) {
              streamRef.current.getTracks().forEach((track) => track.stop());
              streamRef.current = null;
              setScanning(false);
              await verify(codes[0].rawValue);
              return;
            }
          } catch {
            /* Wait for another decoded frame. */
          }
        }
        requestAnimationFrame(() => {
          void scan();
        });
      };
      await videoRef.current?.play();
      void scan();
    } catch (cause) {
      setCameraError(
        cause instanceof Error ? cause.message : "Could not start camera",
      );
      setScanning(false);
    }
  }
  function stopCamera() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    setScanning(false);
  }
  return (
    <main className="scanner-shell">
      <header className="scanner-top">
        <Link className="public-brand" href="/">
          <span className="public-brand-icon">
            <Ticket size={17} />
          </span>
          eventora<span>.</span>
        </Link>
        <span className="scanner-mode">
          <i /> LIVE CHECK-IN
        </span>
      </header>
      <div className="scanner-content">
        <Link href="/" className="back-link">
          <ArrowLeft size={14} /> Workspace
        </Link>
        <div className="scanner-heading">
          <div>
            <p className="public-eyebrow">ATTENDEE ENTRY</p>
            <h1>Check-in scanner</h1>
            <p>
              Scan a guest&apos;s QR pass to verify their ticket and check them
              in.
            </p>
          </div>
          {attendance && (
            <div className="scanner-attendance">
              <span>
                <Users size={15} /> LIVE ATTENDANCE
              </span>
              <b>
                {attendance.checkedIn}
                <small> / {attendance.total}</small>
              </b>
              <i>
                <em
                  style={{
                    width: `${attendance.total ? (attendance.checkedIn / attendance.total) * 100 : 0}%`,
                  }}
                />
              </i>
            </div>
          )}
        </div>
        <div className="scanner-grid">
          <section className="scanner-card">
            <div className="scanner-card-heading">
              <span>
                <ScanLine size={17} />
              </span>
              <div>
                <h2>Scan a ticket</h2>
                <p>Camera scan or enter a ticket number</p>
              </div>
            </div>
            <div className={`camera-frame ${scanning ? "camera-active" : ""}`}>
              {scanning ? (
                <video ref={videoRef} playsInline muted />
              ) : (
                <div className="camera-empty">
                  <span>
                    <Camera size={24} />
                  </span>
                  <b>Ready to scan</b>
                  <small>Point the camera at the guest&apos;s QR ticket.</small>
                </div>
              )}
              {scanning && <div className="scanner-reticle" />}
            </div>
            {cameraError && <p className="camera-error">{cameraError}</p>}
            <button
              className="camera-button"
              onClick={scanning ? stopCamera : startCamera}
            >
              {scanning ? (
                <>
                  <CameraOff size={15} /> Stop camera
                </>
              ) : (
                <>
                  <Camera size={15} /> Start camera scanner
                </>
              )}
            </button>
            <div className="scanner-divider">
              <span>OR ENTER TICKET NUMBER</span>
            </div>
            <form className="token-form" onSubmit={submit}>
              <label htmlFor="ticket-token">Ticket number or QR token</label>
              <div>
                <input
                  id="ticket-token"
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="e.g. EVT-..."
                />
                <button disabled={!token.trim()}>Verify</button>
              </div>
            </form>
            {error && (
              <div className="scan-result scan-invalid" role="alert">
                <CircleAlert size={18} />
                <div>
                  <b>{errorStatus === "ALREADY_CHECKED_IN" ? "Already checked in" : "Invalid ticket"}</b>
                  <span>{error}</span>
                </div>
              </div>
            )}
            {result && (
              <div className="scan-result scan-valid">
                <CheckCircle2 size={19} />
                <div>
                  <b>Entry approved — welcome, {result.name}</b>
                  <span>
                    {result.eventName} · {result.ticketCategory} ·{" "}
                    {result.registrationCode}
                  </span>
                  <small>
                    Checked in at{" "}
                    {new Date(result.checkedInAt).toLocaleTimeString()}
                  </small>
                </div>
              </div>
            )}
          </section>
          <aside className="scanner-info">
            <div className="scanner-info-icon">
              <Ticket size={18} />
            </div>
            <h2>
              Quick entry.
              <br />
              Good energy.
            </h2>
            <p>
              Every valid pass is checked securely against the event&apos;s
              attendee list. A ticket can only be used once.
            </p>
            <div className="scanner-info-stats">
              <span>
                <b>{attendance?.remaining ?? "—"}</b> yet to arrive
              </span>
              <span>
                <b>{attendance?.checkedIn ?? "—"}</b> checked in
              </span>
            </div>
            <p className="scanner-help">
              Camera scanning requires a secure connection (HTTPS) or localhost.
              You can also paste a token decoded by a scanner app.
            </p>
          </aside>
        </div>
      </div>
    </main>
  );
}
export default function CheckInPage() {
  return (
    <Suspense fallback={<div className="public-loading">Loading scanner…</div>}>
      <Scanner />
    </Suspense>
  );
}
