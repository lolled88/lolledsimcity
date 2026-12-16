import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Metropoli 3000 — city builder",
  description: "Costruisci una regione isometrica: 16×16 settori collegati, 256 città, simulazione giorno per giorno.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="it" className="h-full antialiased">
      <body className="h-full overflow-hidden">{children}</body>
    </html>
  );
}
