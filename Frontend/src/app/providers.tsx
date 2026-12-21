"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";
import { AuthProvider } from "@/lib/auth-context";
import dynamic from "next/dynamic";
import { InternetReconnectModal } from "@/components/ui/InternetReconnectModal";

// Never render a server-side chat launcher before its click handler is ready.
const DentalAiChatbot = dynamic(
  () => import("@/components/chatbot/DentalAiChatbot").then((m) => m.DentalAiChatbot),
  { ssr: false },
);

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <InternetReconnectModal />
          <div id="app-root-content" className="min-h-screen flex flex-col w-full">
            {children}
          </div>
          <DentalAiChatbot />
          <Toaster
            position="top-right"
            offset={{ top: "84px" }}
            mobileOffset={{ top: "calc(76px + env(safe-area-inset-top))" }}
          />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
