"use client";

import { useState, useEffect, useCallback, useMemo } from "react";

const DANTA_GUIDE_ITEMS = [
  {
    scoreNum: 78,
    badge: "78점 · 🟢 적극 공략 (추세·수급 일치장)",
    color: "#10B981",
    bg: "rgba(16, 185, 129, 0.10)",
    border: "rgba(16, 185, 129, 0.35)",
    market: "KOSPI 20일선 상회 + 기본 거래대금(150~200억↑) 충족 주도섹터 집중",
    action: "주도섹터 내 '대장주' 1등 종목 최우선 · 시초가 추격 대신 장중 눌림목(VWAP·5분봉 지지선) 돌파 진입",
  },
  {
    scoreNum: 68,
    badge: "68점 · 🟢 기준 완화 공략 (1차 100억↑ / 상위 10종목)",
    color: "#10B981",
    bg: "rgba(16, 185, 129, 0.08)",
    border: "rgba(16, 185, 129, 0.30)",
    market: "KOSPI 20일선 상회 중이나 기본 거래대금 충족 종목이 0개여서 100억↑(또는 상위 10개)로 기준을 완화한 장세",
    action: "유동성이 상대적으로 얇은 중소형 테마 중심이므로 대장주 1종목 압축 및 비중 60~70% 수준으로 분할 대응",
  },
  {
    scoreNum: 48,
    badge: "48점 · 🟡 선별 대응 (역배열·순환매장)",
    color: "#F59E0B",
    bg: "rgba(245, 158, 11, 0.10)",
    border: "rgba(245, 158, 11, 0.35)",
    market: "지수는 20일선 하회 중이나 특정 테마로 단기 수급 쏠림 발생",
    action: "거래대금 1~2위 대장주로만 압축 · 투입 비중 50% 축소 및 짧은 목표 수익률(스캘핑·단기 파동) 대응",
  },
  {
    scoreNum: 30,
    badge: "30점 · 🔴 관망 장세 (수급 공백·하락장)",
    color: "#EF4444",
    bg: "rgba(239, 68, 68, 0.10)",
    border: "rgba(239, 68, 68, 0.35)",
    market: "+4.0%↑ 강세 주도섹터 및 거래대금 쏠림 부재",
    action: "억지 매매 시 손실 확률 급증 · 신규 진입 중단 및 현금 100% 관망으로 계좌 방어",
  },
];

const SAMPLE_THEMES = [
  {
    t: "반도체·조선·전력",
    c: "#F04452",
    summary: "AI 데이터센터 전력망 투자 확대 및 HBM·조선 수주 동반 강세",
    leaders: [
      { code: "000660", name: "SK하이닉스", themes: ["반도체", "HBM"], leader: true, price: "204,500", chg: "+6.82%", val: "1.42조" },
      { code: "267260", name: "HD현대일렉트릭", themes: ["전력기기", "변압기"], leader: true, price: "368,000", chg: "+9.15%", val: "5,180억" },
      { code: "042700", name: "한미반도체", themes: ["반도체", "HBM장비"], leader: false, price: "112,400", chg: "+5.44%", val: "3,420억" },
    ],
  },
  {
    t: "한진그룹",
    c: "#3182F6",
    summary: "대한항공-아시아나 합병 시너지 및 지배구조 재편 기대 수급 집중",
    leaders: [
      { code: "180640", name: "한진칼", themes: ["한진그룹", "지주"], leader: true, price: "84,200", chg: "+11.35%", val: "4,890억" },
      { code: "003490", name: "대한항공", themes: ["한진그룹", "항공"], leader: false, price: "25,650", chg: "+4.91%", val: "2,150억" },
    ],
  },
  {
    t: "신재생·2차전지",
    c: "#F59E0B",
    summary: "북미 ESS(에너지저장장치) 수요 급증 및 리튬 가격 반등 모멘텀",
    leaders: [
      { code: "373220", name: "LG에너지솔루션", themes: ["2차전지", "ESS"], leader: true, price: "412,000", chg: "+5.88%", val: "6,740억" },
      { code: "009830", name: "한화솔루션", themes: ["신재생", "태양광"], leader: false, price: "24,800", chg: "+7.12%", val: "1,940억" },
    ],
  },
  {
    t: "바이오·비만치료",
    c: "#10B981",
    summary: "글로벌 빅파마 기술이전 기대감 및 비만·대사질환 파이프라인 부각",
    leaders: [
      { code: "196170", name: "알테오젠", themes: ["바이오", "플랫폼"], leader: true, price: "389,500", chg: "+8.40%", val: "8,920억" },
      { code: "128940", name: "한미약품", themes: ["바이오", "비만치료"], leader: false, price: "321,000", chg: "+5.25%", val: "2,610억" },
    ],
  },
  {
    t: "주도섹터 없음 (관망)",
    c: "#A8B5C8",
    summary: "+4.0% 이상 상승하며 거래대금이 집중된 주도 테마가 부재했던 관망 장세",
    leaders: [],
  },
  {
    t: "한진그룹·물류",
    c: "#3182F6",
    summary: "해운·항공 운임 강세 및 그룹사 순환매 수급 유입",
    leaders: [
      { code: "002320", name: "한진", themes: ["한진그룹", "물류"], leader: true, price: "23,400", chg: "+9.85%", val: "1,480억" },
      { code: "180640", name: "한진칼", themes: ["한진그룹", "지주"], leader: false, price: "86,100", chg: "+4.62%", val: "2,310억" },
    ],
  },
  {
    t: "반도체·데이터센터",
    c: "#F04452",
    summary: "글로벌 빅테크 AI 설비투자 상향 발표에 따른 서버·기판주 동반 급등",
    leaders: [
      { code: "005930", name: "삼성전자", themes: ["반도체", "데이터센터"], leader: true, price: "61,800", chg: "+4.75%", val: "2.15조" },
      { code: "009150", name: "삼성전기", themes: ["반도체", "AI기판"], leader: false, price: "148,500", chg: "+6.45%", val: "3,890억" },
    ],
  },
  {
    t: "반도체 소부장",
    c: "#F04452",
    summary: "차세대 패키징·테스트 장비 발주 확대 기대감으로 소부장 종목 강세",
    leaders: [
      { code: "042700", name: "한미반도체", themes: ["반도체", "소부장"], leader: true, price: "118,900", chg: "+10.20%", val: "6,410억" },
      { code: "058470", name: "리노공업", themes: ["반도체", "소부장"], leader: false, price: "215,000", chg: "+5.91%", val: "1,820억" },
    ],
  },
  {
    t: "주도섹터 없음 (관망)",
    c: "#A8B5C8",
    summary: "지수 숨고르기 장세 — +4.0%↑ & 200억↑ 기준 충족 주도주 부재",
    leaders: [],
  },
  {
    t: "반도체 대형주",
    c: "#F04452",
    summary: "외국인·기관 대규모 현물 동반 순매수 유입으로 시총 상위 반도체 강세",
    leaders: [
      { code: "000660", name: "SK하이닉스", themes: ["반도체", "HBM"], leader: true, price: "212,000", chg: "+7.61%", val: "1.85조" },
      { code: "005930", name: "삼성전자", themes: ["반도체", "대형주"], leader: false, price: "63,400", chg: "+4.45%", val: "1.94조" },
    ],
  },
  {
    t: "AI보안·소프트웨어",
    c: "#F59E0B",
    summary: "기업용 AI 에이전트 도입 확산에 따른 클라우드·보안 솔루션 수급 집중",
    leaders: [
      { code: "053800", name: "안랩", themes: ["보안", "AI보안"], leader: true, price: "78,400", chg: "+12.48%", val: "2,940억" },
      { code: "012510", name: "더존비즈온", themes: ["소프트웨어", "AI"], leader: false, price: "69,200", chg: "+6.13%", val: "1,650억" },
    ],
  },
  {
    t: "주도섹터 없음 (관망)",
    c: "#A8B5C8",
    summary: "매크로 지표 발표 대기 속 거래대금 분산 — 관망 대응",
    leaders: [],
  },
  {
    t: "로봇·액추에이터",
    c: "#D4AF37",
    summary: "휴머노이드 양산 로드맵 및 핵심 구동기 국산화 모멘텀 부각",
    leaders: [
      { code: "277810", name: "레인보우로보틱스", themes: ["로봇", "휴머노이드"], leader: true, price: "248,500", chg: "+14.25%", val: "5,320억" },
      { code: "108490", name: "로보티즈", themes: ["로봇", "액추에이터"], leader: false, price: "34,900", chg: "+11.50%", val: "2,740억" },
    ],
  },
  {
    t: "한한령해제·반도체",
    c: "#F04452",
    summary: "한중 문화교류 재개 기대감(미디어·엔터)과 반도체 반등 동시 포착",
    leaders: [
      { code: "253450", name: "스튜디오드래곤", themes: ["한한령해제", "미디어"], leader: true, price: "48,650", chg: "+10.82%", val: "2,410억" },
      { code: "000660", name: "SK하이닉스", themes: ["반도체", "HBM"], leader: false, price: "209,500", chg: "+4.49%", val: "1.21조" },
    ],
  },
  {
    t: "주도섹터 없음 (관망)",
    c: "#A8B5C8",
    summary: "특정 섹터 쏠림 부재 — 보수적 현금 비중 유지 구간",
    leaders: [],
  },
  {
    t: "주도섹터 없음 (관망)",
    c: "#A8B5C8",
    summary: "장중 변동성 확대 대비 관망 장세",
    leaders: [],
  },
  {
    t: "로봇·반도체",
    c: "#D4AF37",
    summary: "대기업 로봇 신사업 투자 발표와 AI 반도체 장비주 동반 강세",
    leaders: [
      { code: "277810", name: "레인보우로보틱스", themes: ["로봇", "휴머노이드"], leader: true, price: "256,000", chg: "+8.94%", val: "4,120억" },
      { code: "042700", name: "한미반도체", themes: ["반도체", "HBM장비"], leader: false, price: "121,500", chg: "+5.19%", val: "3,560억" },
    ],
  },
  {
    t: "보안·K뷰티",
    c: "#10B981",
    summary: "공공 사이버보안 예산 증액 및 북미·일본 화장품 수출 호조 지속",
    leaders: [
      { code: "053800", name: "안랩", themes: ["보안", "AI보안"], leader: true, price: "81,200", chg: "+7.84%", val: "2,190억" },
      { code: "278470", name: "에이피알", themes: ["K뷰티", "수출"], leader: false, price: "54,800", chg: "+6.41%", val: "1,870억" },
    ],
  },
  {
    t: "우주항공·스페이스X",
    c: "#3182F6",
    summary: "민간 우주발사체 상용화 및 위성통신 밸류체인 수급 집중",
    leaders: [
      { code: "012450", name: "한화에어로스페이스", themes: ["우주항공", "방산"], leader: true, price: "394,000", chg: "+6.20%", val: "5,840억" },
      { code: "047810", name: "한국항공우주", themes: ["우주항공", "방산"], leader: false, price: "64,300", chg: "+4.89%", val: "2,030억" },
    ],
  },
  {
    t: "전력기기·원전",
    c: "#F59E0B",
    summary: "글로벌 데이터센터 전력 부족 심화로 변압기·SMR 원전주 동반 급등",
    leaders: [
      { code: "034020", name: "두산에너빌리티", themes: ["원전", "SMR"], leader: true, price: "22,450", chg: "+8.72%", val: "6,950억" },
      { code: "267260", name: "HD현대일렉트릭", themes: ["전력기기", "변압기"], leader: false, price: "379,500", chg: "+5.71%", val: "4,310억" },
    ],
  },
];

const WEEKDAY_NAMES = ["일", "월", "화", "수", "목", "금", "토"];

function buildFourWeekCalendar(liveStocks, liveSectors) {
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
      const y = d.getFullYear();
      const m = d.getMonth() + 1;
      const dateNum = d.getDate();
      const dowName = WEEKDAY_NAMES[d.getDay()];

      const isToday = y === todayY && d.getMonth() === todayM && dateNum === todayD;
      const isFuture = d > new Date(todayY, todayM, todayD);
      const sample = SAMPLE_THEMES[sampleIdx % SAMPLE_THEMES.length];
      sampleIdx++;

      const liveTopSectorText =
        liveSectors && liveSectors.length > 0
          ? liveSectors.slice(0, 2).map((s) => s.name).join("·")
          : "주도섹터 없음 (관망)";

      cells.push({
        key: `${m}-${dateNum}`,
        label: `${m}/${dateNum}`,
        fullDateLabel: `${y}년 ${m}월 ${dateNum}일 (${dowName})`,
        isToday,
        theme: isFuture ? "예정" : isToday ? liveTopSectorText : sample.t,
        color: isFuture ? "#475569" : isToday ? "#10B981" : sample.c,
        isFuture,
        summary: isFuture
          ? "아직 개장 전인 예정 영업일입니다."
          : isToday
          ? "실시간/직전장 기준 +4.0%↑ & 거래대금 필터 통과 종목 집계 결과입니다."
          : sample.summary,
        leaders: isFuture ? [] : isToday ? liveStocks || [] : sample.leaders,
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
        border: "1px dashed #475569",
        borderRadius: 8,
        padding: "8px 10px",
        marginBottom: 12,
        fontSize: 11.5,
        color: "#D5DFEC",
        lineHeight: 1.45,
        wordBreak: "keep-all",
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
        border: "1px solid #2D3648",
        borderRadius: 12,
        padding: "30px 16px",
        textAlign: "center",
        wordBreak: "keep-all",
      }}
    >
      <div style={{ fontSize: 15.5, fontWeight: 800, color: "#F3F5F8", marginBottom: 6 }}>
        {title}
      </div>
      <div style={{ fontSize: 12.5, color: "#D5DFEC", lineHeight: 1.5 }}>
        {subtitle}
      </div>
    </div>
  );
}

export default function HomePage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState("topValue");
  const [selectedStock, setSelectedStock] = useState(null);
  const [drawerDetail, setDrawerDetail] = useState(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [selectedCalendarCell, setSelectedCalendarCell] = useState(null);
  const [showDantaGuide, setShowDantaGuide] = useState(false);

  const calendarInfo = useMemo(
    () => buildFourWeekCalendar(data?.stocks, data?.sectors),
    [data?.stocks, data?.sectors]
  );

  const loadDashboard = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    const STORAGE_KEY = "hy_stockdesk_last_valid_v16";
    try {
      const res = await fetch(`/api/dashboard?t=${Date.now()}`, { cache: "no-store" });
      const json = await res.json();

      if (json && Array.isArray(json.stocks) && json.stocks.length > 0) {
        try {
          localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify({
              savedAt: new Date().toISOString(),
              payload: json,
            })
          );
        } catch {}
        setData(json);
      } else if (json && !json.isMarketOpen) {
        let restored = false;
        try {
          const cachedRaw = localStorage.getItem(STORAGE_KEY);
          if (cachedRaw) {
            const parsed = JSON.parse(cachedRaw);
            if (parsed?.payload?.stocks?.length > 0) {
              const relaxSuffix = parsed.payload.relaxLabel ? ` · ${parsed.payload.relaxLabel}` : "";
              setData({
                ...parsed.payload,
                kospi: json.kospi || parsed.payload.kospi,
                kospiChg: json.kospiChg || parsed.payload.kospiChg,
                kospiUp: json.kospiUp ?? parsed.payload.kospiUp,
                ma20: json.ma20 || parsed.payload.ma20,
                foreignFlow: json.foreignFlow || parsed.payload.foreignFlow,
                foreignUp: json.foreignUp ?? parsed.payload.foreignUp,
                instFlow: json.instFlow || parsed.payload.instFlow,
                instUp: json.instUp ?? parsed.payload.instUp,
                samsung: json.samsung || parsed.payload.samsung,
                isMarketOpen: false,
                mode: "OFFHOURS_SAVED",
                intra: {
                  ...parsed.payload.intra,
                  light: "🟡",
                  tlClass: "tl-amber",
                  status: "직전 장마감 기준 · 개장대기",
                  bannerClass: "alert-amber",
                  bannerText: `🟡 장 외 시간 — 직전 장마감 저장 데이터(${parsed.payload.snapshotDate || ""} ${parsed.payload.updatedAt || ""}) 유지 중${relaxSuffix} (다음 개장 09:00 자동 갱신)`,
                },
              });
              restored = true;
            }
          }
        } catch {}
        if (!restored) setData(json);
      } else {
        setData(json);
      }
    } catch (e) {
      console.error(e);
      try {
        const cachedRaw = localStorage.getItem(STORAGE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (parsed?.payload) setData(parsed.payload);
        }
      } catch {}
    } finally {
      setLoading(false);
      if (isManual) {
        setTimeout(() => setRefreshing(false), 350);
      }
    }
  }, []);

  useEffect(() => {
    loadDashboard(false);
    const timer = setInterval(() => loadDashboard(false), 15000);
    return () => clearInterval(timer);
  }, [loadDashboard]);

  const openStockDrawer = async (stock) => {
    setSelectedCalendarCell(null);
    setShowDantaGuide(false);
    setSelectedStock(stock);
    setDrawerLoading(true);
    setDrawerDetail(null);
    try {
      const res = await fetch(`/api/stock/${stock.code}?t=${Date.now()}`, { cache: "no-store" });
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
        HY StockDesk 실시간 시세 로딩 중...
      </div>
    );
  }

  const s = data.samsung;
  const isLive = data.mode === "KIWOOM_LIVE" || data.mode === "WEB_LIVE";
  const noLeaders = data.sectors.length === 0;
  const isRelaxed = data.relaxLevel && data.relaxLevel !== "STRICT" && data.relaxLevel !== "NONE";
  const minValText =
    data.relaxLevel === "RELAX_TOP10"
      ? "+4.0%↑ 상위10"
      : `${data.minValEok || 200}억↑`;
  const currentScoreNum = data.intra.scoreNum ?? (noLeaders ? 30 : 78);

  return (
    <div
      style={{
        width: "100%",
        maxWidth: 520,
        background: "#0B0D11",
        minHeight: "100vh",
        borderLeft: "1px solid #2D3648",
        borderRight: "1px solid #2D3648",
        paddingBottom: 40,
        overflowX: "hidden",
      }}
    >
      {/* Top Header: 2단 분리 구조 */}
      <header
        style={{
          padding: "11px 12px 9px",
          background: "#0B0D11",
          borderBottom: "1px solid #2D3648",
          position: "sticky",
          top: 0,
          zIndex: 30,
          width: "100%",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 8,
            marginBottom: 7,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 7, minWidth: 0 }}>
            <div
              style={{
                width: 24,
                height: 24,
                flexShrink: 0,
                background: "linear-gradient(135deg, #D4AF37 0%, #8C6D1F 100%)",
                color: "#0B0D11",
                fontWeight: 900,
                fontSize: 12,
                borderRadius: 5,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              HY
            </div>
            <span
              style={{
                fontSize: 18,
                fontWeight: 800,
                letterSpacing: "-0.03em",
                whiteSpace: "nowrap",
              }}
            >
              HY StockDesk
            </span>
          </div>

          <button
            onClick={() => loadDashboard(true)}
            disabled={refreshing}
            title="최신 실시간 데이터 즉시 새로고침"
            style={{
              display: "flex",
              alignItems: "center",
              gap: 4,
              fontSize: 12,
              fontWeight: 800,
              color: "#0B0D11",
              background: "#D4AF37",
              border: "none",
              padding: "6px 11px",
              borderRadius: 999,
              cursor: "pointer",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            <span className={refreshing ? "spin-icon" : ""}>↻</span>
            <span>{refreshing ? "갱신중..." : "새로고침"}</span>
          </button>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 6,
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 5,
              fontSize: 11,
              fontWeight: 700,
              color: isLive ? "#6EE7B7" : "#FBBF24",
              background: isLive ? "rgba(16,185,129,0.14)" : "rgba(245,158,11,0.14)",
              border: isLive ? "1px solid rgba(16,185,129,0.40)" : "1px solid rgba(245,158,11,0.40)",
              padding: "3px 8px",
              borderRadius: 999,
              whiteSpace: "nowrap",
            }}
          >
            <span
              style={{
                width: 6,
                height: 6,
                borderRadius: "50%",
                background: isLive ? "#10B981" : "#F59E0B",
                flexShrink: 0,
              }}
            />
            <span>
              {data.mode === "KIWOOM_LIVE" ? "키움LIVE" : data.mode === "WEB_LIVE" ? "장중실시간" : "전일기준"} · {data.updatedAt}
            </span>
          </div>

          <span
            style={{
              fontSize: 11.5,
              color: isRelaxed ? "#FCD34D" : "#B8C4D6",
              fontWeight: 700,
              whiteSpace: "nowrap",
            }}
          >
            필터 +4.0%↑ · {minValText} {isRelaxed ? "(완화)" : ""}
          </span>
        </div>
      </header>

      {/* Market Regime Strip */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1.15fr) minmax(0, 1fr) minmax(0, 0.95fr)",
          gap: 4,
          alignItems: "center",
          padding: "9px 12px",
          background: "#13171F",
          borderBottom: "1px solid #2D3648",
          fontSize: 12.5,
          width: "100%",
        }}
      >
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11, color: "#B8C4D6", fontWeight: 700 }}>
            KOSPI {isLive ? "(실시간)" : "(전일)"}
          </div>
          <div
            className="num"
            style={{
              fontWeight: 800,
              fontSize: "clamp(12px, 3.5vw, 14px)",
              color: data.kospiUp ? "#F87171" : "#60A5FA",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {data.kospi} ({data.kospiChg})
          </div>
        </div>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: 11, color: "#B8C4D6", fontWeight: 700 }}>이평선 위치</div>
          <div
            style={{
              fontWeight: 800,
              fontSize: "clamp(11.5px, 3.3vw, 13.5px)",
              color: data.kospiUp ? "#FCD34D" : "#60A5FA",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            {data.ma20}
          </div>
        </div>
        <div style={{ textAlign: "right", minWidth: 0 }}>
          <div style={{ fontSize: 11, color: "#B8C4D6", fontWeight: 700 }}>외인 / 기관</div>
          <div
            className="num"
            style={{
              fontWeight: 800,
              fontSize: "clamp(11.5px, 3.3vw, 13.5px)",
              whiteSpace: "nowrap",
              overflow: "hidden",
              textOverflow: "ellipsis",
            }}
          >
            <span style={{ color: data.foreignUp ? "#F87171" : "#60A5FA" }}>
              {data.foreignFlow}
            </span>{" "}
            <span style={{ color: "#B8C4D6" }}>/</span>{" "}
            <span style={{ color: data.instUp ? "#F87171" : "#60A5FA" }}>{data.instFlow}</span>
          </div>
        </div>
      </div>

      {/* Dual Engine Cards */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)",
          gap: 8,
          padding: "12px 12px 8px",
          width: "100%",
        }}
      >
        {/* Left: 단타로직 */}
        <div
          onClick={() => setShowDantaGuide(true)}
          title="터치 시 단타로직 점수 기준 및 대응 가이드 보기"
          style={{
            minWidth: 0,
            background: "#13171F",
            border: "1px solid #2D3648",
            borderRadius: 12,
            padding: "11px 10px",
            cursor: "pointer",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4, marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 4, minWidth: 0 }}>
              <span
                style={{
                  fontSize: "clamp(12px, 3.4vw, 13.5px)",
                  fontWeight: 800,
                  color: "#E2E8F0",
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                단타로직
              </span>
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 800,
                  color: "#FCD34D",
                  background: "rgba(212,175,55,0.18)",
                  border: "1px solid rgba(212,175,55,0.45)",
                  borderRadius: 999,
                  padding: "0px 5px",
                  lineHeight: "15px",
                  flexShrink: 0,
                }}
              >
                기준?
              </span>
            </div>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: "2px 6px",
                borderRadius: 4,
                background: "#1E2533",
                color: isLive ? "#34D399" : "#CBD5E1",
                flexShrink: 0,
                whiteSpace: "nowrap",
              }}
            >
              {isLive ? "실시간" : "전일"}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, minWidth: 0 }}>
            <div
              style={{
                width: 32,
                height: 32,
                flexShrink: 0,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 16,
                background: noLeaders
                  ? "rgba(239,68,68,0.14)"
                  : data.intra.light === "🟢"
                  ? "rgba(16,185,129,0.14)"
                  : "rgba(245,158,11,0.14)",
                border: noLeaders
                  ? "2px solid #EF4444"
                  : data.intra.light === "🟢"
                  ? "2px solid #10B981"
                  : "2px solid #F59E0B",
              }}
            >
              {data.intra.light}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                className="num"
                style={{
                  fontSize: "clamp(17px, 4.8vw, 21px)",
                  fontWeight: 900,
                  lineHeight: 1.1,
                  whiteSpace: "nowrap",
                  color: "#FFFFFF",
                }}
              >
                {data.intra.score}
              </div>
              <div
                style={{
                  fontSize: "clamp(10.5px, 3vw, 12px)",
                  fontWeight: 700,
                  color: "#D5DFEC",
                  marginTop: 2,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {data.intra.status}
              </div>
            </div>
          </div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: "5px 7px",
              borderRadius: 6,
              background: "#1E2533",
              color: isRelaxed ? "#FCD34D" : "#F1F5F9",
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
            minWidth: 0,
            background: "#13171F",
            border: "1px solid rgba(212,175,55,0.50)",
            borderRadius: 12,
            padding: "11px 10px",
            cursor: "pointer",
            overflow: "hidden",
          }}
        >
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 4, marginBottom: 8 }}>
            <span
              style={{
                fontSize: "clamp(11.5px, 3.3vw, 13.5px)",
                fontWeight: 800,
                color: "#E2E8F0",
                whiteSpace: "nowrap",
                overflow: "hidden",
                textOverflow: "ellipsis",
              }}
            >
              삼성전자 005930
            </span>
            <span
              style={{
                fontSize: 10.5,
                fontWeight: 700,
                padding: "2px 6px",
                borderRadius: 4,
                background: "#1E2533",
                color: "#FCD34D",
                flexShrink: 0,
                whiteSpace: "nowrap",
              }}
            >
              {data.isMarketOpen ? "장중실시간" : "직전장기준"}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, minWidth: 0 }}>
            <div
              style={{
                width: 32,
                height: 32,
                flexShrink: 0,
                borderRadius: "50%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 16,
                background:
                  s.light === "🔴"
                    ? "rgba(239,68,68,0.14)"
                    : s.light === "🟢"
                    ? "rgba(16,185,129,0.14)"
                    : "rgba(245,158,11,0.14)",
                border:
                  s.light === "🔴"
                    ? "2px solid #EF4444"
                    : s.light === "🟢"
                    ? "2px solid #10B981"
                    : "2px solid #F59E0B",
              }}
            >
              {s.light}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                className="num"
                style={{
                  fontSize: "clamp(16px, 4.5vw, 20px)",
                  fontWeight: 900,
                  lineHeight: 1.1,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  color: "#FFFFFF",
                }}
              >
                {s.alloc}
              </div>
              <div
                style={{
                  fontSize: "clamp(10.5px, 3vw, 12px)",
                  fontWeight: 700,
                  color: "#D5DFEC",
                  marginTop: 2,
                  whiteSpace: "nowrap",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {s.status}
              </div>
            </div>
          </div>
          <div
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: "5px 7px",
              borderRadius: 6,
              background: "#1E2533",
              color: "#F1F5F9",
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
          margin: "4px 12px 10px",
          padding: "9px 12px",
          borderRadius: 8,
          fontSize: 12.5,
          fontWeight: 700,
          background: noLeaders ? "rgba(239,68,68,0.14)" : "rgba(16,185,129,0.14)",
          border: noLeaders ? "1px solid rgba(239,68,68,0.40)" : "1px solid rgba(16,185,129,0.40)",
          color: noLeaders ? "#FECACA" : "#A7F3D0",
          wordBreak: "keep-all",
        }}
      >
        {data.intra.bannerText}
      </div>

      {/* Navigation Tabs */}
      <nav
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
          borderBottom: "1px solid #2D3648",
          padding: "0 8px",
          background: "#0B0D11",
          position: "sticky",
          top: 72,
          zIndex: 20,
          width: "100%",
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
              color: activeTab === t.id ? "#FCD34D" : "#B8C4D6",
              fontSize: "clamp(13px, 3.7vw, 14.5px)",
              fontWeight: 800,
              padding: "11px 2px",
              cursor: "pointer",
              borderBottom: activeTab === t.id ? "2px solid #FCD34D" : "2px solid transparent",
              whiteSpace: "nowrap",
            }}
          >
            {t.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: 대금상위 */}
      {activeTab === "topValue" && (
        <section style={{ padding: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
              <span style={{ fontSize: "clamp(14px, 4vw, 15.5px)", fontWeight: 800, whiteSpace: "nowrap", color: "#FFFFFF" }}>
                거래대금 상위 (+4.0%↑)
              </span>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  padding: "2px 5px",
                  borderRadius: 4,
                  background: isLive ? "rgba(16,185,129,0.18)" : "rgba(245,158,11,0.18)",
                  color: isLive ? "#34D399" : "#FBBF24",
                  border: isLive ? "1px solid rgba(16,185,129,0.40)" : "1px solid rgba(245,158,11,0.40)",
                  flexShrink: 0,
                }}
              >
                {isLive ? "실시간" : "전일"}
              </span>
            </div>
            <span style={{ fontSize: 11.5, color: "#B8C4D6", fontWeight: 700, flexShrink: 0 }}>터치 시 수급</span>
          </div>

          <FilterCriteriaBanner
            title={isRelaxed ? `완화 기준 적용 · ${data.relaxLabel}` : "필터링 기준"}
            rules={
              isRelaxed
                ? `기본 기준(${data.baseMinValEok || 200}억↑) 충족 종목이 0개여서 자동 완화 기준(${minValText})으로 추출된 결과입니다.`
                : `등락률 +4.0% 이상 & 거래대금 ${minValText} 충족 종목만 거래대금 순으로 표출 (09~10시 50억↑, 장중 150억↑, 장외 200억↑ · 0개 시 100억↑ 자동 완화)`
            }
          />

          {data.stocks.length === 0 ? (
            <EmptyStateCard
              title="거래대금 상위 (+4.0%↑) 해당 종목 없음"
              subtitle={`등락률 +4.0% 이상 및 거래대금 기준을 충족한 종목이 없습니다.`}
            />
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {data.stocks.map((st) => {
                const dotColor =
                  st.signal === "green" ? "#10B981" : st.signal === "amber" ? "#F59E0B" : "#EF4444";
                return (
                  <div
                    key={st.code}
                    onClick={() => openStockDrawer(st)}
                    style={{
                      background: "#13171F",
                      border: "1px solid #2D3648",
                      borderRadius: 10,
                      padding: 12,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", flexDirection: "column", gap: 6, minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: "50%",
                            background: dotColor,
                            boxShadow: `0 0 6px ${dotColor}`,
                            flexShrink: 0,
                          }}
                        />
                        <span
                          style={{
                            fontSize: 16.5,
                            fontWeight: 800,
                            color: "#FFFFFF",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {st.name}
                        </span>
                        {st.leader && (
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 800,
                              padding: "2px 5px",
                              borderRadius: 4,
                              background: "rgba(212,175,55,0.18)",
                              color: "#FCD34D",
                              flexShrink: 0,
                            }}
                          >
                            대장주
                          </span>
                        )}
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                        {st.themes.map((th) => (
                          <span
                            key={th}
                            style={{
                              fontSize: 11,
                              fontWeight: 700,
                              padding: "2px 6px",
                              borderRadius: 4,
                              background: "#1E2533",
                              color: "#D5DFEC",
                              border: "1px solid #364156",
                            }}
                          >
                            #{th}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div style={{ textAlign: "right", display: "flex", flexDirection: "column", gap: 2, flexShrink: 0 }}>
                      <span className="num" style={{ fontSize: 16.5, fontWeight: 800, color: "#FFFFFF" }}>
                        {st.price}
                      </span>
                      <span className="num" style={{ fontSize: 14, fontWeight: 800, color: "#F87171" }}>
                        {st.chg}
                      </span>
                      <span className="num" style={{ fontSize: 12, fontWeight: 700, color: "#D5DFEC" }}>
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
        <section style={{ padding: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, minWidth: 0 }}>
              <span style={{ fontSize: "clamp(14px, 4vw, 15.5px)", fontWeight: 800, whiteSpace: "nowrap", color: "#FFFFFF" }}>
                {isLive ? "당일 주도섹터" : "주도섹터 & 트리거 뉴스"}
              </span>
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 800,
                  padding: "2px 5px",
                  borderRadius: 4,
                  background: isLive ? "rgba(16,185,129,0.18)" : "rgba(245,158,11,0.18)",
                  color: isLive ? "#34D399" : "#FBBF24",
                  border: isLive ? "1px solid rgba(16,185,129,0.40)" : "1px solid rgba(245,158,11,0.40)",
                  flexShrink: 0,
                }}
              >
                {isLive ? "실시간" : "전일"}
              </span>
            </div>
            <span style={{ fontSize: 11.5, color: "#B8C4D6", fontWeight: 700, flexShrink: 0 }}>거래대금 순</span>
          </div>

          <FilterCriteriaBanner
            title={isRelaxed ? `완화 기준 적용 · ${data.relaxLabel}` : "필터링 기준"}
            rules={
              isRelaxed
                ? `기본(${data.baseMinValEok || 200}억↑) 충족 종목 부재로 완화 기준(${minValText}) 통과 종목들을 테마별로 합산한 주도섹터입니다.`
                : `대금상위(+4.0%↑ & ${minValText}) 통과 종목들을 1순위 테마별로 묶어 합산 거래대금 순 정렬 · 0개 시 100억↑ 자동 완화`
            }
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
                  border: "1px solid #2D3648",
                  borderRadius: 12,
                  padding: 13,
                  marginBottom: 10,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 6 }}>
                  <span style={{ fontSize: 16.5, fontWeight: 900, color: "#FCD34D", minWidth: 0 }}>{sec.name}</span>
                  <span
                    className="num"
                    style={{
                      fontSize: 12,
                      fontWeight: 800,
                      background: "#1E2533",
                      color: "#F1F5F9",
                      padding: "3px 7px",
                      borderRadius: 5,
                      flexShrink: 0,
                    }}
                  >
                    합산 {sec.totalVol} · {sec.avgChg}
                  </span>
                </div>
                <div
                  style={{
                    fontSize: 12.5,
                    color: "#D5DFEC",
                    background: "#1E2533",
                    padding: "7px 9px",
                    borderRadius: 6,
                    marginBottom: 8,
                    borderLeft: "3px solid #FCD34D",
                    wordBreak: "keep-all",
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
                      padding: "8px 2px",
                      borderTop: "1px solid #2D3648",
                      cursor: "pointer",
                      fontSize: 14,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <span style={{ fontWeight: 800, color: "#FFFFFF" }}>{m.name}</span>
                      {m.leader && (
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 800,
                            padding: "2px 5px",
                            borderRadius: 4,
                            background: "rgba(212,175,55,0.18)",
                            color: "#FCD34D",
                            marginLeft: 6,
                          }}
                        >
                          대장
                        </span>
                      )}
                    </div>
                    <div className="num" style={{ flexShrink: 0 }}>
                      <span style={{ color: "#F87171", fontWeight: 800, marginRight: 8 }}>{m.chg}</span>
                      <span style={{ color: "#D5DFEC", fontWeight: 700 }}>{m.val}</span>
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
        <section style={{ padding: "12px" }}>
          <FilterCriteriaBanner
            title="판정 기준"
            rules="장중 실시간 가격(시가·3·5·20·55일선)·잠정 수급(외인·기관·자사주·비차익·선물)·대외 변수(NQ선물·SOX·NVDA·MU·환율·VKOSPI) 기반 실행 포지션 판정 (투자 책임 없음)"
          />

          {/* 1. 최상단 신호등 & 목표 비중 배너 */}
          <div
            style={{
              background: "#13171F",
              border: "1px solid rgba(212,175,55,0.50)",
              borderRadius: 12,
              padding: 13,
              marginBottom: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 6,
                fontSize: "clamp(13px, 3.6vw, 14.5px)",
                fontWeight: 800,
                color: "#FCD34D",
                marginBottom: 6,
              }}
            >
              <span>
                {s.light} 목표 포트폴리오 ({s.alloc} : {s.cash})
              </span>
              <span style={{ fontSize: 11.5, color: "#D5DFEC", flexShrink: 0 }}>
                {s.lockedAt}
              </span>
            </div>
            <div style={{ fontSize: 13, color: "#D5DFEC", marginBottom: 4, wordBreak: "keep-all" }}>
              핵심 판정: <strong style={{ color: "#FFFFFF" }}>{s.status}</strong> — {s.trigger}
            </div>
            <div style={{ fontSize: 12, color: "#FCD34D", fontWeight: 700, marginBottom: 10 }}>
              레짐 상태: {s.regimeMode}
            </div>

            {/* 2. 장중 실행 액션 가이드 */}
            {s.actionGuide && (
              <div
                style={{
                  background: "#1E2533",
                  border: "1px solid #364156",
                  borderRadius: 8,
                  padding: "10px 11px",
                  marginBottom: 10,
                  display: "flex",
                  flexDirection: "column",
                  gap: 7,
                  wordBreak: "keep-all",
                }}
              >
                <div style={{ fontSize: 12.5, lineHeight: 1.45 }}>
                  <span style={{ color: "#34D399", fontWeight: 800, marginRight: 6 }}>
                    ▶ 지금 당장 할 행동:
                  </span>
                  <span style={{ color: "#FFFFFF", fontWeight: 600 }}>
                    {s.actionGuide.nowAction}
                  </span>
                </div>
                <div style={{ fontSize: 12.5, lineHeight: 1.45, borderTop: "1px dashed #364156", paddingTop: 7 }}>
                  <span style={{ color: "#FBBF24", fontWeight: 800, marginRight: 6 }}>
                    ▶ 장 마감(15:00~15:20) 확인 조건:
                  </span>
                  <span style={{ color: "#E2E8F0", fontWeight: 600 }}>
                    {s.actionGuide.closingCheck}
                  </span>
                </div>
              </div>
            )}

            {/* 분할 매수/방어 가격대 */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 6 }}>
              {s.tranches.map((t) => (
                <div
                  key={t.step}
                  style={{
                    minWidth: 0,
                    background: "#1E2533",
                    border: "1px solid #364156",
                    borderRadius: 8,
                    padding: "9px 4px",
                    textAlign: "center",
                  }}
                >
                  <div style={{ fontSize: 11, fontWeight: 700, color: "#B8C4D6", marginBottom: 3, whiteSpace: "nowrap" }}>
                    {t.step}
                  </div>
                  <div
                    className="num"
                    style={{
                      fontSize: "clamp(13.5px, 3.8vw, 15.5px)",
                      fontWeight: 900,
                      color: "#FFFFFF",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {t.price}
                  </div>
                  <div style={{ fontSize: 11.5, fontWeight: 800, color: "#FCD34D", marginTop: 2 }}>
                    {t.ratio}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 3. 장중 선행 변곡 & 수급 반전 판정 */}
          <div
            style={{
              background: "#13171F",
              border: "1px solid #2D3648",
              borderRadius: 12,
              padding: 13,
              marginBottom: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 6,
                fontSize: "clamp(13px, 3.6vw, 14.5px)",
                fontWeight: 800,
                color: "#FCD34D",
                marginBottom: 8,
              }}
            >
              <span>장중 선행 변곡 & 수급 반전 원칙</span>
              <span style={{ fontSize: 11, color: "#B8C4D6", flexShrink: 0 }}>실시간 체크</span>
            </div>
            {s.inflection.map((item) => (
              <div
                key={item.label}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                  padding: "8px 0",
                  borderBottom: "1px solid #2D3648",
                  fontSize: 13,
                }}
              >
                <span style={{ fontWeight: 700, color: "#F1F5F9", wordBreak: "keep-all", minWidth: 0 }}>{item.label}</span>
                <span
                  style={{
                    background: item.ok ? "rgba(16,185,129,0.16)" : "rgba(239,68,68,0.16)",
                    color: item.ok ? "#6EE7B7" : "#FECACA",
                    fontSize: 11,
                    fontWeight: 800,
                    padding: "2px 7px",
                    borderRadius: 4,
                    flexShrink: 0,
                    whiteSpace: "nowrap",
                  }}
                >
                  {item.badge}
                </span>
              </div>
            ))}
          </div>

          {/* 4. 장중 가격·모멘텀 & 잠정 수급 요약 */}
          <div
            style={{
              background: "#13171F",
              border: "1px solid #2D3648",
              borderRadius: 12,
              padding: 13,
              marginBottom: 10,
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 800, color: "#FCD34D", marginBottom: 8 }}>
              장중 가격·이평선 & 잠정 수급 요약
            </div>
            {s.core.map((c) => (
              <div key={c.title} style={{ padding: "8px 0", borderBottom: "1px solid #2D3648" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 700,
                    color: "#FFFFFF",
                    marginBottom: 3,
                  }}
                >
                  <span style={{ minWidth: 0 }}>{c.title}</span>
                  <span className="num" style={{ color: "#FCD34D", flexShrink: 0 }}>
                    {c.val}
                  </span>
                </div>
                <div style={{ fontSize: 12, color: "#D5DFEC", wordBreak: "keep-all" }}>{c.desc}</div>
              </div>
            ))}
          </div>

          {/* 5. 대외·변동성 변수 요약 */}
          <div
            style={{
              background: "#13171F",
              border: "1px solid #2D3648",
              borderRadius: 12,
              padding: 13,
            }}
          >
            <div style={{ fontSize: 14, fontWeight: 800, color: "#FCD34D", marginBottom: 8 }}>
              대외·변동성 변수 (NQ선물·SOX·환율·VKOSPI)
            </div>
            {s.sub.map((b) => (
              <div key={b.title} style={{ padding: "8px 0", borderBottom: "1px solid #2D3648" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 6,
                    fontSize: 13,
                    fontWeight: 700,
                    color: "#FFFFFF",
                    marginBottom: 3,
                  }}
                >
                  <span style={{ minWidth: 0 }}>{b.title}</span>
                  <span className="num" style={{ color: "#F1F5F9", flexShrink: 0 }}>{b.val}</span>
                </div>
                <div style={{ fontSize: 12, color: "#D5DFEC", wordBreak: "keep-all" }}>{b.desc}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 4: 캘린더 */}
      {activeTab === "calendar" && (
        <section style={{ padding: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6, marginBottom: 8 }}>
            <div style={{ minWidth: 0 }}>
              <span style={{ fontSize: "clamp(14px, 4vw, 15.5px)", fontWeight: 800, color: "#FFFFFF" }}>최근 4주간 주도섹터</span>
              <span style={{ fontSize: 12, fontWeight: 800, color: "#FCD34D", marginLeft: 6 }}>
                {calendarInfo.rangeTitle}
              </span>
            </div>
            <span style={{ fontSize: 11.5, color: "#34D399", fontWeight: 700, flexShrink: 0 }}>터치 시 상세</span>
          </div>

          <FilterCriteriaBanner
            title="집계 기준"
            rules="각 날짜 칸을 터치하면 그날의 주도섹터 요약 및 주도주·거래대금 리스트 팝업이 열립니다 · 오늘 날짜 녹색 테두리 강조"
          />

          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 5, width: "100%" }}>
            {["월", "화", "수", "목", "금"].map((dayLabel) => (
              <div
                key={dayLabel}
                style={{
                  textAlign: "center",
                  fontSize: 11.5,
                  fontWeight: 800,
                  color: "#B8C4D6",
                  paddingBottom: 5,
                }}
              >
                {dayLabel}
              </div>
            ))}

            {calendarInfo.cells.map((cell) => (
              <div
                key={cell.key}
                onClick={() => !cell.isFuture && setSelectedCalendarCell(cell)}
                style={{
                  minWidth: 0,
                  background: cell.isToday ? "rgba(16, 185, 129, 0.14)" : "#13171F",
                  border: cell.isToday ? "2px solid #10B981" : "1px solid #2D3648",
                  boxShadow: cell.isToday ? "0 0 12px rgba(16, 185, 129, 0.25)" : "none",
                  borderRadius: 8,
                  padding: "7px 4px",
                  minHeight: 74,
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  opacity: cell.isFuture ? 0.55 : 1,
                  cursor: cell.isFuture ? "default" : "pointer",
                  overflow: "hidden",
                }}
              >
                <div
                  className="num"
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    color: cell.isToday ? "#34D399" : "#D5DFEC",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 2,
                  }}
                >
                  <span>{cell.label}</span>
                  {cell.isToday ? (
                    <span
                      style={{
                        fontSize: 8.5,
                        fontWeight: 900,
                        background: "#10B981",
                        color: "#050608",
                        padding: "1px 3px",
                        borderRadius: 3,
                      }}
                    >
                      TODAY
                    </span>
                  ) : (
                    <span
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: "50%",
                        background: cell.color,
                        flexShrink: 0,
                      }}
                    />
                  )}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    lineHeight: 1.22,
                    marginTop: 4,
                    color: cell.isToday ? "#A7F3D0" : "#F8FAFC",
                    wordBreak: "keep-all",
                  }}
                >
                  {cell.theme}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 단타로직 점수 기준 & 대응 가이드 Bottom Drawer */}
      {showDantaGuide && (
        <div
          onClick={() => setShowDantaGuide(false)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.78)",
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
              borderTop: "1px solid #475569",
              borderRadius: "18px 18px 0 0",
              padding: "16px 14px 26px",
              maxHeight: "84vh",
              overflowY: "auto",
              overflowX: "hidden",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 8,
                marginBottom: 12,
                paddingBottom: 10,
                borderBottom: "1px solid #2D3648",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, color: "#D5DFEC", fontWeight: 700 }}>
                  단타로직 산출 기준 & 실전 대응법
                </div>
                <div style={{ fontSize: 17.5, fontWeight: 900, color: "#FCD34D", marginTop: 2 }}>
                  현재 판정: {data.intra.score} ({data.intra.status})
                </div>
              </div>
              <button
                onClick={() => setShowDantaGuide(false)}
                style={{
                  background: "#1E2533",
                  border: "1px solid #364156",
                  color: "#E2E8F0",
                  fontSize: 13,
                  fontWeight: 800,
                  padding: "5px 10px",
                  borderRadius: 8,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                닫기
              </button>
            </div>

            <div
              style={{
                fontSize: 12.5,
                color: "#D5DFEC",
                background: "#1E2533",
                padding: "8px 10px",
                borderRadius: 8,
                marginBottom: 12,
                lineHeight: 1.45,
                wordBreak: "keep-all",
              }}
            >
              <strong style={{ color: "#FFFFFF" }}>산출 원리:</strong> KOSPI 20일 이동평균선 위치와{" "}
              <span style={{ color: "#FCD34D", fontWeight: 700 }}>+4.0%↑ & 거래대금 기준</span> 충족 주도섹터 유무를 결합해 매매 강도를 판정합니다. (기본 200억↑ 부재 시 100억↑ 1차 완화 자동 적용)
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {DANTA_GUIDE_ITEMS.map((item) => {
                const isCurrent = item.scoreNum === currentScoreNum;
                return (
                  <div
                    key={item.scoreNum}
                    style={{
                      background: isCurrent ? item.bg : "#1E2533",
                      border: isCurrent ? `1.5px solid ${item.color}` : `1px solid ${item.border}`,
                      borderRadius: 10,
                      padding: "11px 12px",
                      wordBreak: "keep-all",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 6,
                        marginBottom: 6,
                      }}
                    >
                      <span style={{ fontSize: 13.5, fontWeight: 900, color: item.color }}>
                        {item.badge}
                      </span>
                      {isCurrent && (
                        <span
                          style={{
                            fontSize: 10,
                            fontWeight: 900,
                            background: item.color,
                            color: "#050608",
                            padding: "2px 6px",
                            borderRadius: 4,
                            flexShrink: 0,
                          }}
                        >
                          현재 해당
                        </span>
                      )}
                    </div>
                    <div style={{ fontSize: 12, color: "#E2E8F0", marginBottom: 4, lineHeight: 1.45 }}>
                      <strong style={{ color: "#B8C4D6" }}>• 시장 해석:</strong> {item.market}
                    </div>
                    <div style={{ fontSize: 12, color: "#FFFFFF", lineHeight: 1.45 }}>
                      <strong style={{ color: "#FCD34D" }}>• 행동 지침:</strong> {item.action}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Calendar Date Detail Bottom Drawer */}
      {selectedCalendarCell && (
        <div
          onClick={() => setSelectedCalendarCell(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.78)",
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
              borderTop: "1px solid #475569",
              borderRadius: "18px 18px 0 0",
              padding: "16px 14px 26px",
              maxHeight: "82vh",
              overflowY: "auto",
              overflowX: "hidden",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 8,
                marginBottom: 12,
                paddingBottom: 10,
                borderBottom: "1px solid #2D3648",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 12, color: "#D5DFEC", fontWeight: 700 }}>
                  {selectedCalendarCell.fullDateLabel}
                </div>
                <div style={{ fontSize: 18, fontWeight: 900, color: "#FCD34D", marginTop: 2 }}>
                  {selectedCalendarCell.theme}
                </div>
              </div>
              <button
                onClick={() => setSelectedCalendarCell(null)}
                style={{
                  background: "#1E2533",
                  border: "1px solid #364156",
                  color: "#E2E8F0",
                  fontSize: 13,
                  fontWeight: 800,
                  padding: "5px 10px",
                  borderRadius: 8,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                닫기
              </button>
            </div>

            <div
              style={{
                fontSize: 12.5,
                color: "#D5DFEC",
                background: "#1E2533",
                padding: "9px 10px",
                borderRadius: 8,
                marginBottom: 12,
                borderLeft: "3px solid #FCD34D",
                lineHeight: 1.45,
                wordBreak: "keep-all",
              }}
            >
              {selectedCalendarCell.summary}
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <span style={{ fontSize: 13.5, fontWeight: 800, color: "#FFFFFF" }}>
                당일 주도주 & 거래대금 리스트
              </span>
              <span style={{ fontSize: 11.5, color: "#B8C4D6" }}>터치 시 수급</span>
            </div>

            {selectedCalendarCell.leaders.length === 0 ? (
              <div
                style={{
                  background: "#1E2533",
                  border: "1px solid #364156",
                  borderRadius: 10,
                  padding: "22px 12px",
                  textAlign: "center",
                  fontSize: 12.5,
                  color: "#D5DFEC",
                  wordBreak: "keep-all",
                }}
              >
                해당 일자는 +4.0%↑ & 거래대금 기준 충족 주도주가 없어 관망 처리된 날입니다.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {selectedCalendarCell.leaders.map((st) => (
                  <div
                    key={st.code}
                    onClick={() => openStockDrawer(st)}
                    style={{
                      background: "#1E2533",
                      border: "1px solid #364156",
                      borderRadius: 10,
                      padding: "11px 12px",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 8,
                      cursor: "pointer",
                    }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <span
                          style={{
                            fontSize: 15.5,
                            fontWeight: 800,
                            color: "#FFFFFF",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                          }}
                        >
                          {st.name}
                        </span>
                        {st.leader && (
                          <span
                            style={{
                              fontSize: 10,
                              fontWeight: 800,
                              padding: "1px 5px",
                              borderRadius: 4,
                              background: "rgba(212,175,55,0.18)",
                              color: "#FCD34D",
                              flexShrink: 0,
                            }}
                          >
                            대장주
                          </span>
                        )}
                      </div>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 4 }}>
                        {(st.themes || []).map((th) => (
                          <span
                            key={th}
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              color: "#D5DFEC",
                              background: "#13171F",
                              padding: "1px 5px",
                              borderRadius: 4,
                            }}
                          >
                            #{th}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div style={{ textAlign: "right", flexShrink: 0 }}>
                      <div className="num" style={{ fontSize: 15, fontWeight: 800, color: "#FFFFFF" }}>
                        {st.price}원
                      </div>
                      <div className="num" style={{ fontSize: 13, fontWeight: 800, color: "#F87171" }}>
                        {st.chg}
                      </div>
                      <div className="num" style={{ fontSize: 11.5, fontWeight: 700, color: "#D5DFEC" }}>
                        대금 {st.val}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom Drawer for 1051 & 0778 */}
      {selectedStock && (
        <div
          onClick={() => setSelectedStock(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.78)",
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
              borderTop: "1px solid #475569",
              borderRadius: "18px 18px 0 0",
              padding: "16px 14px 26px",
              maxHeight: "85vh",
              overflowY: "auto",
              overflowX: "hidden",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "flex-start",
                gap: 8,
                marginBottom: 12,
                paddingBottom: 10,
                borderBottom: "1px solid #2D3648",
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span style={{ fontSize: 18.5, fontWeight: 900, color: "#FFFFFF" }}>{selectedStock.name}</span>
                  <span style={{ fontSize: 12, color: "#B8C4D6", fontWeight: 700 }}>
                    {selectedStock.code}
                  </span>
                </div>
                <div className="num" style={{ fontSize: 13.5, fontWeight: 800, marginTop: 4 }}>
                  <span style={{ color: "#FFFFFF" }}>{selectedStock.price}원</span>{" "}
                  <span style={{ color: "#F87171", marginLeft: 5 }}>{selectedStock.chg}</span>{" "}
                  <span style={{ color: "#D5DFEC", marginLeft: 6 }}>대금 {selectedStock.val}</span>
                </div>
              </div>
              <button
                onClick={() => setSelectedStock(null)}
                style={{
                  background: "#1E2533",
                  border: "1px solid #364156",
                  color: "#E2E8F0",
                  fontSize: 13,
                  fontWeight: 800,
                  padding: "5px 10px",
                  borderRadius: 8,
                  cursor: "pointer",
                  flexShrink: 0,
                }}
              >
                닫기
              </button>
            </div>

            {drawerLoading || !drawerDetail ? (
              <div style={{ padding: "30px 0", textAlign: "center", color: "#FCD34D", fontWeight: 700 }}>
                키움 1051 / 0778 수급 데이터 조회 중...
              </div>
            ) : (
              <>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    fontSize: 13.5,
                    fontWeight: 800,
                    color: "#FCD34D",
                    marginBottom: 8,
                  }}
                >
                  <span>기관·외인 장중 잠정치 [키움 1051]</span>
                  <span style={{ fontSize: 11.5, color: "#B8C4D6" }}>백만원</span>
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5, marginBottom: 14 }}>
                  <thead>
                    <tr style={{ background: "#1E2533", color: "#D5DFEC" }}>
                      <th style={{ padding: "6px 4px", textAlign: "left" }}>시간</th>
                      <th style={{ padding: "6px 4px", textAlign: "right" }}>외국인</th>
                      <th style={{ padding: "6px 4px", textAlign: "right" }}>기관계</th>
                      <th style={{ padding: "6px 4px", textAlign: "right" }}>투신</th>
                      <th style={{ padding: "6px 4px", textAlign: "right" }}>연기금</th>
                    </tr>
                  </thead>
                  <tbody>
                    {drawerDetail.t1051.map((r, i) => (
                      <tr key={i} style={{ borderBottom: "1px solid #2D3648", fontWeight: 700 }}>
                        <td style={{ padding: "6px 4px", color: "#D5DFEC" }}>{r.time}</td>
                        <td
                          className="num"
                          style={{
                            padding: "6px 4px",
                            textAlign: "right",
                            color: r.f.startsWith("+") ? "#F87171" : "#60A5FA",
                          }}
                        >
                          {r.f}
                        </td>
                        <td
                          className="num"
                          style={{
                            padding: "6px 4px",
                            textAlign: "right",
                            color: r.i.startsWith("+") ? "#F87171" : "#60A5FA",
                          }}
                        >
                          {r.i}
                        </td>
                        <td
                          className="num"
                          style={{
                            padding: "6px 4px",
                            textAlign: "right",
                            color: r.t.startsWith("+") ? "#F87171" : "#60A5FA",
                          }}
                        >
                          {r.t}
                        </td>
                        <td
                          className="num"
                          style={{
                            padding: "6px 4px",
                            textAlign: "right",
                            color: r.p.startsWith("+") ? "#F87171" : "#60A5FA",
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
                    fontSize: 13.5,
                    fontWeight: 800,
                    color: "#FCD34D",
                    marginBottom: 8,
                  }}
                >
                  <span>프로그램 순매수 추이 [키움 0778]</span>
                  <span
                    className="num"
                    style={{
                      fontSize: 12,
                      color: drawerDetail.progText.startsWith("+") ? "#F87171" : "#60A5FA",
                    }}
                  >
                    {drawerDetail.progText}
                  </span>
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-end",
                    gap: 6,
                    height: 80,
                    padding: 10,
                    background: "#1E2533",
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
                        <span style={{ fontSize: 10.5, color: "#D5DFEC", fontWeight: 700 }}>
                          {times[idx]}
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div style={{ fontSize: 13.5, fontWeight: 800, color: "#FCD34D", marginBottom: 8 }}>
                  단타로직 기술적 체크리스트
                </div>
                <div style={{ background: "#1E2533", padding: "9px 11px", borderRadius: 8 }}>
                  {drawerDetail.checks.map((c, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        padding: "7px 0",
                        borderBottom: i < drawerDetail.checks.length - 1 ? "1px solid #2D3648" : "none",
                        fontSize: 12.5,
                      }}
                    >
                      <span style={{ fontWeight: 700, color: "#F1F5F9", minWidth: 0 }}>{c.k}</span>
                      <span
                        style={{
                          background: c.ok ? "rgba(16,185,129,0.16)" : "rgba(239,68,68,0.16)",
                          color: c.ok ? "#6EE7B7" : "#FECACA",
                          fontSize: 11,
                          fontWeight: 800,
                          padding: "2px 7px",
                          borderRadius: 4,
                          flexShrink: 0,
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
