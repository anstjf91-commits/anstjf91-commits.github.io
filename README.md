# anstjf91-commits.github.io

**오늘 나의 하루는 | 멘보91 (MENBO91)** — GitHub Pages(Jekyll) 기반 개인 블로그.

- 사이트 주소: https://anstjf91-commits.github.io/
- 테마: 커스텀 레이아웃 (`_layouts/default.html`, `_layouts/post.html`, `_layouts/category.html`) + `assets/css/style.css`
- 플러그인: `jekyll-seo-tag`, `jekyll-sitemap`, `jekyll-feed`

## 새 글 발행 방법

1. `_posts/YYYY-MM-DD-slug.md` 파일을 추가합니다. 프런트매터 예시:

   ```yaml
   ---
   layout: post
   title: "글 제목"
   date: 2026-12-18 07:00:00 +0900
   category: "내인생음식"
   category_slug: "food"
   tags: [태그1, 태그2]
   image: "/assets/images/gotohira/01-요약카드.png"
   image_alt: "대표 이미지 설명"
   description: "목록 카드와 검색 결과에 노출되는 요약 문장"
   ---
   ```

2. 이미지를 `assets/images/<폴더>/`에 복사하고 본문에서
   `![대체 텍스트]({{ '/assets/images/<폴더>/파일명' | relative_url }})`로 연결합니다.
3. `category_slug`는 `_data/categories.yml`의 `slug` 중 하나를 사용합니다
   (`ai-roadmap`, `ai-diary`, `routine-automation`, `archive`, `food`).
4. `main` 브랜치에 commit & push → GitHub Pages 자동 빌드.
