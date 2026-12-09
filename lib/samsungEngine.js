// 삼성전자(005930) 장중 실시간 실행 포지션 판정 엔진 & KOSPI 실시간/마감 수급 수집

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
  const isOpeningNoise = isMarketHours && hhmm >= 900 && hhmm < 930;
  const isClosingConfirm = isMarketHours && hhmm >= 1430 && hhmm <= 1520;
  return {
    kst,
    dateKey: `${y}-${m}-${d}`,
    hhmm,
    isMarketHours,
    isOpeningNoise,
    isClosingConfirm,
  };
}

// 네이버 금융에서 삼성전자(005930) 실시간 현재가·전일종가·시가·고가·저가·거래량 수집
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

    const extractField = (label) => {
      const re = new RegExp(`${label}[\\s\\S]{0,140}?<span class="blind">([\\d,]+)<\\/span>`);
      const m = html.match(re);
      return m ? parseInt(m[1].replace(/,/g, ""), 10) : 0;
    };

    const prevClose = extractField("전일") || curPrice;
    const openPrice = extractField("시가") || curPrice;
    const highPrice = extractField("고가") || Math.max(curPrice, openPrice);
    const lowPrice = extractField("저가") || Math.min(curPrice, openPrice);
    const volume = extractField("거래량") || 0;

    const chgPct = prevClose > 0 ? Number((((curPrice - prevClose) / prevClose) * 100).toFixed(2)) : 0;

    return {
      curPrice,
      prevClose,
      openPrice,
      highPrice,
      lowPrice,
      volume,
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
      ma5: calcMA(5),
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

function computeDynamicTechnicals(closes, livePrice, prevFallback) {
  if (!closes || closes.length === 0) {
    return {
      ma3: livePrice,
      ma5: livePrice,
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
    ma5: calcMA(5),
    ma20: calcMA(20),
    ma55: calcMA(55),
    rsi14,
  };
}

// 1순위: 네이버 모바일 증권 KOSPI API (지수 + 외인/기관 순매수 JSON 직접 제공)
async function fetchNaverMobileKospiJson() {
  try {
    const [basicRes, trendRes] = await Promise.all([
      fetch("https://m.stock.naver.com/api/index/KOSPI/basic", {
        headers: {
          "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
          Referer: "https://m.stock.naver.com/",
        },
        cache: "no-store",
      }),
      fetch("https://m.stock.naver.com/api/index/KOSPI/trend", {
        headers: {
          "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
          Referer: "https://m.stock.naver.com/",
        },
        cache: "no-store",
      }).catch(() => null),
    ]);

    if (!basicRes.ok) return null;
    const basic = await basicRes.json();
    const kospiNum = parseFloat(String(basic?.closePrice || "0").replace(/,/g, ""));
    if (!kospiNum || isNaN(kospiNum)) return null;

    const rateNum = parseFloat(String(basic?.fluctuationsRatio || "0").replace(/[+%]/g, "")) || 0;
    const isUp = rateNum >= 0 && basic?.compareToPreviousPrice?.code !== "5";
    const signedRate = isUp ? Math.abs(rateNum) : -Math.abs(rateNum);
    const rateStr = `${signedRate >= 0 ? "+" : ""}${signedRate.toFixed(2)}%`;

    let foreignFlow = null;
    let instFlow = null;
    let foreignUp = true;
    let instUp = true;

    // basic 또는 trend 응답에서 외인·기관 순매수(억원) 파싱
    const trendJson = trendRes && trendRes.ok ? await trendRes.json().catch(() => null) : null;
    const fRaw =
      trendJson?.foreignValue ??
      basic?.foreignValue ??
      trendJson?.bizdateTrend?.[0]?.foreignValue;
    const iRaw =
      trendJson?.institutionalValue ??
      basic?.institutionalValue ??
      trendJson?.bizdateTrend?.[0]?.institutionalValue;

    const parseEok = (val) => {
      if (val == null) return null;
      const cleaned = String(val).replace(/[,억\s+]/g, "");
      const num = parseInt(cleaned, 10);
      return isNaN(num) ? null : num;
    };

    const fVal = parseEok(fRaw);
    const iVal = parseEok(iRaw);

    if (fVal !== null) {
      foreignUp = fVal >= 0;
      foreignFlow = `${fVal >= 0 ? "+" : ""}${fVal.toLocaleString()}억`;
    }
    if (iVal !== null) {
      instUp = iVal >= 0;
      instFlow = `${iVal >= 0 ? "+" : ""}${iVal.toLocaleString()}억`;
    }

    return {
      kospiNum,
      kospi: kospiNum.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      kospiChg: rateStr,
      kospiChgNum: signedRate,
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

// 2순위 백업: 네이버 PC 지수 페이지에서 지수 및 투자자별 매매동향 파싱
export async function fetchNaverLiveKospiAndFlow() {
  const mobileData = await fetchNaverMobileKospiJson();
  if (mobileData && mobileData.foreignFlow && mobileData.instFlow) {
    return mobileData;
  }

  try {
    const res = await fetch("https://finance.naver.com/sise/sise_index.naver?code=KOSPI", {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (!res.ok) return mobileData;
    const buffer = await res.arrayBuffer();
    const html = new TextDecoder("euc-kr").decode(buffer);

    let kospiNum = mobileData?.kospiNum || 0;
    let rateStr = mobileData?.kospiChg || "0.00%";
    let isUp = mobileData?.kospiUp ?? true;

    if (!kospiNum) {
      const nowValMatch = html.match(/id="now_value"[^>]*>([\d,.]+)<\/em>/);
      const changeValMatch = html.match(/id="change_value_and_rate"[^>]*>([\s\S]*?)<\/span>/);
      if (nowValMatch) {
        kospiNum = parseFloat(nowValMatch[1].replace(/,/g, ""));
      }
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
    }

    if (!kospiNum) return mobileData;

    let foreignFlow = mobileData?.foreignFlow || "집계중";
    let instFlow = mobileData?.instFlow || "집계중";
    let foreignUp = mobileData?.foreignUp ?? true;
    let instUp = mobileData?.instUp ?? true;

    const invMatch = html.match(/외국인[\s\S]{0,200}?([+-]?[\d,]+)억[\s\S]{0,200}?기관[\s\S]{0,200}?([+-]?[\d,]+)억/);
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
    return mobileData;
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
      foreignFlow: naverLive.foreignFlow || "집계중",
      foreignUp: naverLive.foreignUp ?? true,
      instFlow: naverLive.instFlow || "집계중",
      instUp: naverLive.instUp ?? true,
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
      foreignFlow: "집계중",
      foreignUp: true,
      instFlow: "집계중",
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
    foreignFlow: "집계중",
    foreignUp: true,
    instFlow: "집계중",
    instUp: true,
  };
}

export async function evaluateSamsungPreMarket(kiwoomSamsungData = null) {
  const { isMarketHours, isOpeningNoise, isClosingConfirm, kst } = getKstInfo();

  const [naverSec, secChart, sox, nvda, mu, nqFut, usdkrw, vkospiProxy] = await Promise.all([
    fetchNaverRealtimeSamsung(),
    fetchYahooChart("005930.KS", "4mo"),
    fetchYahooChart("^SOX", "1mo"),
    fetchYahooChart("NVDA", "1mo"),
    fetchYahooChart("MU", "1mo"),
    fetchYahooChart("NQ=F", "5d"),
    fetchYahooChart("KRW=X", "2mo"),
    fetchYahooChart("^VKOSPI", "1mo").then(async (res) => res || (await fetchYahooChart("^VIX", "1mo"))),
  ]);

  const basePrice = Math.round(
    kiwoomSamsungData?.curPrice || naverSec?.curPrice || secChart?.last || 0
  );
  const prevClose = Math.round(naverSec?.prevClose || secChart?.prev || basePrice);
  const openPrice = Math.round(kiwoomSamsungData?.openPrice || naverSec?.openPrice || prevClose);
  const highPrice = Math.round(
    Math.max(kiwoomSamsungData?.highPrice || naverSec?.highPrice || basePrice, basePrice, openPrice)
  );
  const lowPrice = Math.round(
    Math.min(kiwoomSamsungData?.lowPrice || naverSec?.lowPrice || basePrice, basePrice, openPrice)
  );
  const secChg =
    kiwoomSamsungData?.chgPct ?? naverSec?.chgPct ?? secChart?.chgPct ?? 0;

  const dynTech = computeDynamicTechnicals(secChart?.closes, basePrice, prevClose);
  const ma3 = Math.round(dynTech.ma3 || basePrice);
  const ma5 = Math.round(dynTech.ma5 || basePrice);
  const ma20 = Math.round(dynTech.ma20 || basePrice);
  const ma55 = Math.round(dynTech.ma55 || basePrice);
  const rsi14 = dynTech.rsi14;

  const swingHigh20 = Math.max(secChart?.swingHigh20 || basePrice, highPrice);
  const swingLow20 = Math.round(
    Math.min(secChart?.swingLow20 || ma55, lowPrice > 0 ? lowPrice : ma55)
  );
  const drawdownFromHighPct =
    swingHigh20 > 0 ? Number((((basePrice - swingHigh20) / swingHigh20) * 100).toFixed(2)) : 0;

  const disp55Pct = ma55 > 0 ? Number((((basePrice - ma55) / ma55) * 100).toFixed(1)) : 0;
  const above55 = basePrice >= ma55;
  const above20 = basePrice >= ma20;
  const above5 = basePrice >= ma5;
  const above3 = basePrice >= ma3;
  const aboveOpen = basePrice >= openPrice;
  const abovePrevClose = basePrice >= prevClose;
  const alignedBull = above3 && above5 && above20 && above55 && ma3 >= ma5 && ma5 >= ma20 && ma20 >= ma55;

  const soxChg = sox?.chgPct ?? 0;
  const nvdaChg = nvda?.chgPct ?? 0;
  const muChg = mu?.chgPct ?? 0;
  const nqChg = nqFut?.chgPct ?? 0;
  const fxRate = usdkrw?.last ? Math.round(usdkrw.last * 10) / 10 : 0;
  const fxMa20 = usdkrw?.ma20 ? Math.round(usdkrw.ma20 * 10) / 10 : fxRate;
  const fxBelowMa20 = fxRate <= fxMa20;

  const vkospiLevel = Number((kiwoomSamsungData?.vkospi ?? vkospiProxy?.last ?? 22).toFixed(1));
  const vkospiSlope3 = vkospiProxy?.slope3 ?? 0;
  const vkospiRising = vkospiSlope3 > 0;
  const volRatioPct = secChart?.volRatioPct ?? 100;
  const volExpanding = secChart?.volExpanding ?? false;

  const isHighVolOrBear = vkospiLevel >= 40 || !above55;
  const isBullExemption = above55 && vkospiLevel < 40;

  const triplePriceBreak = !above3 && !abovePrevClose && !aboveOpen;
  const foreignNetTrillion = kiwoomSamsungData?.foreignNetTrillion ?? 0;
  const instNetTrillion = kiwoomSamsungData?.instNetTrillion ?? 0;
  const nonArbTrillion = kiwoomSamsungData?.nonArbTrillion ?? 0;
  const dualSellingWithVolSpike =
    foreignNetTrillion < 0 && instNetTrillion < 0 && (vkospiRising || vkospiLevel >= 40);

  const earlyDownInflection =
    (drawdownFromHighPct <= -7.0 && triplePriceBreak) ||
    dualSellingWithVolSpike ||
    (vkospiLevel >= 40 && !above3);

  const intradayMomentumBreak = aboveOpen && above3 && (volExpanding || volRatioPct >= 100);
  const supplyTurning =
    foreignNetTrillion > 0 ||
    nonArbTrillion > 0 ||
    (soxChg >= 1.5 && nvdaChg > 0 && nqChg >= 0);

  const earlyUpInflection = intradayMomentumBreak && supplyTurning;

  const prevTripleReverse =
    foreignNetTrillion >= 1.0 && nonArbTrillion >= 1.0 && soxChg >= 3.0;
  const intradayTripleReverse =
    foreignNetTrillion > 0 && nonArbTrillion > 0 && above3 && abovePrevClose;
  const tripleReverse = prevTripleReverse || intradayTripleReverse;

  let stage = 1;
  let status = "관망 및 분할 대응";
  let trigger = "";

  if (earlyDownInflection) {
    stage = 0;
    status = "장중 하방 변곡 · 즉시 축소";
    trigger = `고점대비 ${drawdownFromHighPct}% · 3일선·전일종가·시가 이탈 경계`;
  } else if (isHighVolOrBear) {
    if (earlyUpInflection || rsi14 <= 35) {
      stage = 1;
      status = isOpeningNoise
        ? "장초반 탐색 · 종가안착 대기"
        : "2-Track 제한 · 분할 대응";
      trigger =
        rsi14 <= 35
          ? `RSI ${rsi14} 과매도권 · 직전 저점(${swingLow20.toLocaleString()}원) 분할`
          : isOpeningNoise
          ? "09:00~09:30 노이즈 구간 · 1차 소액 탐색만 허용"
          : "시가·3일선 돌파 + 수급 전환 · 14:30~15:20 안착 확인";
    } else {
      stage = 0;
      status = "고변동성·역배열 방어 구간";
      trigger =
        vkospiLevel >= 40
          ? `VKOSPI ${vkospiLevel} 경계 · 반등 추격 금지`
          : `55일선(${ma55.toLocaleString()}원) 하회 · 추세 전환 확인 대기`;
    }
  } else if (isBullExemption) {
    if ((alignedBull || (above5 && above20)) && (soxChg >= 1.0 || secChg >= 0.5 || nqChg >= 0.5) && rsi14 < 75) {
      stage = isOpeningNoise ? 1 : 2;
      status = isOpeningNoise
        ? "상승장 장초반 · 1차 탐색"
        : "상승장 정배열 · 공격적 확대";
      trigger = isOpeningNoise
        ? "09:00~09:30 노이즈 구간 · 소액 탐색 후 안착 시 확대"
        : "55일선 안착 + VKOSPI 안정 · 장중 추세 추종";
    } else {
      stage = 1;
      status = "상승장 숨고르기 · 분할 대응";
      trigger = "55일선 상회 유지 · 5일·20일선 눌림목 분할 매수";
    }
  }

  if (tripleReverse && stage < 2 && !isOpeningNoise) {
    stage += 1;
    status = stage === 2 ? "수급 3박자 반전 · 적극 확대" : "수급 3박자 반전 · 황색 상향";
    trigger = prevTripleReverse
      ? "외인1조↑+비차익1조↑+SOX+3%↑ 충족 (1단계 상향)"
      : "장중 외인+비차익 순유입 & 3일선·전일종가 돌파 (+1단계)";
  }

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

  const actionGuide =
    stage === 2
      ? {
          nowAction: isClosingConfirm
            ? `종가 안착 확인 구간 — ${basePrice.toLocaleString()}원 전후 목표 비중(${allocNum}%) 완성`
            : `시가(${openPrice.toLocaleString()}원)·3일선(${ma3.toLocaleString()}원) 지지 확인 시 눌림목 분할 확대`,
          closingCheck: `15:00~15:20 종가 기준 3일선(${ma3.toLocaleString()}원) 상회 유지 & 외국인·비차익 순매수 지속 여부 확인`,
        }
      : stage === 1
      ? {
          nowAction: isOpeningNoise
            ? `09:30 이전 노이즈 구간 — 1차 소액 탐색만 실행하고 추격 매수 자제`
            : `관망 및 분할 대응(${alloc}) — 5일선(${ma5.toLocaleString()}원)·20일선(${ma20.toLocaleString()}원) 지지선 분할 매수`,
          closingCheck: `14:30~15:20 사이 3일선(${ma3.toLocaleString()}원)·전일종가(${prevClose.toLocaleString()}원) 동시 안착 + 비차익 순유입 시 🟢 80% 상향`,
        }
      : {
          nowAction: `즉시 리스크 방어(${alloc} : ${cash}) — 반등 추격 금지, 과매도 직전 저점(${swingLow20.toLocaleString()}원)에서만 소액 분할 대기`,
          closingCheck: `14:30~15:20 당일 시가(${openPrice.toLocaleString()}원)·3일선(${ma3.toLocaleString()}원) 돌파 및 외국인 순매수 전환 확인 시 🟡 50% 복귀`,
        };

  const tranches =
    stage === 2
      ? [
          {
            step: "1차 장중·눌림",
            price: basePrice ? `${basePrice.toLocaleString()}원` : "확인중",
            ratio: vkospiCap ? "비중 30%" : "비중 40%",
          },
          {
            step: "2차 3일선 지지",
            price: ma3 ? `${ma3.toLocaleString()}원` : "확인중",
            ratio: vkospiCap ? "비중 20%" : "비중 25%",
          },
          {
            step: "3차 5일선 방어",
            price: ma5 ? `${ma5.toLocaleString()}원` : "확인중",
            ratio: "비중 15%",
          },
        ]
      : stage === 1
      ? [
          {
            step: "1차 5일선 지지",
            price: ma5 ? `${ma5.toLocaleString()}원` : "확인중",
            ratio: "비중 20%",
          },
          {
            step: "2차 20일선 눌림",
            price: ma20 ? `${ma20.toLocaleString()}원` : "확인중",
            ratio: "비중 15%",
          },
          {
            step: "3차 55일선 방어",
            price: ma55 ? `${ma55.toLocaleString()}원` : "확인중",
            ratio: "비중 15%",
          },
        ]
      : [
          {
            step: "1차 추격 금지",
            price: ma55 ? `${ma55.toLocaleString()}원` : "확인중",
            ratio: "보유 20% 방어",
          },
          {
            step: "2차 과매도 저점",
            price: swingLow20 ? `${swingLow20.toLocaleString()}원` : "확인중",
            ratio: "조건부 15%",
          },
          {
            step: "3차 3박자 전환시",
            price: ma3 ? `${ma3.toLocaleString()}원` : "확인중",
            ratio: "안착 후 15%",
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
    prevClose,
    openPrice,
    highPrice,
    lowPrice,
    chgPct: secChg,
    lockedAt: `${isMarketHours ? "장중잠정" : "직전장기준"} ${updatedTimeLabel} 판정`,
    regimeMode: isBullExemption
      ? "상승장 한시적 해제 (55일선↑ & VKOSPI<40)"
      : "2-Track 제한 활성 (고변동성·역배열 경계)",
    actionGuide,
    tranches,
    inflection: [
      {
        label: "레짐 필터: 55일선 안착 & VKOSPI 40 미만 여부",
        ok: isBullExemption,
        badge: isBullExemption ? "상승장 해제 적용" : "2-Track 제한 적용",
      },
      {
        label: "1) 장중 하방 변곡: 고점 -7%↓ & 3일선·전일종가·시가 이탈",
        ok: !earlyDownInflection,
        badge: earlyDownInflection
          ? `하방경고 (고점대비 ${drawdownFromHighPct}%)`
          : `정상 (고점대비 ${drawdownFromHighPct}%)`,
      },
      {
        label: "2) 장중 상방 변곡: 시가·3일선 돌파 + 거래량 + 수급 전환",
        ok: earlyUpInflection || (aboveOpen && above3),
        badge: aboveOpen && above3
          ? `시가·3일선 상회 (거래비율 ${volRatioPct}%)`
          : `시가(${openPrice.toLocaleString()})·3일선(${ma3.toLocaleString()}) 체크`,
      },
      {
        label: "3) 수급 반전 3박자 (외인+비차익 순유입 & 3일선·전일종가 돌파)",
        ok: tripleReverse,
        badge: tripleReverse
          ? vkospiCap
            ? "충족 (65% 상한적용)"
            : "3박자 충족 (+1단계)"
          : `SOX ${soxChg >= 0 ? "+" : ""}${soxChg}% · NQ선물 ${nqChg >= 0 ? "+" : ""}${nqChg}%`,
      },
    ],
    core: [
      {
        title: "지표1 · 장중 가격·이평선(3·5·20·55일) & 고점대비 낙폭",
        val: `${basePrice.toLocaleString()}원 (${secChg >= 0 ? "+" : ""}${secChg}%) · RSI ${rsi14}`,
        desc: `시가 ${openPrice.toLocaleString()} / 고가 ${highPrice.toLocaleString()} / 저가 ${lowPrice.toLocaleString()} · 3일 ${ma3.toLocaleString()} / 5일 ${ma5.toLocaleString()} / 20일 ${ma20.toLocaleString()} / 55일 ${ma55.toLocaleString()} (55일 이격 ${disp55Pct >= 0 ? "+" : ""}${disp55Pct}% · 고점대비 ${drawdownFromHighPct}%)`,
      },
      {
        title: "지표2 · 장중 잠정 수급 (외인·기관·기타법인 자사주·비차익·선물)",
        val: kiwoomSamsungData && (kiwoomSamsungData.foreignNetTrillion !== 0 || kiwoomSamsungData.nonArbTrillion !== 0)
          ? `외인 ${foreignNetTrillion}조 · 비차익 ${nonArbTrillion}조`
          : `전일동시간 거래비율 ${volRatioPct}%`,
        desc: "외인·기관·기타법인(자사주) 현물 잠정치, 프로그램 비차익, KOSPI 200 선물 외국인 포지션 및 SK하이닉스·비반도체 순환매 연동",
      },
    ],
    sub: [
      {
        title: "대외1 · 간밤 SOX / MU / NVDA & 장중 나스닥100 선물 실시간",
        val: `NQ선물 ${nqChg >= 0 ? "+" : ""}${nqChg}% · SOX ${soxChg >= 0 ? "+" : ""}${soxChg}% · NVDA ${nvdaChg >= 0 ? "+" : ""}${nvdaChg}% · MU ${muChg >= 0 ? "+" : ""}${muChg}%`,
        desc: "간밤 미국 반도체 3대 지수·종목 확정 종가 및 현재 장중 나스닥100 선물(NQ=F) 방향성 실시간 반영",
      },
      {
        title: "대외2 · 원/달러(USD/KRW) 환율 장중 방향성 및 20일선 위치",
        val: fxRate ? `${fxRate.toLocaleString()}원 (20일선 ${fxMa20.toLocaleString()}원)` : "조회 중",
        desc: fxBelowMa20 ? "20일선 하회 안정권 — 외국인 현·선물 순매수 유입 우호" : "20일선 상회 경계 — 환율 상승 압력 및 외국인 수급 이탈 주시",
      },
      {
        title: "대외3 · VKOSPI 변동성 지수 레벨 및 장중 추이",
        val: `${vkospiLevel} (${vkospiSlope3 >= 0 ? "+" : ""}${vkospiSlope3}%)`,
        desc: vkospiLevel >= 40 ? "40 이상 극단적 고변동성 — 2-Track 필터 활성 및 주식 비중 최대 65% 상한" : "40 미만 안정권 — 재급등 여부 및 연속 하락 기울기(피크아웃) 점검",
      },
    ],
  };
}
