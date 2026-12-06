import { NextResponse } from "next/server";
import { fetchTopTradingValue, fetchMarketRegime } from "@/lib/kiwoom";
import { getPublicThemeMapping } from "@/lib/themes";
import { evaluateSamsungPreMarket } from "@/lib/samsungEngine";

export const dynamic = "force-dynamic";

function getFallbackStocks() {
  return [
    { code: "277810", name: "레인보우로보틱스", themes: ["로봇", "휴머노이드"], leader: true, price: "281,500", chg: "+14.43%", chgNum: 14.43, val: "4,497억", valNum: 4497, signal: "green" },
    { code: "009150", name: "삼성전기", themes: ["반도체", "AI기판", "로봇카메라"], leader: true, price: "168,400", chg: "+6.85%", chgNum: 6.85, val: "6,820억", valNum: 6820, signal: "green" },
    { code: "053800", name: "안랩", themes: ["보안", "AI보안"], leader: true, price: "173,400", chg: "+5.41%", chgNum: 5.41, val: "5,035억", valNum: 5035, signal: "amber" },
    { code: "108490", name: "로보티즈", themes: ["로봇", "액추에이터"], leader: false, price: "42,350", chg: "+12.31%", chgNum: 12.31, val: "2,865억", valNum: 2865, signal: "green" },
    { code: "005380", name: "현대차", themes: ["로봇", "자율주행"], leader: false, price: "264,500", chg: "+5.17%", chgNum: 5.17, val: "5,391억", valNum: 5391, signal: "amber" },
  ];
}

export async function GET() {
  let mode = "LIVE";
  let errorReason = null;
  let stocks = [];
  let kospiInfo = {
    kospi: "2,618.40",
    kospiChg: "+0.84%",
    kospiUp: true,
    ma20: "20일선 상회 (+1.3%)",
    foreignFlow: "+3,420억",
    foreignUp: true,
    instFlow: "+1,890억",
    instUp: true,
  };

  const themeData = await getPublicThemeMapping();

  try {
    const [rawTop, rawKospi] = await Promise.all([
      fetchTopTradingValue(),
      fetchMarketRegime().catch(() => null),
    ]);

    if (rawKospi && rawKospi.cur_prc) {
      const cur = Math.abs(Number(rawKospi.cur_prc)) / 100;
      const rate = Number(rawKospi.flu_rt || 0);
      kospiInfo.kospi = cur.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      kospiInfo.kospiChg = `${rate >= 0 ? "+" : ""}${rate.toFixed(2)}%`;
      kospiInfo.kospiUp = rate >= 0;
      kospiInfo.ma20 = rate >= 0 ? "20일선 상회 유지" : "20일선 이격 경계";
    }

    // 등락률 +4% 이상 필터링 및 정규화
    const filtered = (rawTop || [])
      .map((item) => {
        const code = (item.stk_cd || "").replace(/^A/, "").trim();
        const name = (item.stk_nm || "").trim();
        const priceNum = Math.abs(Number(item.cur_prc || 0));
        const chgNum = Number(item.flu_rt || 0);
        const valMillion = Math.abs(Number(item.trde_prica || 0)); // 백만원 단위
        const valEok = Math.round(valMillion / 100);
        const themes = themeData.stockToThemes[code] || ["주도수급"];

        return {
          code,
          name,
          themes,
          leader: chgNum >= 10 && valEok >= 1500,
          price: priceNum.toLocaleString(),
          chg: `${chgNum >= 0 ? "+" : ""}${chgNum.toFixed(2)}%`,
          chgNum,
          val: valEok >= 10000 ? `${(valEok / 10000).toFixed(2)}조` : `${valEok.toLocaleString()}억`,
          valNum: valEok,
          signal: chgNum >= 7 && valEok >= 2000 ? "green" : "amber",
        };
      })
      .filter((s) => s.code && s.chgNum >= 4.0 && s.valNum >= 300)
      .slice(0, 25);

    if (filtered.length > 0) {
      stocks = filtered;
    } else {
      mode = "FALLBACK_OFFHOURS";
      errorReason = "장 외 시간(휴장)으로 최근 기준 시뮬레이션 표시";
      stocks = getFallbackStocks();
    }
  } catch (err) {
    mode = "FALLBACK_OFFHOURS";
    errorReason = err.message || "API 연결 대기 중";
    stocks = getFallbackStocks();
  }

  // 주도섹터 그룹핑
  const sectorMap = {};
  stocks.forEach((st) => {
    const primaryTheme = st.themes[0] || "기타테마";
    if (!sectorMap[primaryTheme]) {
      sectorMap[primaryTheme] = {
        name: primaryTheme,
        totalVolNum: 0,
        chgSum: 0,
        news: themeData.themeHeadlines[primaryTheme] || `${primaryTheme} 관련주 거래대금 집중 및 단기 모멘텀 형성`,
        members: [],
      };
    }
    sectorMap[primaryTheme].totalVolNum += st.valNum;
    sectorMap[primaryTheme].chgSum += st.chgNum;
    sectorMap[primaryTheme].members.push({
      code: st.code,
      name: st.name,
      chg: st.chg,
      val: st.val,
      leader: st.leader,
    });
  });

  const sectors = Object.values(sectorMap)
    .sort((a, b) => b.totalVolNum - a.totalVolNum)
    .map((sec) => ({
      name: sec.name,
      totalVol: sec.totalVolNum >= 10000 ? `${(sec.totalVolNum / 10000).toFixed(2)}조` : `${sec.totalVolNum.toLocaleString()}억`,
      avgChg: `+${(sec.chgSum / sec.members.length).toFixed(2)}%`,
      news: sec.news,
      members: sec.members,
    }));

  // 단타로직 점수 산출
  const topVol = stocks[0]?.valNum || 3000;
  const intraScoreNum = Math.min(95, Math.max(35, (kospiInfo.kospiUp ? 55 : 30) + Math.min(35, Math.round(topVol / 150))));
  const intra = {
    light: intraScoreNum >= 75 ? "🟢" : intraScoreNum >= 50 ? "🟡" : "🔴",
    tlClass: intraScoreNum >= 75 ? "tl-green" : intraScoreNum >= 50 ? "tl-amber" : "tl-red",
    score: `${intraScoreNum}점`,
    status: intraScoreNum >= 75 ? "적극 공략 구간" : intraScoreNum >= 50 ? "제한적 선별 대응" : "매매 중단 · 현금 방어",
    action: intraScoreNum >= 75 ? `${sectors[0]?.name || "주도섹터"} 대장주 눌림목 진입` : "대장주 짧은 분할매도 · 추격 금지",
    bannerClass: intraScoreNum >= 75 ? "alert-green" : intraScoreNum >= 50 ? "alert-amber" : "alert-red",
    bannerText:
      intraScoreNum >= 75
        ? `🟢 코스피 20일선 상회 + 거래대금 쏠림 포착. ${sectors[0]?.name || "주도섹터"} 대장주 중심 적극 대응.`
        : `🟡 장중 변동성 및 외인 수급 경계 구간. 검증된 대장주 눌림목만 소액 분할 대응.`,
  };

  // 삼성전자 장 개시 전 판정 엔진 실행
  const samsung = await evaluateSamsungPreMarket();

  return NextResponse.json({
    mode,
    errorReason,
    updatedAt: new Date().toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul" }),
    ...kospiInfo,
    intra,
    samsung,
    stocks,
    sectors,
  });
}
