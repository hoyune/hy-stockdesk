"use client";

import { useState, useEffect, useCallback, useMemo } from "react";

const SAMPLE_THEMES = [
  { t: "반도체·조선·전력", c: "#F04452" },
  { t: "한진그룹", c: "#3182F6" },
  { t: "신재생·2차전지", c: "#F59E0B" },
  { t: "바이오·비만치료", c: "#10B981" },
  { t: "주도섹터 없음 (관망)", c: "#647084" },
  { t: "한진그룹·물류", c: "#3182F6" },
  { t: "반도체·데이터센터", c: "#F04452" },
  { t: "반도체 소부장", c: "#F04452" },
  { t: "주도섹터 없음 (관망)", c: "#647084" },
  { t: "반도체 대형주", c: "#F04452" },
  { t: "AI보안·소프트웨어", c: "#F59E0B" },
  { t: "주도섹터 없음 (관망)", c: "#647084" },
  { t: "로봇·액추에이터", c: "#D4AF37" },
  { t: "한한령해제·반도체", c: "#F04452" },
  { t: "주도섹터 없음 (관망)", c: "#647084" },
  { t: "주도섹터 없음 (관망)", c: "#647084" },
  { t: "로봇·반도체", c: "#D4AF37" },
  { t: "보안·K뷰티", c: "#10B981" },
  { t: "우주항공·스페이스X", c: "#3182F6" },
  { t: "전력기기·원전", c: "#F59E0B" },
];

function buildFourWeekCalendar() {
  // 한국 시간(KST) 기준 오늘 날짜 계산
  const now = new Date();
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstNow = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + kstOffset);

  const todayY = kstNow.getFullYear();
  const todayM = kstNow.getMonth();
  const todayD = kstNow.getDate();

  // 이번 주 월요일 찾기 (일요일이면 다가오는 주 또는 직전 주 기준 4주)
  const dayOfWeek = kstNow.getDay(); // 0:일, 1:월 ... 6:토
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const thisMonday = new Date(todayY, todayM, todayD + diffToMonday);

  // 3주 전 월요일을 시작점으로 4주(20영업일) 생성
  const startMonday = new Date(
    thisMonday.getFullYear(),
    thisMonday.getMonth(),
    thisMonday.getDate() - 21
  );

  const cells = [];
  let sampleIdx = 0;

  for (let week = 0; week < 4; week++) {
    for (let day = 0; day < 5; day++) {
      const d = new Date(
        startMonday.getFullYear(),
        startMonday.getMonth(),
        startMonday.getDate() + week * 7 + day
      );
      const m = d.getMonth() + 1;
      const dateNum = d.getDate();
      const isToday =
        d.getFullYear() === todayY &&
        d.getMonth() === todayM &&
        d.getDate() === todayD;

      const isFuture = d > new Date(todayY, todayM, todayD);
      const sample = SAMPLE_THEMES[sampleIdx % SAMPLE_THEMES.length];
      sampleIdx++;

      cells.push({
        key: `${m}-${dateNum}`,
        label: `${m}/${dateNum}`,
        isToday,
        theme: isFuture ? "예정" : isToday ? "장중 집계 중" : sample.t,
        color: isFuture ? "#252C3A" : isToday ? "#10B981" : sample.c,
        isFuture,
      });
    }
  }

  const firstMonth = startMonday.getMonth() + 1;
  const lastCellDate = new Date(
    startMonday.getFullYear(),
    startMonday.getMonth(),
    startMonday.getDate() + 25
  );
  const lastMonth = lastCellDate.getMonth() + 1;
  const rangeTitle =
    firstMonth === lastMonth
      ? `${lastCellDate.getFullYear()}년 ${lastMonth}월`
      : `${lastCellDate.getFullYear()}년 ${firstMonth}월 ~ ${lastMonth}월`;

  return { cells, rangeTitle };
}

export default function HomePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("topValue");
  const [selectedStock, setSelectedStock] = useState(null);
  const [drawerDetail, setDrawerDetail] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);

  const calendarInfo = useMemo(() => buildFourWeekCalendar(), []);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await fetch("/api/dashboard", { cache: "no-store" });
      const json = await res.json();
      setData(json);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
    const timer = setInterval(loadDashboard, 15000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  const openStockDrawer = async (stock) => {
    setSelectedStock(stock);
    setDrawerLoading(true);
    setDrawerDetail(null);
    try {
      const res = await fetch(`/api/stock/${stock.code}`, { cache: "no-store" });
      const json = await res.json();
      setDrawerDetail(json);
    } catch (e) {
      console.error(e);
    } finally {
      setDrawerLoading(false);
    }
  };

  if (loading || !data) {
    return (
      <div
        style={{
          width: "100%",
          maxWidth: 520,
          background: "#0B0D11",
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          color: "#D4AF37",
          fontWeight: 800,
        }}
      >
        HY StockDesk 데이터 로딩 중...
      </div>
    );
  }

  const s = data.samsung;

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 520,
        background: "#0B0D11",
        minHeight: "100vh",
        borderLeft: "1px solid #252C3A",
        borderRight: "1px solid #252C3A",
        paddingBottom: 40,
      }}
    >
      {/* Top Header */}
      <header
        style={{
          padding: "16px 18px 12px",
          background: "#0B0D11",
          borderBottom: "1px solid #252C3A",
          position: "sticky",
          top: 0,
          zIndex: 30,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div
              style={{
                width: 26,
                height: 26,
                background: "linear-gradient(135deg, #D4AF37 0%, #8C6D1F 100%)",
                color: "#0B0D11",
                fontWeight: 900,
                fontSize: 13,
                borderRadius: 5,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              HY
            </div>
            <span style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-0.03em" }}>
              HY StockDesk
            </span>
          </div>
          <button
            onClick={loadDashboard}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 12,
              fontWeight: 700,
              color: "#D4AF37",
              background: "rgba(212,175,55,0.14)",
              border: "1px solid rgba(212,175,55,0.35)",
              padding: "5px 10px",
              borderRadius: 999,
              cursor: "pointer",
            }}
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: "50%",
                background: data.mode === "LIVE" ? "#10B981" : "#F59E0B",
              }}
            />
            <span>
              {data.mode === "LIVE" ? "KIWOOM LIVE" : "장외 · 시뮬레이션"} · {data.updatedAt}
            </span>
          </button>
        </div>
      </header>

      {/* Market Regime Strip */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "10px 18px",
          background: "#13171F",
          borderBottom: "1px solid #252C3A",
          fontSize: 13,
        }}
      >
        <div>
          <div style={{ fontSize: 11, color: "#647084", fontWeight: 600 }}>KOSPI (20일선 기준)</div>
          <div
            className="num"
            style={{
              fontWeight: 800,
              fontSize: 14.5,
              color: data.kospiUp ? "#F04452" : "#3182F6",
            }}
          >
            {data.kospi} ({data.kospiChg})
          </div>
        </div>
        <div>
          <div style={{ fontSize: 11, color: "#647084", fontWeight: 600 }}>이평선 위치</div>
          <div
            style={{
              fontWeight: 800,
              fontSize: 14,
              color: data.kospiUp ? "#D4AF37" : "#3182F6",
            }}
          >
            {data.ma20}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div style={{ fontSize: 11, color: "#647084", fontWeight: 600 }}>외국인 / 기관</div>
          <div className="num" style={{ fontWeight: 800, fontSize: 14 }}>
            <span style={{ color: data.foreignUp ? "#F04452" : "#3182F6" }}>
              {data.foreignFlow}
            </span>{" "}
            /{" "}
            <span style={{ color: data.instUp ? "#F04452" : "#3182F6" }}>{data.instFlow}</span>
          </div>
        </div>
      </div>

      {/* Dual Engine Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "14px 18px 10px" }}>
        {/* Left: 단타로직 */}
        <div
          onClick={() => setActiveTab("topValue")}
          style={{
            background: "#13171F",
            border: "1px solid #252C3A",
            borderRadius: 12,
            padding: 14,
            cursor: "pointer",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 13.5, fontWeight: 800, color: "#9CA6B8" }}>단타로직</span>
            <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 6px", borderRadius: 4, background: "#1A202B", color: "#647084" }}>
              장중 실시간
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <div
              style={{
                width: 36,
                height: 36,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 19,
                background: "rgba(16,185,129,0.14)",
                border: "2px solid #10B981",
              }}
            >
              {data.intra.light}
            </div>
            <div>
              <div className="num" style={{ fontSize: 22, fontWeight: 900, lineHeight: 1.1 }}>
                {data.intra.score}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#9CA6B8", marginTop: 2 }}>
                {data.intra.status}
              </div>
            </div>
          </div>
          <div
            style={{
              fontSize: 11.5,
              fontWeight: 700,
              padding: "5px 8px",
              borderRadius: 6,
              background: "#1A202B",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {data.intra.action}
          </div>
        </div>

        {/* Right: 삼성전자 005930 */}
        <div
          onClick={() => setActiveTab("samsung")}
          style={{
            background: "#13171F",
            border: "1px solid rgba(212,175,55,0.45)",
            borderRadius: 12,
            padding: 14,
            cursor: "pointer",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <span style={{ fontSize: 13.5, fontWeight: 800, color: "#9CA6B8" }}>삼성전자 005930</span>
            <span style={{ fontSize: 10.5, fontWeight: 700, padding: "2px 6px", borderRadius: 4, background: "#1A202B", color: "#D4AF37" }}>
              장전 확정
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <div
              style={{
                width: 36,
                height: 36,
