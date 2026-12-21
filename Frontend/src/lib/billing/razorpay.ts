// Razorpay Standard Checkout SDK Loader & Trigger

export interface RazorpayCheckoutOptions {
  amount: number; // in Rupees (e.g. 1000)
  orderNumber: string;
  dbOrderId: string;
  razorpayOrderId: string;
  keyId: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  onSuccess: (paymentData: {
    razorpayPaymentId: string;
    razorpayOrderId?: string;
    razorpaySignature?: string;
  }) => Promise<void> | void;
  onDismiss?: () => void;
  onFailure?: (errorMessage: string) => void;
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window === "undefined") {
      resolve(false);
      return;
    }

    if ((window as any).Razorpay) {
      resolve(true);
      return;
    }

    const existingScript = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(true));
      existingScript.addEventListener("error", () => resolve(false));
      return;
    }

    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    const fail = () => {
      script.remove();
      resolve(false);
    };
    const timer = setTimeout(fail, 15000);
    script.onload = () => {
      clearTimeout(timer);
      resolve(true);
    };
    script.onerror = () => {
      clearTimeout(timer);
      fail();
    };
    document.body.appendChild(script);
  });
}

export async function openRazorpayCheckout(options: RazorpayCheckoutOptions): Promise<boolean> {
  const loaded = await loadRazorpayScript();
  if (!loaded) {
    throw new Error(
      "Failed to load Razorpay payment gateway. Please check your internet connection.",
    );
  }

  const razorpayKey = options.keyId;
  if (!razorpayKey || !options.razorpayOrderId) throw Error("Payment order unavailable");
  // Sanitize contact phone: must be exact 10 digits for Indian numbers
  const rawDigits = (options.customerPhone || "").replace(/\D/g, "");
  const sanitizedContact = rawDigits.length >= 10 ? rawDigits.slice(-10) : "";

  // Sanitize email
  const sanitizedEmail =
    options.customerEmail && options.customerEmail.includes("@")
      ? options.customerEmail.trim()
      : undefined;

  const rzpOptions: Record<string, any> = {
    key: razorpayKey,
    amount: Math.round(options.amount * 100), // Amount in paise
    currency: "INR",
    name: "Darsh Dental Depot",
    description: `Order #${options.orderNumber} - Vadodara Dental Supplies`,
    ...(options.razorpayOrderId ? { order_id: options.razorpayOrderId } : {}),
    prefill: {
      name: (options.customerName || "Doctor").trim(),
      email: sanitizedEmail,
      contact: sanitizedContact,
    },
    notes: {
      order_id: options.orderNumber,
      db_order_id: options.dbOrderId,
      platform: "Darsh Dental Depot Vadodara",
    },
    theme: {
      color: "#23494a",
    },
    method: {
      upi: true,
      card: true,
      netbanking: true,
      wallet: true,
      paylater: true,
    },
    handler: async function (response: any) {
      if (options.onSuccess) {
        await options.onSuccess({
          razorpayPaymentId: response.razorpay_payment_id,
          razorpayOrderId: response.razorpay_order_id,
          razorpaySignature: response.razorpay_signature,
        });
      }
    },
    modal: {
      ondismiss: function () {
        if (options.onDismiss) {
          options.onDismiss();
        }
      },
    },
  };

  try {
    const paymentObject = new (window as any).Razorpay(rzpOptions);

    paymentObject.on("payment.failed", function (response: any) {
      console.warn("Razorpay payment failed callback:", response?.error);
      if (options.onFailure) {
        options.onFailure(response?.error?.description || "Payment failed");
      }
    });

    paymentObject.open();
    return true;
  } catch (err: any) {
    console.error("Razorpay initialization error:", err);
    throw err;
  }
}
