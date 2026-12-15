import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sidi Bou · Menu",
  description: "Tunisian Kitchen & Grill à Phuket",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="fr"><body>{children}</body></html>;
}
