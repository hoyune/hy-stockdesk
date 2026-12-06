// 공개 테마 데이터 자동 수집 및 종목 매핑 유틸리티
let themeCache = {
  updatedAt: 0,
  stockToThemes: {},
  themeHeadlines: {},
};

const DEFAULT_THEME_MAP = {
  "005930": ["반도체", "HBM", "AI반도체"],
  "000660": ["반도체", "HBM", "AI반도체"],
  "009150": ["반도체", "AI기판", "로봇카메라"],
  "042700": ["반도체", "HBM장비"],
  "000990": ["반도체", "파운드리"],
  "277810": ["로봇", "휴머노이드"],
  "108490": ["로봇", "액추에이터"],
  "005380": ["로봇", "자율주행"],
  "053800": ["보안", "AI보안"],
  "253450": ["한한령해제", "미디어"],
  "034020": ["원전", "SMR"],
  "011070": ["전력기기", "AI전력"],
  "267260": ["전력기기", "변압기"],
  "010120": ["전력기기", "초고압변압기"],
  "012450": ["방산·우주", "K방산"],
  "079550": ["방산·우주", "유도무기"],
  "064350": ["방산·철도", "K방산"],
  "068270": ["바이오", "시밀러"],
  "196170": ["바이오", "ADC·플랫폼"],
};

export async function getPublicThemeMapping() {
  const now = Date.now();
  if (now - themeCache.updatedAt < 30 * 60 * 1000 && Object.keys(themeCache.stockToThemes).length > 20) {
    return themeCache;
  }

  const map = {};
  Object.entries(DEFAULT_THEME_MAP).forEach(([k, v]) => {
    map[k] = [...v];
  });

  const headlines = {
    "반도체": "글로벌 AI 서버 투자 확대 및 HBM·D램 수급 개선 지속",
    "로봇": "휴머노이드 상용화 로드맵 가속화 및 핵심 부품 국산화 모멘텀",
    "한한령해제": "한중 문화·콘텐츠 교류 재개 기대감 및 FTA 후속 협의 주목",
    "보안": "AI 에이전트 보안 의무화 가이드라인 및 공공 사이버방어 예산 증액",
    "원전": "글로벌 빅테크 데이터센터 전력 확보를 위한 SMR 수주 확대",
    "전력기기": "북미 AI 데이터센터 전력망 교체 수요 및 초고압 변압기 수주 호조",
    "방산·우주": "글로벌 지정학 리스크 지속 및 K-방산 수출 잔고 확대",
    "바이오": "글로벌 기술이전 기대감 및 금리 안정에 따른 성장주 수급 유입",
    "전일상위수급": "직전 정규장 거래대금 상위 및 단기 탄력 수급 집중 종목군",
  };

  try {
    const res = await fetch("https://finance.naver.com/sise/theme.naver", {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (res.ok) {
      const buffer = await res.arrayBuffer();
      const decoder = new TextDecoder("euc-kr");
      const html = decoder.decode(buffer);
      const regex = /no=(\d+)[^>]*>([^<]+)<\/a>/g;
      const topThemes = [];
      let match;

      while ((match = regex.exec(html)) !== null && topThemes.length < 12) {
        const themeNo = match[1];
        const themeName = match[2].trim();
        if (themeName && !topThemes.some((t) => t.no === themeNo)) {
          topThemes.push({ no: themeNo, name: themeName });
          if (!headlines[themeName]) {
            headlines[themeName] = `${themeName} 테마 수급 유입 및 주도주 순환매 포착`;
          }
        }
      }

      // 상위 10개 실제 테마의 구성 종목 코드를 함께 매핑
      await Promise.all(
        topThemes.slice(0, 10).map(async (th) => {
          try {
            const tRes = await fetch(
              `https://finance.naver.com/sise/sise_group_detail.naver?type=theme&no=${th.no}`,
              { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store" }
            );
            if (!tRes.ok) return;
            const tBuf = await tRes.arrayBuffer();
            const tHtml = new TextDecoder("euc-kr").decode(tBuf);
            const codeRegex = /code=(\d{6})/g;
            let cMatch;
            while ((cMatch = codeRegex.exec(tHtml)) !== null) {
              const code = cMatch[1];
              if (!map[code]) map[code] = [];
              if (!map[code].includes(th.name) && map[code].length < 3) {
                map[code].push(th.name);
              }
            }
          } catch {
            // 개별 테마 상세 실패 무시
          }
        })
      );
    }
  } catch {
    // 외부 크롤링 실패 시 기본 매핑 유지
  }

  themeCache = {
    updatedAt: now,
    stockToThemes: map,
    themeHeadlines: headlines,
  };
  return themeCache;
}
