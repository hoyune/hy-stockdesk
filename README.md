# HY StockDesk — Vercel 배포 및 키움 실전 REST API 연동 가이드

## 1. GitHub 업로드
1. GitHub(https://github.com) 로그인 후 `New repository` 클릭
2. 저장소 이름: `hy-stockdesk` / 공개 여부: **Private(비공개)** 선택 후 생성
3. 압축을 푼 폴더 안의 모든 파일(`app`, `lib`, `package.json`, `next.config.mjs` 등)을 저장소에 업로드

## 2. Vercel 배포 및 키 입력
1. Vercel(https://vercel.com) 로그인(`Continue with GitHub`)
2. `Add New... -> Project` 클릭 후 `hy-stockdesk` 저장소 `Import`
3. 배포 버튼(`Deploy`)을 누르기 전 **`Environment Variables`** 섹션을 열어 아래 2개 항목 추가:
   - Name: `KIWOOM_APP_KEY` / Value: `키움에서 발급받은 App Key`
   - Name: `KIWOOM_SECRET_KEY` / Value: `키움에서 발급받은 Secret Key`
4. `Deploy` 클릭 -> 약 1~2분 후 생성되는 `https://hy-stockdesk-xxx.vercel.app` 주소로 스마트폰 접속

## 3. 장 외 시간 / IP 미등록 시 자동 안전장치
- 주말·공휴일·장 마감 후 또는 Vercel 유동 IP가 키움 허용 IP에 아직 등록되지 않은 경우, 상단 배지에 `[SIMULATION / FALLBACK]` 표시와 함께 시뮬레이션 데이터가 자동 표시되므로 화면이 절대 멈추지 않습니다.
- 실전 장중 스마트폰 실시간 조회를 위해 고정 IP 프록시를 연결하실 때는 키움 REST API 포털(`[API 관리 -> 허용 IP 추가]`)에 프록시 IP를 등록해 주세요.
