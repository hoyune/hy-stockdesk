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

// 기본(200억) -> 1차 완화(100억) -> 2차 완화(+4.0%↑ 상위 10개) 단계별 필터링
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

  // 1차 완화: 기준 거래대금 100억 이상 (기존 기준이 100억보다 높을 때)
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

  // 2차 완화: +4.0%↑ 상승 종목 중 거래대금 상위 10개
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

    // 헤더에서 '거래대금' 열 인덱스 동적 확인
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
        valMillion = parseInt(rawTarget.replace(/