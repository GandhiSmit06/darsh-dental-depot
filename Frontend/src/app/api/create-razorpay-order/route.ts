import {
  paymentAvailable,
  handleCreateRazorpayOrderRequest,
} from "@darsh/backend/payments/razorpay";

export const POST = (request: Request) => handleCreateRazorpayOrderRequest(request, process.env);

export const GET = async () =>
  Response.json(
    { available: paymentAvailable(process.env) },
    { headers: { "Cache-Control": "no-store" } },
  );
