import "./style.css";
import type { Metadata } from "next";
import localFont from "next/font/local";
const pretendard = localFont({
  src: "../public/fonts/PretendardVariable.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-pretendard",
});
export const metadata: Metadata = {
  metadataBase: new URL("https://bootda.my"),
  title: "붙다 · BootDa",
  description: "지원부터 합격까지, 나의 커리어를 차곡차곡.",
  verification: {
    google:
      process.env.GOOGLE_SITE_VERIFICATION ||
      "TXOrMv30-zI9pL-tcRNTn3NumIQVws9E2NkN1iAmewU",
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={pretendard.variable}>
      <body className={pretendard.className}>{children}</body>
    </html>
  );
}
