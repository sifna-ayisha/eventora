import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";

const encryptionKey = () =>
  createHash("sha256")
    .update(process.env.QR_ENCRYPTION_KEY || process.env.JWT_SECRET || "")
    .digest();

export function issueVerificationToken() {
  const token = randomBytes(32).toString("base64url");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(token, "utf8"),
    cipher.final(),
  ]);
  const encrypted = Buffer.concat([
    iv,
    cipher.getAuthTag(),
    ciphertext,
  ]).toString("base64url");
  return {
    token,
    tokenHash: createHash("sha256").update(token).digest("hex"),
    tokenEncrypted: encrypted,
  };
}

export function decryptVerificationToken(encrypted: string) {
  const packed = Buffer.from(encrypted, "base64url");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    encryptionKey(),
    packed.subarray(0, 12),
  );
  decipher.setAuthTag(packed.subarray(12, 28));
  return Buffer.concat([
    decipher.update(packed.subarray(28)),
    decipher.final(),
  ]).toString("utf8");
}

export function hashVerificationToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function makeQrPng(token: string) {
  return QRCode.toBuffer(`makemypass://verify/${token}`, {
    type: "png",
    errorCorrectionLevel: "Q",
    margin: 1,
    width: 360,
  });
}

export interface TicketPdfDetails {
  organizationName: string;
  eventName: string;
  customerName: string;
  registrationCode: string;
  ticketId: string;
  ticketCategory: string;
  startsAt: Date;
  endsAt: Date;
  timeZone: string;
  venue: string;
  verificationToken: string;
}

export async function createTicketPdf(details: TicketPdfDetails) {
  const qr = await makeQrPng(details.verificationToken);
  return new Promise<Buffer>((resolve, reject) => {
    const document = new PDFDocument({
      size: "A5",
      margin: 36,
      info: { Title: `${details.eventName} ticket`, Author: "MakeMyPass" },
    });
    const chunks: Buffer[] = [];
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.rect(0, 0, 420, 595).fill("#f8f6ff");
    document.roundedRect(25, 25, 370, 545, 16).fill("#ffffff");
    document
      .fillColor("#7558dd")
      .fontSize(10)
      .font("Helvetica-Bold")
      .text(details.organizationName.toUpperCase(), 48, 52, {
        characterSpacing: 1,
      });
    document
      .fillColor("#242231")
      .fontSize(24)
      .font("Helvetica-Bold")
      .text(details.eventName, 48, 87, { width: 300 });
    document.moveTo(48, 150).lineTo(372, 150).strokeColor("#eeeaf6").stroke();
    document
      .fillColor("#898695")
      .fontSize(9)
      .font("Helvetica")
      .text("ATTENDEE", 48, 171);
    document
      .fillColor("#33313e")
      .fontSize(13)
      .font("Helvetica-Bold")
      .text(details.customerName, 48, 187);
    document
      .fillColor("#898695")
      .fontSize(9)
      .font("Helvetica")
      .text("REGISTRATION", 48, 224);
    document
      .fillColor("#33313e")
      .fontSize(11)
      .font("Helvetica-Bold")
      .text(details.registrationCode, 48, 240);
    document
      .fillColor("#898695")
      .fontSize(9)
      .font("Helvetica")
      .text("TICKET TYPE", 48, 274);
    document
      .fillColor("#33313e")
      .fontSize(11)
      .font("Helvetica-Bold")
      .text(details.ticketCategory, 48, 290);
    const format = (date: Date) =>
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: details.timeZone,
      }).format(date);
    document
      .fillColor("#898695")
      .fontSize(9)
      .font("Helvetica")
      .text("DATE & TIME", 48, 327);
    document
      .fillColor("#33313e")
      .fontSize(10)
      .font("Helvetica-Bold")
      .text(
        `${format(details.startsAt)} – ${format(details.endsAt)}`,
        48,
        343,
        { width: 300 },
      );
    document
      .fillColor("#898695")
      .fontSize(9)
      .font("Helvetica")
      .text("VENUE", 48, 381);
    document
      .fillColor("#33313e")
      .fontSize(10)
      .font("Helvetica-Bold")
      .text(details.venue || "See event details", 48, 397, { width: 300 });
    document.image(qr, 276, 438, { width: 78, height: 78 });
    document
      .fillColor("#8e8b99")
      .fontSize(8)
      .font("Helvetica")
      .text("SCAN FOR ENTRY", 268, 522, { width: 96, align: "center" });
    document
      .fillColor("#aaa7b2")
      .fontSize(8)
      .text(`Ticket ${details.ticketId}`, 48, 540, { width: 200 });
    document.end();
  });
}
