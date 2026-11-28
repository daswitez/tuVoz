import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { IDIOMAS } from "@/i18n/config";
import { ProveedorIdioma } from "@/i18n/cliente";
import { obtenerI18n } from "@/i18n/servidor";
import "../globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await obtenerI18n();
  return {
    title: { default: t.app.nombre, template: `%s · ${t.app.nombre}` },
    description: t.app.descripcion,
  };
}

export const viewport: Viewport = {
  themeColor: "#2b2b2b",
};

// Con Cache Components cada parámetro raíz necesita al menos un valor conocido.
export function generateStaticParams() {
  return IDIOMAS.map((lang) => ({ lang }));
}

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const { idioma } = await obtenerI18n();
  return (
    <html lang={idioma} className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">
        <ProveedorIdioma idioma={idioma}>{children}</ProveedorIdioma>
      </body>
    </html>
  );
}
