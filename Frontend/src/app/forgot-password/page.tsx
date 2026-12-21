import type { Metadata } from "next";
import ForgotPasswordPage from "@/views/account/ForgotPasswordPage";

export const metadata: Metadata = {
  title: "Reset Password via OTP — Darsh Dental Depot",
};

export default function Page() {
  return <ForgotPasswordPage />;
}
