import { NextResponse } from "next/server";
import { fetchTopTradingValue, fetchMarketRegime } from "@/lib/kiwoom";
import { getPublicThemeMapping } from "@/lib/themes";
import { evaluateSamsungPreMarket, getRealKospiSnapshot } from "@/lib/samsungEngine";

export const dynamic = "force-dynamic";

// 휴일/장 외 시간용: 실제 직전 거래일 상승률 상위 종목 조회 (가짜 데이터 배제)
async function fetchLastSessionTopStocks(themeData) {
  try {
    const res = await fetch("https://finance.naver.com/sise/sise_rise.naver", {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const buffer = await res.arrayBuffer();
    const html = new TextDecoder("euc-kr").decode(buffer);

    const rowRegex = /<a href="\/item\/main\.naver\?code=(\d{6})"[^>]*>([^<]+)<\/a>[\s\S]*?<td class="number">([\d,]+)<\/td>[\s\S]*?<td class="number">[\s\S]*?<\/td>[\s\S]*?<td class="number">\s*<span[^>]*>\s*([+-]?[\d.]+)%\s*<\/span>[\s\S]*?<td class="number">[\d,]+<\/td>[\s\S]*?<td class="number">([\d,]+)<\/td>/g;
    const results = [];
    let match;

    while ((match = rowRegex.exec(html)) !== null && results.length < 20) {
      const code = match[1];
      const name = match[2].trim();
      const price = match[3];
      const chgNum = parseFloat(match[4]);
      const valMillion = parseInt(match[5].replace(/,/g, ""), 10) || 0;
      const valEok = Math.round(valMillion / 100);

      if (chgNum >= 4.0 && valEok >= 300) {
        const themes = themeData.stockToThemes[code] || ["직전장상위"];
        results.push({
          code,
          name,
          themes,
          leader: chgNum >= 12 && valEok >= 1000,
          price,
          chg: `+${chgNum.toFixed(2)}%`,
          chgNum,
          val: valEok >= 10000 ? `${(valEok / 10000).toFixed(2)}조` : `${valEok.toLocaleString()}억`,
          valNum: valEok,
          signal: chgNum >= 8 && valEok >= 1500 ? "green" : "amber",
        });
      }
    }
    return results.sort((a, b) => b.valNum - a.valNum);
  } catch {
    return [];
  }
}

export async function GET() {
  let mode = "LIVE";
  let stocks = [];
  const themeData = await getPublicThemeMapping();

  // 실제 직전 영업일 KOSPI 지수 및 20일선 기준 확보
  const realKospi = await getRealKospiSnapshot();
  let kospiInfo = {
    kospi: realKospi.kospi,
    kospiChg: realKospi.kospiChg,
    kospiUp: realKospi.kospiUp,
    ma20: realKospi.ma20,
    foreignFlow: "장전대기",
    foreignUp: true,
    instFlow: "장전대기",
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
      stocks = await fetchLastSessionTopStocks(themeData);
    }
  } catch {
    mode = "OFFHOURS_REAL";
    stocks = await fetchLastSessionTopStocks(themeData);
  }

  const sectorMap = {};
  stocks.forEach((st) => {
    const primaryTheme = st.themes[0] || "직전장상위";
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
    .map((sec) => ({
      name: sec.name,
      totalVol: sec.totalVolNum >= 10000 ? `${(sec.totalVolNum / 10000).toFixed(2)}조` : `${sec.totalVolNum.toLocaleString()}억`,
      avgChg: `+${(sec.chgSum / sec.members.length).toFixed(2)}%`,
      news: sec.news,
      members: sec.members,
    }));

  const above20 = realKospi.aboveMa20;
  const intraScoreNum = above20 ? 78 : 48;
  const intra = {
    light: above20 ? "🟢" : "🟡",
    tlClass: above20 ? "tl-green" : "tl-amber",
    score: `${intraScoreNum}점`,
    status: mode === "LIVE" ? (above20 ? "적극 공략 구간" : "선별 대응 구간") : "직전장 기준 · 개장대기",
    action: above20 ? "20일선 상회 · 대장주 눌림목 대기" : "20일선 하회 · 보수적 분할 대응",
    bannerClass: above20 ? "alert-green" : "alert-amber",
    bannerText:
      mode === "LIVE"
        ? `🟢 키움 실전 API 실시간 연동 중 (${kospiInfo.ma20})`
        : `🟡 장 외 시간 — 직전 영업일 실제 KOSPI(${kospiInfo.kospi}) 및 실제 종가 기준 표시 중`,
  };

  const samsung = await evaluateSamsungPreMarket();

  return NextResponse.json({
    mode,
    updatedAt: new Date().toLocaleTimeString("ko-KR", { timeZone: "Asia/Seoul" }),
    ...kospiInfo,
    intra,
    samsung,
    stocks,
    sectors,
  });
}
