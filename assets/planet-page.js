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
  const motionEnabled = motionParam === 'off' ? false : motionParam === 'on' ? true : !reduced.matches;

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
    if (!vrDetail.hidden) {
      showMenu(true);
    } else {
      navigateBack();
    }
  });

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
