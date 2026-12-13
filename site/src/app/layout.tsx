import localFont from "next/font/local";
import "@/theme/tokens.css";
import { Register } from "@/components/ui/controls";
const display = localFont({
  src: "../../node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2",
  variable: "--display",
  weight: "300 700",
});
const body = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  variable: "--body",
  weight: "100 900",
});
const mono = localFont({
  src: "../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2",
  variable: "--mono",
  preload: false,
});
export const metadata = {
  title: "ChipForge | INT8 accelerator workbench",
  description:
    "Compare simulated accelerator designs, memory traffic and modeled energy.",
  icons: {
    icon: ["/brand/mark.svg", "/brand/16.png", "/brand/32.png"],
    apple: "/brand/180.png",
  },
  openGraph: { images: ["/brand/preview.png"] },
  metadataBase: new URL(process.env.BETTER_AUTH_URL || "http://localhost:3169"),
};
export default function Root({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={[display.variable, body.variable, mono.variable].join(" ")}
    >
      <body>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{document.documentElement.dataset.theme=localStorage.theme||'system'}catch{}",
          }}
        />
        <Register />
        {children}
      </body>
    </html>
  );
}
