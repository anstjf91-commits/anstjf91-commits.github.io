/* 멘보91 — 글 읽기 보조: 읽기 진행 막대 · 목차(TOC) · 맨 위로 */
(function () {
  'use strict';

  var content = document.querySelector('.post-content');
  if (!content) return;

  var reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var syncToc = null;

  /* ------------------------------------------------------------------
     읽기 진행 막대 (글 본문 .post-content 기준)
     ------------------------------------------------------------------ */
  var progress = document.getElementById('reading-progress');
  var progressBar = document.getElementById('reading-progress-bar');
  var lastPercent = -1;

  function updateProgress() {
    if (!progress || !progressBar) return;
    var rect = content.getBoundingClientRect();
    var viewport = window.innerHeight || document.documentElement.clientHeight;
    var scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
    var start = scrollTop + rect.top;
    var end = start + rect.height - viewport;
    var ratio = 0;

    if (end <= start) {
      ratio = scrollTop >= start ? 1 : 0;
    } else {
      ratio = (scrollTop - start) / (end - start);
    }
    ratio = Math.max(0, Math.min(1, ratio));

    progressBar.style.transform = 'scaleX(' + ratio.toFixed(4) + ')';
    var percent = Math.round(ratio * 100);
    if (percent !== lastPercent) {
      lastPercent = percent;
      progress.setAttribute('aria-valuenow', String(percent));
      progress.setAttribute('aria-valuetext', percent + '% 읽음');
    }
  }

  /* ------------------------------------------------------------------
     맨 위로 버튼
     ------------------------------------------------------------------ */
  var toTop = document.getElementById('to-top');
  if (toTop) {
    toTop.addEventListener('click', function () {
      var behavior = (reduceMotion && reduceMotion.matches) ? 'auto' : 'smooth';
      try {
        window.scrollTo({ top: 0, left: 0, behavior: behavior });
      } catch (err) {
        window.scrollTo(0, 0);
      }
    });
  }

  /* ------------------------------------------------------------------
     스크롤 핸들러 (rAF 스로틀)
     ------------------------------------------------------------------ */
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(function () {
      ticking = false;
      updateProgress();
      if (syncToc) syncToc();
      if (toTop) {
        var scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0;
        toTop.classList.toggle('is-visible', scrollTop > 600);
      }
    });
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  updateProgress();

  /* ------------------------------------------------------------------
     목차(TOC) — .post-content h2, h3에서 자동 생성
     h2가 2개 미만인 짧은 글은 목차 생략
     ------------------------------------------------------------------ */
  var tocMobile = document.getElementById('post-toc-mobile');
  var tocDesktop = document.getElementById('post-toc');
  if (!tocMobile || !tocDesktop) return;

  var allHeadings = Array.prototype.slice.call(content.querySelectorAll('h2, h3'));
  var h2Count = allHeadings.filter(function (h) { return h.tagName === 'H2'; }).length;
  if (h2Count < 2) return;

  function slugify(text) {
    return String(text || '').trim().toLowerCase()
      .replace(/[^\uac00-\ud7a3a-z0-9\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section';
  }

  var usedIds = {};
  var headings = allHeadings.map(function (h) {
    var text = (h.textContent || '').replace(/\s+/g, ' ').trim();
    var id = (h.id || '').trim();
    if (!id) id = slugify(text);
    var base = id;
    var n = 2;
    while (usedIds[id] || (document.getElementById(id) && document.getElementById(id) !== h)) {
      id = base + '-' + n;
      n++;
    }
    usedIds[id] = true;
    h.id = id;
    return { el: h, id: id, text: text, level: h.tagName === 'H3' ? 3 : 2 };
  });

  function buildList() {
    var ol = document.createElement('ol');
    ol.className = 'toc-list';
    var currentLi = null;
    var currentSub = null;

    headings.forEach(function (h) {
      var li = document.createElement('li');
      li.className = 'toc-item toc-item-h' + h.level;

      var a = document.createElement('a');
      a.className = 'toc-link' + (h.level === 3 ? ' toc-link-sub' : '');
      a.href = '#' + h.id;
      a.setAttribute('data-target', h.id);
      a.textContent = h.text;
      li.appendChild(a);

      if (h.level === 2) {
        ol.appendChild(li);
        currentLi = li;
        currentSub = null;
      } else if (currentLi) {
        if (!currentSub) {
          currentSub = document.createElement('ol');
          currentSub.className = 'toc-sub';
          currentLi.appendChild(currentSub);
        }
        currentSub.appendChild(li);
      } else {
        ol.appendChild(li);
      }
    });

    return ol;
  }

  // 데스크톱: 오른쪽 sticky 목차
  var desktopNav = document.createElement('nav');
  desktopNav.className = 'toc-nav';
  desktopNav.setAttribute('aria-label', '이 글의 목차');
  var tocTitle = document.createElement('p');
  tocTitle.className = 'toc-title';
  tocTitle.textContent = '목차';
  desktopNav.appendChild(tocTitle);
  desktopNav.appendChild(buildList());
  tocDesktop.appendChild(desktopNav);

  // 좁은 화면: 제목 아래 접기 가능한 <details> 목차
  var details = document.createElement('details');
  details.className = 'toc-details';
  var summary = document.createElement('summary');
  summary.className = 'toc-summary';
  summary.textContent = '목차 보기';
  var hint = document.createElement('span');
  hint.className = 'toc-hint';
  hint.textContent = headings.length + '개 항목';
  summary.appendChild(hint);
  details.appendChild(summary);
  details.appendChild(buildList());
  tocMobile.appendChild(details);

  tocMobile.addEventListener('click', function (e) {
    var link = e.target && e.target.closest ? e.target.closest('a.toc-link') : null;
    if (link) details.open = false;
  });

  /* ------------------------------------------------------------------
     현재 읽는 섹션 강조 (IntersectionObserver)
     ------------------------------------------------------------------ */
  var links = Array.prototype.slice.call(document.querySelectorAll('.toc-link'));
  var activeId = '';

  function setActive(id) {
    if (id === activeId) return;
    activeId = id;
    links.forEach(function (a) {
      var on = a.getAttribute('data-target') === id;
      a.classList.toggle('is-active', on);
      if (on) {
        a.setAttribute('aria-current', 'location');
      } else {
        a.removeAttribute('aria-current');
      }
    });
  }

  var BAND_TOP = 120; // 고정 헤더(72px) 아래 읽기 시작선
defineTocObserver();

function defineTocObserver() {
  var inBand = {};
  var observer = null;

  function syncActive() {
    var best = '';
    for (var i = 0; i < headings.length; i++) {
      if (inBand[headings[i].id]) best = headings[i].id;
    }
    if (best) {
      setActive(best);
      return;
    }
    // 밴드 안에 제목이 없으면(빠른 점프·짧은 섹션) 밴드 위로 지나간 마지막 제목을 활성화
    var passed = '';
    for (var j = 0; j < headings.length; j++) {
      if (headings[j].el.getBoundingClientRect().top <= BAND_TOP) {
        passed = headings[j].id;
      } else {
        break;
      }
    }
    if (passed) setActive(passed);
  }

  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          inBand[entry.target.id] = true;
        } else {
          delete inBand[entry.target.id];
        }
      });
      syncActive();
    }, { rootMargin: '-' + BAND_TOP + 'px 0px -65% 0px', threshold: 0 });

    headings.forEach(function (h) {
      observer.observe(h.el);
    });
  }

  syncToc = syncActive;
  syncActive();
}
})();
