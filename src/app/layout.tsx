import type { Metadata } from "next";
import { Inter, Playfair_Display } from "next/font/google";
import { Sidebar } from "@/components/Sidebar";
import { MobileNavDrawer } from "@/components/MobileNavDrawer";
import { SessionProviderWrapper } from "@/components/auth/SessionProviderWrapper";
import { ViewerBanner } from "@/components/auth/ViewerBanner";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  weight: ["300", "400", "500", "600"],
});

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair",
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "Atelier — Custom-Goods Operations",
  description:
    "Open-source order management for small-batch custom goods manufacturers. Track orders through your production pipeline, manage manufacturers, and keep an eye on receivables.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable}`}>
      <body className="min-h-screen bg-white">
        <SessionProviderWrapper>
          <ViewerBanner />
          <MobileNavDrawer />
          <div className="flex min-h-screen">
            <Sidebar />
            <main className="flex-1 px-4 pt-4 pb-8 md:px-8 md:pt-14">
              {children}
            </main>
          </div>
        </SessionProviderWrapper>
      </body>
    </html>
  );
}
