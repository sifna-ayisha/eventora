export interface CreateGatewayOrderInput {
  orderId: string;
  amountPaise: number;
  currency: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  returnUrl: string;
  notifyUrl: string;
  vendorSplits?: Array<{
    vendorId: string;
    amountPaise: number;
  }>;
}

export interface CreateGatewayOrderResult {
  gatewayOrderId: string;
  paymentSessionId: string;
  rawStatus: string;
}

export interface RefundInput {
  gatewayOrderId: string;
  refundId: string;
  amountPaise: number;
  note: string;
}

export interface PaymentGateway {
  readonly name: "CASHFREE" | "RAZORPAY";
  createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult>;
  verifyWebhookSignature(
    rawBody: string,
    timestamp: string | undefined,
    signature: string | undefined,
  ): boolean;
  initiateRefund(input: RefundInput): Promise<{ gatewayRefundId: string; status: string }>;
}
