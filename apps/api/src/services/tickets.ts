import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { readFile } from "node:fs/promises";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { fileStorage } from "./storage.js";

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

export function generateTicketNumber() {
  return `EVT-${randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase()}`;
}

export async function makeQrPng(token: string) {
  return QRCode.toBuffer(`eventora://verify/${token}`, {
    type: "png",
    errorCorrectionLevel: "Q",
    margin: 1,
    width: 360,
  });
}

export interface TicketPdfDetails {
  organizationName: string;
  organizationEmail: string;
  organizationPhone: string;
  eventName: string;
  eventBannerUrl: string;
  customerName: string;
  registrationCode: string;
  ticketNumber: string;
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
  let banner: Buffer | undefined;
  if (
    details.eventBannerUrl &&
    !/^(https?:|data:|blob:)/i.test(details.eventBannerUrl)
  ) {
    try {
      banner = await readFile(await fileStorage.resolve(details.eventBannerUrl));
    } catch {
      banner = undefined;
    }
  }
  return new Promise<Buffer>((resolve, reject) => {
    const document = new PDFDocument({
      size: "A5",
      margin: 0,
      info: { Title: `${details.eventName} ticket`, Author: "Eventora" },
    });
    const chunks: Buffer[] = [];
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    document.on("error", reject);
    document.on("end", () => resolve(Buffer.concat(chunks)));
    document.rect(0, 0, 420, 595).fill("#F6F0E8");
    document.roundedRect(20, 20, 380, 555, 17).fill("#FFFCF7");
    if (banner) {
      document.save().roundedRect(20, 20, 380, 178, 17).clip();
      document.image(banner, 20, 20, {
        fit: [380, 178],
        align: "center",
        valign: "center",
      });
      document.restore();
      document.save();
      document.fillOpacity(0.76).rect(20, 20, 380, 178).fill("#211B26");
      document.restore();
    } else {
      document.rect(20, 20, 380, 178).fill("#211B26");
    }
    document
      .fillColor("#E9A23B")
      .fontSize(9)
      .font("Helvetica-Bold")
      .text(details.organizationName.toUpperCase(), 44, 43, {
        width: 320,
        characterSpacing: 1.1,
      });
    document.roundedRect(44, 67, 91, 20, 8).fill("#B93A25");
    document
      .fillColor("#FFF9F2")
      .fontSize(8)
      .font("Helvetica-Bold")
      .text("DIGITAL PASS", 55, 73, { characterSpacing: 0.7 });
    document
      .fillColor("#FFFFFF")
      .fontSize(25)
      .font("Helvetica-Bold")
      .text(details.eventName, 44, 101, {
        width: 325,
        height: 66,
        ellipsis: true,
      });

    const format = (date: Date) =>
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: details.timeZone,
      }).format(date);
    const label = (text: string, x: number, y: number, width = 300) =>
      document
        .fillColor("#8D817F")
        .fontSize(8)
        .font("Helvetica-Bold")
        .text(text.toUpperCase(), x, y, { width, characterSpacing: 0.6 });
    const value = (
      text: string,
      x: number,
      y: number,
      width = 300,
      size = 11,
    ) =>
      document
        .fillColor("#211B26")
        .fontSize(size)
        .font("Helvetica-Bold")
        .text(text, x, y, { width, height: 32, ellipsis: true });

    label("Date & time", 44, 207);
    value(`${format(details.startsAt)} - ${format(details.endsAt)}`, 44, 223, 330, 10);
    label("Venue", 44, 258);
    value(details.venue || "See event details", 44, 274, 330, 11);
    document
      .moveTo(44, 309)
      .lineTo(376, 309)
      .dash(3, { space: 3 })
      .strokeColor("#DCCFC4")
      .stroke()
      .undash();
    label("Attendee", 44, 326);
    value(details.customerName, 44, 342, 315, 14);
    label("Registration ID", 44, 380, 150);
    value(details.registrationCode, 44, 396, 165, 9);
    label("Ticket number", 218, 380, 150);
    value(details.ticketNumber, 218, 396, 158, 9);
    document.roundedRect(44, 431, 332, 1, 1).fill("#E6DBD0");
    document
      .fillColor("#B93A25")
      .fontSize(8)
      .font("Helvetica-Bold")
      .text("PRESENT THIS CODE AT ENTRY", 44, 454, {
        width: 185,
        characterSpacing: 0.55,
      });
    document
      .fillColor("#74666D")
      .fontSize(9)
      .font("Helvetica")
      .text(details.ticketCategory, 44, 474, {
        width: 180,
        height: 34,
        ellipsis: true,
      });
    document.image(qr, 278, 438, { width: 82, height: 82 });
    const contact =
      [details.organizationEmail, details.organizationPhone]
        .filter(Boolean)
        .join(" | ") || "Contact the event organizer";
    document
      .fillColor("#6C5A63")
      .fontSize(7)
      .font("Helvetica")
      .text(`Questions? ${contact}`, 44, 535, {
        width: 320,
        height: 22,
        ellipsis: true,
      });
    document
      .fillColor("#8D817F")
      .fontSize(7)
      .font("Helvetica")
      .text("EVENTORA - KEEP THIS PASS READY FOR CHECK-IN", 44, 555, {
        width: 332,
        characterSpacing: 0.35,
      });
    document.end();
  });
}
