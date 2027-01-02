import crypto from "node:crypto";
import type {
  CreateGatewayOrderInput,
  CreateGatewayOrderResult,
  PaymentGateway,
  RefundInput,
} from "./gateway.js";

function cashfreeBaseUrl() {
  return process.env.CASHFREE_ENV === "production"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";
}

function getRequiredConfig() {
  const appId = process.env.CASHFREE_APP_ID;
  const secretKey = process.env.CASHFREE_SECRET_KEY;
  const apiVersion = process.env.CASHFREE_API_VERSION || "2023-08-01";
  if (!appId || !secretKey) {
    throw new Error(
      "Cashfree gateway is not configured. Set CASHFREE_APP_ID and CASHFREE_SECRET_KEY.",
    );
  }
  return { appId, secretKey, apiVersion };
}

export class CashfreeEasySplitGateway implements PaymentGateway {
  readonly name = "CASHFREE" as const;

  async createOrder(
    input: CreateGatewayOrderInput,
  ): Promise<CreateGatewayOrderResult> {
    const { appId, secretKey, apiVersion } = getRequiredConfig();
    const payload: Record<string, unknown> = {
      order_id: input.orderId,
      order_amount: Number((input.amountPaise / 100).toFixed(2)),
      order_currency: input.currency || "INR",
      customer_details: {
        customer_id: input.customerId,
        customer_name: input.customerName,
        customer_email: input.customerEmail,
        customer_phone: input.customerPhone || "9999999999",
      },
      order_meta: {
        return_url: input.returnUrl,
        notify_url: input.notifyUrl,
      },
    };

    if (input.vendorSplits && input.vendorSplits.length > 0) {
      payload.order_splits = input.vendorSplits.map((split) => ({
        vendor_id: split.vendorId,
        amount: Number((split.amountPaise / 100).toFixed(2)),
      }));
    }

    const response = await fetch(`${cashfreeBaseUrl()}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-version": apiVersion,
        "x-client-id": appId,
        "x-client-secret": secretKey,
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => null)) as {
      order_id?: string;
      payment_session_id?: string;
      order_status?: string;
      message?: string;
    } | null;

    if (!response.ok || !data?.order_id) {
      throw new Error(data?.message || "Failed to create Cashfree payment order");
    }

    return {
      gatewayOrderId: data.order_id,
      paymentSessionId: data.payment_session_id || "",
      rawStatus: data.order_status || "ACTIVE",
    };
  }

  verifyWebhookSignature(
    rawBody: string,
    timestamp: string | undefined,
    signature: string | undefined,
  ): boolean {
    const secret =
      process.env.PAYMENT_WEBHOOK_SECRET || process.env.CASHFREE_SECRET_KEY;
    if (!secret || !timestamp || !signature) return false;

    const expected = crypto
      .createHmac("sha256", secret)
      .update(`${timestamp}${rawBody}`)
      .digest("base64");

    const a = Buffer.from(expected, "utf8");
    const b = Buffer.from(signature, "utf8");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  async initiateRefund(
    input: RefundInput,
  ): Promise<{ gatewayRefundId: string; status: string }> {
    const { appId, secretKey, apiVersion } = getRequiredConfig();
    const response = await fetch(
      `${cashfreeBaseUrl()}/orders/${encodeURIComponent(input.gatewayOrderId)}/refunds`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-version": apiVersion,
          "x-client-id": appId,
          "x-client-secret": secretKey,
        },
        body: JSON.stringify({
          refund_id: input.refundId,
          refund_amount: Number((input.amountPaise / 100).toFixed(2)),
          refund_note: input.note,
        }),
      },
    );

    const data = (await response.json().catch(() => null)) as {
      cf_refund_id?: string | number;
      refund_status?: string;
      message?: string;
    } | null;

    if (!response.ok || !data?.cf_refund_id) {
      throw new Error(data?.message || "Failed to initiate Cashfree refund");
    }

    return {
      gatewayRefundId: String(data.cf_refund_id),
      status: data.refund_status || "PENDING",
    };
  }
}

export const paymentGateway: PaymentGateway = new CashfreeEasySplitGateway();
