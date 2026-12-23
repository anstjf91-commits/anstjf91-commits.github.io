---
layout: post
title: "무료 AI 쇼츠 자동 조립 파이프라인 만들기 | Python·ffmpeg·JSON 템플릿으로 0원 편집 자동화"
date: 2026-12-24 07:03:00 +0900
category: "AI"
category_slug: "ai"
topic: "IT·컴퓨터"
tags: [쇼츠자동화, ffmpeg, Python, JSON템플릿, 무료영상편집]
image: "/assets/images/2026-12-24/shorts-json-ffmpeg-pipeline.gif"
image_alt: "JSON 프로젝트에서 ffprobe 실측, ffmpeg 합성, 2fps 콘택트 시트 검수로 이어지는 쇼츠 자동 조립 파이프라인 모션그래픽 — STEP 01부터 04까지와 실행 결과 3종"
description: "해외 영상 무단 재가공 대신 자체 클립과 재사용 가능한 JSON 템플릿으로 쇼츠를 자동 조립하는 무료 파이프라인을 단계별로 정리했습니다. ffprobe 음성 길이 실측과 0.40초 간격 배치, xfade 0.25초 전환, zoompan 마무리, 2fps 콘택트 시트와 report.json 자동 검수, extends 상속으로 다국어·무자막 변형 복제까지 다룹니다."
---

![JSON 프로젝트에서 ffprobe 실측, ffmpeg 합성, 2fps 콘택트 시트까지 이어지는 쇼츠 자동 조립 파이프라인 모션그래픽]({{ '/assets/images/2026-12-24/shorts-json-ffmpeg-pipeline.gif' | relative_url }})

쇼츠를 꾸준히 올리려면 편집에서 손이 가장 많이 갑니다. 해외 영상을 그대로 받아 다시 자르는 이른바 **"해짜"** 방식은 저작권 위험이 크고, 한 번 만든 영상을 고칠 때마다 처음부터 다시 편집해야 합니다. 그래서 택한 방법은 **자체 클립 + 재사용 가능한 JSON 프로젝트 템플릿 + 로컬 `ffmpeg` 자동 조립**입니다.

완성 MP4를 고치는 대신 **프로젝트(JSON)를 보관**하면, 클립은 그대로 두고 음성·자막만 바꿔 무자막 버전이나 다른 언어 버전을 곧바로 다시 렌더할 수 있습니다. AI 생성 호출은 0회, 드는 비용도 0원입니다. 이 글은 `build_short.py` 하나로 돌아가는 파이프라인을 STEP별로 정리한 가이드입니다.

## 01. 한눈에 보기 — 파이프라인 4단계

| STEP | 하는 일 | 도구 |
|---|---|---|
| 01 | TTS 음성 길이 실측 → 컷별 무겹침 타임라인 배치 | `ffprobe` |
| 02 | JSON의 클립 구간·전환·줌을 읽어 필터 그래프 합성 | `ffmpeg` (`xfade`, `settb`, `tpad`) |
| 03 | 클로즈업·페이드아웃 같은 마무리 연출 (크레딧 0원) | `ffmpeg` (`zoompan`, `fade`) |
| 04 | 렌더 직후 2fps 콘택트 시트와 검수 리포트 자동 출력 | `Pillow` |

전체 구성은 `Python 3 + Pillow + ffmpeg/ffprobe`뿐입니다. 20초 영상 기준 렌더는 약 **22~25초**입니다.

## 02. 왜 JSON 템플릿인가

- **저작권 안전**: 모든 클립이 직접 만든 것이거나 사용 허가를 받은 소재만 들어갑니다. 해외 영상 재가공과 달리 원본을 추적당할 일이 없습니다.
- **수정이 빠릅니다**: "자막 빼기", "2번 컷을 2.8초에서 자르기", "문장 사이 간격 늘리기"가 JSON 숫자 몇 개 바꾸는 일로 끝납니다.
- **복제가 됩니다**: 같은 클립에 일본어·영어 음성만 바꿔 끼우면 다국어 숏츠가 됩니다.
- **비용이 0원**: 이미 만들어 둔 클립·음성을 재사용하므로 편집 단계에서 AI 크레딧을 쓰지 않습니다.

## 03. 폴더 구조

```text
shorts-pipeline/
├── build_short.py              ← 조립기 (파일 하나로 끝)
├── projects/
│   ├── demo_broom.json         ← 기본 프로젝트 (자막 ON)
│   ├── demo_broom_clean.json   ← demo_broom을 상속 · 무자막
│   └── variant_ja.template.json ← 일본어 변형 템플릿 (voice만 교체)
└── out/
    └── <id>/                   ← 실행 결과
        ├── final.mp4           ← 1080×1920 · 24fps · H.264 + AAC
        ├── sheet.png           ← 2fps 콘택트 시트 (자체 검수용)
        └── report.json         ← 타임라인·겹침·음량·검수 결과
```

한 줄 실행:

```bash
python3 build_short.py projects/demo_broom.json
```

무자막 전환은 별도 파일을 만들지 않고 같은 JSON에 `"subtitles": false`를 적거나 `--subtitles off` 옵션을 붙입니다.

## 04. STEP 01 — JSON 프로젝트 형식

| 블록 | 필드 | 설명 |
|---|---|---|
| 최상위 | `id`, `title`, `fps`, `size` | 1080×1920 · 24fps 고정 |
| | `gap_sec` / `tail_sec` | 문장 사이 최소 간격(기본 0.40초) / 마지막 여유(0.40초) |
| | `xfade_sec` / `fade_out_sec` | 컷 사이 디졸브(0.25초) / 마지막 페이드아웃(0.45초) |
| | `subtitles` | `true`/`false` — 자막 오버레이 on/off |
| | `extends` | 다른 프로젝트를 상속(깊은 병합) |
| `clips[]` | `file`, `start`, `end` | 원본에서 쓸 구간(초). `end` 생략 시 끝까지 |
| | `zoom_start`, `zoom_end`, `zoom_delay_sec` | 시작 후 일정 시간 뒤 줌 시작 (`focus_x`, `focus_y`는 중심) |
| `voice[]` | `file`, `text`, `captions[]` | TTS 파일 / 자막이 없을 때 분절용 대본 / 캡션 문구 |
| | `gap_after_sec` | 이 문장 뒤 간격만 따로 지정 |

```json
{
  "schema": "haru-shorts-v1",
  "id": "demo_broom",
  "fps": 24,
  "size": [1080, 1920],
  "gap_sec": 0.40,
  "tail_sec": 0.40,
  "xfade_sec": 0.25,
  "fade_out_sec": 0.45,
  "subtitles": true,
  "clips": [
    { "name": "01 문제", "file": "clips/problem.mp4", "start": 0.0, "end": 5.03 },
    { "name": "02 밀기", "file": "clips/sweep_b.mp4", "start": 0.0, "end": 5.80,
      "zoom_start": 1.0, "zoom_end": 1.16, "zoom_delay_sec": 2.29 }
  ],
  "voice": [
    { "file": "voice/c1.mp3", "text": "…", "captions": ["…", "…"] }
  ]
}
```

핵심은 **타이밍을 손으로 적지 않는다**는 점입니다. 음성 시작 시각도, 컷 길이도 모두 원본 길이에서 자동으로 계산됩니다.

## 05. STEP 02 — ffprobe 실측으로 음성 타임라인 자동 배치

- 스크립트는 각 TTS 파일을 `ffprobe`로 재서 **밀리초 단위 길이**를 얻습니다.
- 그러고는 `0.00 → +길이+gap_sec → +길이+gap_sec …` 순서로 시작점을 자동 배치합니다. 문장이 아무리 길어도 **겹침 0건이 보장**됩니다.
- 실제 확정본의 다섯 문장은 `0.00 / 5.48 / 11.03 / 12.90 / 15.64`초에 놓였고, `min_gap_sec`은 정확히 `0.40`이었습니다.
- `gap_after_sec`로 특정 문장 뒤만 더 띄울 수 있어, "문장이 자기 컷 안에서 끝나고 쉬게" 정렬할 때 씁니다.

이 단계 덕분에 "말이 겹친다"는 지적은 구조적으로 사라집니다. 귀로 간격을 맞추던 편집을 숫자 계산으로 옮긴 것이 가장 큰 변화였습니다.

## 06. STEP 03 — 컷 타임라인과 xfade 계산

- 컷 타임라인은 **`clips` 길이 합 − `xfade_sec` × (컷 수 − 1)** 로 자동 계산됩니다. 0.25초 페이드가 겹치는 만큼을 빼 주는 식입니다.
- 각 컷의 `xfade` 오프셋도 자동으로 계산해 필터 그래프에 넣습니다.
- 전환이 어긋나는 대표 원인이 **타임베이스(timebase) 불일치**입니다. `settb=1/24`로 타임베이스를 고정해야 `xfade`가 "Timebase mismatch" 오류 없이 붙습니다.
- 음성이 영상보다 길면 마지막 프레임을 붙여 늘리고(`tpad`), 남으면 페이드아웃으로 마무리합니다.
- 출력은 `1080×1920 · 24fps · H.264 + AAC`. 세로 숏츠 규격 그대로입니다.

## 07. STEP 04 — zoompan으로 0원 마무리 연출

- `zoom_start: 1.0`, `zoom_end: 1.16`, `zoom_delay_sec: 2.29`, `focus_y: 0.48`처럼 JSON에 숫자만 적으면 로컬 `zoompan`으로 **클로즈업**이 들어갑니다.
- 위쪽에 모인 머리카락과 아래쪽의 깨끗한 바닥을 한 화면에 담는 것처럼, **초점 위치를 숫자로 정하는 클로즈업**은 AI 재생성 없이 크레딧 0원으로 끝납니다.
- 페이드아웃·길이 잘라내기·정지 구간 제거도 모두 같은 단계에서 처리합니다.

## 08. STEP 05 — 렌더 직후 자동 검수

렌더가 끝나면 곧바로 두 가지가 출력됩니다.

| 출력 | 내용 |
|---|---|
| `sheet.png` | **2fps 콘택트 시트** — 0.5초마다 한 장을 6열 그리드로. 왼쪽의 주홍 사각형이 자막 컷이 바뀐 시점 |
| `report.json` | `output`, `spec`, `timeline`, `audio`, `subtitles`, `checks` |

`report.json`에서 확인하는 값:

| 키 | 통과 기준 |
|---|---|
| `timeline.overlap_count` | **0** (오디오 겹침 0건) · `min_gap_sec` 0.40 |
| `audio.mean_db` / `max_db` | 평균 약 −18 dB · 최대 −1 dB 안팎 |
| `checks` | `resolution_ok` · `fps_ok` · `video_codec_ok` · `audio_stream_ok` · `duration_ok` · `no_voice_overlap` 전부 true |
| `subtitles.cues[]` | 컷별 시작·끝·문구 (자막 ON일 때) |

여기에 **2fps 시트를 눈으로 확인하는 4원칙 검수**(양·형태 보존 · 배경 고정 · 동작 자연스러움 · 결과 증명)를 더하면, "숫자는 통과인데 화면이 이상한" 경우까지 걸러 낼 수 있습니다.

## 09. STEP 06 — extends 상속으로 무자막·다국어 변형 복제

`extends`에 부모 프로젝트 이름을 적으면 **깊은 병합**으로 상속됩니다. 바꿀 필드만 적으면 새 버전이 완성됩니다.

- `demo_broom_clean.json`: `demo_broom.json`을 상속하고 `subtitles: false`만 적은 **무자막 버전**
- `variant_ja.template.json` / `variant_en.template.json`: `clips`는 그대로 두고 `voice`만 바꿔 끼우는 **다국어 템플릿**

같은 클립으로 자막 ON/OFF, 일본어/영어 버전을 각각 렌더해도 추가 크레딧은 없습니다. 완성 MP4가 아니라 **프로젝트를 자산으로 쌓는 것**이 이 구조의 핵심입니다.

## 10. 자주 겪는 실수

| 증상 | 원인 | 해결 |
|---|---|---|
| `xfade`가 "Timebase mismatch"로 실패 | 입력 타임베이스가 제각각 | 필터 앞에 `settb=1/24` 고정 |
| 말이 겹쳐 들림 | 귀로 간격을 맞춤 | `ffprobe` 실측 + `gap_sec: 0.40` 자동 배치 |
| 영상이 오디오보다 짧음 | 마지막 문장이 길다 | `tpad`로 마지막 프레임 연장, `tail_sec` 조정 |
| 정지 구간이 길어 늘어짐 | 클립 앞뒤 여백을 남김 | `start`/`end`로 정지 구간을 잘라내기 |
| 렌더가 스레드 부족으로 실패 | 입력이 20개를 넘으면 멀티스레드가 부족 | 입력별 `-threads 1`, 필터 스레드 1로 실행 |
| 수정할 때마다 처음부터 | MP4만 보관 | JSON 프로젝트를 저장하고 JSON만 고치기 |

## 11. 실제 결과 숫자

| 프로젝트 | 길이 | 결과 |
|---|---|---|
| `demo_broom` (자막 ON) | 20.25초 (486프레임) | 18.47MB · 렌더 약 22초 · 자막 12컷(평균 1.52초) · 겹침 0건 · 검수 6항목 통과 |
| `demo_broom_clean` (무자막) | 20.25초 | 20.51MB · 무자막 · 검수 6항목 통과 |
| `demo_broom_v3` (확정본) | 21.42초 | 19.56MB · 무자막 · 스퀴지 빼기 · 정지 구간 제거 · 겹침 0건 |
| `demo_broom_v2` (중간본) | 23.29초 | 23.46MB · 2번 컷 뒤 스퀴지 빼기 · 문장을 자기 컷 안에 정렬 |

확정본은 21.42초, 무자막, 음성 겹침 0건으로 정리됐습니다. 이 숫자들은 전부 `report.json`에서 자동으로 뽑은 값입니다.

## 12. 마무리

무료 쇼츠 자동 조립 파이프라인의 핵심은 세 가지입니다. **① 프로젝트를 JSON으로 보관해 재사용하기 ② 음성·컷 타이밍은 `ffprobe` 실측으로 계산하기 ③ 렌더 직후 시트와 리포트로 자동 검수하기.** 이 세 가지가 갖춰지면 편집 시간과 크레딧이 둘 다 줄고, 다국어·무자막 변형은 파일 하나 복사하는 일이 됩니다.

렌더와 검수 화면을 오래 들여다보는 날에는 노트북을 눈높이로 올려 두는 <a href="https://link.coupang.com/a/jEmAJZCPyC" target="_blank" rel="sponsored nofollow noopener">홈플래닛 메탈 쿨링홀 노트북 거치대</a>(16,490원, 2026.12.21 조회 기준)가 목을 편하게 해 주고, 반복되는 구간 잘라내기와 파일 이동이 많은 날에는 <a href="https://link.coupang.com/a/jEmJepVKc8" target="_blank" rel="sponsored nofollow noopener">로지텍 리프트 버티컬 무선 마우스</a>(64,300원)가 손목 부담을 줄여 줍니다.

## 함께 참고한 아이템

- <a href="https://link.coupang.com/a/jEmAJZCPyC" target="_blank" rel="sponsored nofollow noopener">홈플래닛 메탈 쿨링홀 노트북 거치대, 블랙</a> — **16,490원(27% 할인, 2026.12.21 조회 기준)**. 렌더·검수 화면을 오래 볼 때 노트북을 눈높이로 올려 주는 거치대
- <a href="https://link.coupang.com/a/jEmJepVKc8" target="_blank" rel="sponsored nofollow noopener">로지텍 리프트 버티컬 인체공학 무선 블루투스 마우스 LIFT VERTICAL</a> — **64,300원**. 타임라인과 파일을 끊임없이 오가는 날 손목 부담을 줄여 주는 버티컬 마우스

<p style="font-size:0.8em;color:#777;margin-top:2em;">이 포스팅은 쿠팡 파트너스 활동의 일환으로, 이에 따른 일정액의 수수료를 제공받습니다.</p>
