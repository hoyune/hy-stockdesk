import { NextResponse } from "next/server";
import { fetchTopTradingValue, fetchMarketRegime } from "@/lib/kiwoom";
import { getPublicThemeMapping } from "@/lib/themes";
import { evaluateSamsungPreMarket, getRealKospiSnapshot } from "@/lib/samsungEngine";

export const dynamic = "force-dynamic";

// 서버 인스턴스 생존 동안 직전 유효 장중/마감 스냅샷 보존
let lastValidSnapshot = null;

function getKstNow() {
  const now = new Date();
  const kstOffset = 9 * 60 * 60 * 1000;
  return new Date(now.getTime() + now.getTimezoneOffset() * 60000 + kstOffset);
}

function getKstDateString(kstDate) {
  const y = kstDate.getFullYear();
  const m = String(kstDate.getMonth() + 1).padStart(2, "0");
  const d = String(kstDate.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function checkIsKoreanMarketOpen() {
  const kst = getKstNow();
  const day = kst.getDay();
  if (day === 0 || day === 6) return { isOpen: false, isEarlyHour: false, kst };

  const hhmm = kst.getHours() * 100 + kst.getMinutes();
  const isOpen = hhmm >= 900 && hhmm <= 1530;
  const isEarlyHour = hhmm >= 900 && hhmm < 1000;
  return { isOpen, isEarlyHour, kst };
}

async function fetchNaverStrictRise(sosok, themeData, minValEok) {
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

      if (chgNum >= 4.0 && valEok >= minValEok) {
        const themes = themeData.stockToThemes[code] || ["주도수급"];
        items.push({
          code,
          name,
          themes,
          leader: chgNum >= 10 && valEok >= Math.max(500, minValEok * 3),
          price,
          chg: `+${chgNum.toFixed(2)}%`,
          chgNum,
          val: valEok >= 10000 ? `${(valEok / 10000).toFixed(2)}조` : `${valEok.toLocaleString()}억`,
          valNum: valEok,
          signal: chgNum >= 8 && valEok >= Math.max(800, minValEok * 4) ? "green" : "amber",
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchNaverAllMarketsStrictRise(themeData, minValEok) {
  const [kospiItems, kosdaqItems] = await Promise.all([
    fetchNaverStrictRise(0, themeData, minValEok),
    fetchNaverStrictRise(1, themeData, minValEok),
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
  const { isOpen: isMarketOpen, isEarlyHour, kst } = checkIsKoreanMarketOpen();
  const todayStr = getKstDateString(kst);

  // 새 영업일 09:00 개장 이후에만 전일 서버 캐시 초기화
  if (isMarketOpen && lastValidSnapshot && lastValidSnapshot.date !== todayStr) {
    lastValidSnapshot = null;
  }

  const minValEok = isMarketOpen ? (isEarlyHour ? 50 : 150) : 200;

  let mode = "KIWOOM_LIVE";
  let kiwoomNote = "";
  let stocks = [];
  let snapshotLabel = "";
  const themeData = await getPublicThemeMapping();

  const realKospi = await getRealKospiSnapshot();
  const isCrashMarket = realKospi.kospiChgNum <= -3.0;

  let kospiInfo = {
    kospi: realKospi.kospi,
    kospiChg: realKospi.kospiChg,
    kospiUp: realKospi.kospiUp,
    ma20: realKospi.ma20,
    foreignFlow: realKospi.foreignFlow,
    foreignUp: realKospi.foreignUp,
    instFlow: realKospi.instFlow,
    instUp: realKospi.instUp,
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
          leader: chgNum >= 10 && valEok >= Math.max(500, minValEok * 3),
          price: priceNum.toLocaleString(),
          chg: `${chgNum >= 0 ? "+" : ""}${chgNum.toFixed(2)}%`,
          chgNum,
          val: valEok >= 10000 ? `${(valEok / 10000).toFixed(2)}조` : `${valEok.toLocaleString()}억`,
          valNum: valEok,
          signal: chgNum >= 7 && valEok >= Math.max(800, minValEok * 4) ? "green" : "amber",
        };
      })
      .filter((s) => s.code && s.chgNum >= 4.0 && s.valNum >= minValEok)
      .slice(0, 25);

    if (filtered.length > 0) {
      stocks = filtered;
      mode = isMarketOpen ? "KIWOOM_LIVE" : "OFFHOURS_SAVED";
      snapshotLabel = isMarketOpen
        ? `${todayStr} 장중 실시간`
        : `${todayStr} 장마감 키움 확정 데이터`;
    } else if (isMarketOpen) {
      mode = "WEB_LIVE";
      kiwoomNote = "키움 응답 0건 → 실시간 웹수급 전환";
      stocks = await fetchNaverAllMarketsStrictRise(themeData, minValEok);
    } else {
      mode = "OFFHOURS_REAL";
      stocks = await fetchNaverAllMarketsStrictRise(themeData, minValEok);
    }
  } catch (err) {
    kiwoomNote = err?.message || "PC 프록시 오프라인";
    if (isMarketOpen) {
      mode = "WEB_LIVE";
      stocks = await fetchNaverAllMarketsStrictRise(themeData, minValEok);
    } else {
      mode = "OFFHOURS_REAL";
      stocks = await fetchNaverAllMarketsStrictRise(themeData, minValEok);
    }
  }

  // 유효한 데이터가 수집되면 서버 메모리에 최신 마감 스냅샷 저장
  if (stocks.length > 0) {
    lastValidSnapshot = {
      date: todayStr,
      savedAt: kst.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }),
      stocks,
      kospiInfo,
    };
  } else if (!isMarketOpen && lastValidSnapshot && lastValidSnapshot.stocks?.length > 0) {
    // 장 외 시간이고 PC가 꺼져 있으며 웹수급마저 비어 있을 때 직전 스냅샷 복원
    stocks = lastValidSnapshot.stocks;
    kospiInfo = lastValidSnapshot.kospiInfo || kospiInfo;
    mode = "OFFHOURS_SAVED";
    snapshotLabel = `${lastValidSnapshot.date} ${lastValidSnapshot.savedAt} 마감 기준 보존됨`;
  }

  const sectorMap = {};
  stocks.forEach((st) => {
    const primaryTheme = st.themes[0] || "주도수급";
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
  const isAnyLive = mode === "KIWOOM_LIVE" || mode === "WEB_LIVE";

  const intra = {
    light: noLeaders ? "🔴" : above20 ? "🟢" : "🟡",
    tlClass: noLeaders ? "tl-red" : above20 ? "tl-green" : "tl-amber",
    score: `${intraScoreNum}점`,
    scoreNum: intraScoreNum,
    status: noLeaders
      ? "주도섹터 없음 (관망)"
      : isAnyLive
      ? above20
        ? "적극 공략 구간"
        : "선별 대응 구간"
      : "직전 장마감 기준 · 개장대기",
    action: noLeaders
      ? `+4.0%↑(${minValEok}억↑) 주도섹터 부재`
      : above20
      ? "20일선 상회 · 대장주 눌림목 대기"
      : "20일선 하회 · 보수적 분할 대응",
    bannerClass: noLeaders ? "alert-red" : above20 ? "alert-green" : "alert-amber",
    bannerText:
      mode === "KIWOOM_LIVE"
        ? `🟢 키움 실전 API 실시간 연동 중 (${kospiInfo.ma20})`
        : mode === "WEB_LIVE"
        ? `🟢 장중 실시간 웹수급 연동 중 (${kiwoomNote || "Vercel IP 우회"}) · KOSPI ${kospiInfo.kospi} (${kospiInfo.kospiChg})`
        : mode === "OFFHOURS_SAVED"
        ? `🟡 장 외 시간 (PC 오프라인) — ${snapshotLabel || "직전 장마감 데이터"} 유지 중 (다음 개장 09:00 자동 갱신)`
        : noLeaders
        ? `🔴 장 외 시간 (전일 기준) — +4.0%↑ 주도섹터 없음 (관망 장세)`
        : `🟡 장 외 시간 (직전 영업일 기준) — KOSPI(${kospiInfo.kospi}) 및 +4.0%↑ 마감 수급 유지 중`,
  };

  const samsung = await evaluateSamsungPreMarket();

  return NextResponse.json({
    mode,
    isMarketOpen,
    minValEok,
    kiwoomNote,
    isCrashMarket,
    snapshotDate: todayStr,
    updatedAt: kst.toLocaleTimeString("ko-KR"),
    ...kospiInfo,
    intra,
    samsung,
    stocks,
    sectors,
  });
}
