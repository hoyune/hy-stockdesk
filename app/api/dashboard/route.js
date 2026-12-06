import { NextResponse } from "next/server";
import { fetchTopTradingValue, fetchMarketRegime } from "@/lib/kiwoom";
import { getPublicThemeMapping } from "@/lib/themes";
import { evaluateSamsungPreMarket, getRealKospiSnapshot } from "@/lib/samsungEngine";

export const dynamic = "force-dynamic";

// 휴일/장 외 시간용: 네이버 금융 코스피(sosok=0)·코스닥(sosok=1) 전일 +4.0%↑ & 거래대금 200억↑ 엄격 필터링
async function fetchNaverStrictRise(sosok, themeData) {
  try {
    const res = await fetch(`https://finance.naver.com/sise/sise_rise.naver?sosok=${sosok}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const buffer = await res.arrayBuffer();
    const html = new TextDecoder("euc-kr").decode(buffer);

    const trBlocks = html.split("<tr");
    const items = [];

    for (const block of trBlocks) {
      const codeMatch = block.match(/\/item\/main\.naver\?code=(\d{6})"[^>]*>([^<]+)<\/a>/);
      if (!codeMatch) continue;

      const code = codeMatch[1];
      const name = codeMatch[2].trim();

      const numMatches = [...block.matchAll(/<td class="number">([\s\S]*?)<\/td>/g)].map((m) =>
        m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, "").trim()
      );
      if (numMatches.length < 5) continue;

      const price = numMatches[0];
      const pctIdx = numMatches.findIndex((val) => val.includes("%"));
      if (pctIdx === -1) continue;

      const chgNum = parseFloat(numMatches[pctIdx].replace(/[+%]/g, "")) || 0;
      const volMillionRaw = numMatches[pctIdx + 2] || numMatches[pctIdx + 1] || "0";
      const valMillion = parseInt(volMillionRaw.replace(/,/g, ""), 10) || 0;
      const valEok = Math.round(valMillion / 100);

      // 엄격한 본래 필터 유지: 등락률 +4.0% 이상 & 거래대금 200억 이상
      if (chgNum >= 4.0 && valEok >= 200) {
        const themes = themeData.stockToThemes[code] || ["전일상위수급"];
        items.push({
          code,
          name,
          themes,
          leader: chgNum >= 10 && valEok >= 1000,
          price,
          chg: `+${chgNum.toFixed(2)}%`,
          chgNum,
          val: valEok >= 10000 ? `${(valEok / 10000).toFixed(2)}조` : `${valEok.toLocaleString()}억`,
          valNum: valEok,
          signal: chgNum >= 8 && valEok >= 1500 ? "green" : "amber",
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchLastSessionStrictStocks(themeData) {
  const [kospiItems, kosdaqItems] = await Promise.all([
    fetchNaverStrictRise(0, themeData),
    fetchNaverStrictRise(1, themeData),
  ]);

  const merged = [...kospiItems, ...kosdaqItems];
  const uniqueMap = new Map();
  merged.forEach((item) => {
    if (!uniqueMap.has(item.code)) uniqueMap.set(item.code, item);
  });

  return Array.from(uniqueMap.values())
    .sort((a, b) => b.valNum - a.valNum)
    .slice(0, 25);
}

export async function GET() {
  let mode = "LIVE";
  let stocks = [];
  const themeData = await getPublicThemeMapping();

  const realKospi = await getRealKospiSnapshot();
  const isCrashMarket = realKospi.kospiChgNum <= -3.0;

  let kospiInfo = {
    kospi: realKospi.kospi,
    kospiChg: realKospi.kospiChg,
    kospiUp: realKospi.kospiUp,
    ma20: realKospi.ma20,
    foreignFlow: "전일집계",
    foreignUp: true,
    instFlow: "전일집계",
    instUp: true,
  };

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
    }

    const filtered = (rawTop || [])
      .map((item) => {
        const code = (item.stk_cd || "").replace(/^A/, "").trim();
        const name = (item.stk_nm || "").trim();
        const priceNum = Math.abs(Number(item.cur_prc || 0));
        const chgNum = Number(item.flu_rt || 0);
        const valMillion = Math.abs(Number(item.trde_prica || 0));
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
      mode = "OFFHOURS_REAL";
      stocks = await fetchLastSessionStrictStocks(themeData);
    }
  } catch {
    mode = "OFFHOURS_REAL";
    stocks = await fetchLastSessionStrictStocks(themeData);
  }

  const sectorMap = {};
  stocks.forEach((st) => {
    const primaryTheme = st.themes[0] || "전일상위수급";
    if (!sectorMap[primaryTheme]) {
      sectorMap[primaryTheme] = {
        name: primaryTheme,
        totalVolNum: 0,
        chgSum: 0,
        news: themeData.themeHeadlines[primaryTheme] || `${primaryTheme} 관련주 거래대금 집중`,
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
    .map((sec) => {
      const avg = sec.chgSum / sec.members.length;
      return {
        name: sec.name,
        totalVol: sec.totalVolNum >= 10000 ? `${(sec.totalVolNum / 10000).toFixed(2)}조` : `${sec.totalVolNum.toLocaleString()}억`,
        avgChg: `${avg >= 0 ? "+" : ""}${avg.toFixed(2)}%`,
        news: sec.news,
        members: sec.members,
      };
    });

  const above20 = realKospi.aboveMa20;
  const noLeaders = sectors.length === 0;
  const intraScoreNum = noLeaders ? 30 : above20 ? 78 : 48;
  const intra = {
    light: noLeaders ? "🔴" : above20 ? "🟢" : "🟡",
    tlClass: noLeaders ? "tl-red" : above20 ? "tl-green" : "tl-amber",
    score: `${intraScoreNum}점`,
    status: noLeaders
      ? "주도섹터 없음 (관망)"
      : mode === "LIVE"
      ? above20
        ? "적극 공략 구간"
        : "선별 대응 구간"
      : "전일 기준 · 개장대기",
    action: noLeaders
      ? "+4.0%↑ 주도섹터 부재 · 무리한 진입 자제"
      : above20
      ? "20일선 상회 · 대장주 눌림목 대기"
      : "20일선 하회 · 보수적 분할 대응",
    bannerClass: noLeaders ? "alert-red" : above20 ? "alert-green" : "alert-amber",
    bannerText:
      mode === "LIVE"
        ? noLeaders
          ? "🔴 장중 +4.0%↑ & 거래대금 300억↑ 충족 주도섹터 없음 — 관망 권장"
          : `🟢 키움 실전 API 실시간 연동 중 (${kospiInfo.ma20})`
        : noLeaders
        ? `🔴 전일 KOSPI ${kospiInfo.kospiChg} 여파 — +4.0%↑ 주도섹터 없음 (관망 장세)`
        : `🟡 장 외 시간 (전일 기준) — 직전 영업일 실제 KOSPI(${kospiInfo.kospi}) 및 +4.0%↑ 수급 표시 중`,
  };

  const samsung = await evaluateSamsungPreMarket();

  return NextResponse.json({
    mode,
    isCrashMarket,
    updatedAt: new Date().toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul" }),
    ...kospiInfo,
    intra,
    samsung,
    stocks,
    sectors,
  });
}
