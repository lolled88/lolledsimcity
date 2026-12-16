import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Metropolis 3000 — city builder",
  description: "Build an isometric region: 16×16 connected sectors, 256 cities, day-by-day simulation.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="h-full overflow-hidden">{children}</body>
    </html>
  );
}
