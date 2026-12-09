// 키움증권 실전 REST API 클라이언트 (https://api.kiwoom.com)
const KIWOOM_BASE_URL = process.env.KIWOOM_PROXY_URL || "https://api.kiwoom.com";

let cachedToken = null;
let tokenExpiresAt = 0;

export async function getKiwoomToken() {
  const appkey = process.env.KIWOOM_APP_KEY;
  const secretkey = process.env.KIWOOM_SECRET_KEY;

  if (!appkey || !secretkey) {
    throw new Error("키움 API 키 미설정");
  }

  const now = Date.now();
  if (cachedToken && now < tokenExpiresAt - 60000) {
    return cachedToken;
  }

  const res = await fetch(`${KIWOOM_BASE_URL}/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json;charset=UTF-8",
    },
    body: JSON.stringify({
      grant_type: "client_credentials",
      appkey,
      secretkey,
    }),
    cache: "no-store",
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`토큰거절(${res.status}): ${errText.slice(0, 60)}`);
  }

  const data = await res.json();
  if (data.return_code !== 0 && !data.token) {
    throw new Error(`인증실패: ${data.return_msg || "IP/키 확인필요"}`);
  }

  cachedToken = data.token;
  tokenExpiresAt = now + 23 * 60 * 60 * 1000;
  return cachedToken;
}

export async function callKiwoomTR(apiId, endpoint, bodyPayload) {
  const token = await getKiwoomToken();

  const res = await fetch(`${KIWOOM_BASE_URL}${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json;charset=UTF-8",
      authorization: `Bearer ${token}`,
      "api-id": apiId,
      "cont-yn": "N",
      "next-key": "",
    },
    body: JSON.stringify(bodyPayload),
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`TR오류(${res.status}_${apiId})`);
  }

  const json = await res.json();
  if (json.return_code && json.return_code !== 0) {
    throw new Error(`TR거절: ${json.return_msg || apiId}`);
  }
  return json;
}

export async function fetchTopTradingValue() {
  const raw = await callKiwoomTR("ka10032", "/api/dostk/rkinfo", {
    mrkt_tp: "000",
    mang_stk_incls: "0",
    stex_tp: "1",
  });
  return raw.trde_prica_upper || raw.tdy_trde_prica_upper || raw.output || [];
}

export async function fetchMarketRegime() {
  return await callKiwoomTR("ka20001", "/api/dostk/sect", {
    mrkt_tp: "0",
    inds_cd: "001",
  });
}

export async function fetchStockInvestor1051(stkCd) {
  return await callKiwoomTR("ka10059", "/api/dostk/stkinfo", {
    dt: new Date().toISOString().slice(0, 10).replace(/-/g, ""),
    stk_cd: stkCd,
    amt_qty_tp: "1",
    trde_tp: "0",
    unit_tp: "1",
  });
}

export async function fetchStockProgram0778(stkCd) {
  return await callKiwoomTR("ka90004", "/api/dostk/stkinfo", {
    dt: new Date().toISOString().slice(0, 10).replace(/-/g, ""),
    stk_cd: stkCd,
  });
}
