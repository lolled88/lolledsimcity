import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Metropolis 3000 — city builder",
  description: "Build an isometric region in 2D and 3D: 32×32 connected sectors divided into city lots of different sizes, day-by-day simulation.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full overflow-hidden">{children}</body>
    </html>
  );
}
