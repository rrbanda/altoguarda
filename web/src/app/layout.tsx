import type { Metadata } from "next";
import { Geist, Geist_Mono, Playfair_Display } from "next/font/google";
import { ThemeProvider } from "@/providers/ThemeProvider";
import { TradingModeProvider } from "@/providers/TradingModeProvider";
import { AuthProvider } from "@/providers/AuthProvider";
import { TooltipProvider } from "@/components/ui/Tooltip";
import { Toaster } from "sonner";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const playfair = Playfair_Display({
  variable: "--font-display",
  subsets: ["latin"],
  weight: ["700", "800", "900"],
});

export const metadata: Metadata = {
  title: "Altoguarda",
  description:
    "AI-assisted swing trading system with human approval for every trade",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${playfair.variable} h-full antialiased dark`}
    >
      <body className="min-h-full">
        <ThemeProvider>
          <TooltipProvider>
            <AuthProvider>
              <TradingModeProvider>
                {children}
                <Toaster
                  position="bottom-right"
                  toastOptions={{
                    className:
                      "!rounded-xl !border-border !bg-card !text-foreground !shadow-[var(--shadow-lg)] !backdrop-blur-xl",
                  }}
                  richColors
                  closeButton
                />
              </TradingModeProvider>
            </AuthProvider>
          </TooltipProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
