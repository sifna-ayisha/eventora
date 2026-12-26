type ExotelOtpInput = { phone: string; code: string };

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Missing Exotel configuration: ${name}`);
  return value;
}

export async function sendCustomerOtp({ phone, code }: ExotelOtpInput) {
  const apiKey = required("EXOTEL_API_KEY");
  const apiToken = required("EXOTEL_API_TOKEN");
  const accountSid = required("EXOTEL_ACCOUNT_SID");
  const sender = required("EXOTEL_FROM");
  const baseUrl = (process.env.EXOTEL_BASE_URL || "https://api.in.exotel.com")
    .trim()
    .replace(/\/$/, "");
  const template = process.env.EXOTEL_OTP_MESSAGE ||
    "Your Eventora verification code is {otp}. It expires in 5 minutes.";

  if (phone.startsWith("+91") && !process.env.EXOTEL_DLT_ENTITY_ID?.trim()) {
    throw new Error("EXOTEL_DLT_ENTITY_ID is required for Indian phone numbers");
  }

  const body = new URLSearchParams({
    From: sender,
    To: phone,
    Body: template.replaceAll("{otp}", code),
    SmsType: "transactional",
    Priority: "high",
  });
  const entityId = process.env.EXOTEL_DLT_ENTITY_ID?.trim();
  const templateId = process.env.EXOTEL_DLT_TEMPLATE_ID?.trim();
  if (entityId) body.set("DltEntityId", entityId);
  if (templateId) body.set("DltTemplateId", templateId);

  const response = await fetch(
    `${baseUrl}/v1/Accounts/${encodeURIComponent(accountSid)}/Sms/send`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${apiKey}:${apiToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      signal: AbortSignal.timeout(10_000),
    },
  );
  if (!response.ok) {
    throw new Error(`Exotel SMS request failed (${response.status})`);
  }
}
