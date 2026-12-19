import { Suspense } from "react";
import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { ThemeProvider } from "@/components/theme";
import { Toaster } from "@/components/ui/sonner";
import { MigrationDialog } from "@/components/account";
import { VoxHelpButton } from "@/features/worker-entry/vox-help";
import { CareerProvider } from "@/lib/store";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const display = Instrument_Serif({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "VOXCAREER — Your Voice. Your Talent. Your Opportunity.",
  description:
    "Speak your story in any language. VOXCAREER turns a natural voice conversation into a verified profile, a polished resume and a personal career roadmap.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning // next-themes sets the theme class before hydration
      className={`${geistSans.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          <CareerProvider>
            {children}
            <Suspense fallback={null}><VoxHelpButton /></Suspense>
            <MigrationDialog />
          </CareerProvider>
          <Toaster position="bottom-right" />
        </ThemeProvider>
      </body>
    </html>
  );
}
