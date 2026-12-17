import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "EMU Math Lab Check-In & Check-Out Dashboard | 411 Pray-Harrold",
  description:
    "College of Arts & Sciences Math Lab Check-In, Tutor Waitlist, and Occupancy Dashboard at 411 Pray-Harrold Hall.",
  authors: [{ name: "Yusuf Osuntuyi" }],
  creator: "Yusuf Osuntuyi",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} min-h-screen flex flex-col antialiased`}>
        {children}
      </body>
    </html>
  );
}
