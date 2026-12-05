import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "QUIZ ARENA — Le défi entre amis",
  description: "Crée une salle, invite tes amis et teste tes connaissances !",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
