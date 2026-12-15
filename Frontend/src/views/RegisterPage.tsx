"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { PortalEntry } from "@/components/site/PortalEntry";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState, useEffect } from "react";
import { useAuth } from "@/lib/auth-context";
import { authApi, ApiError } from "@/lib/api";
import { CodeSlots } from "@/components/ui/CodeSlots";
import { ArrowRight, Phone, Mail, KeyRound, RotateCcw, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const VADODARA_AREAS = [
  "Alkapuri / RC Dutt Road",
  "Akota / Productivity Road",
  "Gotri / New Alkapuri",
  "Old Padra Road",
  "Karelibaug / Amit Nagar",
  "Manjalpur / Makarpura",
  "Fatehgunj / Sayajigunj",
  "Shiyabaug / Kevdabaug / Mandvi",
  "Waghodia Road / Dabhoi Road",
  "Vasna / Bhayli / TP 13",
  "Nizampura / Sama / Chhani",
  "Subhanpura / Ellora Park",
  "Atladra / Kalali / Sun Pharma Road",
  "Harni / Airport Road",
  "Other Vadodara Locality",
];

const DISPOSABLE_DOMAINS = [
  "mailinator.com",
  "tempmail.com",
  "10minutemail.com",
  "guerrillamail.com",
  "throwawaymail.com",
  "trashmail.com",
  "yopmail.com",
  "test.com",
  "example.com",
];

const registerSchema = z
  .object({
    fullName: z
      .string()
      .min(1, "Doctor full name is required")
      .max(100, "Name must be under 100 characters"),
    clinicName: z.string().min(1, "Dental clinic name is required"),
    vadodaraArea: z.string().min(1, "Please select your Vadodara clinic locality"),
    email: z
      .string()
      .min(1, "Email is required")
      .email("Invalid email address")
      .refine((val) => {
        const domain = val.split("@")[1]?.toLowerCase();
        return domain && !DISPOSABLE_DOMAINS.includes(domain);
      }, "Please provide a genuine email address (e.g. Gmail or clinic email)"),
    phone: z
      .string()
      .min(1, "Phone is required")
      .regex(
        /^[6-9]\d{9}$/,
        "Enter a valid 10-digit Indian mobile number (starting with 6, 7, 8, 9)",
      ),
    role: z.literal("doctor"),
    medicalRegistrationNumber: z
      .string()
      .min(1, "DCI / State Dental Council registration number is required"),
    address: z.string().min(1, "Clinic street address in Vadodara is required"),
    pincode: z
      .string()
      .min(6, "Enter 6-digit Vadodara PIN code")
      .max(6, "PIN code must be 6 digits")
      .regex(/^3900\d{2}$/, "Must be a valid Vadodara PIN code (3900xx)"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, "Must contain uppercase, lowercase, and a number"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type RegisterFormData = z.infer<typeof registerSchema>;

const stages: { title: string; fields: (keyof RegisterFormData)[] }[] = [
  { title: "Doctor & clinic", fields: ["fullName", "clinicName", "email", "phone"] },
  {
    title: "Clinic address & registration",
    fields: ["vadodaraArea", "pincode", "medicalRegistrationNumber", "address"],
  },
  { title: "Create a password", fields: ["password", "confirmPassword"] },
];
function errorStage(fields: string[]) {
  const index = stages.findIndex((stage) => stage.fields.some((key) => fields.includes(key)));
  return index < 0 ? 0 : index;
}
export default function RegisterPage() {
  const nav = useRouter();
  const { setSession } = useAuth();

  // Step state: 1 = Form, 2 = OTP Verification
  const [stage, setStage] = useState(0);
  const [step, setStep] = useState<1 | 2>(1);
  const [pendingEmail, setPendingEmail] = useState("");
  const [pendingPhone, setPendingPhone] = useState("");
  const [pendingName, setPendingName] = useState("");
  const [otpValue, setOtpValue] = useState("");
  const [otpStatus, setOtpStatus] = useState<"idle" | "error" | "success">("idle");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [countdown, setCountdown] = useState(60);
  const [resending, setResending] = useState(false);
  const [lastPayload, setLastPayload] = useState<any>(null);

  const {
    register,
    handleSubmit,
    trigger,
    setError,
    control,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: "doctor",
      pincode: "3900",
    },
  });

  // Countdown timer for Resend OTP
  useEffect(() => {
    if (step === 2 && countdown > 0) {
      const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [step, countdown]);

  const onSubmit = async (data: RegisterFormData) => {
    setIsSubmitting(true);
    try {
      const fullAddress = `${data.address}, ${data.vadodaraArea}, Vadodara, Gujarat - ${data.pincode}`;
      const payload = {
        fullName: data.fullName,
        clinicName: data.clinicName,
        email: data.email.toLowerCase().trim(),
        phone: data.phone.trim(),
        role: "doctor" as const,
        medicalRegistrationNumber: data.medicalRegistrationNumber,
        address: fullAddress,
        password: data.password,
        confirmPassword: data.confirmPassword,
      };

      const registration = await authApi.register(payload);
      if (registration.needsConfirmation) {
        setPendingEmail(payload.email);
        setPendingName(payload.fullName);
        setPendingPhone(payload.phone);
        setLastPayload(payload);
        setStep(2);
        setCountdown(60);
        toast.success(registration.message);
        return;
      }
      toast.success(`Welcome to Darsh Dental Depot, Dr. ${payload.fullName}!`);
      nav.push("/doctor");
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.errors && err.errors.length > 0) {
          setStage(errorStage(err.errors.map((e) => e.field || "email")));
          err.errors.forEach((e) => {
            setError((e.field as any) || "email", { message: e.message });
          });
        } else {
          toast.error(err.message);
        }
      } else {
        toast.error("Registration failed. Please check your details and try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async (e?: React.FormEvent, customOtp?: string) => {
    if (e) e.preventDefault();
    const code = (customOtp || otpValue).trim();
    if (!code || code.length < 6) {
      toast.error("Please enter the complete 6-digit OTP code");
      return;
    }

    setIsVerifying(true);
    try {
      const res = await authApi.verifyRegisterOtp({
        email: pendingEmail,
        otp: code,
      });

      setOtpStatus("success");
      setSession(res.data.user, res.data.accessToken, res.data.refreshToken);
      toast.success(`Welcome to Darsh Dental Depot, Dr. ${res.data.user.fullName}!`);
      setTimeout(() => {
        nav.push("/doctor");
      }, 700);
    } catch (err: any) {
      setOtpStatus("error");
      toast.error(err.message || "Invalid or expired OTP. Please try again.");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendOtp = async () => {
    if (countdown > 0 || !lastPayload) return;
    setResending(true);
    try {
      const res = await authApi.sendRegisterOtp(lastPayload);
      setCountdown(60);
      setOtpStatus("idle");
      setOtpValue("");
      toast.success(res.message || "New OTP sent to your email!");
    } catch (err: any) {
      toast.error(err.message || "Failed to resend OTP");
    } finally {
      setResending(false);
    }
  };

  return (
    <PortalEntry register>
      <AnimatePresence mode="wait">
        {step === 1 ? (
          <motion.div
            key="step-1"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            transition={{ duration: 0.3 }}
          >
            <p className="portal-kicker">
              Registration · Step {stage + 1} of {stages.length}
            </p>
            <h1 className="portal-title">
              <span aria-live="polite">{stages[stage].title}</span>
            </h1>
            <div className="clinic-progress" aria-hidden="true">
              {stages.map((part, i) => (
                <span key={part.title} data-reached={i <= stage} />
              ))}
            </div>
            <form
              noValidate
              className="clinic-steps"
              onSubmit={async (event) => {
                event.preventDefault();
                if (stage < stages.length - 1) {
                  if (await trigger(stages[stage].fields, { shouldFocus: true }))
                    setStage(stage + 1);
                  return;
                }
                await handleSubmit(onSubmit, (invalid) =>
                  setStage(errorStage(Object.keys(invalid))),
                )(event);
              }}
            >
              <fieldset hidden={stage !== 0}>
                {/* Doctor & Clinic Name */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label
                      htmlFor="full-name"
                      className="text-xs font-semibold mb-1.5 block text-foreground"
                    >
                      Doctor Full Name *
                    </Label>
                    <Input
                      id="full-name"
                      {...register("fullName")}
                      placeholder="Dr. Rajesh Patel"
                      className="rounded-xl bg-background/80 dark:bg-muted border-border/60 dark:border-white/10 dark:text-foreground text-sm h-11 focus:border-primary dark:focus:border-primary"
                    />
                    {errors.fullName && (
                      <p className="text-xs text-destructive mt-1">{errors.fullName.message}</p>
                    )}
                  </div>

                  <div>
                    <Label
                      htmlFor="clinic-name"
                      className="text-xs font-semibold mb-1.5 block text-foreground"
                    >
                      Dental Clinic / Hospital Name *
                    </Label>
                    <Input
                      id="clinic-name"
                      {...register("clinicName")}
                      placeholder="Smile Dental Clinic"
                      className="rounded-xl bg-background/80 dark:bg-muted border-border/60 dark:border-white/10 dark:text-foreground text-sm h-11 focus:border-primary dark:focus:border-primary"
                    />
                    {errors.clinicName && (
                      <p className="text-xs text-destructive mt-1">{errors.clinicName.message}</p>
                    )}
                  </div>
                </div>

                {/* Email & Phone */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label
                      htmlFor="email"
                      className="text-xs font-semibold mb-1.5 block text-foreground"
                    >
                      Genuine Email / Gmail *
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      {...register("email")}
                      placeholder="dr.patel@gmail.com"
                      className="rounded-xl bg-background/80 dark:bg-muted border-border/60 dark:border-white/10 dark:text-foreground text-sm h-11 focus:border-primary dark:focus:border-primary"
                    />
                    {errors.email && (
                      <p className="text-xs text-destructive mt-1">{errors.email.message}</p>
                    )}
                  </div>

                  <div>
                    <Label
                      htmlFor="phone"
                      className="text-xs font-semibold mb-1.5 block text-foreground"
                    >
                      Mobile Number (10 digits) *
                    </Label>
                    <Input
                      id="phone"
                      type="tel"
                      {...register("phone")}
                      placeholder="9876543210"
                      maxLength={10}
                      className="rounded-xl bg-background/80 dark:bg-muted border-border/60 dark:border-white/10 dark:text-foreground text-sm h-11 focus:border-primary dark:focus:border-primary"
                    />
                    {errors.phone && (
                      <p className="text-xs text-destructive mt-1">{errors.phone.message}</p>
                    )}
                  </div>
                </div>
              </fieldset>
              <fieldset hidden={stage !== 1}>
                {/* Vadodara Locality Dropdown & Pin Code */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label
                      htmlFor="locality"
                      className="text-xs font-semibold mb-1.5 block text-foreground"
                    >
                      Vadodara Clinic Locality *
                    </Label>
                    <Controller
                      control={control}
                      name="vadodaraArea"
                      render={({ field }) => (
                        <Select value={field.value} onValueChange={field.onChange}>
                          <SelectTrigger
                            id="locality"
                            className="w-full rounded-xl bg-background/80 dark:bg-muted border-border/60 dark:border-white/10 dark:text-foreground text-sm h-11"
                          >
                            <SelectValue placeholder="Select Vadodara Area" />
                          </SelectTrigger>
                          <SelectContent className="glass-card dark:bg-background dark:border-white/10 max-h-56">
                            {VADODARA_AREAS.map((area) => (
                              <SelectItem key={area} value={area} className="text-xs">
                                {area}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    />
                    {errors.vadodaraArea && (
                      <p className="text-xs text-destructive mt-1">{errors.vadodaraArea.message}</p>
                    )}
                  </div>

                  <div>
                    <Label
                      htmlFor="pin"
                      className="text-xs font-semibold mb-1.5 block text-foreground"
                    >
                      Vadodara PIN Code (3900xx) *
                    </Label>
                    <Input
                      id="pin"
                      {...register("pincode")}
                      placeholder="390001"
                      maxLength={6}
                      className="rounded-xl bg-background/80 dark:bg-muted border-border/60 dark:border-white/10 dark:text-foreground text-sm h-11 focus:border-primary dark:focus:border-primary"
                    />
                    {errors.pincode && (
                      <p className="text-xs text-destructive mt-1">{errors.pincode.message}</p>
                    )}
                  </div>
                </div>

                {/* DCI Number */}
                <div>
                  <Label
                    htmlFor="license"
                    className="text-xs font-semibold mb-1.5 block text-foreground"
                  >
                    Dental Council Registration / License No. *
                  </Label>
                  <Input
                    id="license"
                    {...register("medicalRegistrationNumber")}
                    placeholder="e.g. GDC-A-12345 / DCI Registration"
                    className="rounded-xl bg-background/80 dark:bg-muted border-border/60 dark:border-white/10 dark:text-foreground text-sm h-11 focus:border-primary dark:focus:border-primary"
                  />
                  {errors.medicalRegistrationNumber && (
                    <p className="text-xs text-destructive mt-1">
                      {errors.medicalRegistrationNumber.message}
                    </p>
                  )}
                </div>

                {/* Clinic Street Address */}
                <div>
                  <Label
                    htmlFor="address"
                    className="text-xs font-semibold mb-1.5 block text-foreground"
                  >
                    Clinic Street Address (Vadodara) *
                  </Label>
                  <Textarea
                    id="address"
                    rows={2}
                    {...register("address")}
                    placeholder="Shop/Flat No., Building Name, Opposite Landmark, Road Name"
                    className="rounded-xl bg-background/80 dark:bg-muted border-border/60 dark:border-white/10 dark:text-foreground text-sm focus:border-primary dark:focus:border-primary"
                  />
                  {errors.address && (
                    <p className="text-xs text-destructive mt-1">{errors.address.message}</p>
                  )}
                </div>
              </fieldset>
              <fieldset hidden={stage !== 2}>
                {/* Passwords */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label
                      htmlFor="password"
                      className="text-xs font-semibold mb-1.5 block text-foreground"
                    >
                      Password (min 8 chars) *
                    </Label>
                    <Input
                      id="password"
                      type="password"
                      {...register("password")}
                      placeholder="••••••••"
                      className="rounded-xl bg-background/80 dark:bg-muted border-border/60 dark:border-white/10 dark:text-foreground text-sm h-11 focus:border-primary dark:focus:border-primary"
                    />
                    {errors.password && (
                      <p className="text-xs text-destructive mt-1">{errors.password.message}</p>
                    )}
                  </div>

                  <div>
                    <Label
                      htmlFor="confirm-password"
                      className="text-xs font-semibold mb-1.5 block text-foreground"
                    >
                      Confirm Password *
                    </Label>
                    <Input
                      id="confirm-password"
                      type="password"
                      {...register("confirmPassword")}
                      placeholder="••••••••"
                      className="rounded-xl bg-background/80 dark:bg-muted border-border/60 dark:border-white/10 dark:text-foreground text-sm h-11 focus:border-primary dark:focus:border-primary"
                    />
                    {errors.confirmPassword && (
                      <p className="text-xs text-destructive mt-1">
                        {errors.confirmPassword.message}
                      </p>
                    )}
                  </div>
                </div>
              </fieldset>
              <div className="flex gap-2">
                {stage > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    className="h-11"
                    disabled={isSubmitting}
                    onClick={() => setStage(stage - 1)}
                  >
                    Back
                  </Button>
                )}
                <Button
                  type="submit"
                  className="w-full rounded-2xl h-12 text-sm font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-[#12A488]/20 btn-shine transition-colors"
                  disabled={isSubmitting}
                >
                  {stage < stages.length - 1
                    ? "Continue"
                    : isSubmitting
                      ? "Sending code..."
                      : "Verify & register"}{" "}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </form>
          </motion.div>
        ) : (
          /* Step 2: OTP Verification Screen */
          <motion.div
            key="step-2"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.3 }}
            className="space-y-6 text-center py-4"
          >
            <div className="mx-auto h-16 w-16 rounded-3xl bg-primary/10 dark:bg-primary/15 text-primary dark:text-primary grid place-items-center mb-4 border border-primary/20 dark:border-primary/30 shadow-inner">
              <KeyRound className="h-8 w-8 animate-pulse" />
            </div>

            <div className="space-y-2">
              <h2 className="text-2xl font-extrabold text-foreground">Verify Your Account</h2>
              <p className="text-xs sm:text-sm text-muted-foreground dark:text-muted-foreground max-w-md mx-auto">
                We have sent a 6-digit verification code to:
              </p>
              <div className="inline-flex items-center gap-2 bg-secondary/80 dark:bg-muted px-4 py-1.5 rounded-full border border-border/60 dark:border-white/10 text-xs font-semibold text-foreground">
                <Mail className="h-3.5 w-3.5 text-primary dark:text-primary" />
                <span>{pendingEmail}</span>
              </div>
            </div>

            <form onSubmit={(e) => handleVerifyOtp(e)} className="space-y-6 max-w-sm mx-auto mt-6">
              <div className="flex flex-col items-center">
                <Label className="text-xs font-semibold text-muted-foreground dark:text-muted-foreground block mb-3 text-center">
                  Enter 6-Digit OTP Code
                </Label>
                <div className="py-2 flex justify-center w-full">
                  <CodeSlots
                    length={6}
                    value={otpValue}
                    status={otpStatus}
                    onChange={(code) => {
                      setOtpValue(code);
                      if (otpStatus !== "idle") setOtpStatus("idle");
                    }}
                    onComplete={(code) => {
                      handleVerifyOtp(undefined, code);
                    }}
                    disabled={isVerifying}
                    autoFocus
                    slotSize={46}
                    gap={8}
                    radius={14}
                  />
                </div>
              </div>

              <Button
                type="submit"
                className="w-full rounded-2xl h-12 text-sm font-bold bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-[#12A488]/20 btn-shine transition-colors"
                disabled={isVerifying || otpValue.length < 6}
              >
                {isVerifying ? "Verifying Code..." : "Verify & Open Doctor Portal"}
                <CheckCircle2 className="ml-2 h-4 w-4" />
              </Button>
            </form>

            {/* Resend & Back options */}
            <div className="space-y-3 pt-4 border-t border-border/40 dark:border-white/10">
              <div className="text-xs text-muted-foreground dark:text-muted-foreground flex items-center justify-center gap-2">
                <span>Didn't receive the OTP?</span>
                {countdown > 0 ? (
                  <span className="font-semibold text-primary dark:text-primary">
                    Resend in {countdown}s
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resending}
                    className="font-bold text-primary dark:text-primary hover:underline inline-flex items-center gap-1"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {resending ? "Sending..." : "Resend Code"}
                  </button>
                )}
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs text-muted-foreground dark:text-muted-foreground hover:text-foreground dark:hover:text-foreground underline"
                >
                  ← Edit Registration Details
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-8 pt-6 border-t border-border/40 dark:border-white/10 text-center space-y-3">
        <p className="text-xs text-muted-foreground dark:text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="text-primary dark:text-primary font-bold hover:underline">
            Sign in to Doctor Portal
          </Link>
        </p>

        <div className="p-3 rounded-2xl bg-secondary/50 dark:bg-muted border border-border/40 dark:border-white/10 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <Phone className="h-4 w-4 text-primary dark:text-primary" />
            <span className="text-muted-foreground dark:text-muted-foreground">Need help?</span>
          </div>
          <a
            href="tel:+919727076119"
            className="font-extrabold text-primary dark:text-primary hover:underline"
          >
            +91 97270 76119
          </a>
        </div>
      </div>
    </PortalEntry>
  );
}
