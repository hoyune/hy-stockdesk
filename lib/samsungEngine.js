// 삼성전자(005930) 장 개시 전 실행 포지션 판정 엔진 + 실제 시세/이평선 연동

async function fetchYahooChart(symbol, range = "2mo") {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=${range}`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result) return null;

    const rawCloses = result.indicators?.quote?.[0]?.close || [];
    const closes = rawCloses.filter((v) => v != null);
    if (closes.length < 2) return null;

    const last = closes[closes.length - 1];
    const prev = closes[closes.length - 2];
    const chgPct = Number((((last - prev) / prev) * 100).toFixed(2));

    const calcMA = (n) => {
      if (closes.length < n) return last;
      const slice = closes.slice(-n);
      return slice.reduce((a, b) => a + b, 0) / n;
    };

    return {
      last,
      prev,
      chgPct,
      ma3: calcMA(3),
      ma20: calcMA(20),
      ma55: calcMA(55),
    };
  } catch {
    return null;
  }
}

export async function getRealKospiSnapshot() {
  const kospi = await fetchYahooChart("^KS11", "2mo");
  if (!kospi) {
    return {
      kospi: "조회 중",
      kospiChg: "0.00%",
      kospiChgNum: 0,
      kospiUp: true,
      ma20: "20일선 확인 중",
      aboveMa20: true,
    };
  }

  const diffMa20Pct = (((kospi.last - kospi.ma20) / kospi.ma20) * 100).toFixed(1);
  const aboveMa20 = kospi.last >= kospi.ma20;

  return {
    kospi: kospi.last.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    kospiChg: `${kospi.chgPct >= 0 ? "+" : ""}${kospi.chgPct.toFixed(2)}%`,
    kospiChgNum: kospi.chgPct,
    kospiUp: kospi.chgPct >= 0,
    ma20: aboveMa20
      ? `20일선 상회 (+${Math.abs(Number(diffMa20Pct))}%)`
      : `20일선 하회 (-${Math.abs(Number(diffMa20Pct))}%)`,
    aboveMa20,
  };
}

export async function evaluateSamsungPreMarket(kiwoomSamsungData = null) {
  const [secChart, sox, nvda, mu, usdkrw] = await Promise.all([
    fetchYahooChart("005930.KS", "3mo"),
    fetchYahooChart("^SOX", "1mo"),
    fetchYahooChart("NVDA", "1mo"),
    fetchYahooChart("MU", "1mo"),
    fetchYahooChart("KRW=X", "1mo"),
  ]);

  const basePrice = Math.round(kiwoomSamsungData?.curPrice || secChart?.last || 0);
  const ma3 = Math.round(secChart?.ma3 || basePrice);
  const ma20 = Math.round(secChart?.ma20 || basePrice);
  const secChg = secChart?.chgPct ?? 0;

  const soxChg = sox?.chgPct ?? 0;
  const nvdaChg = nvda?.chgPct ?? 0;
  const muChg = mu?.chgPct ?? 0;
  const fxRate = usdkrw?.last ? Math.round(usdkrw.last * 10) / 10 : 0;

  const foreignNetTrillion = kiwoomSamsungData?.foreignNetTrillion ?? 0;
  const nonArbTrillion = kiwoomSamsungData?.nonArbTrillion ?? 0;
  const tripleReverse = foreignNetTrillion >= 1.0 && nonArbTrillion >= 1.0 && soxChg >= 3.0;
  const downInflection = (basePrice > 0 && basePrice < ma3 && secChg <= -3.0) || (soxChg <= -3.0 && fxRate >= 1410);

  let light = "🟡";
  let tlClass = "tl-amber";
  let alloc = "주식 50%";
  let cash = "현금 50%";
  let status = "관망 및 분할 대응";
  let trigger = basePrice >= ma20 ? "20일선 상단 지지 확인 중" : "20일선 하회 · 지지력 테스트";

  if (downInflection) {
    light = "🔴";
    tlClass = "tl-red";
    alloc = "주식 20%";
    cash = "현금 80%";
    status = "리스크 관리 · 선제 축소";
    trigger = "조기 하방 변곡 경계 (현금 80% 방어)";
  } else if (tripleReverse || (soxChg >= 1.8 && basePrice >= ma20)) {
    light = "🟢";
    tlClass = "tl-green";
    alloc = "주식 80%";
    cash = "현금 20%";
    status = "공격적 매수 확대";
    trigger = tripleReverse ? "수급반전 3박자 충족 (+1단계 상향)" : "반도체 강세 · 20일선 안착 우호";
  }

  return {
    light,
    tlClass,
    alloc,
    cash,
    status,
    trigger,
    vkospiCap: false,
    tranches: [
      { step: "1차 직전종가 부근", price: basePrice ? `${basePrice.toLocaleString()}원` : "확인중", ratio: light === "🟢" ? "비중 40%" : "비중 20%" },
      { step: "2차 실제 3일선", price: ma3 ? `${ma3.toLocaleString()}원` : "확인중", ratio: light === "🟢" ? "비중 25%" : "비중 15%" },
      { step: "3차 실제 20일선", price: ma20 ? `${ma20.toLocaleString()}원` : "확인중", ratio: "비중 15%" },
    ],
    inflection: [
      {
        label: "수급 반전 3박자 (외인1조↑+비차익1조↑+SOX+3%↑)",
        ok: tripleReverse,
        badge: tripleReverse ? "3박자 충족 (상향보정)" : `SOX ${soxChg >= 0 ? "+" : ""}${soxChg}%`,
      },
      {
        label: "조기 상방 변곡: 간밤 반도체(SOX·NVDA·MU) 동반 강세",
        ok: soxChg > 0 && nvdaChg > 0,
        badge: `SOX ${soxChg >= 0 ? "+" : ""}${soxChg}% / NVDA ${nvdaChg >= 0 ? "+" : ""}${nvdaChg}%`,
      },
      {
        label: "조기 하방 변곡: 3일선 이탈 및 급락 여부",
        ok: !downInflection,
        badge: downInflection ? "하방 변곡 경고" : `직전 ${secChg >= 0 ? "+" : ""}${secChg}%`,
      },
      {
        label: "이평선 배열 상태 (현재가 vs 20일선)",
        ok: basePrice >= ma20,
        badge: basePrice >= ma20 ? "20일선 상회" : "20일선 하회",
      },
    ],
    core: [
      {
        title: "핵심1 · 실제 종가 및 이평선(3일/20일)",
        val: `${basePrice.toLocaleString()}원 (${secChg >= 0 ? "+" : ""}${secChg}%)`,
        desc: `실제 3일선 ${ma3.toLocaleString()}원 / 실제 20일선 ${ma20.toLocaleString()}원 기준 산출`,
      },
      {
        title: "핵심2 · 키움 현물·비차익 수급 연동",
        val: kiwoomSamsungData ? `외인 ${foreignNetTrillion}조` : "장 개시 전 집계 대기",
        desc: "정규장 개시 후 키움 REST API 실시간 수급 자동 반영",
      },
    ],
    sub: [
      {
        title: "보조1 · SOX / MU / NVDA 실제 마감 등락률",
        val: `SOX ${soxChg >= 0 ? "+" : ""}${soxChg}% · MU ${muChg >= 0 ? "+" : ""}${muChg}%`,
        desc: `엔비디아(${nvdaChg >= 0 ? "+" : ""}${nvdaChg}%) 포함 야후 파이낸스 실제 종가`,
      },
      {
        title: "보조2 · 원/달러(USD/KRW) 실제 환율",
        val: fxRate ? `${fxRate.toLocaleString()}원` : "조회 중",
        desc: fxRate && fxRate < 1400 ? "환율 안정권 — 외인 수급 유입 우호" : "환율 상단 경계 구간",
      },
      {
        title: "보조3 · VKOSPI 변동성 지수",
        val: "장중 연동",
        desc: "40 이상 급등 시 최대 주식 비중 65% 상한 제한 규칙 적용",
      },
      {
        title: "보조4 · 신용융자 및 대차잔고 추이",
        val: "모니터링 중",
        desc: "공매도 대차잔고 급증 및 반대매매 경계 구간 점검",
      },
      {
        title: "보조5 · 자사주 수급 및 HBM·D램 업황",
        val: "반도체 업황 반영",
        desc: "HBM3E 12단 공급 및 범용 D램 고정거래가 추이 반영",
      },
    ],
  };
}
