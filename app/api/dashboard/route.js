import { NextResponse } from "next/server";
import { fetchTopTradingValue, fetchMarketRegime } from "@/lib/kiwoom";
import { getPublicThemeMapping } from "@/lib/themes";
import { evaluateSamsungPreMarket, getRealKospiSnapshot } from "@/lib/samsungEngine";

export const dynamic = "force-dynamic";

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

function applyAdaptiveThreshold(rawItems, baseMinValEok) {
  const strict = rawItems.filter((s) => s.chgNum >= 4.0 && s.valNum >= baseMinValEok);
  if (strict.length > 0) {
    return {
      items: strict.slice(0, 25),
      appliedMinVal: baseMinValEok,
      relaxLevel: "STRICT",
      relaxLabel: "",
    };
  }

  if (baseMinValEok > 100) {
    const relaxed100 = rawItems.filter((s) => s.chgNum >= 4.0 && s.valNum >= 100);
    if (relaxed100.length > 0) {
      return {
        items: relaxed100.slice(0, 25),
        appliedMinVal: 100,
        relaxLevel: "RELAX_100",
        relaxLabel: `기준 완화(${baseMinValEok}억→100억↑)`,
      };
    }
  }

  const riseOnly = rawItems
    .filter((s) => s.chgNum >= 4.0 && s.valNum > 0)
    .sort((a, b) => b.valNum - a.valNum)
    .slice(0, 10);

  if (riseOnly.length > 0) {
    return {
      items: riseOnly,
      appliedMinVal: 0,
      relaxLevel: "RELAX_TOP10",
      relaxLabel: `기준 완화(${baseMinValEok}억→+4.0%↑ 상위 ${riseOnly.length}종목)`,
    };
  }

  return {
    items: [],
    appliedMinVal: baseMinValEok,
    relaxLevel: "NONE",
    relaxLabel: "",
  };
}

async function fetchNaverRawRise(sosok, themeData) {
  try {
    const res = await fetch(`https://finance.naver.com/sise/sise_rise.naver?sosok=${sosok}`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return [];
    const buffer = await res.arrayBuffer();
    const html = new TextDecoder("euc-kr").decode(buffer);

    const headerRowMatch = html.match(/<tr[^>]*>[\s\S]*?<th[\s\S]*?<\/tr>/i);
    let trdeValColOffset = 3;
    if (headerRowMatch) {
      const ths = [...headerRowMatch[0].matchAll(/<th[^>]*>([\s\S]*?)<\/th>/gi)].map((m) =>
        m[1].replace(/<[^>]+>/g, "").replace(/\s+/g, "").trim()
      );
      const pctThIdx = ths.findIndex((t) => t.includes("등락률"));
      const valThIdx = ths.findIndex((t) => t.includes("거래대금"));
      if (pctThIdx !== -1 && valThIdx !== -1 && valThIdx > pctThIdx) {
        trdeValColOffset = valThIdx - pctThIdx;
      }
    }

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
      if (numMatches.length < 4) continue;

      const price = numMatches[0];
      const pctIdx = numMatches.findIndex((val) => val.includes("%"));
      if (pctIdx === -1) continue;

      const chgNum = parseFloat(numMatches[pctIdx].replace(/[+%]/g, "")) || 0;
      const priceNum = parseInt(price.replace(/,/g, ""), 10) || 0;

      let valMillion = 0;
      const rawTarget = numMatches[pctIdx + trdeValColOffset];
      if (rawTarget) {
        valMillion = parseInt(rawTarget.replace(/,/g, ""), 10) || 0;
      }
      if (valMillion === 0 && numMatches[pctIdx + 1]) {
        const volShares = parseInt(numMatches[pctIdx + 1].replace(/,/g, ""), 10) || 0;
        valMillion = Math.round((volShares * priceNum) / 1000000);
      }

      const valEok = Math.round(valMillion / 100);

      if (chgNum >= 4.0) {
        const themes = themeData.stockToThemes[code] || ["주도수급"];
        items.push({
          code,
          name,
          themes,
          leader: chgNum >= 10 && valEok >= 300,
          price,
          chg: `+${chgNum.toFixed(2)}%`,
          chgNum,
          val: valEok >= 10000 ? `${(valEok / 10000).toFixed(2)}조` : `${valEok.toLocaleString()}억`,
          valNum: valEok,
          signal: chgNum >= 8 && valEok >= 500 ? "green" : "amber",
        });
      }
    }
    return items;
  } catch {
    return [];
  }
}

async function fetchNaverAllMarketsAdaptive(themeData, baseMinValEok) {
  const [kospiItems, kosdaqItems] = await Promise.all([
    fetchNaverRawRise(0, themeData),
    fetchNaverRawRise(1, themeData),
  ]);

  const merged = [...kospiItems, ...kosdaqItems];
  const uniqueMap = new Map();
  merged.forEach((item) => {
    if (!uniqueMap.has(item.code)) uniqueMap.set(item.code, item);
  });

  const sortedAll = Array.from(uniqueMap.values()).sort((a, b) => b.valNum - a.valNum);
  return applyAdaptiveThreshold(sortedAll, baseMinValEok);
}

export async function GET() {
  const { isOpen: isMarketOpen, isEarlyHour, kst } = checkIsKoreanMarketOpen();
  const todayStr = getKstDateString(kst);

  if (isMarketOpen && lastValidSnapshot && lastValidSnapshot.date !== todayStr) {
    lastValidSnapshot = null;
  }

  const baseMinValEok = isMarketOpen ? (isEarlyHour ? 50 : 150) : 200;

  let mode = "KIWOOM_LIVE";
  let kiwoomNote = "";
  let stocks = [];
  let snapshotLabel = "";
  let relaxInfo = {
    appliedMinVal: baseMinValEok,
    relaxLevel: "STRICT",
    relaxLabel: "",
  };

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

    const mappedKiwoom = (rawTop || [])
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
          leader: chgNum >= 10 && valEok >= Math.max(300, baseMinValEok * 2),
          price: priceNum.toLocaleString(),
          chg: `${chgNum >= 0 ? "+" : ""}${chgNum.toFixed(2)}%`,
          chgNum,
          val: valEok >= 10000 ? `${(valEok / 10000).toFixed(2)}조` : `${valEok.toLocaleString()}억`,
          valNum: valEok,
          signal: chgNum >= 7 && valEok >= Math.max(500, baseMinValEok * 3) ? "green" : "amber",
        };
      })
      .filter((s) => s.code && s.chgNum >= 4.0);

    const kiwoomAdaptive = applyAdaptiveThreshold(mappedKiwoom, baseMinValEok);

    if (kiwoomAdaptive.items.length > 0) {
      stocks = kiwoomAdaptive.items;
      relaxInfo = kiwoomAdaptive;
      mode = isMarketOpen ? "KIWOOM_LIVE" : "OFFHOURS_SAVED";
      snapshotLabel = isMarketOpen
        ? `${todayStr} 장중 실시간`
        : `${todayStr} 장마감 키움 확정 데이터`;
    } else if (!isMarketOpen && lastValidSnapshot && lastValidSnapshot.stocks?.length > 0) {
      stocks = lastValidSnapshot.stocks;
      kospiInfo = lastValidSnapshot.kospiInfo || kospiInfo;
      relaxInfo = lastValidSnapshot.relaxInfo || relaxInfo;
      mode = "OFFHOURS_SAVED";
      snapshotLabel = `${lastValidSnapshot.date} ${lastValidSnapshot.savedAt} 마감 기준 보존됨`;
    } else {
      mode = isMarketOpen ? "WEB_LIVE" : "OFFHOURS_REAL";
      if (isMarketOpen) kiwoomNote = "키움 응답 0건 → 실시간 웹수급 전환";
      const naverAdaptive = await fetchNaverAllMarketsAdaptive(themeData, baseMinValEok);
      stocks = naverAdaptive.items;
      relaxInfo = naverAdaptive;
    }
  } catch (err) {
    kiwoomNote = err?.message || "프록시 응답 지연";
    if (!isMarketOpen && lastValidSnapshot && lastValidSnapshot.stocks?.length > 0) {
      stocks = lastValidSnapshot.stocks;
      kospiInfo = lastValidSnapshot.kospiInfo || kospiInfo;
      relaxInfo = lastValidSnapshot.relaxInfo || relaxInfo;
      mode = "OFFHOURS_SAVED";
      snapshotLabel = `${lastValidSnapshot.date} ${lastValidSnapshot.savedAt} 마감 기준 보존됨`;
    } else {
      mode = isMarketOpen ? "WEB_LIVE" : "OFFHOURS_REAL";
      const naverAdaptive = await fetchNaverAllMarketsAdaptive(themeData, baseMinValEok);
      stocks = naverAdaptive.items;
      relaxInfo = naverAdaptive;
    }
  }

  if (stocks.length > 0) {
    lastValidSnapshot = {
      date: todayStr,
      savedAt: kst.toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" }),
      stocks,
      kospiInfo,
      relaxInfo,
    };
  } else if (!isMarketOpen && lastValidSnapshot && lastValidSnapshot.stocks?.length > 0) {
    stocks = lastValidSnapshot.stocks;
    kospiInfo = lastValidSnapshot.kospiInfo || kospiInfo;
    relaxInfo = lastValidSnapshot.relaxInfo || relaxInfo;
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
  const isRelaxed = relaxInfo.relaxLevel !== "STRICT" && relaxInfo.relaxLevel !== "NONE";
  const intraScoreNum = noLeaders ? 30 : above20 ? (isRelaxed ? 68 : 78) : 48;
  const isAnyLive = mode === "KIWOOM_LIVE" || mode === "WEB_LIVE";
  const relaxTag = isRelaxed ? ` · ${relaxInfo.relaxLabel}` : "";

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
      ? `+4.0%↑(${baseMinValEok}억↑) 주도섹터 부재`
      : above20
      ? `20일선 상회 · 대장주 눌림목 대기${relaxTag}`
      : `20일선 하회 · 보수적 분할 대응${relaxTag}`,
    bannerClass: noLeaders ? "alert-red" : above20 ? "alert-green" : "alert-amber",
    bannerText:
      mode === "KIWOOM_LIVE"
        ? `🟢 키움 실전 API 실시간 연동 중 (${kospiInfo.ma20})${relaxTag}`
        : mode === "WEB_LIVE"
        ? `🟢 장중 실시간 웹수급 연동 중 (${kiwoomNote || "Vercel IP 우회"}) · KOSPI ${kospiInfo.kospi} (${kospiInfo.kospiChg})${relaxTag}`
        : mode === "OFFHOURS_SAVED"
        ? `🟡 장 외 시간 — ${snapshotLabel || "직전 장마감 데이터"} 유지 중${relaxTag} (다음 개장 09:00 자동 갱신)`
        : noLeaders
        ? `🔴 장 외 시간 (전일 기준) — +4.0%↑ 주도섹터 없음 (관망 장세)`
        : `🟡 장 외 시간 (직전 영업일 기준) — KOSPI(${kospiInfo.kospi}) 및 +4.0%↑ 마감 수급 유지 중${relaxTag}`,
  };

  const samsung = await evaluateSamsungPreMarket();

  return NextResponse.json({
    mode,
    isMarketOpen,
    minValEok: relaxInfo.appliedMinVal,
    baseMinValEok,
    relaxLevel: relaxInfo.relaxLevel,
    relaxLabel: relaxInfo.relaxLabel,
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
