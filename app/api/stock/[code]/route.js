import { NextResponse } from "next/server";
import { fetchStockInvestor1051, fetchStockProgram0778 } from "@/lib/kiwoom";

export const dynamic = "force-dynamic";

export async function GET(request, { params }) {
  const code = params.code;

  try {
    const [invRaw, progRaw] = await Promise.all([
      fetchStockInvestor1051(code).catch(() => null),
      fetchStockProgram0778(code).catch(() => null),
    ]);

    const invList = invRaw?.stk_invsr_orgn || invRaw?.output || [];
    const progList = progRaw?.stk_prm_trde_trnsn || progRaw?.output || [];

    if (invList.length > 0) {
      const t1051 = invList.slice(0, 4).map((r, idx) => ({
        time: `${idx + 1}차 집계`,
        f: `${Number(r.frgnr_invsr || 0) >= 0 ? "+" : ""}${Number(r.frgnr_invsr || 0).toLocaleString()}`,
        i: `${Number(r.orgn || 0) >= 0 ? "+" : ""}${Number(r.orgn || 0).toLocaleString()}`,
        t: `${Number(r.invtrust || 0) >= 0 ? "+" : ""}${Number(r.invtrust || 0).toLocaleString()}`,
        p: `${Number(r.prsn_fund || r.pension || 0) >= 0 ? "+" : ""}${Number(r.prsn_fund || r.pension || 0).toLocaleString()}`,
      }));

      const progSeries = progList.slice(0, 6).reverse().map((p) => Number(p.prm_netprps_amt || 0));
      const latestProg = progSeries[progSeries.length - 1] || 0;

      return NextResponse.json({
        source: "KIWOOM_LIVE",
        t1051,
        prog: progSeries.length ? progSeries : [10, 25, 40, 55, 70, 80],
        progText: `${latestProg >= 0 ? "+" : ""}${Math.round(latestProg / 100).toLocaleString()}억 (${latestProg >= 0 ? "순매수 유입" : "순매도 출회"})`,
        checks: [
          { k: "키움 1051 장중 투자자 수급 연동", v: "실시간 데이터 수신 완료", ok: true },
          { k: "키움 0778 프로그램 매매 추이", v: latestProg >= 0 ? "순매수 우위 유지" : "순매도 출회 경계", ok: latestProg >= 0 },
        ],
      });
    }
  } catch (e) {
    // Fallback below
  }

  return NextResponse.json({
    source: "SIMULATION",
    t1051: [
      { time: "1차 09:20", f: "+3,120", i: "+1,450", t: "+780", p: "+320" },
      { time: "2차 09:56", f: "+8,940", i: "+5,210", t: "+2,640", p: "+1,190" },
      { time: "3차 11:00", f: "+14,200", i: "+8,650", t: "+4,120", p: "+1,840" },
    ],
    prog: [15, 32, 48, 64, 78, 88],
    progText: "+295억 (순매수 유입 추세)",
    checks: [
      { k: "09:30 이후 거래대금 쏠림 (+4%↑)", v: "조건 충족", ok: true },
      { k: "09:56 기관 2차 잠정치 수급 유입", v: "투신·연기금 동반 매수", ok: true },
      { k: "전일 고가/종가 지지선 방어", v: "이탈 없이 눌림목 지지", ok: true },
    ],
  });
}
