// 삼성전자(005930) 장중 실시간 실행 포지션 판정 엔진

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

// 실시간 현재가를 반영해 이평선(3·5·20·55일)과 14일 RSI를 즉시 재계산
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
    aboveMa
