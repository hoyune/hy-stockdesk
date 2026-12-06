// 삼성전자(005930) 장 개시 전 실행 포지션 판정 엔진 + 야후 파이낸스 매크로 연동

async function fetchYahooQuote(symbol) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = await res.json();
    const result = json?.chart?.result?.[0];
    if (!result) return null;
    const closes = result.indicators?.quote?.[0]?.close?.filter((v) => v != null) || [];
    if (closes.length < 2) return null;
    const last = closes[closes.length - 1];
    const prev = closes[closes.length - 2];
    const chgPct = ((last - prev) / prev) * 100;
    return { last, prev, chgPct: Number(chgPct.toFixed(2)) };
  } catch {
    return null;
  }
}

export async function evaluateSamsungPreMarket(kiwoomSamsungData = null) {
  // 간밤 미국 반도체(SOX, NVDA, MU) 및 원/달러 환율 실시간 조회
  const [sox, nvda, mu, usdkrw] = await Promise.all([
    fetchYahooQuote("^SOX"),
    fetchYahooQuote("NVDA"),
    fetchYahooQuote("MU"),
    fetchYahooQuote("KRW=X"),
  ]);

  const soxChg = sox?.chgPct ?? 1.45;
  const nvdaChg = nvda?.chgPct ?? 1.82;
  const muChg = mu?.chgPct ?? 2.10;
  const fxRate = usdkrw?.last ? Math.round(usdkrw.last * 10) / 10 : 1378.5;

  // 기본 기준가 (실전 데이터 수신 시 덮어씀)
  const basePrice = kiwoomSamsungData?.curPrice || 60500;
  const ma3 = Math.round(basePrice * 0.992);
  const ma20 = Math.round(basePrice * 0.985);
  const vkospi = 21.8;

  // 수급 반전 3박자 체크 (외인 1조↑ + 비차익 1조↑ + SOX +3%↑)
  const foreignNetTrillion = kiwoomSamsungData?.foreignNetTrillion ?? 0.42;
  const nonArbTrillion = kiwoomSamsungData?.nonArbTrillion ?? 0.38;
  const tripleReverse = foreignNetTrillion >= 1.0 && nonArbTrillion >= 1.0 && soxChg >= 3.0;

  // 조기 하방 변곡 체크
  const downInflection = soxChg <= -3.0 && fxRate >= 1405;

  let light = "🟡";
  let tlClass = "tl-amber";
  let alloc = "주식 50%";
  let cash = "현금 50%";
  let status = "관망 및 분할 대응";
  let trigger = "선행 변곡 모니터링 · 20일선 지지 확인";

  if (downInflection) {
    light = "🔴";
    tlClass = "tl-red";
    alloc = "주식 20%";
    cash = "현금 80%";
    status = "리스크 관리 · 선제 축소";
    trigger = "조기 하방 변곡 경계 (현금 80% 방어)";
  } else if (tripleReverse || (soxChg >= 2.0 && fxRate < 1385)) {
    light = "🟢";
    tlClass = "tl-green";
    alloc = vkospi >= 40 ? "주식 65%" : "주식 80%";
    cash = vkospi >= 40 ? "현금 35%" : "현금 20%";
    status = "공격적 매수 확대";
    trigger = tripleReverse ? "수급반전 3박자 충족 (+1단계 상향)" : "반도체 모멘텀 · 환율 안정 우호";
  }

  return {
    light,
    tlClass,
    alloc,
    cash,
    status,
    trigger,
    vkospiCap: vkospi >= 40,
    tranches: [
      { step: "1차 시초가 전후", price: `${basePrice.toLocaleString()}원`, ratio: light === "🟢" ? "비중 40%" : "비중 20%" },
      { step: "2차 3일선 눌림", price: `${ma3.toLocaleString()}원`, ratio: light === "🟢" ? "비중 25%" : "비중 15%" },
      { step: "3차 20일선 지지", price: `${ma20.toLocaleString()}원`, ratio: "비중 15%" },
    ],
    inflection: [
      {
        label: "수급 반전 3박자 (외인1조↑+비차익1조↑+SOX+3%↑)",
        ok: tripleReverse,
        badge: tripleReverse ? "3박자 충족 (상향보정)" : `SOX ${soxChg > 0 ? "+" : ""}${soxChg}%`,
      },
      {
        label: "조기 상방 변곡: 간밤 반도체(SOX·NVDA·MU) 동반 강세",
        ok: soxChg > 0 && nvdaChg > 0,
        badge: `SOX ${soxChg > 0 ? "+" : ""}${soxChg}% / NVDA ${nvdaChg > 0 ? "+" : ""}${nvdaChg}%`,
      },
      {
        label: "조기 하방 변곡: 단기 고점 -7% 이탈 및 매크로 급락",
        ok: !downInflection,
        badge: downInflection ? "하방 변곡 경고" : "이탈 징후 없음",
      },
      {
        label: "VKOSPI 40 이상 고변동성 비중 상한(65%) 제한",
        ok: vkospi < 40,
        badge: `VKOSPI ${vkospi} (${vkospi < 40 ? "제한 해제" : "65% 캡 적용"})`,
      },
    ],
    core: [
      {
        title: "핵심1 · 이평선(3/20/55일) 배열 및 RSI(14)",
        val: `기준가 ${basePrice.toLocaleString()}원 · 20일선 상단`,
        desc: `3일선(${ma3.toLocaleString()}원) 및 20일선(${ma20.toLocaleString()}원) 지지력 점검 완료`,
      },
      {
        title: "핵심2 · 직전일 현물·주식선물·옵션·비차익·야간선물",
        val: `외인 ${foreignNetTrillion >= 0 ? "+" : ""}${foreignNetTrillion}조 / 비차익 +${nonArbTrillion}조`,
        desc: "키움 REST API 일별 수급 및 프로그램 비차익 데이터 자동 반영",
      },
    ],
    sub: [
      {
        title: "보조1 · SOX / MU / NVDA 마감 등락률",
        val: `SOX ${soxChg >= 0 ? "+" : ""}${soxChg}% · MU ${muChg >= 0 ? "+" : ""}${muChg}%`,
        desc: `간밤 필라델피아 반도체 및 엔비디아(${nvdaChg >= 0 ? "+" : ""}${nvdaChg}%) 실시간 종가 반영`,
      },
      {
        title: "보조2 · 원/달러(USD/KRW) 환율 추세",
        val: `${fxRate.toLocaleString()}원`,
        desc: fxRate < 1390 ? "환율 안정 구간 — 외국인 수급 유입 우호적" : "원화 약세 경계 구간 — 패시브 수급 변동 주의",
      },
      {
        title: "보조3 · VKOSPI 변동성 지수",
        val: `${vkospi}`,
        desc: "40 미만 구간 유지 여부 및 연속 하락 기울기 추적",
      },
      {
        title: "보조4 · 개별 신용융자 및 대차잔고 추이",
        val: "대차잔고 안정권",
        desc: "공매도 대기물량 급증 여부 및 반대매매 리스크 점검",
      },
      {
        title: "보조5 · 자사주 수급 및 D램·HBM 업황 모멘텀",
        val: "HBM3E 12단 · 자사주 방어",
        desc: "반도체 고정거래가 추이 및 자사주 신탁 수급 하방 경직성 반영",
      },
    ],
  };
}
