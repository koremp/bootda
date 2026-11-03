import "./style.css";
import localFont from "next/font/local";
import SiteFooter from "@/components/site-footer";
const pretendard = localFont({
  src: "../public/fonts/PretendardVariable.woff2",
  weight: "100 900",
  display: "swap",
  variable: "--font-pretendard",
});
export const metadata = {
  title: "붙다-굿잡 · BootDa, Good Job",
  description: "지원부터 합격까지, 나의 커리어를 차곡차곡.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={pretendard.variable}>
      <body>{children}<SiteFooter /></body>
    </html>
  );
}
