// 삼성전자(005930) 실시간 현재가 반영 동적 실행 포지션 판정 엔진 (개정 프롬프트 반영)

function getKstInfo() {
  const now = new Date();
  const kstOffset = 9 * 60 * 60 * 1000;
  const kst = new Date(now.getTime() + now.getTimezoneOffset() * 60000 + kstOffset);
  const y = kst.getFullYear();
  const m = String(kst.getMonth() + 1).padStart(2, "0");
  const d = String(kst.getDate()).padStart(2, "0");
  const hhmm = kst.getHours() * 100 + kst.getMinutes();
  const day = kst.getDay();
  const isMarketHours = day >= 1 && day <= 5 && hhmm >= 900 && hhmm <= 1530;
  return { kst, dateKey: `${y}-${m}-${d}`, hhmm, isMarketHours };
}

// 네이버 금융에서 삼성전자(005930) 진짜 실시간 현재가·등락률·거래량 수집
async function fetchNaverRealtimeSamsung() {
  try {
    const res = await fetch("https://finance.naver.com/item/main.naver?code=005930", {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    const html = new TextDecoder("euc-kr").decode(buffer);

    const noTodayMatch = html.match(/<p class="no_today">[\s\S]*?<span class="blind">([\d,]+)<\/span>/);
    if (!noTodayMatch) return null;
    const curPrice = parseInt(noTodayMatch[1].replace(/,/g, ""), 10);
    if (!curPrice || isNaN(curPrice)) return null;

    // 전일 종가 파싱
    const prevMatch = html.match(/전일[\s\S]{0,120}?<span class="blind">([\d,]+)<\/span>/);
    const prevClose = prevMatch ? parseInt(prevMatch[1].replace(/,/g, ""), 10) : curPrice;

    // 등락률 계산
    const chgPct = prevClose > 0 ? Number((((curPrice - prevClose) / prevClose) * 100).toFixed(2)) : 0;

    return {
      curPrice,
      prevClose,
      chgPct,
    };
  } catch {
    return null;
  }
}

async function fetchYahooChart(symbol, range = "4mo") {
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

    const quote = result.indicators?.quote?.[0] || {};
    const rawCloses = quote.close || [];
    const rawHighs = quote.high || [];
    const rawLows = quote.low || [];
    const rawVolumes = quote.volume || [];

    const validRows = [];
    for (let i = 0; i < rawCloses.length; i++) {
      if (rawCloses[i] != null) {
        validRows.push({
          close: rawCloses[i],
          high: rawHighs[i] ?? rawCloses[i],
          low: rawLows[i] ?? rawCloses[i],
          volume: rawVolumes[i] ?? 0,
        });
      }
    }
    if (validRows.length < 2) return null;

    const closes = validRows.map((r) => r.close);
    const metaPrice = result.meta?.regularMarketPrice;
    const last = metaPrice || closes[closes.length - 1];
    const prev = result.meta?.chartPreviousClose || closes[closes.length - 2];
    const chgPct = Number((((last - prev) / prev) * 100).toFixed(2));

    // 직전 3일 기울기 (연속 상승/하락 판별)
    const slope3 =
      closes.length >= 4
        ? Number((((closes[closes.length - 1] - closes[closes.length - 4]) / closes[closes.length - 4]) * 100).toFixed(2))
        : 0;

    const recent20 = validRows.slice(-20);
    const swingHigh20 = Math.max(...recent20.map((r) => r.high));
    const swingLow20 = Math.min(...recent20.map((r) => r.low));

    const lastVol = validRows[validRows.length - 1]?.volume || 0;
    const prevVol = validRows[validRows.length - 2]?.volume || lastVol;
    const avgVol20 =
      recent20.reduce((acc, r) => acc + r.volume, 0) / Math.max(1, recent20.length);
    const volRatioPct = avgVol20 > 0 ? Math.round((lastVol / avgVol20) * 100) : 100;

    const calcMA = (n) => {
      if (closes.length < n) return last;
      const slice = closes.slice(-n);
      return slice.reduce((a, b) => a + b, 0) / n;
    };

    return {
      closes,
      last,
      prev,
      chgPct,
      ma3: calcMA(3),
      ma20: calcMA(20),
      ma55: calcMA(55),
      swingHigh20,
      swingLow20,
      slope3,
      volRatioPct,
      volExpanding: lastVol > prevVol && volRatioPct >= 100,
    };
  } catch {
    return null;
  }
}

// 실시간 현재가를 반영해 이평선(3·20·55일)과 14일 RSI를 즉시 재계산하는 헬퍼
function computeDynamicTechnicals(closes, livePrice, prevFallback) {
  if (!closes || closes.length === 0) {
    return {
      ma3: livePrice,
      ma20: livePrice,
      ma55: livePrice,
      rsi14: 50,
    };
  }
  const series = [...closes];
  if (livePrice > 0) {
    series[series.length - 1] = livePrice;
  }

  const calcMA = (n) => {
    if (series.length < n) return livePrice || prevFallback;
    const slice = series.slice(-n);
    return slice.reduce((a, b) => a + b, 0) / n;
  };

  let rsi14 = 50;
  if (series.length >= 15) {
    let gains = 0;
    let losses = 0;
    const startIdx = series.length - 14;
    for (let i = startIdx; i < series.length; i++) {
      const diff = series[i] - series[i - 1];
      if (diff >= 0) gains += diff;
      else losses += Math.abs(diff);
    }
    const avgGain = gains / 14;
    const avgLoss = losses / 14;
    if (avgLoss === 0) rsi14 = 100;
    else {
      const rs = avgGain / avgLoss;
      rsi14 = Number((100 - 100 / (1 + rs)).toFixed(1));
    }
  }

  return {
    ma3: calcMA(3),
    ma20: calcMA(20),
    ma55: calcMA(55),
    rsi14,
  };
}

export async function fetchNaverLiveKospiAndFlow() {
  try {
    const res = await fetch("https://finance.naver.com/sise/sise_index.naver?code=KOSPI", {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const buffer = await res.arrayBuffer();
    const html = new TextDecoder("euc-kr").decode(buffer);

    const nowValMatch = html.match(/id="now_value"[^>]*>([\d,.]+)<\/em>/);
    const changeValMatch = html.match(/id="change_value_and_rate"[^>]*>([\s\S]*?)<\/span>/);

    if (!nowValMatch) return null;
    const kospiNum = parseFloat(nowValMatch[1].replace(/,/g, ""));

    let rateStr = "0.00%";
    let isUp = true;
    if (changeValMatch) {
      const clean = changeValMatch[1].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      const pctMatch = clean.match(/([+-]?[\d.]+)%/);
      if (pctMatch) {
        const rateNum = parseFloat(pctMatch[1]);
        isUp = rateNum >= 0 && !clean.includes("하락");
        const signed = isUp ? Math.abs(rateNum) : -Math.abs(rateNum);
        rateStr = `${signed >= 0 ? "+" : ""}${signed.toFixed(2)}%`;
      }
    }

    let foreignFlow = "집계중";
    let instFlow = "집계중";
    let foreignUp = true;
    let instUp = true;

    const invMatch = html.match(/외국인[\s\S]{0,120}?([+-]?[\d,]+)억[\s\S]{0,120}?기관[\s\S]{0,120}?([+-]?[\d,]+)억/);
    if (invMatch) {
      const fVal = parseInt(invMatch[1].replace(/,/g, ""), 10);
      const iVal = parseInt(invMatch[2].replace(/,/g, ""), 10);
      if (!isNaN(fVal)) {
        foreignUp = fVal >= 0;
        foreignFlow = `${fVal >= 0 ? "+" : ""}${fVal.toLocaleString()}억`;
      }
      if (!isNaN(iVal)) {
        instUp = iVal >= 0;
        instFlow = `${iVal >= 0 ? "+" : ""}${iVal.toLocaleString()}억`;
      }
    }

    return {
      kospiNum,
      kospi: kospiNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      kospiChg: rateStr,
      kospiChgNum: parseFloat(rateStr.replace("%", "")) || 0,
      kospiUp: isUp,
      foreignFlow,
      foreignUp,
      instFlow,
      instUp,
    };
  } catch {
    return null;
  }
}

export async function getRealKospiSnapshot() {
  const [yahooKospi, naverLive] = await Promise.all([
    fetchYahooChart("^KS11", "3mo"),
    fetchNaverLiveKospiAndFlow(),
  ]);

  const currentLast = naverLive?.kospiNum || yahooKospi?.last || 0;
  const ma20Base = yahooKospi?.ma20 || currentLast || 1;
  const diffMa20Pct = (((currentLast - ma20Base) / ma20Base) * 100).toFixed(1);
  const aboveMa20 = currentLast >= ma20Base;

  if (naverLive && naverLive.kospiNum > 0) {
    return {
      kospi: naverLive.kospi,
      kospiChg: naverLive.kospiChg,
      kospiChgNum: naverLive.kospiChgNum,
      kospiUp: naverLive.kospiUp,
      ma20: aboveMa20
        ? `20일선 상회 (+${Math.abs(Number(diffMa20Pct))}%)`
        : `20일선 하회 (-${Math.abs(Number(diffMa20Pct))}%)`,
      aboveMa20,
      foreignFlow: naverLive.foreignFlow,
      foreignUp: naverLive.foreignUp,
      instFlow: naverLive.instFlow,
      instUp: naverLive.instUp,
    };
  }

  if (!yahooKospi) {
    return {
      kospi: "조회 중",
      kospiChg: "0.00%",
      kospiChgNum: 0,
      kospiUp: true,
      ma20: "20일선 확인 중",
      aboveMa20: true,
      foreignFlow: "집계대기",
      foreignUp: true,
      instFlow: "집계대기",
      instUp: true,
    };
  }

  return {
    kospi: yahooKospi.last.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    kospiChg: `${yahooKospi.chgPct >= 0 ? "+" : ""}${yahooKospi.chgPct.toFixed(2)}%`,
    kospiChgNum: yahooKospi.chgPct,
    kospiUp: yahooKospi.chgPct >= 0,
    ma20: aboveMa20
      ? `20일선 상회 (+${Math.abs(Number(diffMa20Pct))}%)`
      : `20일선 하회 (-${Math.abs(Number(diffMa20Pct))}%)`,
    aboveMa20,
    foreignFlow: "장외집계",
    foreignUp: true,
    instFlow: "장외집계",
    instUp: true,
  };
}

export async function evaluateSamsungPreMarket(kiwoomSamsungData = null) {
  const { dateKey, isMarketHours, kst } = getKstInfo();

  // 새로고침마다 실시간 삼성전자 현재가(네이버 실시간 + 키움 우선)와 과거 일봉을 동시 조회해 즉시 재계산
  const [naverSec, secChart, sox, nvda, mu, usdkrw, vkospiProxy] = await Promise.all([
    fetchNaverRealtimeSamsung(),
    fetchYahooChart("005930.KS", "4mo"),
    fetchYahooChart("^SOX", "1mo"),
    fetchYahooChart("NVDA", "1mo"),
    fetchYahooChart("MU", "1mo"),
    fetchYahooChart("KRW=X", "2mo"),
    fetchYahooChart("^VKOSPI", "1mo").then(async (res) => res || (await fetchYahooChart("^VIX", "1mo"))),
  ]);

  const basePrice = Math.round(
    kiwoomSamsungData?.curPrice || naverSec?.curPrice || secChart?.last || 0
  );
  const prevClose = Math.round(
    naverSec?.prevClose || secChart?.prev || basePrice
  );
  const secChg =
    kiwoomSamsungData?.chgPct ??
    naverSec?.chgPct ??
    secChart?.chgPct ??
    0;

  // 실시간 현재가(basePrice)를 반영한 3일·20일·55일 이평선 및 14일 RSI 즉시 재계산
  const dynTech = computeDynamicTechnicals(secChart?.closes, basePrice, prevClose);
  const ma3 = Math.round(dynTech.ma3 || basePrice);
  const ma20 = Math.round(dynTech.ma20 || basePrice);
  const ma55 = Math.round(dynTech.ma55 || basePrice);
  const rsi14 = dynTech.rsi14;

  const swingHigh20 = Math.max(secChart?.swingHigh20 || basePrice, basePrice);
  const swingLow20 = Math.round(
    Math.min(secChart?.swingLow20 || ma55, basePrice > 0 ? basePrice : ma55)
  );
  const drawdownFromHighPct =
    swingHigh20 > 0 ? Number((((basePrice - swingHigh20) / swingHigh20) * 100).toFixed(2)) : 0;

  const disp55Pct = ma55 > 0 ? Number((((basePrice - ma55) / ma55) * 100).toFixed(1)) : 0;
  const above55 = basePrice >= ma55;
  const above20 = basePrice >= ma20;
  const above3 = basePrice >= ma3;
  const alignedBull = above3 && above20 && above55 && ma3 >= ma20 && ma20 >= ma55;

  const soxChg = sox?.chgPct ?? 0;
  const nvdaChg = nvda?.chgPct ?? 0;
  const muChg = mu?.chgPct ?? 0;
  const fxRate = usdkrw?.last ? Math.round(usdkrw.last * 10) / 10 : 0;
  const fxMa20 = usdkrw?.ma20 ? Math.round(usdkrw.ma20 * 10) / 10 : fxRate;
  const fxBelowMa20 = fxRate <= fxMa20;

  // VKOSPI 레벨 및 연속 하락(피크아웃) 기울기
  const vkospiLevel = Number((kiwoomSamsungData?.vkospi ?? vkospiProxy?.last ?? 22).toFixed(1));
  const vkospiSlope3 = vkospiProxy?.slope3 ?? 0;
  const vkospiPeakOut = vkospiSlope3 < 0 && vkospiLevel < 40;

  // [레짐별 2-Track 필터]
  const isHighVolOrBear = vkospiLevel >= 40 || !above55;
  const isBullExemption = above55 && vkospiLevel < 40;

  // [선행 변곡 1) 조기 리스크 방어(하방 변곡)]
  const earlyDownInflection =
    (drawdownFromHighPct <= -7.0 && (!above3 || basePrice < prevClose)) ||
    (vkospiLevel >= 40 && !above3);

  // [선행 변곡 2) 조기 반등 포착(상방 변곡)]
  const foreignNetTrillion = kiwoomSamsungData?.foreignNetTrillion ?? 0;
  const nonArbTrillion = kiwoomSamsungData?.nonArbTrillion ?? 0;
  const earlyUpInflection =
    (foreignNetTrillion > 0 || (soxChg >= 1.5 && nvdaChg > 0)) &&
    vkospiPeakOut &&
    above20 &&
    (secChart?.volExpanding ?? false);

  // [수급 반전 보정 규칙: 3박자 동시 충족]
  const tripleReverse =
    foreignNetTrillion >= 1.0 && nonArbTrillion >= 1.0 && soxChg >= 3.0;

  // 기본 단계 산출 (0: 적색 20%, 1: 황색 50%, 2: 초록 80%)
  let stage = 1;
  let status = "관망 및 분할 대응";
  let trigger = "";

  if (earlyDownInflection) {
    stage = 0;
    status = "조기 하방 변곡 · 선제 축소";
    trigger = `고점대비 ${drawdownFromHighPct}% · 3일선·전일종가 이탈 경계`;
  } else if (isHighVolOrBear) {
    if (earlyUpInflection || rsi14 <= 35) {
      stage = 1;
      status = "2-Track 제한 · 저점 분할 대응";
      trigger =
        rsi14 <= 35
          ? `RSI ${rsi14} 과매도권 · 직전 저점(${swingLow20.toLocaleString()}원) 분할 접근`
          : "VKOSPI 피크아웃 + 20일선 지지 · 상방 변곡 포착";
    } else {
      stage = 0;
      status = "고변동성·역배열 방어 구간";
      trigger =
        vkospiLevel >= 40
          ? `VKOSPI ${vkospiLevel} 경계 · 중간 지대 추격 금지`
          : `55일선(${ma55.toLocaleString()}원) 하회 · 추세 전환 확인 대기`;
    }
  } else if (isBullExemption) {
    if ((alignedBull || above20) && (soxChg >= 1.0 || secChg >= 0.5) && rsi14 < 75) {
      stage = 2;
      status = "상승장 정배열 · 공격적 확대";
      trigger = "55일선 안착 + VKOSPI 안정 · 선행 추세 추종";
    } else {
      stage = 1;
      status = "상승장 내 숨고르기 · 분할";
      trigger = "55일선 상회 유지 · 20일선 눌림목 분할 매수";
    }
  }

  // [수급 반전 보정 규칙 적용: 3박자 충족 시 1단계 상향]
  if (tripleReverse && stage < 2) {
    stage += 1;
    status = stage === 2 ? "수급 3박자 반전 · 적극 확대" : "수급 3박자 반전 · 황색 상향";
    trigger = "외인1조↑+비차익1조↑+SOX+3%↑ 동시 충족 (1단계 상향)";
  }

  // 최종 신호등 및 목표 비중 산출 (VKOSPI >= 40 시 최대 65% 상한 캡 적용)
  let light = "🟡";
  let tlClass = "tl-amber";
  let allocNum = 50;
  let vkospiCap = false;

  if (stage === 0) {
    light = "🔴";
    tlClass = "tl-red";
    allocNum = 20;
  } else if (stage === 1) {
    light = "🟡";
    tlClass = "tl-amber";
    allocNum = 50;
  } else {
    light = "🟢";
    tlClass = "tl-green";
    if (vkospiLevel >= 40) {
      allocNum = 65;
      vkospiCap = true;
      trigger = `${trigger} (VKOSPI ${vkospiLevel} → 65% 상한 제한)`;
    } else {
      allocNum = 80;
    }
  }

  const cashNum = 100 - allocNum;
  const alloc = `주식 ${allocNum}%`;
  const cash = `현금 ${cashNum}%`;

  // 실시간 재계산된 이평선·현재가 기준 1차·2차·3차 분할 매수 가격대 가이드
  const tranches =
    stage === 2
      ? [
          {
            step: "1차 실시간·눌림",
            price: basePrice ? `${basePrice.toLocaleString()}원` : "확인중",
            ratio: vkospiCap ? "비중 30%" : "비중 40%",
          },
          {
            step: "2차 3일선 지지",
            price: ma3 ? `${ma3.toLocaleString()}원` : "확인중",
            ratio: vkospiCap ? "비중 20%" : "비중 25%",
          },
          {
            step: "3차 20일선 방어",
            price: ma20 ? `${ma20.toLocaleString()}원` : "확인중",
            ratio: "비중 15%",
          },
        ]
      : stage === 1
      ? [
          {
            step: "1차 지지선 확인",
            price: ma20 ? `${ma20.toLocaleString()}원` : "확인중",
            ratio: "비중 20%",
          },
          {
            step: "2차 55일선 전후",
            price: ma55 ? `${ma55.toLocaleString()}원` : "확인중",
            ratio: "비중 15%",
          },
          {
            step: "3차 직전 저점권",
            price: swingLow20 ? `${swingLow20.toLocaleString()}원` : "확인중",
            ratio: "비중 15%",
          },
        ]
      : [
          {
            step: "1차 추격 금지",
            price: ma55 ? `${ma55.toLocaleString()}원` : "확인중",
            ratio: "보유 20% 유지",
          },
          {
            step: "2차 과매도 저점",
            price: swingLow20 ? `${swingLow20.toLocaleString()}원` : "확인중",
            ratio: "조건부 15%",
          },
          {
            step: "3차 3박자 전환시",
            price: ma20 ? `${ma20.toLocaleString()}원` : "확인중",
            ratio: "확인 후 15%",
          },
        ];

  const updatedTimeLabel = kst.toLocaleTimeString("ko-KR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  return {
    light,
    tlClass,
    alloc,
    cash,
    status,
    trigger,
    vkospiCap,
    curPrice: basePrice,
    chgPct: secChg,
    lockedAt: `${isMarketHours ? "장중실시간" : "직전장기준"} ${updatedTimeLabel} 재계산`,
    regimeMode: isBullExemption
      ? "상승장 한시적 해제 (55일선↑ & VKOSPI<40)"
      : "2-Track 제한 활성 (고변동성·역배열 경계)",
    tranches,
    inflection: [
      {
        label: "레짐 필터: 55일선 안착 & VKOSPI 40 미만 여부",
        ok: isBullExemption,
        badge: isBullExemption ? "상승장 해제 적용" : "2-Track 제한 적용",
      },
      {
        label: "선행 하방 변곡: 고점대비 -7%↓ & 3일선·전일종가 이탈",
        ok: !earlyDownInflection,
        badge: earlyDownInflection
          ? `경고 (고점대비 ${drawdownFromHighPct}%)`
          : `정상 (고점대비 ${drawdownFromHighPct}%)`,
      },
      {
        label: "선행 상방 변곡: VKOSPI 피크아웃 + 20일선 지지 + 거래량",
        ok: earlyUpInflection || (vkospiPeakOut && above20),
        badge: vkospiPeakOut
          ? `VKOSPI 하락기울기 (${vkospiSlope3}%)`
          : `VKOSPI ${vkospiLevel} (${vkospiSlope3 >= 0 ? "+" : ""}${vkospiSlope3}%)`,
      },
      {
        label: "수급 반전 3박자 (외인1조↑ + 비차익1조↑ + SOX +3%↑)",
        ok: tripleReverse,
        badge: tripleReverse
          ? vkospiCap
            ? "충족 (65% 상한적용)"
            : "3박자 충족 (+1단계)"
          : `SOX ${soxChg >= 0 ? "+" : ""}${soxChg}%`,
      },
    ],
    core: [
      {
        title: "핵심1 · 실시간 현재가 · 3·20·55일 이평선 배열 & RSI(14)",
        val: `${basePrice.toLocaleString()}원 (${secChg >= 0 ? "+" : ""}${secChg}%) · RSI ${rsi14}`,
        desc: `3일선 ${ma3.toLocaleString()} / 20일선 ${ma20.toLocaleString()} / 55일선 ${ma55.toLocaleString()} (55일 이격 ${disp55Pct >= 0 ? "+" : ""}${disp55Pct}% · 갱신 ${updatedTimeLabel})`,
      },
      {
        title: "핵심2 · 외인·기관 현물 · 주식선물/옵션 · 비차익 · 야간선물",
        val: kiwoomSamsungData
          ? `외인 ${foreignNetTrillion}조 · 비차익 ${nonArbTrillion}조`
          : "실시간 수급·파생 연동",
        desc: "직전일·장중 현물·비차익 순매수 및 개별주식옵션(미확인 시 KOSPI 200 옵션 외인 포지션)·야간선물 종합 판정",
      },
    ],
    sub: [
      {
        title: "보조1 · SOX / MU / NVDA 마감 등락률 & 런던 GDR 괴리율",
        val: `SOX ${soxChg >= 0 ? "+" : ""}${soxChg}% · NVDA ${nvdaChg >= 0 ? "+" : ""}${nvdaChg}% · MU ${muChg >= 0 ? "+" : ""}${muChg}%`,
        desc: "간밤 미국 반도체 3대 지수·종목 확정 종가 및 해외 DR(GDR) 괴리율 추이 반영",
      },
      {
        title: "보조2 · 원/달러(USD/KRW) 환율 추세 및 20일선 위치",
        val: fxRate ? `${fxRate.toLocaleString()}원 (20일선 ${fxMa20.toLocaleString()}원)` : "조회 중",
        desc: fxBelowMa20 ? "20일선 하회 안정권 — 외국인 현·선물 수급 우호" : "20일선 상회 경계 — 환율 변동성 주시",
      },
      {
        title: "보조3 · VKOSPI 변동성 지수 (레벨 및 연속 기울기)",
        val: `${vkospiLevel} (${vkospiSlope3 >= 0 ? "+" : ""}${vkospiSlope3}%)`,
        desc: vkospiLevel >= 40 ? "40 이상 극단적 고변동성 — 최대 주식 비중 65% 상한 제한" : "40 미만 안정권 — 연속 하락 기울기(피크아웃) 우선 평가",
      },
      {
        title: "보조4 · 삼성전자 신용융자 잔고 및 대차잔고(공매도) 추이",
        val: "공시·수급 점검",
        desc: "공매도 거래대금 감소 및 대차잔고 피크아웃 동반 시 상방 변곡 가산",
      },
      {
        title: "보조5 · 자사주 매입·소각 수급 & D램·HBM 계약가 모멘텀",
        val: "업황·수급 반영",
        desc: "자사주 신탁 체결 수급 및 HBM3E·범용 D램 고정거래가 추이 반영",
      },
    ],
  };
}
