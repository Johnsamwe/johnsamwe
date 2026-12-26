(function () {
  let siteState = null;
  let isStaticMode = false;
  let activeCurrency = 'TZS';
  let activeCaseFilter = 'all';

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeHref(url, fallback = '#contact') {
    const s = String(url || '').trim();
    if (!s) return fallback;
    if (s.startsWith('#') || s.startsWith('/') || /^https?:\/\//i.test(s) || /^mailto:/i.test(s) || /^tel:/i.test(s)) {
      return s;
    }
    return fallback;
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el && text !== undefined && text !== null) el.textContent = String(text);
  }

  function trackEvent(eventType, target) {
    if (isStaticMode) return;
    try {
      const payload = JSON.stringify({ eventType, target, path: '/' });
      if (navigator.sendBeacon) {
        const blob = new Blob([payload], { type: 'application/json' });
        navigator.sendBeacon('api/public/track', blob);
      } else {
        fetch('api/public/track', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          keepalive: true
        }).catch(() => {});
      }
    } catch {
      // Ignore tracking failures
    }
  }

  function toneBadgeClass(tone) {
    if (tone === 'ocean') return 'text-on-ocean-tint bg-ocean-tint';
    if (tone === 'gold') return 'text-on-gold-tint bg-gold-tint';
    return 'text-primary-deep bg-primary-tint';
  }

  function toneDotClass(tone) {
    if (tone === 'ocean') return 'bg-ocean-blue';
    if (tone === 'gold') return 'bg-tanzania-gold';
    return 'bg-tanzania-green';
  }

  function toneTreeTextClass(tone) {
    if (tone === 'ocean') return 'text-ocean-blue';
    if (tone === 'gold') return 'text-tanzania-gold';
    return 'text-tanzania-green';
  }

  function applySettings(settings) {
    if (!settings) return;
    const brand = settings.brand || {};
    const hero = settings.hero || {};
    const idCard = settings.identity_card || {};
    const ticker = settings.ticker || {};
    const about = settings.about || {};
    const entryHistory = settings.entry_history || {};
    const contact = settings.contact || {};
    const footer = settings.footer || {};
    const vis = settings.section_visibility || {};
    const sys = settings.system || {};

    if (brand.page_title) document.title = brand.page_title;
    const metaDesc = document.getElementById('meta-description');
    if (metaDesc && brand.meta_description) metaDesc.setAttribute('content', brand.meta_description);
    setText('nav-brand-name', brand.name || 'JNOLOGY');
    setText('nav-brand-region', `/ ${brand.region || 'TANZANIA'}`);
    if (brand.logo_url) {
      const fav = document.getElementById('site-favicon');
      const navLogo = document.getElementById('nav-brand-logo');
      if (fav && fav.getAttribute('href') !== brand.logo_url) fav.setAttribute('href', brand.logo_url);
      if (navLogo) {
        navLogo.onerror = () => { navLogo.onerror = null; navLogo.src = 'assets/image/jnology-logo.jpg'; };
        if (navLogo.getAttribute('src') !== brand.logo_url) navLogo.setAttribute('src', brand.logo_url);
      }
    }

    // Maintenance banner
    const mBanner = document.getElementById('maintenance-banner');
    if (mBanner) {
      if (sys.maintenance_mode) {
        setText('maintenance-message', sys.maintenance_message || 'Scheduled updates in progress.');
        mBanner.removeAttribute('hidden');
      } else {
        mBanner.setAttribute('hidden', '');
      }
    }

    // Default currency
    if (sys.default_currency === 'USD' || sys.default_currency === 'TZS') {
      setCurrency(sys.default_currency);
    }

    // Help widget visibility
    const helpBtn = document.getElementById('help-widget-btn');
    if (helpBtn) {
      if (sys.enable_help_widget !== false) {
        helpBtn.removeAttribute('hidden');
      } else {
        helpBtn.setAttribute('hidden', '');
      }
    }

    // Section visibility
    const sectionMap = {
      services: 'services',
      case_studies: 'case-studies',
      verifications: 'verifications',
      directory: 'directory',
      pricing: 'pricing',
      skills: 'skills',
      about: 'about',
      contact: 'contact'
    };
    Object.entries(sectionMap).forEach(([key, secId]) => {
      const sec = document.getElementById(secId);
      const navLink = document.querySelector(`[data-nav-section="${key}"]`);
      const show = vis[key] !== false;
      if (sec) {
        if (show) sec.removeAttribute('hidden');
        else sec.setAttribute('hidden', '');
      }
      if (navLink) {
        if (show) navLink.removeAttribute('hidden');
        else navLink.setAttribute('hidden', '');
      }
    });

    // Hero
    setText('hero-eyebrow', hero.eyebrow);
    setText('hero-headline-prefix', hero.headline_prefix);
    setText('hero-headline-highlight', hero.headline_highlight);
    setText('hero-subtitle', hero.subtitle);
    setText('hero-primary-cta-label', hero.primary_cta_label || 'EXPLORE MY WORK');
    setText('hero-secondary-cta-label', hero.secondary_cta_label || 'START A PROJECT');
    const pCta = document.getElementById('hero-primary-cta');
    if (pCta && hero.primary_cta_href) pCta.setAttribute('href', safeHref(hero.primary_cta_href, '#case-studies'));
    const sCta = document.getElementById('hero-secondary-cta');
    if (sCta && hero.secondary_cta_href) sCta.setAttribute('href', safeHref(hero.secondary_cta_href, '#contact'));
    setText('hero-meta-location', hero.meta_location);
    setText('hero-meta-specialization', hero.meta_specialization);
    setText('hero-meta-brand', hero.meta_brand);

    const capEl = document.getElementById('hero-capabilities');
    if (capEl && Array.isArray(hero.capabilities)) {
      capEl.innerHTML = hero.capabilities.map((c) => `
        <span class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-dark-surface border border-dark-border font-mono text-mono-sm text-on-dark-surface">
          <span class="w-1.5 h-1.5 rounded-full ${toneDotClass(c.tone)}" aria-hidden="true"></span>
          ${esc(c.label)}
        </span>
      `).join('');
    }

    // Identity Card
    setText('idcard-header-label', idCard.header_label);
    setText('idcard-region-code', idCard.region_code);
    setText('idcard-brand-label', idCard.brand_label);
    setText('idcard-full-name', idCard.full_name);
    setText('idcard-role-title', idCard.role_title);
    setText('idcard-availability', idCard.availability_text);
    setText('idcard-specialization', idCard.specialization);
    setText('idcard-location', idCard.location);
    setText('idcard-skills', idCard.verified_skills);
    setText('idcard-portfolio-id', idCard.portfolio_id);
    setText('idcard-footer-tagline', idCard.footer_tagline);
    const portraitEl = document.getElementById('idcard-portrait');
    if (portraitEl) {
      portraitEl.onerror = () => {
        if (!portraitEl.dataset.retried && portraitEl.getAttribute('src') && !portraitEl.getAttribute('src').includes('jnology-logo.jpg')) {
          portraitEl.dataset.retried = '1';
          const cur = portraitEl.getAttribute('src');
          setTimeout(() => { portraitEl.src = `${cur}${cur.includes('?') ? '&' : '?'}r=1`; }, 400);
          return;
        }
        portraitEl.onerror = null;
        portraitEl.src = 'assets/image/jnology-logo.jpg';
      };
      const targetPortrait = (idCard.portrait_url && !String(idCard.portrait_url).includes('lh3.googleusercontent.com/aida/'))
        ? idCard.portrait_url
        : 'assets/image/jnology-logo.jpg';
      if (portraitEl.getAttribute('src') !== targetPortrait) {
        portraitEl.src = targetPortrait;
      }
      portraitEl.alt = `Portrait of ${idCard.full_name || 'JNOLOGY Founder'}`;
    }

    // Ticker
    const tickerEl = document.getElementById('ticker-bar');
    if (tickerEl && Array.isArray(ticker.items)) {
      const items = ticker.items;
      const pairs = [];
      for (let i = 0; i < items.length; i += 2) {
        const left = esc(items[i]);
        const right = items[i + 1] ? ` <span class="text-tanzania-green mx-2">◆</span> ${esc(items[i + 1])}` : '';
        pairs.push(`<span>${left}${right}</span>`);
      }
      pairs.push(`<span class="text-on-dark-surface">${esc(ticker.right_label || 'TANZANIA · EAST AFRICA')}</span>`);
      tickerEl.innerHTML = pairs.join('');
    }

    // About & Entry History
    setText('about-section-label', about.section_label);
    setText('about-ref-code', about.ref_code);
    const aboutParaEl = document.getElementById('about-paragraphs');
    if (aboutParaEl && Array.isArray(about.paragraphs)) {
      aboutParaEl.innerHTML = about.paragraphs.map((p, idx) => {
        if (idx === 0) {
          return `<p><span class="font-mono text-primary-deep font-semibold mr-1">&gt;</span>${esc(p)}</p>`;
        }
        return `<p class="text-secondary-text">${esc(p)}</p>`;
      }).join('');
    }

    setText('entry-history-title', entryHistory.title || 'ENTRY HISTORY');
    setText('entry-history-status', entryHistory.status_label || 'ENTRY STATUS | CURRENT & ACTIVE');
    const ehRows = document.getElementById('entry-history-rows');
    if (ehRows && Array.isArray(entryHistory.rows)) {
      ehRows.innerHTML = entryHistory.rows.map((r) => `
        <div class="flex items-baseline gap-2">
          <dt class="text-secondary-text w-28 shrink-0">${esc(r.label)}</dt>
          <span class="text-tanzania-gold" aria-hidden="true">|</span>
          <dd class="text-on-pure-white">${esc(r.value)}</dd>
        </div>
      `).join('');
    }

    // Contact
    setText('contact-tagline', brand.tagline || 'AFRICAN ROOTS · GLOBAL TECHNOLOGY · DIGITAL FUTURE');
    const phoneEl = document.getElementById('contact-phone-display');
    if (phoneEl) {
      phoneEl.textContent = contact.phone_display || '+255 673 374 041 (0673374041)';
      if (phoneEl.tagName === 'A') phoneEl.setAttribute('href', 'tel:+255673374041');
    }
    const waLink = document.getElementById('contact-whatsapp-link');
    if (waLink) {
      waLink.textContent = contact.whatsapp_label || 'WhatsApp chat (pending)';
      waLink.setAttribute('href', safeHref(contact.whatsapp_url, '#contact'));
      if (contact.whatsapp_url) waLink.setAttribute('target', '_blank');
    }
    const emailLink = document.getElementById('contact-email-link');
    if (emailLink && contact.email) {
      emailLink.textContent = contact.email;
      emailLink.setAttribute('href', `mailto:${contact.email}`);
    }
    setText('form-direct-email', contact.email || 'jnology3@gmail.com');
    setText('contact-location-title', contact.location_title);
    setText('contact-location-sub', contact.location_sub);
    setText('contact-hours-days', contact.hours_days);
    setText('contact-hours-time', contact.hours_time);

    const liEl = document.getElementById('contact-linkedin');
    if (liEl) {
      liEl.textContent = contact.linkedin_label || 'LinkedIn (add URL)';
      liEl.setAttribute('href', safeHref(contact.linkedin_url, '#contact'));
      if (contact.linkedin_url) liEl.setAttribute('target', '_blank');
    }
    const ghEl = document.getElementById('contact-github');
    if (ghEl) {
      ghEl.textContent = contact.github_label || 'GitHub (add URL)';
      ghEl.setAttribute('href', safeHref(contact.github_url, '#contact'));
      if (contact.github_url) ghEl.setAttribute('target', '_blank');
    }

    // Footer
    setText('footer-copyright', footer.copyright);
    setText('footer-end-marker', footer.end_marker);
  }

  function renderServices(services) {
    const grid = document.getElementById('services-grid');
    if (!grid) return;
    if (!services.length) {
      grid.innerHTML = `<p class="font-body text-body-md text-secondary-text col-span-full">No services published yet.</p>`;
      return;
    }

    const selectEl = document.getElementById('field-service');
    const existingOpts = selectEl ? new Set(Array.from(selectEl.options).map((o) => o.value.toLowerCase())) : new Set();

    grid.innerHTML = services.map((s) => {
      const bullets = Array.isArray(s.bullets) ? s.bullets : [];
      const titlePretty = s.title.replace(/\w\S*/g, (w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
      if (selectEl && !existingOpts.has(titlePretty.toLowerCase()) && !existingOpts.has(s.title.toLowerCase())) {
        const opt = document.createElement('option');
        opt.value = titlePretty;
        opt.textContent = titlePretty;
        selectEl.appendChild(opt);
        existingOpts.add(titlePretty.toLowerCase());
      }
      return `
        <article class="h-full bg-pure-white border border-subtle-border rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-lg hover:border-tanzania-green transition-colors duration-state-change">
          <div class="flex flex-col gap-gutter-md">
            <header class="flex items-center justify-between">
              <span class="font-mono text-mono-sm ${toneBadgeClass(s.tone)} px-2.5 py-1 rounded-sm">${esc(s.code)}</span>
              <span class="material-symbols-outlined text-ocean-blue text-headline-md" aria-hidden="true">${esc(s.icon || 'language')}</span>
            </header>
            <div>
              <h3 class="font-headline text-title-lg text-on-pure-white mb-gutter-xs">${esc(s.title)}</h3>
              <p class="font-body text-body-md text-secondary-text">${esc(s.description)}</p>
            </div>
            ${bullets.length ? `
              <ul class="flex flex-col gap-1.5 font-body text-body-sm text-on-pure-white pt-gutter-xs border-t border-subtle-border">
                ${bullets.map((b) => `<li class="flex items-center gap-2"><span class="w-1.5 h-1.5 rounded-full ${toneDotClass(s.tone)}"></span>${esc(b)}</li>`).join('')}
              </ul>
            ` : ''}
          </div>
          <footer class="border-t border-subtle-border pt-gutter-md flex items-center justify-between gap-2">
            <span class="font-mono text-mono-sm text-secondary-text">${esc(s.stack)}</span>
            <a href="#contact" data-service-select="${esc(titlePretty)}" class="inline-flex items-center gap-1 font-label text-label-md text-primary-deep hover:text-midnight-black group">
              <span>Request Service</span>
              <span class="material-symbols-outlined text-body-md transition-transform group-hover:translate-x-0.5" aria-hidden="true">arrow_forward</span>
            </a>
          </footer>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-service-select]').forEach((link) => {
      link.addEventListener('click', () => {
        const svc = link.getAttribute('data-service-select');
        const sel = document.getElementById('field-service');
        if (sel && svc) {
          const match = Array.from(sel.options).find((o) => o.value.toLowerCase() === svc.toLowerCase());
          if (match) sel.value = match.value;
        }
        trackEvent('service_click', svc);
      });
    });
  }

  function renderCaseStudies(cases) {
    const filterBar = document.getElementById('case-filter-bar');
    const stackEl = document.getElementById('case-studies-stack');
    if (!filterBar || !stackEl) return;

    const categoryLabels = {
      tourism: 'TOURISM & HOSPITALITY',
      marketplace: 'MARKETPLACE',
      business: 'BUSINESS SYSTEMS',
      community: 'COMMUNITY'
    };

    const cats = Array.from(new Set(cases.map((c) => c.category).filter(Boolean)));
    const filterBtnsHtml = [
      `<button type="button" data-filter="all" class="filter-btn px-3 py-1.5 rounded-sm font-mono text-mono-sm transition-colors ${activeCaseFilter === 'all' ? 'bg-midnight-black text-on-midnight-black' : 'bg-pure-white border border-subtle-border text-on-pure-white hover:border-midnight-black'}">ALL (${cases.length})</button>`,
      ...cats.map((cat) => {
        const label = categoryLabels[cat] || cat.toUpperCase();
        const isActive = activeCaseFilter === cat;
        return `<button type="button" data-filter="${esc(cat)}" class="filter-btn px-3 py-1.5 rounded-sm font-mono text-mono-sm transition-colors ${isActive ? 'bg-midnight-black text-on-midnight-black' : 'bg-pure-white border border-subtle-border text-on-pure-white hover:border-midnight-black'}">${esc(label)}</button>`;
      })
    ];
    filterBar.innerHTML = filterBtnsHtml.join('');

    stackEl.innerHTML = cases.map((c, idx) => {
      const reversed = idx % 2 === 1;
      const hiddenAttr = activeCaseFilter !== 'all' && c.category !== activeCaseFilter ? 'hidden' : '';
      const badges = Array.isArray(c.badges) ? c.badges : [];
      const features = Array.isArray(c.features) ? c.features : [];
      const linkedDir = (siteState?.directory_entries || []).find(
        (d) => d.image_url && (d.entry_key === c.slug || d.target_link === `#case-${c.slug}`)
      );
      const resolvedImage = c.image_url || (linkedDir ? linkedDir.image_url : '');
      const hasImage = Boolean(resolvedImage);

      const previewBody = hasImage
        ? `<div class="bg-midnight-black border-b border-subtle-border overflow-hidden aspect-[16/10] relative">
             <img src="${esc(resolvedImage)}" alt="${esc(c.title)} preview" decoding="async" data-case-id="${c.id}" class="lightbox-trigger w-full h-full object-cover cursor-zoom-in">
           </div>`
        : `<div class="p-gutter-lg bg-pure-white min-h-[260px] flex flex-col items-center justify-center text-center gap-gutter-sm border-b border-subtle-border">
             <span class="material-symbols-outlined text-display-md text-ocean-blue" aria-hidden="true">${esc(c.placeholder_icon || 'photo_library')}</span>
             <span class="font-mono text-mono-sm text-primary-deep uppercase">SCREENSHOT PLACEHOLDER — ${esc(c.title)}</span>
             <p class="font-body text-body-sm text-secondary-text max-w-sm min-w-0 break-words">
               Upload a verified screenshot in Admin Console or place at <code class="font-mono text-on-pure-white">${esc(c.placeholder_path || `assets/images/projects/${c.slug}.png`)}</code>.
             </p>
           </div>`;

      const canShowLink = Boolean(c.demo_url) && Number(c.show_link ?? 1) === 1;

      const textCol = `
        <div class="lg:col-span-6 ${reversed ? 'order-1 lg:order-2' : ''} flex flex-col gap-gutter-md">
          <div class="flex flex-wrap items-center gap-gutter-sm">
            <span class="font-mono text-mono-sm bg-midnight-black text-on-midnight-black px-2.5 py-1 rounded-sm">${esc(c.case_label)}</span>
            ${badges.map((b, bIdx) => `<span class="font-mono text-mono-sm ${bIdx % 2 === 0 ? 'bg-primary-tint text-on-primary-tint' : 'bg-gold-tint text-on-gold-tint'} px-2.5 py-1 rounded-sm">${esc(b)}</span>`).join('')}
          </div>
          <h3 class="font-headline text-headline-lg text-on-pure-white">${esc(c.title)}</h3>
          <p class="font-body text-body-md text-secondary-text">${esc(c.summary)}</p>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-sm border-t border-subtle-border">
            <div>
              <h4 class="font-mono text-mono-sm text-primary-deep uppercase mb-1">BUSINESS PROBLEM</h4>
              <p class="font-body text-body-sm text-secondary-text">${esc(c.problem)}</p>
            </div>
            <div>
              <h4 class="font-mono text-mono-sm text-on-ocean-tint uppercase mb-1">ENGINEERING SOLUTION</h4>
              <p class="font-body text-body-sm text-secondary-text">${esc(c.solution)}</p>
            </div>
          </div>
          <div class="pt-gutter-sm border-t border-subtle-border">
            ${features.length ? `
              <h4 class="font-mono text-mono-sm text-on-pure-white uppercase mb-2">CORE FUNCTIONALITIES &amp; STACK</h4>
              <div class="flex flex-wrap gap-1.5 mb-gutter-md">
                ${features.map((f) => `<span class="px-2 py-0.5 rounded-sm bg-warm-ivory border border-subtle-border font-mono text-mono-sm text-on-warm-ivory">${esc(f)}</span>`).join('')}
              </div>
            ` : ''}
            <div class="flex flex-wrap items-center justify-between gap-gutter-sm">
              <span class="font-mono text-mono-sm text-secondary-text">STACK: ${esc(c.stack)}</span>
              <span class="font-mono text-mono-sm text-primary-deep">STATUS: ${esc(c.status)}</span>
            </div>
            ${canShowLink ? `
              <div class="pt-gutter-md flex flex-wrap items-center gap-gutter-sm">
                <a href="${esc(safeHref(c.demo_url))}" target="_blank" rel="noopener noreferrer" class="tz-btn-premier inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-label text-label-md hover:bg-primary-deep hover:text-white transition-colors">
                  <span>VISIT PROJECT</span>
                  <span class="material-symbols-outlined text-body-md" aria-hidden="true">open_in_new</span>
                </a>
              </div>
            ` : ''}
          </div>
        </div>
      `;

      const frameCol = `
        <div class="lg:col-span-6 ${reversed ? 'order-2 lg:order-1' : ''}">
          <figure class="rounded-md border border-subtle-border bg-warm-ivory shadow-md overflow-hidden">
            <div class="bg-midnight-black px-gutter-md py-2.5 flex items-center justify-between border-b border-dark-border">
              <div class="flex items-center gap-1.5" aria-hidden="true">
                <span class="w-2.5 h-2.5 rounded-full bg-error"></span>
                <span class="w-2.5 h-2.5 rounded-full bg-tanzania-gold"></span>
                <span class="w-2.5 h-2.5 rounded-full bg-tanzania-green"></span>
              </div>
              <span class="font-mono text-mono-sm text-dark-muted truncate">${esc(c.domain || `${c.slug}.jnology.tz`)}</span>
              <button type="button" data-case-id="${c.id}" class="lightbox-trigger font-mono text-mono-sm text-tanzania-green hover:text-on-midnight-black inline-flex items-center gap-1">
                <span class="material-symbols-outlined text-body-md" aria-hidden="true">open_in_full</span>
                <span>VIEW</span>
              </button>
            </div>
            ${previewBody}
            <figcaption class="px-gutter-md py-2.5 bg-warm-ivory font-mono text-mono-sm text-secondary-text flex items-center justify-between gap-2">
              <span>${esc(c.image_caption || c.title)}</span>
              <span>${canShowLink ? `<a href="${esc(safeHref(c.demo_url))}" target="_blank" rel="noopener noreferrer" class="text-primary-deep font-semibold hover:underline">LIVE PROJECT ↗</a>` : 'DEMO / REPO: ON REQUEST'}</span>
            </figcaption>
          </figure>
        </div>
      `;

      return `
        <article ${hiddenAttr} data-case-study data-category="${esc(c.category)}" id="case-${esc(c.slug)}" class="bg-pure-white border border-subtle-border rounded-lg p-gutter-lg lg:p-gutter-xl grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-center">
          ${reversed ? frameCol + textCol : textCol + frameCol}
        </article>
      `;
    }).join('');

    filterBar.querySelectorAll('.filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeCaseFilter = btn.getAttribute('data-filter') || 'all';
        renderCaseStudies(cases);
        trackEvent('case_filter', activeCaseFilter);
      });
    });

    stackEl.querySelectorAll('.lightbox-trigger').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = Number.parseInt(btn.getAttribute('data-case-id'), 10);
        const item = cases.find((x) => x.id === id);
        if (!item) return;
        const linkedDir = (siteState?.directory_entries || []).find(
          (d) => d.image_url && (d.entry_key === item.slug || d.target_link === `#case-${item.slug}`)
        );
        openLightbox({
          ...item,
          image_url: item.image_url || (linkedDir ? linkedDir.image_url : '')
        });
        trackEvent('case_study_view', item.title);
      });
    });
  }

  function openLightbox(item) {
    const modal = document.getElementById('lightbox-modal');
    const titleEl = document.getElementById('lightbox-title');
    const bodyEl = document.getElementById('lightbox-body');
    if (!modal || !titleEl || !bodyEl) return;

    const canShowLink = Boolean(item.demo_url) && Number(item.show_link ?? 1) === 1;
    titleEl.textContent = `${item.case_label} — ${item.title}`;
    if (item.image_url) {
      bodyEl.innerHTML = `
        <img src="${esc(item.image_url)}" alt="${esc(item.title)}" decoding="async" class="max-h-[75vh] w-auto max-w-full object-contain rounded-sm border border-dark-border bg-midnight-black">
        <p class="font-body text-body-sm text-dark-muted max-w-2xl">${esc(item.image_caption || item.summary || '')}</p>
        ${canShowLink ? `<a href="${esc(safeHref(item.demo_url))}" target="_blank" rel="noopener noreferrer" class="tz-btn-premier inline-flex items-center gap-1.5 px-4 py-2 rounded-sm bg-tanzania-green text-on-tanzania-green font-label text-label-md hover:bg-primary-deep hover:text-white transition-colors"><span>OPEN LIVE PROJECT</span><span class="material-symbols-outlined text-body-md" aria-hidden="true">open_in_new</span></a>` : ''}
      `;
    } else {
      bodyEl.innerHTML = `
        <span class="material-symbols-outlined text-display-lg text-ocean-blue" aria-hidden="true">${esc(item.placeholder_icon || 'perm_media')}</span>
        <p class="font-body text-body-md text-dark-muted max-w-md">
          No screenshot uploaded yet for <strong>${esc(item.title)}</strong>. Upload one from Admin Console &rarr; Case Studies or Media Library.
        </p>
      `;
    }
    modal.removeAttribute('hidden');
  }

  function renderVerifications(verifications) {
    const grid = document.getElementById('verifications-grid');
    if (!grid) return;

    const cards = verifications.map((v) => `
      <article class="h-full bg-warm-ivory border border-subtle-border rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
        <div>
          <header class="flex items-center justify-between border-b border-subtle-border pb-gutter-sm mb-gutter-md">
            <span class="font-mono text-mono-sm ${v.tone === 'ocean' ? 'text-on-ocean-tint' : 'text-primary-deep'}">${esc(v.record_code)}</span>
            <span class="font-mono text-mono-sm ${v.badge === 'VERIFIED' ? 'bg-primary-tint text-on-primary-tint' : 'bg-gold-tint text-on-gold-tint'} px-2 py-0.5 rounded-sm">${esc(v.badge)}</span>
          </header>
          <p class="font-body text-body-md text-secondary-text italic">“${esc(v.quote)}”</p>
        </div>
        <footer class="border-t border-subtle-border pt-gutter-md font-mono text-mono-sm">
          <div class="text-on-warm-ivory font-semibold">${esc(v.client_name)}${v.organization ? ` — ${esc(v.organization)}` : ''}</div>
          <div class="text-secondary-text mt-0.5">${[v.position, v.project_ref, v.record_date].filter(Boolean).map(esc).join(' · ')}</div>
        </footer>
      </article>
    `);

    cards.push(`
      <article class="h-full bg-pure-white border border-dashed border-subtle-border rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-md">
        <div>
          <header class="flex items-center justify-between border-b border-subtle-border pb-gutter-sm mb-gutter-md">
            <span class="font-mono text-mono-sm text-secondary-text">VERIFICATION POLICY</span>
            <span class="material-symbols-outlined text-primary-deep" aria-hidden="true">verified_user</span>
          </header>
          <h3 class="font-headline text-title-lg text-on-pure-white mb-gutter-xs">Truthful Record Keeping</h3>
          <p class="font-body text-body-sm text-secondary-text">
            JNOLOGY only publishes verifiable client endorsements and authorized project references. If you have worked with us and would like to submit a verification record, reach out directly.
          </p>
        </div>
        <a href="#contact" class="inline-flex items-center gap-1 font-label text-label-md text-primary-deep hover:text-midnight-black">
          <span>Submit Verification or Request References</span>
          <span class="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
        </a>
      </article>
    `);

    grid.innerHTML = cards.join('');
  }

  function resolveDirectoryImage(entry) {
    if (entry.image_url) return entry.image_url;
    const target = String(entry.target_link || '');
    const cases = siteState?.case_studies || [];
    const match = cases.find((c) => c.image_url && (target === `#case-${c.slug}` || c.slug === entry.entry_key));
    return match ? match.image_url : '';
  }

  function renderDirectory(entries) {
    const treeEl = document.getElementById('directory-tree');
    if (!treeEl) return;
    if (!entries.length) {
      treeEl.innerHTML = '<div class="text-dark-muted py-2">No directory entries available.</div>';
      return;
    }

    const selectEntry = (entry) => {
      setText('dir-id', entry.display_id);
      setText('dir-status', entry.status);
      setText('dir-title', entry.dir_name);
      setText('dir-desc', entry.description);
      setText('dir-category', entry.category);
      setText('dir-stack', entry.stack);
      setText('dir-updated', entry.updated_label);
      setText('dir-repo', entry.repo_info);
      const linkEl = document.getElementById('dir-link');
      if (linkEl) linkEl.setAttribute('href', safeHref(entry.target_link, '#services'));

      const imgWrap = document.getElementById('dir-image-wrap');
      const imgEl = document.getElementById('dir-image');
      const zoomBtn = document.getElementById('dir-image-zoom');
      const resolvedUrl = resolveDirectoryImage(entry);
      if (imgWrap && imgEl) {
        if (resolvedUrl) {
          imgEl.onerror = () => {
            if (!imgEl.dataset.retried) {
              imgEl.dataset.retried = '1';
              setTimeout(() => { imgEl.src = `${resolvedUrl}${resolvedUrl.includes('?') ? '&' : '?'}r=1`; }, 400);
            }
          };
          if (imgEl.getAttribute('src') !== resolvedUrl) {
            delete imgEl.dataset.retried;
            imgEl.src = resolvedUrl;
          }
          imgEl.alt = `${entry.dir_name} preview`;
          imgWrap.removeAttribute('hidden');
          const openPreview = () => {
            openLightbox({
              case_label: entry.display_id,
              title: entry.dir_name,
              image_url: resolvedUrl,
              image_caption: entry.description
            });
            trackEvent('directory_image_view', entry.dir_name);
          };
          imgEl.onclick = openPreview;
          if (zoomBtn) zoomBtn.onclick = openPreview;
        } else {
          imgEl.removeAttribute('src');
          imgWrap.setAttribute('hidden', '');
        }
      }
    };

    treeEl.innerHTML = `
      <div class="text-tanzania-green font-semibold py-1">JNOLOGY/</div>
      ${entries.map((d, i) => {
        const hasImg = Boolean(resolveDirectoryImage(d));
        return `
        <button type="button" data-dir-idx="${i}" class="dir-item text-left px-2 py-1.5 rounded-sm ${i === 0 ? 'bg-midnight-black border-l-2 border-tanzania-green' : ''} text-on-dark-surface flex items-center justify-between gap-2 hover:bg-midnight-black transition-colors">
          <span class="flex items-center gap-1.5 min-w-0">
            <span class="truncate"><span class="text-dark-muted">|-- </span><span class="${toneTreeTextClass(d.tone)}">${esc(d.dir_name)}</span></span>
            ${hasImg ? '<span class="material-symbols-outlined text-xs text-tanzania-green shrink-0" title="Project image attached" aria-hidden="true">image</span>' : ''}
          </span>
          <span class="text-mono-sm shrink-0 ${d.tone === 'ocean' ? 'text-ocean-blue' : d.tone === 'gold' ? 'text-tanzania-gold' : 'text-dark-muted'}">${esc(d.tree_tag)}</span>
        </button>
      `;
      }).join('')}
    `;

    selectEntry(entries[0]);

    treeEl.querySelectorAll('.dir-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number.parseInt(btn.getAttribute('data-dir-idx'), 10);
        const item = entries[idx];
        if (!item) return;
        treeEl.querySelectorAll('.dir-item').forEach((el) => el.classList.remove('bg-midnight-black', 'border-l-2', 'border-tanzania-green'));
        btn.classList.add('bg-midnight-black', 'border-l-2', 'border-tanzania-green');
        selectEntry(item);
        trackEvent('directory_click', item.dir_name);
      });
    });
  }

  function renderEngagements(engagements) {
    const grid = document.getElementById('engagements-grid');
    if (!grid) return;

    grid.innerHTML = engagements.map((e) => {
      const dark = Boolean(e.is_featured);
      const priceText = activeCurrency === 'USD' ? e.price_usd : e.price_tzs;
      if (dark) {
        return `
          <article class="h-full bg-midnight-black text-on-midnight-black border border-dark-border rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-lg">
            <div class="flex flex-col gap-gutter-md">
              <header class="flex items-center justify-between border-b border-dark-border pb-gutter-sm">
                <span class="font-mono text-mono-sm text-tanzania-gold">${esc(e.code)}</span>
                <span class="font-mono text-mono-sm bg-tanzania-green text-on-tanzania-green px-2 py-0.5 rounded-sm">${esc(e.badge)}</span>
              </header>
              <h3 class="font-headline text-title-lg text-on-midnight-black">${esc(e.title)}</h3>
              <p class="font-body text-body-md text-dark-muted">${esc(e.description)}</p>
              <dl class="flex flex-col gap-2 pt-gutter-sm border-t border-dark-border font-body text-body-sm">
                <div>
                  <dt class="font-mono text-mono-sm text-dark-muted">DELIVERABLES</dt>
                  <dd class="text-on-midnight-black mt-0.5">${esc(e.deliverables)}</dd>
                </div>
                <div>
                  <dt class="font-mono text-mono-sm text-dark-muted">IDEAL CLIENT</dt>
                  <dd class="text-on-midnight-black mt-0.5">${esc(e.ideal_client)}</dd>
                </div>
                <div>
                  <dt class="font-mono text-mono-sm text-dark-muted">INDICATIVE RATE (${activeCurrency})</dt>
                  <dd class="font-mono text-mono-md text-tanzania-gold mt-0.5">${esc(priceText)}</dd>
                </div>
              </dl>
            </div>
            <a href="#contact" data-service-select="${esc(e.service_select || e.title)}" class="w-full inline-flex items-center justify-center gap-2 px-gutter-md py-3 rounded-sm bg-tanzania-green text-on-tanzania-green font-label text-label-md hover:bg-primary-deep hover:text-on-primary-deep transition-colors">
              <span>${esc(e.cta_label || 'REQUEST A PROPOSAL')}</span>
              <span class="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
            </a>
          </article>
        `;
      }
      return `
        <article class="h-full bg-pure-white border border-subtle-border rounded-md p-gutter-lg flex flex-col justify-between gap-gutter-lg">
          <div class="flex flex-col gap-gutter-md">
            <header class="flex items-center justify-between border-b border-subtle-border pb-gutter-sm">
              <span class="font-mono text-mono-sm ${e.tone === 'ocean' ? 'text-on-ocean-tint' : 'text-primary-deep'}">${esc(e.code)}</span>
              <span class="font-mono text-mono-sm ${toneBadgeClass(e.tone)} px-2 py-0.5 rounded-sm">${esc(e.badge)}</span>
            </header>
            <h3 class="font-headline text-title-lg text-on-pure-white">${esc(e.title)}</h3>
            <p class="font-body text-body-md text-secondary-text">${esc(e.description)}</p>
            <dl class="flex flex-col gap-2 pt-gutter-sm border-t border-subtle-border font-body text-body-sm">
              <div>
                <dt class="font-mono text-mono-sm text-secondary-text">DELIVERABLES</dt>
                <dd class="text-on-pure-white mt-0.5">${esc(e.deliverables)}</dd>
              </div>
              <div>
                <dt class="font-mono text-mono-sm text-secondary-text">IDEAL CLIENT</dt>
                <dd class="text-on-pure-white mt-0.5">${esc(e.ideal_client)}</dd>
              </div>
              <div>
                <dt class="font-mono text-mono-sm text-secondary-text">INDICATIVE RATE (${activeCurrency})</dt>
                <dd class="font-mono text-mono-md text-primary-deep mt-0.5">${esc(priceText)}</dd>
              </div>
            </dl>
          </div>
          <a href="#contact" data-service-select="${esc(e.service_select || e.title)}" class="w-full inline-flex items-center justify-center gap-2 px-gutter-md py-3 rounded-sm border border-midnight-black text-midnight-black font-label text-label-md hover:bg-midnight-black hover:text-on-midnight-black transition-colors">
            <span>${esc(e.cta_label || 'DISCUSS YOUR PROJECT')}</span>
            <span class="material-symbols-outlined text-body-md" aria-hidden="true">arrow_forward</span>
          </a>
        </article>
      `;
    }).join('');

    grid.querySelectorAll('[data-service-select]').forEach((link) => {
      link.addEventListener('click', () => {
        const svc = link.getAttribute('data-service-select');
        const sel = document.getElementById('field-service');
        if (sel && svc) {
          const match = Array.from(sel.options).find((o) => o.value.toLowerCase() === svc.toLowerCase());
          if (match) sel.value = match.value;
        }
      });
    });
  }

  function renderSkills(skills) {
    const grid = document.getElementById('skills-grid');
    if (!grid) return;

    grid.innerHTML = skills.map((sk) => {
      const tags = Array.isArray(sk.tags) ? sk.tags : [];
      return `
        <article class="h-full bg-warm-ivory border border-subtle-border rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
          <div class="flex items-center justify-between">
            <span class="font-mono text-mono-sm ${sk.tone === 'ocean' ? 'text-on-ocean-tint' : sk.tone === 'gold' ? 'text-on-gold-tint' : 'text-primary-deep'}">${esc(sk.cat_code)}</span>
            <span class="material-symbols-outlined text-ocean-blue" aria-hidden="true">${esc(sk.icon || 'code')}</span>
          </div>
          <h3 class="font-headline text-title-md text-on-warm-ivory">${esc(sk.title)}</h3>
          <p class="font-body text-body-sm text-secondary-text">${esc(sk.description)}</p>
          <div class="flex flex-wrap gap-1.5 mt-auto pt-gutter-sm border-t border-subtle-border font-mono text-mono-sm">
            ${tags.map((t) => `<span class="px-2 py-0.5 bg-pure-white border border-subtle-border rounded-sm">${esc(t)}</span>`).join('')}
          </div>
        </article>
      `;
    }).join('');
  }

  function renderHelpArticles(articles) {
    const list = document.getElementById('help-drawer-list');
    if (!list) return;
    if (!articles.length) {
      list.innerHTML = '<p class="font-body text-body-sm text-dark-muted">No help topics published yet.</p>';
      return;
    }
    list.innerHTML = articles.map((h) => `
      <details class="bg-midnight-black border border-dark-border rounded-md p-gutter-md group">
        <summary class="cursor-pointer list-none flex items-start justify-between gap-2 font-headline text-title-md text-on-dark-surface">
          <span><span class="font-mono text-mono-sm text-tanzania-gold mr-2">${esc(h.code)}</span>${esc(h.question)}</span>
          <span class="material-symbols-outlined text-tanzania-green shrink-0" aria-hidden="true">expand_more</span>
        </summary>
        <div class="mt-gutter-sm pt-gutter-sm border-t border-dark-border font-body text-body-sm text-dark-muted leading-relaxed">
          ${esc(h.answer)}
        </div>
      </details>
    `).join('');
  }

  function applyCodeInjections(injections) {
    if (!Array.isArray(injections) || !injections.length) return;
    document.querySelectorAll('[data-jnology-injected]').forEach((n) => n.remove());

    injections.forEach((sn) => {
      const target = sn.inject_location === 'body' ? document.body : document.head;
      const wrapper = document.createElement('div');
      wrapper.setAttribute('data-jnology-injected', String(sn.id));
      wrapper.innerHTML = sn.code || '';
      Array.from(wrapper.childNodes).forEach((node) => {
        if (node.nodeName === 'SCRIPT') {
          const s = document.createElement('script');
          Array.from(node.attributes).forEach((attr) => s.setAttribute(attr.name, attr.value));
          s.textContent = node.textContent;
          s.setAttribute('data-jnology-injected', String(sn.id));
          target.appendChild(s);
        } else {
          if (node.nodeType === 1) node.setAttribute('data-jnology-injected', String(sn.id));
          target.appendChild(node);
        }
      });
    });
  }

  function setCurrency(cur) {
    activeCurrency = cur === 'USD' ? 'USD' : 'TZS';
    document.querySelectorAll('.currency-btn').forEach((b) => {
      const btnCur = b.getAttribute('data-currency');
      if (btnCur === activeCurrency) {
        b.classList.add('bg-midnight-black', 'text-on-midnight-black');
        b.classList.remove('text-secondary-text');
      } else {
        b.classList.remove('bg-midnight-black', 'text-on-midnight-black');
        b.classList.add('text-secondary-text');
      }
    });
    setText('currency-label', activeCurrency === 'USD' ? 'USD (United States Dollars)' : 'TZS (Tanzanian Shillings)');
    setText('form-currency-hint', activeCurrency);
    renderBudgetSuggestionChips();
    if (siteState && Array.isArray(siteState.engagements)) {
      renderEngagements(siteState.engagements);
    }
  }

  function renderBudgetSuggestionChips() {
    const wrap = document.getElementById('budget-range-chips');
    const input = document.getElementById('field-budget');
    if (!wrap) return;
    const ranges = activeCurrency === 'USD'
      ? ['USD 150 – 400 (Starter)', 'USD 400 – 1,200 (Business)', 'USD 1,200 – 3,000 (Full System)', 'USD 3,000+ (Enterprise)']
      : ['TZS 350,000 – 800,000 (Starter)', 'TZS 800,000 – 2,500,000 (Business)', 'TZS 2,500,000 – 6,000,000 (Full System)', 'TZS 6,000,000+ (Enterprise)'];
    wrap.innerHTML = ranges.map((r) => `
      <button type="button" data-budget-val="${esc(r)}" class="budget-chip px-2.5 py-1 rounded-sm bg-dark-surface border border-dark-border font-mono text-[11px] text-on-dark-surface hover:border-tanzania-green hover:text-tanzania-green transition-colors">${esc(r)}</button>
    `).join('');
    wrap.querySelectorAll('.budget-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (input) input.value = btn.getAttribute('data-budget-val') || '';
        wrap.querySelectorAll('.budget-chip').forEach((b) => b.classList.remove('border-tanzania-green', 'text-tanzania-green'));
        btn.classList.add('border-tanzania-green', 'text-tanzania-green');
      });
    });
  }

  function downloadContactVCard() {
    const contact = (siteState && siteState.settings && siteState.settings.contact) || {};
    const idCard = (siteState && siteState.settings && siteState.settings.identity_card) || {};
    const fullName = idCard.full_name || 'John Samweli Semkuruto';
    const email = contact.email || 'jnology3@gmail.com';
    const vcf = [
      'BEGIN:VCARD',
      'VERSION:3.0',
      `FN:${fullName} - JNOLOGY`,
      'N:Semkuruto;John;Samweli;;',
      'ORG:JNOLOGY',
      `TITLE:${idCard.role_title || 'Independent Technology Professional'}`,
      'TEL;TYPE=CELL,VOICE:+255673374041',
      'TEL;TYPE=CELL,WHATSAPP:0673374041',
      `EMAIL;TYPE=WORK:${email}`,
      'ADR;TYPE=WORK:;;East Africa Community;;Tanzania;;TZ',
      'NOTE:Software Development, System Design, Business Systems & IT Solutions (0673374041)',
      'END:VCARD'
    ].join('\r\n');
    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'John_Samweli_Semkuruto_JNOLOGY.vcf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    trackEvent('contact_card_download', '0673374041');
  }

  let selectedPayProvider = 'mixx_by_yas';
  let activePayReference = '';
  let payPollTimer = null;

  const PROVIDER_NAMES = {
    mixx_by_yas: 'Tigo / Mixx by Yas',
    airtel_money: 'Airtel Money',
    halopesa: 'Halotel / Halopesa',
    mpesa: 'Vodacom M-Pesa'
  };

  function setPayProvider(providerId) {
    if (!PROVIDER_NAMES[providerId]) return;
    selectedPayProvider = providerId;
    document.querySelectorAll('.pay-provider-card').forEach((card) => {
      if (card.getAttribute('data-provider') === providerId) {
        card.classList.remove('border', 'border-dark-border');
        card.classList.add('border-2', 'border-tanzania-green');
      } else {
        card.classList.remove('border-2', 'border-tanzania-green');
        card.classList.add('border', 'border-dark-border');
      }
    });
    setText('pay-network-detected', PROVIDER_NAMES[providerId]);
  }

  function detectProviderFromPhone(rawPhone) {
    let digits = String(rawPhone || '').replace(/[^\d]/g, '');
    if (digits.startsWith('255')) digits = '0' + digits.slice(3);
    if (digits.length < 3) return;
    const p3 = digits.slice(0, 3);
    if (['065', '067', '071'].includes(p3)) setPayProvider('mixx_by_yas');
    else if (['068', '069', '078'].includes(p3)) setPayProvider('airtel_money');
    else if (p3 === '062') setPayProvider('halopesa');
    else if (['074', '075', '076'].includes(p3)) setPayProvider('mpesa');
  }

  function updatePayStatusBox(status, msg, ref = '', showActions = false) {
    const box = document.getElementById('pay-status-box');
    const badge = document.getElementById('pay-status-badge');
    const msgEl = document.getElementById('pay-status-msg');
    const refEl = document.getElementById('pay-ref-text');
    const actRow = document.getElementById('pay-action-row');
    if (!box || !badge || !msgEl) return;

    const st = String(status || 'pending').toLowerCase();
    badge.textContent = st.toUpperCase();
    if (st === 'completed') {
      badge.className = 'px-2 py-0.5 rounded-sm font-mono text-[11px] uppercase bg-tanzania-green text-on-tanzania-green font-bold';
      box.className = 'p-3.5 rounded-md bg-midnight-black border border-tanzania-green text-sm flex flex-col gap-2';
    } else if (st === 'failed' || st === 'voided' || st === 'expired' || st === 'error') {
      badge.className = 'px-2 py-0.5 rounded-sm font-mono text-[11px] uppercase bg-error text-white font-bold';
      box.className = 'p-3.5 rounded-md bg-midnight-black border border-error text-sm flex flex-col gap-2';
    } else {
      badge.className = 'px-2 py-0.5 rounded-sm font-mono text-[11px] uppercase bg-tanzania-gold/20 text-tanzania-gold font-bold';
      box.className = 'p-3.5 rounded-md bg-midnight-black border border-tanzania-gold/60 text-sm flex flex-col gap-2';
    }

    msgEl.textContent = msg;
    if (refEl) refEl.textContent = ref ? `REF: ${ref}` : '';
    if (actRow) {
      if (showActions && ref) actRow.removeAttribute('hidden');
      else actRow.setAttribute('hidden', '');
    }
    box.removeAttribute('hidden');
  }

  function stopPayPolling() {
    if (payPollTimer) {
      clearInterval(payPollTimer);
      payPollTimer = null;
    }
  }

  async function checkPaymentStatusOnce() {
    if (!activePayReference) return;
    try {
      const resp = await fetch(`api/public/payments/${encodeURIComponent(activePayReference)}/status`, { cache: 'no-store' });
      const data = await resp.json();
      if (!resp.ok || !data.ok) return;

      if (data.status === 'completed') {
        stopPayPolling();
        updatePayStatusBox(
          'completed',
          `Payment of ${data.display_amount || ('TZS ' + data.amount)} confirmed! Thank you — your receipt has been logged under reference ${data.reference}.`,
          data.reference,
          false
        );
      } else if (data.status === 'failed' || data.status === 'voided' || data.status === 'expired') {
        stopPayPolling();
        updatePayStatusBox(
          data.status,
          data.failure_reason || `Payment ${data.status}. You can resend the USSD prompt or try again.`,
          data.reference,
          true
        );
      }
    } catch {
      // Keep polling silently
    }
  }

  function openPaymentModal({ amount, purpose } = {}) {
    const modal = document.getElementById('payment-modal');
    if (!modal) return;
    stopPayPolling();
    activePayReference = '';
    document.getElementById('pay-status-box')?.setAttribute('hidden', '');

    const amtInput = document.getElementById('pay-amount');
    const purpSelect = document.getElementById('pay-purpose');
    if (amtInput && amount) amtInput.value = String(amount);
    if (purpSelect && purpose) {
      const match = Array.from(purpSelect.options).find((o) => o.value === purpose);
      if (match) purpSelect.value = purpose;
    }

    // Pre-fill customer info from main inquiry form if already entered
    const fName = document.getElementById('field-name')?.value.trim();
    const fEmail = document.getElementById('field-email')?.value.trim();
    const fPhone = document.getElementById('field-phone')?.value.trim();
    if (fName && !document.getElementById('pay-name').value) document.getElementById('pay-name').value = fName;
    if (fEmail && !document.getElementById('pay-email').value) document.getElementById('pay-email').value = fEmail;
    if (fPhone && !document.getElementById('pay-phone').value) {
      document.getElementById('pay-phone').value = fPhone;
      detectProviderFromPhone(fPhone);
    }

    modal.removeAttribute('hidden');
  }

  function wireStaticControls() {
    const menuBtn = document.getElementById('mobile-menu-btn');
    const mobileMenu = document.getElementById('mobile-menu');
    if (menuBtn && mobileMenu) {
      menuBtn.addEventListener('click', () => {
        const isHidden = mobileMenu.hasAttribute('hidden');
        if (isHidden) {
          mobileMenu.removeAttribute('hidden');
          menuBtn.setAttribute('aria-expanded', 'true');
        } else {
          mobileMenu.setAttribute('hidden', '');
          menuBtn.setAttribute('aria-expanded', 'false');
        }
      });
      mobileMenu.querySelectorAll('a').forEach((link) => {
        link.addEventListener('click', () => {
          mobileMenu.setAttribute('hidden', '');
          menuBtn.setAttribute('aria-expanded', 'false');
        });
      });
    }

    document.querySelectorAll('.currency-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setCurrency(btn.getAttribute('data-currency'));
      });
    });

    const lightbox = document.getElementById('lightbox-modal');
    const lightboxClose = document.getElementById('lightbox-close');
    if (lightbox && lightboxClose) {
      lightboxClose.addEventListener('click', () => lightbox.setAttribute('hidden', ''));
      lightbox.addEventListener('click', (e) => {
        if (e.target === lightbox) lightbox.setAttribute('hidden', '');
      });
    }

    // Download Contact Card (.vcf with 0673374041)
    document.getElementById('download-vcard-btn')?.addEventListener('click', downloadContactVCard);

    // Track CV downloads from header & mobile drawer
    ['nav-download-cv', 'mobile-download-cv'].forEach((id) => {
      document.getElementById(id)?.addEventListener('click', () => {
        trackEvent('cv_download', 'John_Samweli_Semkuruto_CV.docx');
      });
    });

    // Floating Back-to-Top Scroll Progress Button
    const backTopBtn = document.getElementById('floating-back-top');
    const backTopRing = document.getElementById('back-top-ring');
    if (backTopBtn) {
      const circumference = 94.25;
      const onScroll = () => {
        const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const pct = Math.min(1, Math.max(0, scrollTop / maxScroll));
        if (backTopRing) {
          backTopRing.style.strokeDashoffset = String((circumference * (1 - pct)).toFixed(2));
        }
        if (scrollTop > 240) backTopBtn.removeAttribute('hidden');
        else backTopBtn.setAttribute('hidden', '');
      };
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();
      backTopBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    // Service Suggestion Chips
    document.querySelectorAll('.svc-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        const svc = chip.getAttribute('data-suggest-service');
        const sel = document.getElementById('field-service');
        if (sel && svc) {
          const match = Array.from(sel.options).find((o) => o.value.toLowerCase() === svc.toLowerCase());
          if (match) sel.value = match.value;
          else sel.value = svc;
        }
        document.querySelectorAll('.svc-chip').forEach((c) => c.classList.remove('border-tanzania-green', 'text-tanzania-green'));
        chip.classList.add('border-tanzania-green', 'text-tanzania-green');
      });
    });

    // Interactive Budget Touch / Focus Panel
    renderBudgetSuggestionChips();
    const budgetInput = document.getElementById('field-budget');
    const budgetPanel = document.getElementById('budget-assist-panel');
    const budgetToggle = document.getElementById('toggle-budget-assist');
    const openBudgetPanel = () => budgetPanel?.removeAttribute('hidden');
    if (budgetInput && budgetPanel) {
      budgetInput.addEventListener('focus', openBudgetPanel);
      budgetInput.addEventListener('click', openBudgetPanel);
      budgetInput.addEventListener('touchstart', openBudgetPanel, { passive: true });
    }
    if (budgetToggle && budgetPanel) {
      budgetToggle.addEventListener('click', () => {
        if (budgetPanel.hasAttribute('hidden')) budgetPanel.removeAttribute('hidden');
        else budgetPanel.setAttribute('hidden', '');
      });
    }

    document.querySelectorAll('.quick-pay-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        openPaymentModal({
          amount: chip.getAttribute('data-quick-pay'),
          purpose: chip.getAttribute('data-quick-purpose')
        });
      });
    });
    document.getElementById('open-payment-from-budget')?.addEventListener('click', () => openPaymentModal());
    document.getElementById('open-payment-inline-btn')?.addEventListener('click', () => openPaymentModal());

    // Payment Modal Wiring
    const payModal = document.getElementById('payment-modal');
    const payClose = document.getElementById('payment-modal-close');
    if (payModal && payClose) {
      payClose.addEventListener('click', () => {
        stopPayPolling();
        payModal.setAttribute('hidden', '');
      });
      payModal.addEventListener('click', (e) => {
        if (e.target === payModal) {
          stopPayPolling();
          payModal.setAttribute('hidden', '');
        }
      });
    }

    document.querySelectorAll('.pay-provider-card').forEach((card) => {
      card.addEventListener('click', () => setPayProvider(card.getAttribute('data-provider')));
    });

    document.querySelectorAll('.pay-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const amt = btn.getAttribute('data-pay-preset');
        const amtEl = document.getElementById('pay-amount');
        if (amtEl && amt) amtEl.value = amt;
      });
    });

    document.getElementById('pay-phone')?.addEventListener('input', (e) => {
      detectProviderFromPhone(e.target.value);
    });

    document.getElementById('pay-check-btn')?.addEventListener('click', checkPaymentStatusOnce);

    document.getElementById('pay-resend-btn')?.addEventListener('click', async () => {
      if (!activePayReference) return;
      try {
        const resp = await fetch(`api/public/payments/${encodeURIComponent(activePayReference)}/push`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}'
        });
        const data = await resp.json();
        if (!resp.ok || !data.ok) throw new Error(data.error || 'Could not resend USSD prompt.');
        updatePayStatusBox('pending', data.message || 'USSD prompt re-sent to your phone.', activePayReference, true);
      } catch (err) {
        updatePayStatusBox('error', err.message, activePayReference, true);
      }
    });

    const payForm = document.getElementById('payment-form');
    const paySubmitBtn = document.getElementById('pay-submit-btn');
    if (payForm) {
      payForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        stopPayPolling();

        const amount = Number.parseInt(document.getElementById('pay-amount').value || '0', 10);
        const phone = document.getElementById('pay-phone').value.trim();
        const name = document.getElementById('pay-name').value.trim();
        const email = document.getElementById('pay-email').value.trim();
        const purpose = document.getElementById('pay-purpose').value;
        const service = document.getElementById('field-service')?.value || '';

        if (isStaticMode) {
          updatePayStatusBox(
            'pending',
            `Instant USSD push requires the live Node.js server. On static GitHub Pages, please send TZS ${amount.toLocaleString('en-US')} directly via ${PROVIDER_NAMES[selectedPayProvider]} to 0673 374 041 (John Samweli Semkuruto) or open the live Render server link.`,
            '',
            false
          );
          return;
        }

        if (paySubmitBtn) paySubmitBtn.disabled = true;
        updatePayStatusBox('pending', 'Sending secure USSD payment prompt to your phone...', '', false);

        try {
          const resp = await fetch('api/public/payments/initiate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              provider: selectedPayProvider,
              purpose,
              amount,
              phone,
              name,
              email,
              service
            })
          });
          const data = await resp.json();
          if (!resp.ok || !data.ok) {
            throw new Error(data.error || 'Could not initiate Mobile Money payment.');
          }
          activePayReference = data.reference;
          updatePayStatusBox(data.status || 'pending', data.message, data.reference, true);
          trackEvent('payment_initiated', `${selectedPayProvider}:${amount}`);

          let attempts = 0;
          payPollTimer = setInterval(() => {
            attempts += 1;
            if (attempts > 45) {
              stopPayPolling();
              return;
            }
            checkPaymentStatusOnce();
          }, 4000);
        } catch (err) {
          updatePayStatusBox('error', err.message || 'Payment initiation failed.', '', false);
        } finally {
          if (paySubmitBtn) paySubmitBtn.disabled = false;
        }
      });
    }

    const helpBtn = document.getElementById('help-widget-btn');
    const helpDrawer = document.getElementById('help-drawer');
    const helpClose = document.getElementById('help-drawer-close');
    const helpContact = document.getElementById('help-contact-link');
    if (helpBtn && helpDrawer) {
      helpBtn.addEventListener('click', () => {
        helpDrawer.removeAttribute('hidden');
        trackEvent('help_open', 'public_help_drawer');
      });
      if (helpClose) helpClose.addEventListener('click', () => helpDrawer.setAttribute('hidden', ''));
      if (helpContact) helpContact.addEventListener('click', () => helpDrawer.setAttribute('hidden', ''));
      helpDrawer.addEventListener('click', (e) => {
        if (e.target === helpDrawer) helpDrawer.setAttribute('hidden', '');
      });
    }

    const form = document.getElementById('contact-form');
    const feedback = document.getElementById('form-feedback');
    const submitBtn = document.getElementById('contact-submit-btn');
    if (form && feedback) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const trap = document.getElementById('website-trap');
        if (trap && trap.value.trim() !== '') return;

        const payload = {
          name: document.getElementById('field-name').value.trim(),
          email: document.getElementById('field-email').value.trim(),
          phone: document.getElementById('field-phone').value.trim(),
          service: document.getElementById('field-service').value.trim(),
          budget: document.getElementById('field-budget').value.trim(),
          currency: activeCurrency,
          message: document.getElementById('field-message').value.trim(),
          website: trap ? trap.value : ''
        };

        const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email);
        if (!payload.name || !emailValid || !payload.service || payload.message.length < 10) {
          feedback.className = 'p-3 rounded-sm font-body text-body-sm bg-error text-on-error';
          feedback.textContent = 'Please enter your name, a valid email address, select a service, and describe your project (at least 10 characters).';
          feedback.removeAttribute('hidden');
          return;
        }

        if (submitBtn) submitBtn.disabled = true;
        try {
          if (!isStaticMode) {
            const resp = await fetch('api/public/inquiries', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(payload)
            });
            const data = await resp.json();
            if (!resp.ok || !data.ok) {
              throw new Error(data.error || 'Failed to submit inquiry.');
            }
            feedback.className = 'p-3 rounded-sm font-body text-body-sm bg-primary-tint text-on-primary-tint';
            feedback.textContent = data.message || 'Inquiry received successfully.';
            feedback.removeAttribute('hidden');
            form.reset();
            return;
          }

          // Static Mode (GitHub Pages): check configured form_endpoint or mailto fallback
          const contactCfg = (siteState && siteState.settings && siteState.settings.contact) || {};
          const formEndpoint = (contactCfg.form_endpoint || '').trim();
          const targetEmail = (contactCfg.email || 'jnology3@gmail.com').trim();

          if (formEndpoint) {
            const resp = await fetch(formEndpoint, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
              body: JSON.stringify(payload)
            });
            if (!resp.ok) throw new Error('Could not send inquiry to configured form endpoint.');
            feedback.className = 'p-3 rounded-sm font-body text-body-sm bg-primary-tint text-on-primary-tint';
            feedback.textContent = `Thank you, ${payload.name}. Your inquiry for ${payload.service} has been sent to JNOLOGY (${targetEmail}).`;
            feedback.removeAttribute('hidden');
            form.reset();
          } else {
            try {
              const fsResp = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(targetEmail)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                  name: payload.name,
                  email: payload.email,
                  phone: payload.phone || 'Not provided',
                  service: payload.service,
                  budget: payload.budget ? `${payload.budget} (${payload.currency})` : 'Not specified',
                  message: payload.message,
                  _subject: `[JNOLOGY Inquiry] ${payload.service} — ${payload.name}`,
                  _replyto: payload.email,
                  _template: 'table',
                  _captcha: 'false'
                })
              });
              const fsData = await fsResp.json().catch(() => ({}));
              if (!fsResp.ok || fsData.success === 'false' || fsData.success === false) {
                throw new Error(fsData.message || 'Direct email service unavailable.');
              }
              feedback.className = 'p-3 rounded-sm font-body text-body-sm bg-primary-tint text-on-primary-tint';
              feedback.textContent = `Thank you, ${payload.name}. Your inquiry for ${payload.service} has been sent directly to ${targetEmail}.`;
              feedback.removeAttribute('hidden');
              form.reset();
            } catch {
              const subject = encodeURIComponent(`[JNOLOGY Inquiry] ${payload.service} — ${payload.name}`);
              const bodyText = encodeURIComponent(
                `Name: ${payload.name}\nEmail: ${payload.email}\nPhone: ${payload.phone || 'N/A'}\nService: ${payload.service}\nBudget (${payload.currency}): ${payload.budget || 'Not specified'}\n\nProject Details:\n${payload.message}`
              );
              feedback.className = 'p-3 rounded-sm font-body text-body-sm bg-primary-tint text-on-primary-tint';
              feedback.innerHTML = `Inquiry validated for <strong>${esc(payload.service)}</strong>. Opening email composer to <strong>${esc(targetEmail)}</strong> — or <a class="underline font-semibold" href="mailto:${esc(targetEmail)}?subject=${subject}&body=${bodyText}">click here to send via email</a>.`;
              feedback.removeAttribute('hidden');
              window.location.href = `mailto:${targetEmail}?subject=${subject}&body=${bodyText}`;
            }
          }
        } catch (err) {
          feedback.className = 'p-3 rounded-sm font-body text-body-sm bg-error text-on-error';
          feedback.textContent = err.message || 'Network error while sending inquiry.';
          feedback.removeAttribute('hidden');
        } finally {
          if (submitBtn) submitBtn.disabled = false;
        }
      });
    }
  }

  function filterStaticPublicPayload(raw) {
    const sortAsc = (arr) => [...(arr || [])].sort((a, b) => (a.sort_order || 0) - (b.sort_order || 0) || (a.id || 0) - (b.id || 0));
    return {
      settings: raw.settings || {},
      services: sortAsc(raw.services).filter((x) => x.is_visible !== 0),
      case_studies: sortAsc(raw.case_studies).filter((x) => x.is_visible !== 0).map((x) => {
        const showLink = Number(x.show_link ?? 1) === 1 ? 1 : 0;
        return { ...x, show_link: showLink, demo_url: showLink ? x.demo_url : '', repo_url: showLink ? x.repo_url : '' };
      }),
      verifications: sortAsc(raw.verifications).filter((x) => x.is_visible !== 0),
      directory_entries: sortAsc(raw.directory_entries).filter((x) => x.is_visible !== 0),
      engagements: sortAsc(raw.engagements).filter((x) => x.is_visible !== 0),
      skills: sortAsc(raw.skills).filter((x) => x.is_visible !== 0),
      help_articles: sortAsc(raw.help_articles).filter((x) => x.is_visible !== 0 && (x.audience === 'public' || x.audience === 'both')),
      code_injections: sortAsc(raw.code_snippets).filter((x) => Number(x.is_active) === 1 && (x.inject_location === 'head' || x.inject_location === 'body'))
    };
  }

  async function loadSiteData() {
    // 1. Try Node.js Server API first
    try {
      const resp = await fetch('api/public/site', { cache: 'no-store' });
      const ct = resp.headers.get('content-type') || '';
      if (resp.ok && ct.includes('application/json')) {
        const data = await resp.json();
        if (data && data.ok) {
          isStaticMode = false;
          return data;
        }
      }
    } catch {
      // Server not running — fall back to static JSON mode
    }

    // 2. Static GitHub Pages Mode: check local admin draft or ./data/site-data.json
    isStaticMode = true;
    try {
      const draftRaw = localStorage.getItem('jnology_static_db_v1');
      if (draftRaw) {
        const parsed = JSON.parse(draftRaw);
        if (parsed && parsed.settings) {
          return filterStaticPublicPayload(parsed);
        }
      }
    } catch {
      // Ignore corrupt local draft
    }

    const staticResp = await fetch('data/site-data.json', { cache: 'no-store' });
    if (!staticResp.ok) throw new Error('Failed to load site data');
    const staticJson = await staticResp.json();
    return filterStaticPublicPayload(staticJson);
  }

  async function init() {
    wireStaticControls();
    try {
      const data = await loadSiteData();
      siteState = data;

      applySettings(data.settings);
      renderServices(data.services || []);
      renderCaseStudies(data.case_studies || []);
      renderVerifications(data.verifications || []);
      renderDirectory(data.directory_entries || []);
      renderEngagements(data.engagements || []);
      renderSkills(data.skills || []);
      renderHelpArticles(data.help_articles || []);
      applyCodeInjections(data.code_injections || []);
    } catch (err) {
      console.error('JNOLOGY init error:', err);
    }
  }

  document.addEventListener('DOMContentLoaded', init);
})();
