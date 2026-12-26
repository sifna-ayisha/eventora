process.env.NODE_ENV = "test";
process.env.JWT_SECRET =
  "test-only-secret-key-that-is-at-least-thirty-two-characters";
process.env.QR_ENCRYPTION_KEY = "test-only-qr-encryption-key";
process.env.WEB_ORIGIN = "http://localhost:3000";
delete process.env.REDIS_URL;
delete process.env.RESEND_API_KEY;
delete process.env.EMAIL_FROM;
