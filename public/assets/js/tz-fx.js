(function () {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(pointer: fine)').matches;

  function initScrollProgress() {
    if (document.getElementById('tz-scroll-progress')) return;
    const bar = document.createElement('div');
    bar.id = 'tz-scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);

    const update = () => {
      const top = window.scrollY || document.documentElement.scrollTop || 0;
      const total = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const pct = Math.min(100, Math.max(0, (top / total) * 100));
      bar.style.width = `${pct.toFixed(2)}%`;
    };

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  function initScrollReveals() {
    if (prefersReducedMotion || !('IntersectionObserver' in window)) return;

    const observed = new WeakSet();
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('tz-revealed');
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });

    const registerTargets = () => {
      const targets = document.querySelectorAll(
        'main section, #services-grid > article, #verifications-grid > article, #engagements-grid > article, #skills-grid > article, article[data-case-study]'
      );
      targets.forEach((el) => {
        if (observed.has(el)) return;
        observed.add(el);
        const rect = el.getBoundingClientRect();
        if (rect.top < window.innerHeight * 0.95) {
          el.classList.add('tz-reveal', 'tz-revealed');
        } else {
          el.classList.add('tz-reveal');
          observer.observe(el);
        }
      });
    };

    registerTargets();

    // Watch dynamic renders from portfolio.js / admin.js
    const mainEl = document.querySelector('main');
    if (mainEl && 'MutationObserver' in window) {
      const mo = new MutationObserver(() => registerTargets());
      mo.observe(mainEl, { childList: true, subtree: true });
    }
  }

  function initPremierCursor() {
    if (!finePointer || prefersReducedMotion) return;
    if (document.getElementById('tz-cursor-ring')) return;

    const aura = document.createElement('div');
    aura.id = 'tz-cursor-aura';
    aura.setAttribute('aria-hidden', 'true');

    const ring = document.createElement('div');
    ring.id = 'tz-cursor-ring';
    ring.setAttribute('aria-hidden', 'true');

    const dot = document.createElement('div');
    dot.id = 'tz-cursor-dot';
    dot.setAttribute('aria-hidden', 'true');

    document.body.appendChild(aura);
    document.body.appendChild(ring);
    document.body.appendChild(dot);
    document.body.classList.add('tz-cursor-enabled');

    let mx = -100;
    let my = -100;
    let rx = -100;
    let ry = -100;
    let ax = -100;
    let ay = -100;
    let rafId = null;

    const INTERACTIVE_SEL = 'a, button, [role="button"], select, summary, .dir-item, .pay-provider-card, .filter-btn, label';
    const NATIVE_SEL = 'input[type="text"], input[type="email"], input[type="tel"], input[type="number"], input[type="password"], input[type="url"], input[type="search"], textarea, #crop-stage';

    const updateStates = (target) => {
      if (!target || typeof target.closest !== 'function') return;
      if (target.closest(NATIVE_SEL)) {
        document.body.classList.add('tz-cursor-text');
        document.body.classList.remove('tz-cursor-hover');
      } else {
        document.body.classList.remove('tz-cursor-text');
        if (target.closest(INTERACTIVE_SEL)) {
          document.body.classList.add('tz-cursor-hover');
        } else {
          document.body.classList.remove('tz-cursor-hover');
        }
      }
    };

    const tick = () => {
      rx += (mx - rx) * 0.24;
      ry += (my - ry) * 0.24;
      ax += (mx - ax) * 0.14;
      ay += (my - ay) * 0.14;

      dot.style.transform = `translate3d(${mx}px, ${my}px, 0)`;
      ring.style.transform = `translate3d(${rx.toFixed(2)}px, ${ry.toFixed(2)}px, 0)`;
      aura.style.transform = `translate3d(${ax.toFixed(2)}px, ${ay.toFixed(2)}px, 0)`;

      if (Math.abs(mx - ax) > 0.2 || Math.abs(my - ay) > 0.2) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const schedule = () => {
      if (!rafId) rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      mx = e.clientX;
      my = e.clientY;
      if (rx < 0) {
        rx = mx;
        ry = my;
        ax = mx;
        ay = my;
      }
      document.body.classList.add('tz-cursor-visible');
      updateStates(e.target);
      schedule();
    }, { passive: true });

    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (document.body.classList.contains('tz-cursor-text')) return;
      document.body.classList.add('tz-cursor-down');

      const ripple = document.createElement('span');
      ripple.className = 'tz-click-ripple';
      ripple.style.left = `${e.clientX}px`;
      ripple.style.top = `${e.clientY}px`;
      document.body.appendChild(ripple);
      setTimeout(() => ripple.remove(), 560);
    }, { passive: true });

    window.addEventListener('pointerup', () => {
      document.body.classList.remove('tz-cursor-down');
    }, { passive: true });

    document.addEventListener('mouseleave', () => {
      document.body.classList.remove('tz-cursor-visible', 'tz-cursor-hover', 'tz-cursor-down');
    });

    document.addEventListener('mouseenter', () => {
      if (mx >= 0) document.body.classList.add('tz-cursor-visible');
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    initScrollProgress();
    initScrollReveals();
    initPremierCursor();
  });
})();
