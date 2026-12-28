(function () {
  const vrWorld = document.getElementById('vr-world');
  const vrBack = document.getElementById('vr-back');
  const vrPanels = document.getElementById('vr-panels');
  const vrDetail = document.getElementById('vr-detail');
  const vrDetailBack = document.getElementById('vr-detail-back');
  const vrDetailTitle = document.getElementById('vr-detail-title');
  const vrDetailEra = document.getElementById('vr-detail-era');
  const vrDetailDescription = document.getElementById('vr-detail-description');
  const vrDetailQuestion = document.getElementById('vr-detail-question');
  const vrDetailExtra = document.getElementById('vr-detail-extra');
  const vrAvatar = vrWorld ? vrWorld.querySelector('.vr-avatar') : null;
  const slug = document.body.dataset.slug || '';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const params = new URLSearchParams(window.location.search);
  const motionParam = params.get('motion');
  const fromHome = params.get('from') === 'home';
  const motionEnabled = motionParam !== 'off';

  document.body.dataset.motion = motionEnabled ? 'on' : 'off';

  let leaving = false;
  let lastTile = null;

  function cleanUrl() {
    if (!window.location.search) return;
    try {
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    } catch (e) {
      // Ignore on origins/protocols that restrict history.replaceState (e.g. file://).
    }
  }

  // Smoothly reveal tiles when arriving from the homepage turn transition.
  if (fromHome && motionEnabled) {
    document.body.dataset.entering = 'true';
    cleanUrl();
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        document.body.dataset.entering = 'false';
      });
    });
  } else {
    cleanUrl();
  }

  function showMenu(restoreFocus) {
    vrDetail.hidden = true;
    vrPanels.hidden = false;
    vrWorld.dataset.detail = 'false';
    if (restoreFocus && lastTile) {
      lastTile.focus({ preventScroll: true });
    }
  }

  function openDetail(tile) {
    lastTile = tile;
    hideBeam();
    const titleEl = tile.querySelector('.vr-tile-title');
    const eraEl = tile.querySelector('.vr-tile-era');
    const descEl = tile.querySelector('.vr-tile-desc');
    const bodyEl = tile.querySelector('.vr-tile-body');
    const question = tile.dataset.question || '';

    vrDetailTitle.textContent = titleEl ? titleEl.textContent : '';
    if (vrDetailEra) {
      const eraText = eraEl ? eraEl.textContent.trim() : '';
      vrDetailEra.textContent = eraText;
      vrDetailEra.hidden = !eraText;
    }
    vrDetailDescription.textContent = descEl ? descEl.textContent : '';
    vrDetailQuestion.textContent = question;
    vrDetailQuestion.hidden = !question;

    if (bodyEl && bodyEl.innerHTML.trim() !== '') {
      vrDetailExtra.innerHTML = bodyEl.innerHTML;
      vrDetailExtra.hidden = false;
    } else {
      vrDetailExtra.replaceChildren();
      vrDetailExtra.hidden = true;
    }

    vrPanels.hidden = true;
    vrDetail.hidden = false;
    vrWorld.dataset.detail = 'true';
    vrDetailBack.focus({ preventScroll: true });
  }

  function returnHomeUrl() {
    const query = new URLSearchParams();
    if (slug) query.set('return', slug);
    if (motionParam === 'off' || motionParam === 'on') query.set('motion', motionParam);
    const qs = query.toString();
    return '../index.html' + (qs ? '?' + qs : '');
  }

  function navigateBack(event) {
    if (event) {
      // Preserve middle-click / Ctrl+click / Cmd+click "open in new tab".
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button === 1) return;
      event.preventDefault();
    }
    if (leaving) return;
    leaving = true;

    const target = returnHomeUrl();
    if (!motionEnabled) {
      window.location.href = target;
      return;
    }
    document.body.dataset.leaving = 'true';
    setTimeout(() => {
      window.location.href = target;
    }, 260);
  }

  // Dynamic holographic light beam projecting from the VR headset onto the hovered tile.
  const SVG_NS = 'http://www.w3.org/2000/svg';
  let beamSvg = null, beamCone = null, beamGlow = null, beamCore = null, beamPulse = null;
  let beamSrcHalo = null, beamDstHalo = null, beamDstDot = null;
  let beamGrad = null, beamConeGrad = null, beamSrcGrad = null, beamDstGrad = null;
  let beamActiveTile = null, beamRaf = null, beamInitialized = false;
  let curX = 0, curY = 0, tgtX = 0, tgtY = 0, srcX = 0, srcY = 0;

  function svgEl(tag, attrs) {
    const el = document.createElementNS(SVG_NS, tag);
    if (attrs) {
      Object.keys(attrs).forEach((k) => el.setAttribute(k, String(attrs[k])));
    }
    return el;
  }

  function ensureBeamLayer() {
    if (beamSvg || !vrWorld || !vrAvatar) return beamSvg;
    beamSvg = svgEl('svg', { class: 'vr-beam-layer', 'aria-hidden': 'true' });
    const defs = svgEl('defs');

    beamGrad = svgEl('linearGradient', { id: 'vr-beam-grad', gradientUnits: 'userSpaceOnUse' });
    beamGrad.append(
      svgEl('stop', { offset: '0%', 'stop-color': '#eaffff', 'stop-opacity': '0.95' }),
      svgEl('stop', { offset: '35%', 'stop-color': '#6ff7f5', 'stop-opacity': '0.88' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#eaffff', 'stop-opacity': '0.95' })
    );

    beamConeGrad = svgEl('linearGradient', { id: 'vr-beam-cone-grad', gradientUnits: 'userSpaceOnUse' });
    beamConeGrad.append(
      svgEl('stop', { offset: '0%', 'stop-color': '#6ff7f5', 'stop-opacity': '0.30' }),
      svgEl('stop', { offset: '65%', 'stop-color': '#6ff7f5', 'stop-opacity': '0.14' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#6ff7f5', 'stop-opacity': '0.03' })
    );

    beamSrcGrad = svgEl('radialGradient', { id: 'vr-beam-src-grad' });
    beamSrcGrad.append(
      svgEl('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': '0.95' }),
      svgEl('stop', { offset: '45%', 'stop-color': '#6ff7f5', 'stop-opacity': '0.55' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#6ff7f5', 'stop-opacity': '0' })
    );

    beamDstGrad = svgEl('radialGradient', { id: 'vr-beam-dst-grad' });
    beamDstGrad.append(
      svgEl('stop', { offset: '0%', 'stop-color': '#ffffff', 'stop-opacity': '0.95' }),
      svgEl('stop', { offset: '40%', 'stop-color': '#6ff7f5', 'stop-opacity': '0.55' }),
      svgEl('stop', { offset: '100%', 'stop-color': '#6ff7f5', 'stop-opacity': '0' })
    );

    const blurFilter = svgEl('filter', { id: 'vr-beam-blur', x: '-40%', y: '-40%', width: '180%', height: '180%' });
    blurFilter.append(svgEl('feGaussianBlur', { stdDeviation: '3.8' }));

    defs.append(beamGrad, beamConeGrad, beamSrcGrad, beamDstGrad, blurFilter);

    beamCone = svgEl('polygon', { fill: 'url(#vr-beam-cone-grad)' });
    beamGlow = svgEl('line', {
      stroke: 'url(#vr-beam-grad)',
      'stroke-width': '7',
      'stroke-linecap': 'round',
      filter: 'url(#vr-beam-blur)',
      opacity: '0.78'
    });
    beamCore = svgEl('line', {
      stroke: 'url(#vr-beam-grad)',
      'stroke-width': '2',
      'stroke-linecap': 'round',
      opacity: '0.95'
    });
    beamPulse = svgEl('line', {
      class: 'vr-beam-pulse',
      stroke: '#ffffff',
      'stroke-width': '2.6',
      'stroke-linecap': 'round',
      opacity: '0.9'
    });
    beamSrcHalo = svgEl('circle', { r: '18', fill: 'url(#vr-beam-src-grad)' });
    beamDstHalo = svgEl('circle', { r: '26', fill: 'url(#vr-beam-dst-grad)' });
    beamDstDot = svgEl('circle', { r: '3.2', fill: '#f2ffff' });

    beamSvg.append(defs, beamCone, beamGlow, beamCore, beamPulse, beamSrcHalo, beamDstHalo, beamDstDot);
    vrWorld.appendChild(beamSvg);
    return beamSvg;
  }

  function setBeamAccent(tile) {
    const computed = window.getComputedStyle(tile).getPropertyValue('--tile-accent').trim();
    const worldAccent = window.getComputedStyle(vrWorld).getPropertyValue('--vr-accent').trim();
    const accent = computed || worldAccent || '#6ff7f5';
    beamGrad.children[1].setAttribute('stop-color', accent);
    beamConeGrad.children[0].setAttribute('stop-color', accent);
    beamConeGrad.children[1].setAttribute('stop-color', accent);
    beamConeGrad.children[2].setAttribute('stop-color', accent);
    beamSrcGrad.children[1].setAttribute('stop-color', accent);
    beamSrcGrad.children[2].setAttribute('stop-color', accent);
    beamDstGrad.children[1].setAttribute('stop-color', accent);
    beamDstGrad.children[2].setAttribute('stop-color', accent);
  }

  function measureBeamEndpoints(tile) {
    const wRect = vrWorld.getBoundingClientRect();
    const aRect = vrAvatar.getBoundingClientRect();
    const targetEl = tile.querySelector('.vr-tile-icon svg') || tile.querySelector('.vr-tile-icon') || tile;
    const tRect = targetEl.getBoundingClientRect();
    // Emanate from the front VR glasses height behind the skull so the beam projects forward onto the screen.
    srcX = aRect.left + aRect.width * 0.50 - wRect.left;
    srcY = aRect.top + aRect.height * 0.28 - wRect.top;
    tgtX = tRect.left + tRect.width * 0.50 - wRect.left;
    tgtY = tRect.top + tRect.height * 0.50 - wRect.top;
    beamSvg.setAttribute('viewBox', '0 0 ' + Math.max(1, wRect.width) + ' ' + Math.max(1, wRect.height));
  }

  function paintBeam(x, y) {
    const dx = x - srcX;
    const dy = y - srcY;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const srcHalf = 5;
    const dstHalf = 34;

    const p1 = (srcX + nx * srcHalf).toFixed(1) + ',' + (srcY + ny * srcHalf).toFixed(1);
    const p2 = (srcX - nx * srcHalf).toFixed(1) + ',' + (srcY - ny * srcHalf).toFixed(1);
    const p3 = (x - nx * dstHalf).toFixed(1) + ',' + (y - ny * dstHalf).toFixed(1);
    const p4 = (x + nx * dstHalf).toFixed(1) + ',' + (y + ny * dstHalf).toFixed(1);
    beamCone.setAttribute('points', p1 + ' ' + p2 + ' ' + p3 + ' ' + p4);

    [beamGrad, beamConeGrad].forEach((g) => {
      g.setAttribute('x1', srcX.toFixed(1));
      g.setAttribute('y1', srcY.toFixed(1));
      g.setAttribute('x2', x.toFixed(1));
      g.setAttribute('y2', y.toFixed(1));
    });

    [beamGlow, beamCore, beamPulse].forEach((line) => {
      line.setAttribute('x1', srcX.toFixed(1));
      line.setAttribute('y1', srcY.toFixed(1));
      line.setAttribute('x2', x.toFixed(1));
      line.setAttribute('y2', y.toFixed(1));
    });

    beamSrcHalo.setAttribute('cx', srcX.toFixed(1));
    beamSrcHalo.setAttribute('cy', srcY.toFixed(1));
    beamDstHalo.setAttribute('cx', x.toFixed(1));
    beamDstHalo.setAttribute('cy', y.toFixed(1));
    beamDstDot.setAttribute('cx', x.toFixed(1));
    beamDstDot.setAttribute('cy', y.toFixed(1));
  }

  function stepBeam() {
    if (!beamActiveTile) {
      beamRaf = null;
      return;
    }
    measureBeamEndpoints(beamActiveTile);
    const ease = motionEnabled ? 0.24 : 1;
    curX += (tgtX - curX) * ease;
    curY += (tgtY - curY) * ease;
    paintBeam(curX, curY);
    if (Math.hypot(tgtX - curX, tgtY - curY) > 0.6) {
      beamRaf = requestAnimationFrame(stepBeam);
    } else {
      curX = tgtX;
      curY = tgtY;
      paintBeam(curX, curY);
      beamRaf = null;
    }
  }

  function showBeam(tile) {
    if (leaving || !vrDetail.hidden || !vrAvatar) return;
    if (!ensureBeamLayer()) return;
    beamActiveTile = tile;
    setBeamAccent(tile);
    measureBeamEndpoints(tile);
    if (!beamInitialized || !motionEnabled) {
      curX = tgtX;
      curY = tgtY;
      beamInitialized = true;
    }
    paintBeam(curX, curY);
    beamSvg.dataset.active = 'true';
    if (beamRaf === null && motionEnabled) {
      beamRaf = requestAnimationFrame(stepBeam);
    }
  }

  function hideBeam() {
    beamActiveTile = null;
    if (beamRaf !== null) {
      cancelAnimationFrame(beamRaf);
      beamRaf = null;
    }
    if (beamSvg) {
      beamSvg.dataset.active = 'false';
    }
  }

  document.querySelectorAll('.vr-tile').forEach((tile) => {
    tile.addEventListener('click', () => openDetail(tile));
    tile.addEventListener('pointerenter', (event) => {
      if (event.pointerType === 'mouse') showBeam(tile);
    });
    tile.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse' && beamActiveTile === tile) hideBeam();
    });
    tile.addEventListener('focus', () => {
      if (tile.matches(':focus-visible')) showBeam(tile);
    });
    tile.addEventListener('blur', () => {
      if (beamActiveTile === tile) hideBeam();
    });
  });

  window.addEventListener('resize', () => {
    if (beamActiveTile) {
      measureBeamEndpoints(beamActiveTile);
      paintBeam(curX, curY);
    }
  });

  if (vrDetailBack) {
    vrDetailBack.addEventListener('click', () => showMenu(true));
  }

  if (vrBack) {
    vrBack.addEventListener('click', navigateBack);
  }

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || leaving) return;
    if (vrScreenRef && vrScreenRef.dataset.resourcesOpen === 'true') {
      event.preventDefault();
      event.stopImmediatePropagation();
      setResourcesOpen(false, true);
      return;
    }
    if (!vrDetail.hidden) {
      showMenu(true);
    } else {
      navigateBack();
    }
  }, true);

  // Shared 4-button dock flanking the avatar head + full-height slide-up drawer inside .vr-screen.
  // Data loads from ../assets/resources-data.js (window.MOINI_RESOURCES) with optional
  // local preview overrides saved by /resources-config.html (localStorage key: moini_resources_v1).
  const RES_STORAGE_KEY = 'moini_resources_v1';
  const RES_SECTIONS = [
    { key: 'whitepapers', label: 'Whitepapers', side: 'left', emptyMsg: 'No whitepapers added yet.' },
    { key: 'importantLinks', label: 'Important Links', side: 'left', emptyMsg: 'No important links added yet.' },
    { key: 'assets', label: 'Assets & Templates', side: 'right', emptyMsg: 'No assets or templates added yet.' },
    { key: 'media', label: 'Media Library', side: 'right', emptyMsg: 'No media items added yet.' }
  ];

  const vrScreenRef = document.getElementById('vr-screen') || (vrWorld ? vrWorld.querySelector('.vr-screen') : null);
  let resDrawer = null;
  let resEyebrow = null;
  let resTitle = null;
  let resBody = null;
  let resCloseBtn = null;
  let resActiveKey = null;
  let resDock = null;
  let headQuote = null;
  const resButtons = {};

  function alignResDock() {
    if (!vrWorld || !vrAvatar) return;
    if (window.matchMedia('(max-width: 960px), (orientation: portrait)').matches) {
      if (resDock) {
        resDock.style.removeProperty('top');
        resDock.style.removeProperty('--dock-gap');
      }
      if (headQuote) {
        headQuote.style.removeProperty('top');
      }
      return;
    }
    const wRect = vrWorld.getBoundingClientRect();
    const aRect = vrAvatar.getBoundingClientRect();
    if (!wRect.height || !aRect.height) return;
    if (resDock) {
      // Align vertical center of all 4 buttons lower alongside the avatar (42% from sprite top).
      const earY = (aRect.top + aRect.height * 0.42) - wRect.top;
      // Hug close beside the outer edge of each ear (~0.60 of square avatar width covers ear-to-ear + slight padding).
      const earGap = Math.max(92, Math.round(aRect.width * 0.60));
      resDock.style.top = Math.round(earY) + 'px';
      resDock.style.setProperty('--dock-gap', earGap + 'px');
    }
    if (headQuote && vrScreenRef) {
      const sRect = vrScreenRef.getBoundingClientRect();
      const screenBottom = sRect.bottom - wRect.top;
      const headTop = (aRect.top + aRect.height * 0.08) - wRect.top;
      const quoteY = (screenBottom + headTop) * 0.5;
      headQuote.style.top = Math.round(quoteY) + 'px';
    }
  }

  function loadPageResources() {
    const base = (window.MOINI_RESOURCES && window.MOINI_RESOURCES[slug]) ? window.MOINI_RESOURCES[slug] : {};
    const out = {
      whitepapers: Array.isArray(base.whitepapers) ? base.whitepapers : [],
      importantLinks: Array.isArray(base.importantLinks) ? base.importantLinks : [],
      assets: Array.isArray(base.assets) ? base.assets : [],
      media: Array.isArray(base.media) ? base.media : []
    };
    try {
      const raw = localStorage.getItem(RES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed[slug]) {
          RES_SECTIONS.forEach((s) => {
            if (Array.isArray(parsed[slug][s.key])) {
              out[s.key] = parsed[slug][s.key];
            }
          });
        }
      }
    } catch (e) {
      // Ignore unavailable/corrupt localStorage
    }
    return out;
  }

  function makeIcon(pathD, viewBox) {
    const svg = svgEl('svg', {
      viewBox: viewBox || '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.8',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    });
    svg.appendChild(svgEl('path', { d: pathD }));
    return svg;
  }

  function makeBlockLaunchIcon() {
    const svg = svgEl('svg', {
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.8',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true'
    });
    svg.appendChild(svgEl('path', { d: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5' }));
    return svg;
  }

  function formatDisplayUrl(url) {
    const clean = (url || '').trim();
    if (!clean) return '';
    try {
      const u = new URL(clean, window.location.href);
      return u.hostname + (u.pathname && u.pathname !== '/' ? u.pathname : '');
    } catch (e) {
      return clean;
    }
  }

  function renderDrawerSection(key) {
    const sec = RES_SECTIONS.find((s) => s.key === key) || RES_SECTIONS[0];
    const data = loadPageResources();
    const items = data[sec.key] || [];
    const pageAccent = (vrWorld && window.getComputedStyle(vrWorld).getPropertyValue('--vr-accent').trim()) || '#5ec9e6';

    resDrawer.style.setProperty('--drawer-accent', pageAccent);
    resDrawer.dataset.section = sec.key;
    resEyebrow.textContent = document.body.dataset.topic || 'Resources';
    resTitle.textContent = sec.label;
    resBody.replaceChildren();

    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'vr-res-empty';
      empty.textContent = sec.emptyMsg + ' Add items from /resources-config.html.';
      resBody.appendChild(empty);
      return;
    }

    if (sec.key === 'whitepapers') {
      // Dedicated full-width whitepaper thumbnail grid (no Important Links here).
      const grid = document.createElement('div');
      grid.className = 'vr-res-wp-grid';
      grid.dataset.count = String(Math.min(items.length, 3));

      items.forEach((wp, idx) => {
        const hasUrl = Boolean(wp.url && wp.url.trim());
        const card = document.createElement(hasUrl ? 'a' : 'div');
        card.className = hasUrl ? 'vr-res-wp-card is-linked' : 'vr-res-wp-card is-placeholder';
        if (hasUrl) {
          card.href = wp.url;
          card.target = '_blank';
          card.rel = 'noopener noreferrer';
        }

        const thumb = document.createElement('div');
        thumb.className = 'vr-res-wp-thumb';
        if (wp.thumb && wp.thumb.trim()) {
          const img = document.createElement('img');
          img.src = wp.thumb;
          img.alt = wp.title || ('Whitepaper ' + (idx + 1));
          img.loading = 'lazy';
          thumb.appendChild(img);
        } else {
          const ph = document.createElement('div');
          ph.className = 'vr-res-thumb-ph';
          ph.appendChild(makeIcon('M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5'));
          const tag = document.createElement('span');
          tag.className = 'vr-res-thumb-tag';
          tag.textContent = 'WP ' + String(idx + 1).padStart(2, '0');
          const hint = document.createElement('span');
          hint.className = 'vr-res-thumb-hint';
          hint.textContent = 'Add thumbnail in config';
          ph.append(tag, hint);
          thumb.appendChild(ph);
        }

        const meta = document.createElement('div');
        meta.className = 'vr-res-card-meta';
        const titleRow = document.createElement('div');
        titleRow.className = 'vr-res-card-title-row';
        const wpTitle = document.createElement('div');
        wpTitle.className = 'vr-res-card-title';
        wpTitle.textContent = wp.title || ('Whitepaper ' + String(idx + 1).padStart(2, '0'));
        titleRow.appendChild(wpTitle);
        if (hasUrl) {
          titleRow.appendChild(makeBlockLaunchIcon());
        }
        const wpDesc = document.createElement('div');
        wpDesc.className = 'vr-res-card-desc';
        wpDesc.textContent = wp.desc || '';
        meta.append(titleRow, wpDesc);

        card.append(thumb, meta);
        grid.appendChild(card);
      });

      resBody.appendChild(grid);
      return;
    }

    if (sec.key === 'importantLinks') {
      const grid = document.createElement('div');
      grid.className = 'vr-res-items-grid is-links';

      items.forEach((item, idx) => {
        const hasUrl = Boolean(item.url && item.url.trim());
        const card = document.createElement(hasUrl ? 'a' : 'div');
        card.className = hasUrl ? 'vr-res-item-card is-linked' : 'vr-res-item-card is-placeholder';
        if (hasUrl) {
          card.href = item.url;
          card.target = '_blank';
          card.rel = 'noopener noreferrer';
        }

        const top = document.createElement('div');
        top.className = 'vr-res-item-top';
        const icon = document.createElement('span');
        icon.className = 'vr-res-item-icon';
        icon.appendChild(makeIcon('M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'));
        top.appendChild(icon);
        if (hasUrl) top.appendChild(makeBlockLaunchIcon());

        const title = document.createElement('div');
        title.className = 'vr-res-card-title';
        title.textContent = item.title || item.label || ('Important Link ' + String(idx + 1).padStart(2, '0'));
        const desc = document.createElement('div');
        desc.className = 'vr-res-card-desc';
        desc.textContent = item.desc || '';

        card.append(top, title, desc);
        if (hasUrl) {
          const host = document.createElement('div');
          host.className = 'vr-res-item-url';
          host.textContent = formatDisplayUrl(item.url);
          card.appendChild(host);
        }
        grid.appendChild(card);
      });

      resBody.appendChild(grid);
      return;
    }

    if (sec.key === 'assets') {
      const grid = document.createElement('div');
      grid.className = 'vr-res-items-grid is-assets';

      items.forEach((item, idx) => {
        const hasUrl = Boolean(item.url && item.url.trim());
        const card = document.createElement(hasUrl ? 'a' : 'div');
        card.className = hasUrl ? 'vr-res-item-card is-linked' : 'vr-res-item-card is-placeholder';
        if (hasUrl) {
          card.href = item.url;
          card.target = '_blank';
          card.rel = 'noopener noreferrer';
        }

        const top = document.createElement('div');
        top.className = 'vr-res-item-top';
        const icon = document.createElement('span');
        icon.className = 'vr-res-item-icon';
        icon.appendChild(makeIcon('M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'));
        top.appendChild(icon);
        if (hasUrl) top.appendChild(makeBlockLaunchIcon());

        const title = document.createElement('div');
        title.className = 'vr-res-card-title';
        title.textContent = item.title || ('Asset / Template ' + String(idx + 1).padStart(2, '0'));
        const desc = document.createElement('div');
        desc.className = 'vr-res-card-desc';
        desc.textContent = item.desc || '';

        const action = document.createElement('div');
        action.className = 'vr-res-item-action';
        action.textContent = hasUrl ? 'Open Template / Asset ↗' : 'Link not added yet';

        card.append(top, title, desc, action);
        grid.appendChild(card);
      });

      resBody.appendChild(grid);
      return;
    }

    // Media Library: crisp 16:9 thumbnail + play badge + title & description
    const grid = document.createElement('div');
    grid.className = 'vr-res-media-grid';
    items.forEach((item, idx) => {
      const hasUrl = Boolean(item.url && item.url.trim());
      const card = document.createElement(hasUrl ? 'a' : 'div');
      card.className = hasUrl ? 'vr-res-media-card is-linked' : 'vr-res-media-card is-placeholder';
      if (hasUrl) {
        card.href = item.url;
        card.target = '_blank';
        card.rel = 'noopener noreferrer';
      }

      const thumb = document.createElement('div');
      thumb.className = 'vr-res-media-thumb';
      if (item.thumb && item.thumb.trim()) {
        const img = document.createElement('img');
        img.src = item.thumb;
        img.alt = item.title || ('Media Item ' + (idx + 1));
        img.loading = 'lazy';
        thumb.appendChild(img);
        const playOverlay = document.createElement('span');
        playOverlay.className = 'vr-res-play-badge';
        playOverlay.innerHTML = '&#9654;';
        thumb.appendChild(playOverlay);
      } else {
        const ph = document.createElement('div');
        ph.className = 'vr-res-thumb-ph is-media';
        ph.appendChild(makeIcon('M8 5v14l11-7z'));
        const hint = document.createElement('span');
        hint.className = 'vr-res-thumb-hint';
        hint.textContent = hasUrl ? 'Open media' : 'Media slot ' + String(idx + 1).padStart(2, '0');
        ph.appendChild(hint);
        thumb.appendChild(ph);
      }

      const meta = document.createElement('div');
      meta.className = 'vr-res-card-meta';
      const titleRow = document.createElement('div');
      titleRow.className = 'vr-res-card-title-row';
      const mTitle = document.createElement('div');
      mTitle.className = 'vr-res-card-title';
      mTitle.textContent = item.title || ('Media Item ' + String(idx + 1).padStart(2, '0'));
      titleRow.appendChild(mTitle);
      if (hasUrl) titleRow.appendChild(makeBlockLaunchIcon());
      const mDesc = document.createElement('div');
      mDesc.className = 'vr-res-card-desc';
      mDesc.textContent = item.desc || '';
      meta.append(titleRow, mDesc);

      card.append(thumb, meta);
      grid.appendChild(card);
    });
    resBody.appendChild(grid);
  }

  function setResourcesOpen(open, restoreFocus, sectionKey) {
    if (!vrScreenRef || !resDrawer) return;
    const isOpen = Boolean(open);
    if (isOpen && sectionKey) {
      resActiveKey = sectionKey;
      renderDrawerSection(sectionKey);
    }

    vrScreenRef.dataset.resourcesOpen = isOpen ? 'true' : 'false';
    resDrawer.dataset.open = isOpen ? 'true' : 'false';
    resDrawer.setAttribute('aria-hidden', isOpen ? 'false' : 'true');

    RES_SECTIONS.forEach((s) => {
      const btn = resButtons[s.key];
      if (!btn) return;
      const active = isOpen && resActiveKey === s.key;
      btn.dataset.open = active ? 'true' : 'false';
      btn.setAttribute('aria-expanded', active ? 'true' : 'false');
    });

    if (isOpen) {
      hideBeam();
      if (resCloseBtn) {
        setTimeout(() => {
          if (resDrawer.dataset.open === 'true') resCloseBtn.focus({ preventScroll: true });
        }, motionEnabled ? 120 : 0);
      }
    } else {
      const prevBtn = resActiveKey ? resButtons[resActiveKey] : null;
      resActiveKey = null;
      if (restoreFocus && prevBtn) prevBtn.focus({ preventScroll: true });
    }
  }

  function buildResourcesDrawer() {
    if (!vrWorld || !vrScreenRef || vrScreenRef.querySelector('.vr-resources-shell')) return;

    const shell = document.createElement('div');
    shell.className = 'vr-resources-shell';

    resDrawer = document.createElement('section');
    resDrawer.className = 'vr-resources-drawer';
    resDrawer.id = 'vr-resources-drawer';
    resDrawer.dataset.open = 'false';
    resDrawer.setAttribute('aria-hidden', 'true');
    resDrawer.setAttribute('aria-label', 'Page resources drawer');

    const header = document.createElement('div');
    header.className = 'vr-res-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'vr-res-title-wrap';
    resEyebrow = document.createElement('span');
    resEyebrow.className = 'vr-res-eyebrow';
    resTitle = document.createElement('h2');
    resTitle.className = 'vr-res-title';
    titleWrap.append(resEyebrow, resTitle);

    resCloseBtn = document.createElement('button');
    resCloseBtn.type = 'button';
    resCloseBtn.className = 'vr-res-close';
    resCloseBtn.setAttribute('aria-label', 'Close drawer');
    resCloseBtn.innerHTML = '<span>Close</span><span class="vr-res-close-chev" aria-hidden="true">&#9662;</span>';
    resCloseBtn.addEventListener('click', () => setResourcesOpen(false, true));

    header.append(titleWrap, resCloseBtn);

    resBody = document.createElement('div');
    resBody.className = 'vr-res-body';

    resDrawer.append(header, resBody);
    shell.appendChild(resDrawer);
    vrScreenRef.dataset.resourcesOpen = 'false';
    vrScreenRef.appendChild(shell);

    // 4 flat corporate block buttons flanking the VR avatar head at the bottom of .vr-world
    const dock = document.createElement('nav');
    dock.className = 'vr-res-dock';
    dock.setAttribute('aria-label', 'Resource sections');

    const leftGroup = document.createElement('div');
    leftGroup.className = 'vr-res-dock-group is-left';
    const gap = document.createElement('div');
    gap.className = 'vr-res-dock-gap';
    gap.setAttribute('aria-hidden', 'true');
    const rightGroup = document.createElement('div');
    rightGroup.className = 'vr-res-dock-group is-right';

    RES_SECTIONS.forEach((sec) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vr-res-block-btn';
      btn.dataset.section = sec.key;
      btn.dataset.open = 'false';
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-controls', 'vr-resources-drawer');

      const label = document.createElement('span');
      label.className = 'vr-res-block-title';
      label.textContent = sec.label;

      const icon = document.createElement('span');
      icon.className = 'vr-res-block-icon';
      icon.appendChild(makeBlockLaunchIcon());

      btn.append(label, icon);
      btn.addEventListener('click', () => {
        const alreadyOpen = vrScreenRef.dataset.resourcesOpen === 'true' && resActiveKey === sec.key;
        setResourcesOpen(!alreadyOpen, false, sec.key);
      });

      resButtons[sec.key] = btn;
      if (sec.side === 'left') leftGroup.appendChild(btn);
      else rightGroup.appendChild(btn);
    });

    dock.append(leftGroup, gap, rightGroup);
    vrWorld.appendChild(dock);
    resDock = dock;

    // Subtle single-line attribution centered above the avatar's head between #vr-screen and the crown.
    headQuote = document.createElement('p');
    headQuote.className = 'vr-head-quote';
    headQuote.textContent = 'This AI Native Open Engineering point of view is a reflection of the intellectual capital I\u2019ve cultivated and the thought leadership I aim to contribute to the world - Mohammed Abdul Qadeer Moini';
    vrWorld.appendChild(headQuote);

    alignResDock();
    requestAnimationFrame(alignResDock);
  }

  buildResourcesDrawer();
  window.addEventListener('resize', alignResDock);
  window.addEventListener('load', alignResDock);

  // Reset leaving state if restored from browser back/forward cache.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      leaving = false;
      document.body.dataset.leaving = 'false';
      document.body.dataset.entering = 'false';
    }
  });

  // Keep initial focus on the back link when arriving from the homepage.
  if (fromHome && vrBack) {
    vrBack.focus({ preventScroll: true });
  }
})();
