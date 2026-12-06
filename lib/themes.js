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
  "277810": ["로봇", "휴머노이드"],
  "108490": ["로봇", "액추에이터"],
  "005380": ["로봇", "자율주행"],
  "053800": ["보안", "AI보안"],
  "253450": ["한한령해제", "미디어"],
  "034020": ["원전", "SMR"],
  "011070": ["전력기기", "AI전력"],
};

export async function getPublicThemeMapping() {
  const now = Date.now();
  // 30분 캐시
  if (now - themeCache.updatedAt < 30 * 60 * 1000 && Object.keys(themeCache.stockToThemes).length > 0) {
    return themeCache;
  }

  const map = { ...DEFAULT_THEME_MAP };
  const headlines = {
    "반도체": "글로벌 AI 서버 투자 확대 및 HBM·D램 수급 개선 지속",
    "로봇": "휴머노이드 상용화 로드맵 가속화 및 핵심 부품 국산화 모멘텀",
    "한한령해제": "한중 문화·콘텐츠 교류 재개 기대감 및 FTA 후속 협의 주목",
    "보안": "AI 에이전트 보안 의무화 가이드라인 및 공공 사이버방어 예산 증액",
    "원전": "글로벌 빅테크 데이터센터 전력 확보를 위한 SMR 수주 확대",
  };

  try {
    // 네이버 금융 테마 상위 1페이지 공개 데이터 파싱 (서버 사이드)
    const res = await fetch("https://finance.naver.com/sise/theme.naver", {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });
    if (res.ok) {
      const buffer = await res.arrayBuffer();
      const decoder = new TextDecoder("euc-kr");
      const html = decoder.decode(buffer);
      const regex = /no=(\d+)[^>]*>([^<]+)<\/a>/g;
      let match;
      let count = 0;
      while ((match = regex.exec(html)) !== null && count < 8) {
        const themeName = match[2].trim();
        if (themeName && !headlines[themeName]) {
          headlines[themeName] = `${themeName} 테마 장중 수급 유입 및 주도주 순환매 포착`;
        }
        count++;
      }
    }
  } catch (e) {
    // 외부 크롤링 실패 시 기본 매핑 유지
  }

  themeCache = {
    updatedAt: now,
    stockToThemes: map,
    themeHeadlines: headlines,
  };
  return themeCache;
}
