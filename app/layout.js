import "./globals.css";

export const metadata = {
  title: "HY StockDesk — Institutional Trading Terminal",
  description: "키움 REST API 기반 장중 단타로직 & 삼성전자 005930 장중 실시간 실행 포지션 대시보드",
};

export const viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export default function RootLayout({ children }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
