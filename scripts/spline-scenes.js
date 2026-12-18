/* Image-first Spline scenes with non-destructive poster/3D switching.
 *
 * WebGPU scenes can keep rendering briefly after <spline-viewer> is detached.
 * Detaching the viewer on "Show still image" caused repeated zero-sized
 * swapchain/texture errors on some browsers. The viewer is therefore mounted
 * at most once per page and ALWAYS retains its measurable dimensions.
 * Switching back to the still preview only changes the visible layer and
 * pointer access; it does not dispose of the WebGPU render surface.
 *
 * Tradeoff: once loaded, a scene may continue using GPU resources under
 * the still image. It is not unloaded until the page itself is closed.
 */
(() => {
  'use strict';

  const SDK = 'https://cdn.spline.design/@splinetool/viewer@2.0.75/build/spline-viewer.js';
  let sdkPromise;

  function media(query) {
    try { return window.matchMedia(query).matches; } catch { return false; }
  }

  function loadViewerLibrary() {
    if (!sdkPromise) {
      sdkPromise = new Promise((resolve, reject) => {
        if (customElements.get('spline-viewer')) {
          resolve();
          return;
        }
        const script = document.createElement('script');
        script.type = 'module';
        script.src = SDK;
        script.onload = () => customElements.whenDefined('spline-viewer').then(resolve, reject);
        script.onerror = () => reject(new Error('Spline viewer library is unavailable'));
        document.head.appendChild(script);
      }).catch((error) => {
        sdkPromise = null;
        throw error;
      });
    }
    return sdkPromise;
  }

  // Mount only into an actual, measurable layout box.
  function waitForLayout(element, active, maxWaitMs = 8000) {
    return new Promise((resolve, reject) => {
      let observer;
      let frame;
      let timer;
      let finished = false;

      const cleanup = () => {
        if (observer) observer.disconnect();
        if (frame != null) cancelAnimationFrame(frame);
        if (timer != null) clearTimeout(timer);
      };
      const finish = (box, error) => {
        if (finished) return;
        finished = true;
        cleanup();
        if (error) reject(error);
        else resolve(box);
      };
      const check = () => {
        if (!active() || !element.isConnected) {
          finish(null, new Error('Scene loading cancelled'));
          return;
        }
        const box = element.getBoundingClientRect();
        if (box.width >= 32 && box.height >= 32) finish(box);
      };

      timer = setTimeout(() => finish(null, new Error('3D container has no usable size')), maxWaitMs);
      if ('ResizeObserver' in window) {
        observer = new ResizeObserver(check);
        observer.observe(element);
      }
      frame = requestAnimationFrame(check);
    });
  }

  document.querySelectorAll('[data-spline-scene]').forEach((stage) => {
    const slot = stage.querySelector('.spline-canvas-slot');
    const heroControls = stage.closest('.hero')?.querySelector('.hero-spline-controls');
    const action = stage.querySelector('.spline-action') || heroControls?.querySelector('.spline-action');
    const status = stage.querySelector('.spline-status') || heroControls?.querySelector('.hero-spline-status');
    const sceneURL = stage.dataset.splineScene;
    if (!slot || !action || !sceneURL) return;

    let viewer = null;
    let loading = false;
    let loaded = false;
    let showing3D = false;
    let unavailable = false;
    let loadTimer = null;
    let revision = 0;

    const showStatus = (message) => { if (status) status.textContent = message; };
    const showAction = (message, disabled = false) => {
      action.textContent = message;
      action.disabled = disabled;
      action.setAttribute('aria-label', message === 'Show still image'
        ? 'Switch to the still image preview' : message);
    };
    const stopTimer = () => {
      if (loadTimer !== null) {
        clearTimeout(loadTimer);
        loadTimer = null;
      }
    };

    // Never remove a mounted Spline viewer when switching images: the WebGPU
    // renderer may still have active frames and will otherwise target a 0px
    // surface. The parent slot stays the same size in BOTH presentation modes.
    function showPoster(message) {
      showing3D = false;
      stage.classList.remove('spline-ready', 'spline-loading');
      if (unavailable) {
        showAction('3D unavailable', true);
        showStatus(message || 'Still image shown. Reload the page to retry 3D.');
      } else if (loaded) {
        showAction('Return to interactive 3D');
        showStatus(message || 'Still image shown · 3D ready to return.');
      } else if (loading) {
        showAction('Loading 3D…', true);
        showStatus(message || 'Still image shown while 3D loads…');
      } else {
        showAction('Try interactive 3D');
        showStatus(message || 'Still image selected.');
      }
    }

    function showLoadedScene() {
      if (!viewer || !loaded || unavailable) return;
      showing3D = true;
      loading = false;
      stage.classList.remove('spline-loading');
      stage.classList.add('spline-ready');
      showAction('Show still image');
      showStatus('Interactive 3D ready — drag to explore.');
    }

    function startTimer() {
      stopTimer();
      loadTimer = setTimeout(() => {
        if (!loading || loaded) return;
        // Keep the viewer mounted if it has already been created. Unmounting
        // mid-frame risks the same WebGPU cleanup errors as the poster toggle.
        loading = false;
        showPoster('3D is taking longer than expected. Still image shown.');
      }, 45000);
    }

    async function show3D() {
      if (unavailable || loading) return;
      if (loaded) {
        showLoadedScene(); // Reuse the SAME viewer; no second download/mount.
        return;
      }
      if (viewer) {
        // The existing viewer has not completed loading. Resume waiting
        // rather than mounting a second renderer in the same slot.
        loading = true;
        stage.classList.add('spline-loading');
        showAction('Loading 3D…', true);
        showStatus('Waiting for interactive 3D…');
        startTimer();
        return;
      }

      loading = true;
      const currentRevision = ++revision;
      const active = () => loading && currentRevision === revision;
      stage.classList.add('spline-loading');
      showAction('Loading 3D…', true);
      showStatus('Loading interactive 3D…');

      try {
        const [box] = await Promise.all([waitForLayout(slot, active), loadViewerLibrary()]);
        if (!active()) return;

        const element = document.createElement('spline-viewer');
        element.setAttribute('url', sceneURL);
        element.setAttribute('renderer', 'auto'); // Prefer WebGPU when supported.
        element.setAttribute('loading', 'eager');
        element.setAttribute('events-target', 'local');
        element.setAttribute('width', String(Math.max(32, Math.round(box.width))));
        element.setAttribute('height', String(Math.max(32, Math.round(box.height))));
        element.setAttribute('aria-label', stage.dataset.splineLabel || 'Interactive 3D scene');
        viewer = element;

        element.addEventListener('load-complete', () => {
          if (viewer !== element || unavailable) return;
          stopTimer();
          loaded = true;
          loading = false;
          // Initial load presents the live scene. Later loads after a timeout
          // keep the poster shown until the visitor opts back into 3D.
          if (showing3D || stage.classList.contains('spline-loading')) {
            showLoadedScene();
          } else {
            showPoster('Still image shown · 3D is ready.');
          }
        });
        element.addEventListener('context-loss', () => {
          if (viewer !== element) return;
          stopTimer();
          unavailable = true;
          loading = false;
          loaded = false;
          // Never detach the broken WebGPU element while it is still rendering.
          showPoster('3D graphics unavailable. Still image shown. Reload to retry.');
        });

        // This append happens ONCE for each page visit. Subsequent toggles
        // only adjust class names, leaving the canvas's backing size intact.
        slot.appendChild(element);
        startTimer();
      } catch (error) {
        if (!active()) return;
        loading = false;
        stage.classList.remove('spline-loading');
        showPoster('3D unavailable right now. Still image shown.');
      }
    }

    action.addEventListener('click', () => {
      if (showing3D) showPoster();
      else show3D();
    });

    if (stage.dataset.splineAutoload === 'desktop') {
      const net = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      const slow = !!(net?.saveData || /(^|-)2g$/.test(net?.effectiveType || ''));
      if (!slow && !media('(prefers-reduced-motion: reduce)') && media('(min-width: 741px)')) {
        const startWhenIdle = () => {
          if ('requestIdleCallback' in window) requestIdleCallback(show3D, { timeout: 2400 });
          else setTimeout(show3D, 900);
        };
        if (document.readyState === 'complete') startWhenIdle();
        else window.addEventListener('load', startWhenIdle, { once: true });
      }
    }
  });
})();
