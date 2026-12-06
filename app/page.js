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

// 기존 캘린더 로직 그대로 유지 (11/9 ~ 12/4 M/D 표기 및 오늘 녹색 테두리 강조)
function buildFourWeekCalendar() {
  const now = new Date();
  const kstOffset = 9 * 60 * 60 * 1000;
  const kstNow = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + kstOffset);

  const todayY = kstNow.getFullYear();
  const todayM = kstNow.getMonth();
  const todayD = kstNow.getDate();

  const dayOfWeek = kstNow.getDay();
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const thisMonday = new Date(todayY, todayM, todayD + diffToMonday);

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

function FilterCriteriaBanner({ title, rules }) {
  return (
    <div
      style={{
        background: "#13171F",
        border: "1px dashed #353F52",
        borderRadius: 8,
        padding: "8px 11px",
        marginBottom: 12,
        fontSize: 11.5,
        color: "#9CA6B8",
        lineHeight: 1.45,
      }}
    >
      <span style={{ color: "#D4AF37", fontWeight: 800, marginRight: 6 }}>[{title}]</span>
      <span>{rules}</span>
    </div>
  );
}

function EmptyStateCard({ title, subtitle }) {
  return (
    <div
      style={{
        background: "#13171F",
        border: "1px solid #252C3A",
        borderRadius: 12,
        padding: "34px 18px",
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: 16, fontWeight: 800, color: "#F3F5F8", marginBottom: 6 }}>
        {title}
      </div>
      <div style={{ fontSize: 12.5, color: "#9CA6B8", lineHeight: 1.5 }}>
        {subtitle}
      </div>
    </div>
  );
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
  const isLive = data.mode === "LIVE";
  const noLeaders = data.sectors.length === 0;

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
                background: isLive ? "#10B981" : "#F59E0B",
              }}
            />
            <span>
              {isLive ? "KIWOOM LIVE" : "전일 기준 · 휴장"} · {data.updatedAt}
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
          <div style={{ fontSize: 11, color: "#647084", fontWeight: 600 }}>
            KOSPI {!isLive && "(전일 기준)"}
          </div>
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
              {isLive ? "장중 실시간" : "전일 기준"}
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
                background: noLeaders ? "rgba(239,68,68,0.14)" : "rgba(16,185,129,0.14)",
                border: noLeaders ? "2px solid #EF4444" : "2px solid #10B981",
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
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 19,
                background: s.light === "🔴" ? "rgba(239,68,68,0.14)" : "rgba(245,158,11,0.14)",
                border: s.light === "🔴" ? "2px solid #EF4444" : "2px solid #F59E0B",
              }}
            >
              {s.light}
            </div>
            <div>
              <div className="num" style={{ fontSize: 22, fontWeight: 900, lineHeight: 1.1 }}>
                {s.alloc}
              </div>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#9CA6B8", marginTop: 2 }}>
                {s.status}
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
            {s.trigger}
          </div>
        </div>
      </div>

      {/* Alert Banner */}
      <div
        style={{
          margin: "4px 18px 12px",
          padding: "10px 14px",
          borderRadius: 8,
          fontSize: 13,
          fontWeight: 700,
          background: noLeaders ? "rgba(239,68,68,0.12)" : "rgba(16,185,129,0.12)",
          border: noLeaders ? "1px solid rgba(239,68,68,0.35)" : "1px solid rgba(16,185,129,0.35)",
          color: noLeaders ? "#FCA5A5" : "#6EE7B7",
        }}
      >
        {data.intra.bannerText}
      </div>

      {/* Navigation Tabs */}
      <nav
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, 1fr)",
          borderBottom: "1px solid #252C3A",
          padding: "0 12px",
          background: "#0B0D11",
          position: "sticky",
          top: 58,
          zIndex: 20,
        }}
      >
        {[
          { id: "topValue", label: "대금상위" },
          { id: "sectors", label: "주도섹터" },
          { id: "samsung", label: "삼성전자" },
          { id: "calendar", label: "캘린더" },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setActiveTab(t.id)}
            style={{
              background: "transparent",
              border: "none",
              color: activeTab === t.id ? "#D4AF37" : "#647084",
              fontSize: 14.5,
              fontWeight: 800,
              padding: "12px 4px",
              cursor: "pointer",
              borderBottom: activeTab === t.id ? "2px solid #D4AF37" : "2px solid transparent",
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: 대금상위 */}
      {activeTab === "topValue" && (
        <section style={{ padding: "14px 18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 15.5, fontWeight: 800 }}>거래대금 상위 (+4.0%↑ 필터)</span>
              {!isLive && (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    padding: "2px 6px",
                    borderRadius: 4,
                    background: "rgba(245,158,11,0.16)",
                    color: "#F59E0B",
                    border: "1px solid rgba(245,158,11,0.35)",
                  }}
                >
                  전일 기준
                </span>
              )}
            </div>
            <span style={{ fontSize: 12, color: "#647084", fontWeight: 600 }}>터치 시 1051/0778</span>
          </div>

          <FilterCriteriaBanner
            title="필터링 기준"
            rules="등락률 +4.0% 이상 & 거래대금 200억 이상(장중 300억 이상) 충족 종목만 거래대금 순으로 표출 · 대장주 뱃지: +10%↑ & 1,000억↑"
          />

          {data.stocks.length === 0 ? (
            <EmptyStateCard
              title="거래대금 상위 (+4.0%↑) 해당 종목 없음"
              subtitle="등락률 +4.0% 이상 및 거래대금 200억 원 이상 기준을 동시에 충족한 종목이 없습니다."
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {data.stocks.map((st) => {
                const dotColor =
                  st.signal === "green" ? "#10B981" : st.signal === "amber" ? "#F59E0B" : "#EF4444";
                return (
                  <div
                    key={st.code}
                    onClick={() => openStockDrawer(st)}
                    style={{
                      background: "#13171F",
                      border: "1px solid #252C3A",
                      borderRadius: 10,
                      padding: 14,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 7 }}>
                        <span
                          style={{
                            width: 9,
                            height: 9,
                            borderRadius: "50%",
                            background: dotColor,
                            boxShadow: `0 0 6px ${dotColor}`,
                          }}
                        />
                        <span style={{ fontSize: 17.5, fontWeight: 800 }}>{st.name}</span>
                        {st.leader && (
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 800,
                              padding: "2px 6px",
                              borderRadius: 4,
                              background: "rgba(212,175,55,0.14)",
                              color: "#D4AF37",
                            }}
                          >
                            대장주
                          </span>
                        )}
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 5 }}>
                        {st.themes.map((th) => (
                          <span
                            key={th}
                            style={{
                              fontSize: 11.5,
                              fontWeight: 700,
                              padding: "2px 7px",
                              borderRadius: 4,
                              background: "#1A202B",
                              color: "#9CA6B8",
                              border: "1px solid #252C3A",
                            }}
                          >
                            #{th}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div style={{ textAlign: "right", display: "flex", flexDirection: "column", gap: 3 }}>
                      <span className="num" style={{ fontSize: 17.5, fontWeight: 800 }}>
                        {st.price}
                      </span>
                      <span className="num" style={{ fontSize: 14.5, fontWeight: 800, color: "#F04452" }}>
                        {st.chg}
                      </span>
                      <span className="num" style={{ fontSize: 12.5, fontWeight: 700, color: "#9CA6B8" }}>
                        대금 {st.val}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TAB 2: 주도섹터 */}
      {activeTab === "sectors" && (
        <section style={{ padding: "14px 18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{ fontSize: 15.5, fontWeight: 800 }}>
                {isLive ? "당일 주도섹터 & 트리거 뉴스" : "주도섹터 & 트리거 뉴스"}
              </span>
              {!isLive && (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    padding: "2px 6px",
                    borderRadius: 4,
                    background: "rgba(245,158,11,0.16)",
                    color: "#F59E0B",
                    border: "1px solid rgba(245,158,11,0.35)",
                  }}
                >
                  전일 기준
                </span>
              )}
            </div>
            <span style={{ fontSize: 12, color: "#647084", fontWeight: 600 }}>합산 거래대금 순</span>
          </div>

          <FilterCriteriaBanner
            title="필터링 기준"
            rules="대금상위(+4.0%↑ & 200억↑) 통과 종목들을 1순위 테마별로 묶어 합산 거래대금 순 정렬 · 충족 테마 부재 시 '주도섹터 없음' 표출"
          />

          {data.sectors.length === 0 ? (
            <EmptyStateCard
              title="주도섹터 없음 (관망)"
              subtitle="+4.0% 이상 상승하며 수급이 쏠린 주도 테마가 포착되지 않았습니다. 현금 비중을 유지하며 관망하세요."
            />
          ) : (
            data.sectors.map((sec) => (
              <div
                key={sec.name}
                style={{
                  background: "#13171F",
                  border: "1px solid #252C3A",
                  borderRadius: 12,
                  padding: 15,
                  marginBottom: 12,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <span style={{ fontSize: 17.5, fontWeight: 900, color: "#D4AF37" }}>{sec.name}</span>
                  <span
                    className="num"
                    style={{
                      fontSize: 13,
                      fontWeight: 800,
                      background: "#1A202B",
                      padding: "3px 8px",
                      borderRadius: 5,
                    }}
                  >
                    합산 {sec.totalVol} · {sec.avgChg}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    color: "#9CA6B8",
                    background: "#1A202B",
                    padding: "7px 10px",
                    borderRadius: 6,
                    marginBottom: 10,
                    borderLeft: "3px solid #D4AF37",
                  }}
                >
                  {sec.news}
                </div>
                {sec.members.map((m) => (
                  <div
                    key={m.code}
                    onClick={() =>
                      openStockDrawer({ code: m.code, name: m.name, price: "-", chg: m.chg, val: m.val })
                    }
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "9px 4px",
                      borderTop: "1px solid #252C3A",
                      cursor: "pointer",
                      fontSize: 14.5,
                    }}
                  >
                    <div>
                      <span style={{ fontWeight: 800 }}>{m.name}</span>
                      {m.leader && (
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 800,
                            padding: "2px 6px",
                            borderRadius: 4,
                            background: "rgba(212,175,55,0.14)",
                            color: "#D4AF37",
                            marginLeft: 6,
                          }}
                        >
                          대장
                        </span>
                      )}
                    </div>
                    <div className="num">
                      <span style={{ color: "#F04452", fontWeight: 800, marginRight: 10 }}>{m.chg}</span>
                      <span style={{ color: "#9CA6B8", fontWeight: 700 }}>{m.val}</span>
                    </div>
                  </div>
                ))}
              </div>
            ))
          )}
        </section>
      )}

      {/* TAB 3: 삼성전자 005930 */}
      {activeTab === "samsung" && (
        <section style={{ padding: "14px 18px" }}>
          <FilterCriteriaBanner
            title="판정 기준"
            rules="핵심2종(3일·20일 이평선 배열 + 키움 외인·비차익 수급) & 보조5종(SOX·NVDA·MU·환율·VKOSPI) 기반 장전 주식/현금 비중 자동 산출"
          />

          <div
            style={{
              background: "#13171F",
              border: "1px solid rgba(212,175,55,0.45)",
              borderRadius: 12,
              padding: 15,
              marginBottom: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 14.5,
                fontWeight: 800,
                color: "#D4AF37",
                marginBottom: 10,
              }}
            >
              <span>당일 목표 포트폴리오 비중 (장 개시 전 확정)</span>
              <span style={{ fontSize: 12.5, color: "#F3F5F8" }}>
                {s.alloc} : {s.cash}
              </span>
            </div>
            <div style={{ fontSize: 13.5, color: "#9CA6B8", marginBottom: 12 }}>
              판정 요약: <strong style={{ color: "#F3F5F8" }}>{s.status}</strong> — {s.trigger}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
              {s.tranches.map((t) => (
                <div
                  key={t.step}
                  style={{
                    background: "#1A202B",
                    border: "1px solid #252C3A",
                    borderRadius: 8,
                    padding: "10px 8px",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: "#647084", marginBottom: 4 }}>
                    {t.step}
                  </div>
                  <div className="num" style={{ fontSize: 16, fontWeight: 900 }}>
                    {t.price}
                  </div>
                  <div style={{ fontSize: 12, fontWeight: 800, color: "#D4AF37", marginTop: 3 }}>
                    {t.ratio}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            style={{
              background: "#13171F",
              border: "1px solid #252C3A",
              borderRadius: 12,
              padding: 15,
              marginBottom: 12,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontSize: 14.5,
                fontWeight: 800,
                color: "#D4AF37",
                marginBottom: 10,
              }}
            >
              <span>선행·미세 변곡 & 수급 반전 3박자 판정</span>
              <span style={{ fontSize: 11, color: "#647084" }}>후행 크로스 배제</span>
            </div>
            {s.inflection.map((item) => (
              <div
                key={item.label}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "9px 0",
                  borderBottom: "1px solid #252C3A",
                  fontSize: 13.5,
                }}
              >
                <span style={{ paddingRight: 8, fontWeight: 700 }}>{item.label}</span>
                <span
                  style={{
                    background: item.ok ? "rgba(16,185,129,0.14)" : "rgba(239,68,68,0.14)",
                    color: item.ok ? "#6EE7B7" : "#FCA5A5",
                    fontSize: 11.5,
                    fontWeight: 800,
                    padding: "2px 8px",
                    borderRadius: 4,
                    flexShrink: 0,
                  }}
                >
                  {item.badge}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              background: "#13171F",
              border: "1px solid #252C3A",
              borderRadius: 12,
              padding: 15,
              marginBottom: 12,
            }}
          >
            <div style={{ fontSize: 14.5, fontWeight: 800, color: "#D4AF37", marginBottom: 10 }}>
              핵심 기준 (2종) 정량 점검
            </div>
            {s.core.map((c) => (
              <div key={c.title} style={{ padding: "9px 0", borderBottom: "1px solid #252C3A" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 13.5,
                    fontWeight: 700,
                    marginBottom: 3,
                  }}
                >
                  <span>{c.title}</span>
                  <span className="num" style={{ color: "#D4AF37" }}>
                    {c.val}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, color: "#9CA6B8" }}>{c.desc}</div>
              </div>
            ))}
          </div>

          <div
            style={{
              background: "#13171F",
              border: "1px solid #252C3A",
              borderRadius: 12,
              padding: 15,
            }}
          >
            <div style={{ fontSize: 14.5, fontWeight: 800, color: "#D4AF37", marginBottom: 10 }}>
              보조 지표 기준 (5종) 정량 점검
            </div>
            {s.sub.map((b) => (
              <div key={b.title} style={{ padding: "9px 0", borderBottom: "1px solid #252C3A" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 13.5,
                    fontWeight: 700,
                    marginBottom: 3,
                  }}
                >
                  <span>{b.title}</span>
                  <span className="num">{b.val}</span>
                </div>
                <div style={{ fontSize: 12.5, color: "#9CA6B8" }}>{b.desc}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 4: 캘린더 (기존 로직 그대로 유지) */}
      {activeTab === "calendar" && (
        <section style={{ padding: "14px 18px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
            <div>
              <span style={{ fontSize: 15.5, fontWeight: 800 }}>최근 4주간 주도섹터</span>
              <span style={{ fontSize: 12.5, fontWeight: 800, color: "#D4AF37", marginLeft: 8 }}>
                {calendarInfo.rangeTitle}
              </span>
            </div>
            <span style={{ fontSize: 11.5, color: "#10B981", fontWeight: 700 }}>● 오늘 강조</span>
          </div>

          <FilterCriteriaBanner
            title="집계 기준"
            rules="한국 시간(KST) 기준 최근 4주 영업일(월~금) 일자별 마감 주도섹터 히스토리 · 오늘 날짜는 녹색 테두리 강조"
          />

          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
            {["월", "화", "수", "목", "금"].map((dayLabel) => (
              <div
                key={dayLabel}
                style={{
                  textAlign: "center",
                  fontSize: 12,
                  fontWeight: 800,
                  color: "#647084",
                  paddingBottom: 6,
                }}
              >
                {dayLabel}
              </div>
            ))}

            {calendarInfo.cells.map((cell) => (
              <div
                key={cell.key}
                style={{
                  background: cell.isToday ? "rgba(16, 185, 129, 0.12)" : "#13171F",
                  border: cell.isToday ? "2px solid #10B981" : "1px solid #252C3A",
                  boxShadow: cell.isToday ? "0 0 12px rgba(16, 185, 129, 0.25)" : "none",
                  borderRadius: 8,
                  padding: "8px 5px",
                  minHeight: 78,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  opacity: cell.isFuture ? 0.5 : 1,
                }}
              >
                <div
                  className="num"
                  style={{
                    fontSize: 11.5,
                    fontWeight: 800,
                    color: cell.isToday ? "#10B981" : "#9CA6B8",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span>{cell.label}</span>
                  {cell.isToday ? (
                    <span
                      style={{
                        fontSize: 9,
                        fontWeight: 900,
                        background: "#10B981",
                        color: "#050608",
                        padding: "1px 4px",
                        borderRadius: 3,
                      }}
                    >
                      TODAY
                    </span>
                  ) : (
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: "50%",
                        background: cell.color,
                      }}
                    />
                  )}
                </div>
                <div
                  style={{
                    fontSize: 11.5,
                    fontWeight: 800,
                    lineHeight: 1.25,
                    marginTop: 4,
                    color: cell.isToday ? "#6EE7B7" : "#F3F5F8",
                  }}
                >
                  {cell.theme}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Bottom Drawer for 1051 & 0778 */}
      {selectedStock && (
        <div
          onClick={() => setSelectedStock(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.75)",
            zIndex: 50,
            display: "flex",
            justifyContent: "center",
            alignItems: "flex-end",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 520,
              background: "#13171F",
              borderTop: "1px solid #353F52",
              borderRadius: "18px 18px 0 0",
              padding: "18px 18px 28px",
              maxHeight: "85vh",
              overflowY: "auto",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                marginBottom: 14,
                paddingBottom: 12,
                borderBottom: "1px solid #252C3A",
              }}
            >
              <div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 20, fontWeight: 900 }}>{selectedStock.name}</span>
                  <span style={{ fontSize: 12, color: "#647084", fontWeight: 700 }}>
                    {selectedStock.code}
                  </span>
                </div>
                <div className="num" style={{ fontSize: 14, fontWeight: 800, marginTop: 4 }}>
                  <span>{selectedStock.price}원</span>{" "}
                  <span style={{ color: "#F04452", marginLeft: 6 }}>{selectedStock.chg}</span>{" "}
                  <span style={{ color: "#9CA6B8", marginLeft: 8 }}>거래대금 {selectedStock.val}</span>
                </div>
              </div>
              <button
                onClick={() => setSelectedStock(null)}
                style={{
                  background: "#1A202B",
                  border: "1px solid #252C3A",
                  color: "#9CA6B8",
                  fontSize: 14,
                  fontWeight: 800,
                  padding: "5px 11px",
                  borderRadius: 8,
                  cursor: "pointer",
                }}
              >
                닫기
              </button>
            </div>

            {drawerLoading || !drawerDetail ? (
              <div style={{ padding: "30px 0", textAlign: "center", color: "#D4AF37", fontWeight: 700 }}>
                키움 1051 / 0778 수급 데이터 조회 중...
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 14,
                    fontWeight: 800,
                    color: "#D4AF37",
                    marginBottom: 8,
                  }}
                >
                  <span>기관·외인 장중 잠정치 [키움 1051]</span>
                  <span style={{ fontSize: 11, color: "#647084" }}>단위: 백만원</span>
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginBottom: 14 }}>
                  <thead>
                    <tr style={{ background: "#1A202B", color: "#9CA6B8" }}>
                      <th style={{ padding: "7px 6px", textAlign: "left" }}>집계시간</th>
                      <th style={{ padding: "7px 6px", textAlign: "right" }}>외국인</th>
                      <th style={{ padding: "7px 6px", textAlign: "right" }}>기관계</th>
                      <th style={{ padding: "7px 6px", textAlign: "right" }}>투신</th>
                      <th style={{ padding: "7px 6px", textAlign: "right" }}>연기금</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drawerDetail.t1051.map((r, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid #252C3A", fontWeight: 700 }}>
                        <td style={{ padding: "7px 6px", color: "#9CA6B8" }}>{r.time}</td>
                        <td
                          className="num"
                          style={{
                            padding: "7px 6px",
                            textAlign: "right",
                            color: r.f.startsWith("+") ? "#F04452" : "#3182F6",
                          }}
                        >
                          {r.f}
                        </td>
                        <td
                          className="num"
                          style={{
                            padding: "7px 6px",
                            textAlign: "right",
                            color: r.i.startsWith("+") ? "#F04452" : "#3182F6",
                          }}
                        >
                          {r.i}
                        </td>
                        <td
                          className="num"
                          style={{
                            padding: "7px 6px",
                            textAlign: "right",
                            color: r.t.startsWith("+") ? "#F04452" : "#3182F6",
                          }}
                        >
                          {r.t}
                        </td>
                        <td
                          className="num"
                          style={{
                            padding: "7px 6px",
                            textAlign: "right",
                            color: r.p.startsWith("+") ? "#F04452" : "#3182F6",
                          }}
                        >
                          {r.p}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 14,
                    fontWeight: 800,
                    color: "#D4AF37",
                    marginBottom: 8,
                  }}
                >
                  <span>시간대별 프로그램 순매수 추이 [키움 0778]</span>
                  <span
                    className="num"
                    style={{
                      fontSize: 12,
                      color: drawerDetail.progText.startsWith("+") ? "#F04452" : "#3182F6",
                    }}
                  >
                    {drawerDetail.progText}
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-end",
                    gap: 8,
                    height: 84,
                    padding: 10,
                    background: "#1A202B",
                    borderRadius: 8,
                    marginBottom: 14,
                  }}
                >
                  {drawerDetail.prog.map((val, idx) => {
                    const h = Math.min(100, Math.max(12, Math.abs(val)));
                    const times = ["09:10", "09:40", "10:10", "10:40", "11:10", "현재"];
                    return (
                      <div
                        key={idx}
                        style={{
                          flex: 1,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: 4,
                          height: "100%",
                          justifyContent: "flex-end",
                        }}
                      >
                        <div
                          style={{
                            width: "100%",
                            height: `${h}%`,
                            background: val >= 0 ? "#F04452" : "#3182F6",
                            borderRadius: "3px 3px 0 0",
                          }}
                        />
                        <span style={{ fontSize: 10, color: "#647084", fontWeight: 700 }}>
                          {times[idx]}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div style={{ fontSize: 14, fontWeight: 800, color: "#D4AF37", marginBottom: 8 }}>
                  단타로직 기술적 체크리스트
                </div>
                <div style={{ background: "#1A202B", padding: "10px 12px", borderRadius: 8 }}>
                  {drawerDetail.checks.map((c, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "7px 0",
                        borderBottom: i < drawerDetail.checks.length - 1 ? "1px solid #252C3A" : "none",
                        fontSize: 13,
                      }}
                    >
                      <span style={{ fontWeight: 700 }}>{c.k}</span>
                      <span
                        style={{
                          background: c.ok ? "rgba(16,185,129,0.14)" : "rgba(239,68,68,0.14)",
                          color: c.ok ? "#6EE7B7" : "#FCA5A5",
                          fontSize: 11.5,
                          fontWeight: 800,
                          padding: "2px 8px",
                          borderRadius: 4,
                        }}
                      >
                        {c.v}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
