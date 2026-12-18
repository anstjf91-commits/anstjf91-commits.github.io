#!/usr/bin/env bash
# GitHub 저장소가 준비된 뒤 이 스크립트를 실행하면
# push → GitHub Pages 빌드 대기 → 공개 URL·이미지 HTTP 확인까지 한 번에 진행합니다.
set -euo pipefail
cd "$(dirname "$0")"

REPO="anstjf91-commits/anstjf91-commits.github.io"
SITE="https://anstjf91-commits.github.io"

echo "[1/6] 원격 저장소 확인: $REPO"
for i in $(seq 1 60); do
  if gh api "repos/$REPO" >/dev/null 2>&1; then break; fi
  sleep 5
done
gh api "repos/$REPO" --jq '"저장소 확인: " + .full_name + " (default_branch=" + .default_branch + ", private=" + (.private|tostring) + ")"'

echo "[2/6] git remote 연결 및 push"
git remote remove origin >/dev/null 2>&1 || true
git remote add origin "https://github.com/$REPO.git"
# 사용자가 README를 체크해 원격에 커밋이 있는 경우: 원격 이력을 부모로 병합하되 파일은 이 저장소의 것으로 유지
if git fetch origin main >/dev/null 2>&1 && git rev-parse --verify origin/main >/dev/null 2>&1; then
  if ! git merge-base --is-ancestor origin/main HEAD 2>/dev/null; then
    git merge -s ours --allow-unrelated-histories -m "chore: initialize GitHub Pages blog" origin/main >/dev/null
  fi
fi
git push -u origin main
git log --oneline -3

echo "[3/6] GitHub Pages 상태 (활성화 전이면 자동 활성화 대기)"
for i in $(seq 1 12); do
  if gh api "repos/$REPO/pages" >/dev/null 2>&1; then break; fi
  sleep 10
done
gh api "repos/$REPO/pages" --jq '{status, html_url, branch: .source.branch, path: .source.path}' 2>&1 || echo "  (pages API를 읽을 권한이 없음 — 자동 활성화 여부를 URL 응답으로 확인)"

echo "[4/6] GitHub Pages 빌드 완료 대기 (최대 8분)"
for i in $(seq 1 48); do
  STATUS=$(gh api "repos/$REPO/pages" --jq '.status' 2>/dev/null || echo "unknown")
  echo "  시도 $i/48 — pages status: $STATUS"
  if [ "$STATUS" = "built" ]; then break; fi
  sleep 10
done

echo "[5/6] 공개 URL 확인"
PATHS=(
  "/"
  "/2026/12/18/gotohira-udon/"
  "/2026/12/18/ai-agent-3way/"
  "/2026/12/18/clip-experiment-diary/"
  "/2026/12/18/account-cleanup-guide/"
  "/2026/12/18/clip-checklist/"
  "/categories/ai-roadmap/"
  "/categories/ai-diary/"
  "/categories/routine-automation/"
  "/categories/archive/"
  "/categories/food/"
  "/feed.xml"
  "/sitemap.xml"
)
for path in "${PATHS[@]}"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" -L --max-time 30 "$SITE$path" || echo "000")
  echo "  $code  $SITE$path"
done

echo "[6/6] 이미지 파일 확인"
python3 - "$SITE" <<'PY'
import sys, urllib.request, urllib.parse
site = sys.argv[1]
images = [
    "/assets/images/gotohira/01-요약카드.png",
    "/assets/images/gotohira/02-가게외관.jpg",
    "/assets/images/gotohira/03-매장내부.jpg",
    "/assets/images/gotohira/04-면추가안내문.jpg",
    "/assets/images/gotohira/05-따뜻한우동.jpg",
    "/assets/images/gotohira/06-자루우동.jpg",
    "/assets/images/gotohira/07-수제돈까스.jpg",
    "/assets/images/gotohira/08-오징어다리튀김.jpg",
    "/assets/images/2026-12-18/01-agent-ai-3way.png",
    "/assets/images/2026-12-18/02-clip-experiment-diary.png",
    "/assets/images/2026-12-18/03-account-cleanup-guide.png",
    "/assets/images/2026-12-18/04-clip-checklist.png",
    "/assets/css/style.css",
]
for p in images:
    url = site + urllib.parse.quote(p)
    try:
        req = urllib.request.Request(url, method="HEAD")
        with urllib.request.urlopen(req, timeout=30) as r:
            print(f"  {r.status}  {urllib.parse.unquote(url)}  ({r.headers.get('Content-Type')})")
    except Exception as e:
        print(f"  ERR  {urllib.parse.unquote(url)}  {e}")
PY
