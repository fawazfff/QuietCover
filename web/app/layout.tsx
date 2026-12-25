import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import { WalletProvider } from "@/lib/wallet";

export const metadata: Metadata = {
  title: "QuietCover — sealed depeg insurance",
  description: "Buy insurance against a stablecoin depeg without telling the market you are scared. Amounts stay encrypted with Zama FHE on BSC testnet.",
  icons: { icon: "/favicon.ico" },
  openGraph: {
    url: "https://quietcover.vercel.app",
    title: "QuietCover — sealed depeg insurance",
    description: "Buy depeg insurance without starting a panic. Cover, premium and payout encrypted with Zama FHE on BSC testnet.",
    type: "website",
    images: [{ url: "/icon.svg", alt: "QuietCover umbrella and padlock logo" }],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <WalletProvider>
          <Header />
          <main>{children}</main>
          <Footer />
        </WalletProvider>
      </body>
    </html>
  );
}
