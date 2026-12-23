(() => {
  'use strict';

  /* ========================================================================
     KONFIGURATION
     ========================================================================
     Passwort-Hash in der Browser-Konsole (F12 -> Console) erzeugen:

     crypto.subtle.digest('SHA-256', new TextEncoder().encode('[DEIN-PASSWORT]'))
       .then(b => console.log([...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')));

     Kopiere den ausgegebenen 64-stelligen Hex-String unten in PASSWORD_SHA256.
     Das Klartext-Passwort selbst steht nirgendwo im Code.
     ======================================================================== */
  const CONFIG = {
    PASSWORD_SHA256: '25af41cc6460d288574760f0635e51f882eff62badce600e256cd0b19572807f',
    SESSION_KEY: 'xmas2026_unlocked',
    SCRATCH_REVEAL_THRESHOLD: 0.52,
  };

  /* ========================================================================
     HILFSFUNKTIONEN
     ======================================================================== */
  async function sha256Hex(text) {
    if (!window.crypto || !window.crypto.subtle) {
      throw new Error('WEB_CRYPTO_UNAVAILABLE');
    }
    const bytes = new TextEncoder().encode(text);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', bytes);
    return [...new Uint8Array(hashBuffer)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return '--:--';
    const total = Math.floor(seconds);
    const mins = Math.floor(total / 60);
    const secs = String(total % 60).padStart(2, '0');
    return `${mins}:${secs}`;
  }

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function encodeAssetPath(path) {
    return path ? encodeURI(path) : '';
  }

  /* ========================================================================
     1. PASSWORT-GATE
     ======================================================================== */
  function initPasswordGate({ onUnlock, onLock }) {
    const gate = document.getElementById('password-gate');
    const siteContent = document.getElementById('site-content');
    const form = document.getElementById('gate-form');
    const input = document.getElementById('gate-password');
    const toggleBtn = document.getElementById('toggle-password');
    const errorEl = document.getElementById('gate-error');
    const card = gate.querySelector('.gate-card');
    const lockBtn = document.getElementById('lock-site-btn');

    let isUnlocked = false;

    function showMainContent({ immediate = false } = {}) {
      if (isUnlocked) return;
      isUnlocked = true;
      siteContent.hidden = false;

      const finalize = () => {
        gate.hidden = true;
        gate.classList.remove('is-leaving');
        window.requestAnimationFrame(() => onUnlock());
      };

      if (immediate || prefersReducedMotion()) {
        finalize();
        return;
      }

      gate.classList.add('is-leaving');
      void gate.offsetHeight;
      const animations = gate.getAnimations();
      if (animations.length === 0) {
        finalize();
      } else {
        let done = false;
        const finishOnce = () => {
          if (done) return;
          done = true;
          finalize();
        };
        gate.addEventListener('transitionend', finishOnce, { once: true });
        window.setTimeout(finishOnce, 650);
      }
    }

    // Bereits in dieser Sitzung entsperrt?
    if (sessionStorage.getItem(CONFIG.SESSION_KEY) === '1') {
      showMainContent({ immediate: true });
    } else {
      window.setTimeout(() => input.focus(), 50);
    }

    toggleBtn.addEventListener('click', () => {
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      toggleBtn.setAttribute('aria-label', showing ? 'Passwort anzeigen' : 'Passwort verbergen');
      input.focus();
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      errorEl.textContent = '';

      const value = input.value.trim();
      if (!value) {
        errorEl.textContent = 'Bitte gebt zuerst das Weihnachtswort ein.';
        input.focus();
        return;
      }

      try {
        const digest = await sha256Hex(value);
        if (digest === CONFIG.PASSWORD_SHA256.toLowerCase()) {
          sessionStorage.setItem(CONFIG.SESSION_KEY, '1');
          input.value = '';
          showMainContent();
        } else {
          errorEl.textContent = 'Das passt noch nicht ganz – versucht es gern noch einmal.';
          card.classList.remove('is-shaking');
          void card.offsetWidth;
          card.classList.add('is-shaking');
          input.select();
        }
      } catch (err) {
        errorEl.textContent =
          err.message === 'WEB_CRYPTO_UNAVAILABLE'
            ? 'Hinweis: Für die Passwortprüfung bitte über HTTPS (z. B. GitHub Pages) oder localhost öffnen.'
            : 'Etwas ist schiefgelaufen. Bitte noch einmal versuchen.';
      }
    });

    if (lockBtn) {
      lockBtn.addEventListener('click', () => {
        onLock();
        const lightbox = document.getElementById('lightbox');
        if (lightbox && lightbox.open) {
          lightbox.close();
        }
        sessionStorage.removeItem(CONFIG.SESSION_KEY);
        isUnlocked = false;
        gate.hidden = false;
        gate.classList.remove('is-leaving');
        siteContent.hidden = true;
        errorEl.textContent = '';
        input.value = '';
        window.scrollTo({ top: 0, behavior: 'auto' });
        input.focus();
      });
    }
  }

  /* ========================================================================
     2. FAMILIEN-WRAPPED 2026 (Snap-Scrolling + Fortschrittsbalken)
     ======================================================================== */
  function initWrapped() {
    const track = document.getElementById('wrapped-track');
    const slides = [...track.querySelectorAll('.wrapped-slide')];
    const segments = [...document.querySelectorAll('#wrapped-progress .progress-segment')];
    const counter = document.getElementById('wrapped-counter');
    const prevBtn = document.getElementById('wrapped-prev');
    const nextBtn = document.getElementById('wrapped-next');

    let activeIndex = 0;

    function updateIndicators(index) {
      const clamped = Math.max(0, Math.min(index, slides.length - 1));
      activeIndex = clamped;

      segments.forEach((seg, i) => {
        seg.classList.toggle('is-passed', i < clamped);
        if (i === clamped) {
          seg.setAttribute('aria-current', 'true');
        } else {
          seg.removeAttribute('aria-current');
        }
      });

      counter.textContent = `${clamped + 1} / ${slides.length}`;
      prevBtn.disabled = clamped === 0;
      nextBtn.disabled = clamped === slides.length - 1;
    }

    function goToSlide(index) {
      const targetIndex = Math.max(0, Math.min(index, slides.length - 1));
      const targetSlide = slides[targetIndex];
      targetSlide.scrollIntoView({
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
        inline: 'start',
        block: 'nearest',
      });
      updateIndicators(targetIndex);
    }

    segments.forEach((seg) => {
      seg.addEventListener('click', () => {
        const idx = Number(seg.dataset.slideIndex);
        goToSlide(idx);
      });
    });

    prevBtn.addEventListener('click', () => goToSlide(activeIndex - 1));
    nextBtn.addEventListener('click', () => goToSlide(activeIndex + 1));

    track.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        goToSlide(activeIndex + 1);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        goToSlide(activeIndex - 1);
      }
    });

    // Synchronisation mit dem aktiven Snap-Ziel:
    // Nativ über scrollsnapchange, mit IntersectionObserver als Fallback (Safari/Firefox)
    if ('onscrollsnapchange' in HTMLElement.prototype) {
      track.addEventListener('scrollsnapchange', (event) => {
        const snapped = event.snapTargetInline;
        const idx = slides.indexOf(snapped);
        if (idx !== -1) updateIndicators(idx);
      });
    } else {
      const observer = new IntersectionObserver(
        (entries) => {
          const mostVisible = entries
            .filter((e) => e.isIntersecting)
            .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

          if (mostVisible) {
            const idx = slides.indexOf(mostVisible.target);
            if (idx !== -1) updateIndicators(idx);
          }
        },
        {
          root: track,
          threshold: [0.55, 0.85],
        }
      );

      slides.forEach((slide) => observer.observe(slide));
    }

    updateIndicators(0);
  }

  /* ========================================================================
     3. FOTO-GALERIE (26 BILDER, VORSCHAU/ALLE, ZUFALL) & LIGHTBOX (<dialog>)
     ======================================================================== */
  function initGalleryAndLightbox() {
    const triggers = [...document.querySelectorAll('[data-lightbox-trigger]')];
    const extraItems = [...document.querySelectorAll('#polaroid-grid .polaroid-item.is-extra')];
    const toggleGalleryBtn = document.getElementById('gallery-toggle-btn');
    const randomBtn = document.getElementById('random-memory-btn');

    const dialog = document.getElementById('lightbox');
    const mediaBox = document.getElementById('lightbox-media');
    const imgEl = document.getElementById('lightbox-img');
    const dateEl = document.getElementById('lightbox-date');
    const titleEl = document.getElementById('lightbox-title');
    const captionEl = document.getElementById('lightbox-caption');
    const countEl = document.getElementById('lightbox-count');
    const prevBtn = document.getElementById('lightbox-prev');
    const nextBtn = document.getElementById('lightbox-next');

    let currentIndex = 0;
    let lastRandomIndex = -1;
    let isExpanded = false;

    // Alle 26 Erinnerungen sanft ein- oder wieder ausklappen
    if (toggleGalleryBtn) {
      toggleGalleryBtn.addEventListener('click', () => {
        isExpanded = !isExpanded;
        extraItems.forEach((item, idx) => {
          item.hidden = !isExpanded;
          if (isExpanded) {
            item.classList.remove('is-revealing');
            item.style.animationDelay = `${Math.min(idx * 25, 250)}ms`;
            void item.offsetWidth;
            item.classList.add('is-revealing');
          } else {
            item.classList.remove('is-revealing');
            item.style.animationDelay = '';
          }
        });

        toggleGalleryBtn.setAttribute('aria-expanded', String(isExpanded));
        toggleGalleryBtn.textContent = isExpanded
          ? 'Weniger anzeigen'
          : `Alle ${triggers.length} Erinnerungen anzeigen`;
      });
    }

    // Fehlende Platzhalter-Fotos sauber als stilvolle Platzhalter darstellen
    // Hinweis: Bei loading="lazy" ist complete=true & naturalWidth=0 vor dem Laden normal,
    // daher nur über das error-/load-Event umschalten.
    document.querySelectorAll('.polaroid-frame img').forEach((thumb) => {
      const frame = thumb.closest('.polaroid-frame');
      thumb.addEventListener('error', () => frame.classList.add('is-placeholder'));
      thumb.addEventListener('load', () => {
        if (thumb.naturalWidth > 0) {
          frame.classList.remove('is-placeholder');
        }
      });
    });

    imgEl.addEventListener('error', () => {
      mediaBox.classList.add('is-placeholder');
    });

    imgEl.addEventListener('load', () => {
      if (imgEl.naturalWidth > 0) {
        mediaBox.classList.remove('is-placeholder');
      }
    });

    function preloadAdjacent(index) {
      const nextSrc = triggers[(index + 1) % triggers.length]?.dataset.src;
      const prevSrc = triggers[(index - 1 + triggers.length) % triggers.length]?.dataset.src;
      [nextSrc, prevSrc].forEach((src) => {
        if (!src) return;
        const img = new Image();
        img.src = encodeAssetPath(src);
      });
    }

    function renderLightboxItem(index) {
      currentIndex = (index + triggers.length) % triggers.length;
      const item = triggers[currentIndex];
      const src = item.dataset.src || '';
      const thumbImg = item.querySelector('img');

      mediaBox.classList.remove('is-placeholder');
      mediaBox.dataset.filename = src;
      imgEl.src = encodeAssetPath(src);
      imgEl.alt = thumbImg ? thumbImg.alt : item.dataset.title || '';

      dateEl.textContent = item.dataset.date || '';
      titleEl.textContent = item.dataset.title || '';
      captionEl.textContent = item.dataset.caption || '';
      countEl.textContent = `${currentIndex + 1} / ${triggers.length}`;

      preloadAdjacent(currentIndex);
    }

    triggers.forEach((trigger, index) => {
      trigger.addEventListener('click', () => {
        renderLightboxItem(index);
        dialog.showModal();
      });
    });

    // Zufalls-Erinnerung direkt in der Lightbox öffnen
    if (randomBtn && triggers.length > 0) {
      randomBtn.addEventListener('click', () => {
        let nextIndex = Math.floor(Math.random() * triggers.length);
        if (triggers.length > 1 && nextIndex === lastRandomIndex) {
          nextIndex = (nextIndex + 1) % triggers.length;
        }
        lastRandomIndex = nextIndex;
        renderLightboxItem(nextIndex);
        dialog.showModal();
      });
    }

    prevBtn.addEventListener('click', () => renderLightboxItem(currentIndex - 1));
    nextBtn.addEventListener('click', () => renderLightboxItem(currentIndex + 1));

    dialog.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        renderLightboxItem(currentIndex - 1);
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        renderLightboxItem(currentIndex + 1);
      }
    });

    // Touch-Swipe im Lightbox-Foto zum Blättern (Links = Weiter, Rechts = Zurück)
    let swipeStartX = 0;
    let swipeStartY = 0;
    let isSwiping = false;

    mediaBox.addEventListener('touchstart', (event) => {
      if (event.touches.length !== 1) return;
      swipeStartX = event.touches[0].clientX;
      swipeStartY = event.touches[0].clientY;
      isSwiping = true;
    }, { passive: true });

    mediaBox.addEventListener('touchend', (event) => {
      if (!isSwiping || event.changedTouches.length === 0) return;
      isSwiping = false;
      const dx = event.changedTouches[0].clientX - swipeStartX;
      const dy = event.changedTouches[0].clientY - swipeStartY;

      if (Math.abs(dx) >= 45 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        if (dx < 0) {
          renderLightboxItem(currentIndex + 1);
        } else {
          renderLightboxItem(currentIndex - 1);
        }
      }
    }, { passive: true });

    mediaBox.addEventListener('touchcancel', () => {
      isSwiping = false;
    }, { passive: true });

    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
    });

    // Fallback für closedby="any" in Browsern ohne natives Light-Dismiss (z. B. Safari)
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (event) => {
        const rect = dialog.getBoundingClientRect();
        return (
          event.clientX < rect.left ||
          event.clientX > rect.right ||
          event.clientY < rect.top ||
          event.clientY > rect.bottom
        );
      };

      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (event) => {
        pressedOutside = isOutside(event);
      });
      dialog.addEventListener('pointerup', (event) => {
        if (pressedOutside && isOutside(event)) {
          dialog.close();
        }
        pressedOutside = false;
      });
    }
  }

  /* ========================================================================
     4. SPRACHNACHRICHTEN (Custom Audio UI, iOS/Safari-sicher, eine aktiv)
     ======================================================================== */
  function initVoiceMessages() {
    const cards = [...document.querySelectorAll('[data-voice-card]')];
    const players = [];

    function resetAllExcept(activeAudio) {
      players.forEach(({ audio, resetPlayer }) => {
        if (audio !== activeAudio) {
          resetPlayer();
        }
      });
    }

    cards.forEach((card) => {
      const audio = card.querySelector('audio');
      const playBtn = card.querySelector('.voice-play-btn');
      const seek = card.querySelector('.voice-seek');
      const currentEl = card.querySelector('.voice-current');
      const durationEl = card.querySelector('.voice-duration');
      const statusEl = card.querySelector('.voice-status');
      const senderName = card.querySelector('.voice-sender')?.textContent?.trim() || 'Sprachnachricht';

      let isMissing = false;

      function setProgressVisual(ratio) {
        const pct = Math.max(0, Math.min(100, ratio * 100));
        seek.value = String(pct);
        seek.style.setProperty('--progress', `${pct}%`);
      }

      function setPlayingUI(playing) {
        card.classList.toggle('is-playing', playing);
        playBtn.setAttribute(
          'aria-label',
          playing ? `${senderName} pausieren` : `${senderName} abspielen`
        );
      }

      function syncDuration() {
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          isMissing = false;
          statusEl.textContent = '';
          durationEl.textContent = formatTime(audio.duration);
        }
      }

      function resetPlayer() {
        if (!audio.paused) {
          audio.pause();
        }
        if (audio.readyState > 0 && audio.currentTime > 0) {
          try {
            audio.currentTime = 0;
          } catch {
            // Safari wirft ggf. InvalidStateError, solange noch keine Metadaten geladen sind
          }
        }
        setPlayingUI(false);
        setProgressVisual(0);
        currentEl.textContent = '0:00';
      }

      audio.addEventListener('loadedmetadata', syncDuration);
      audio.addEventListener('durationchange', syncDuration);

      audio.addEventListener('play', () => {
        setPlayingUI(true);
      });

      audio.addEventListener('pause', () => {
        setPlayingUI(false);
      });

      audio.addEventListener('timeupdate', () => {
        currentEl.textContent = formatTime(audio.currentTime);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          setProgressVisual(audio.currentTime / audio.duration);
        }
      });

      audio.addEventListener('ended', resetPlayer);

      audio.addEventListener('error', () => {
        isMissing = true;
        setPlayingUI(false);
        const filePath = audio.getAttribute('src') || 'Audio-Datei';
        statusEl.textContent = `Platzhalter aktiv – lege deine Datei unter „${filePath}“ ab.`;
      });

      playBtn.addEventListener('click', () => {
        if (isMissing) {
          const filePath = audio.getAttribute('src') || 'assets/audio1.m4a';
          statusEl.textContent = `Noch keine Datei gefunden – bitte „${filePath}“ hinzufügen.`;
          return;
        }

        if (audio.paused) {
          // Andere Spur pausieren & zurücksetzen, dann sofort im Click-Event starten (iOS Safari)
          resetAllExcept(audio);
          statusEl.textContent = '';
          const playPromise = audio.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch(() => {
              const filePath = audio.getAttribute('src') || 'Audio-Datei';
              statusEl.textContent = `Konnte „${filePath}“ nicht abspielen – bitte noch einmal tippen.`;
              setPlayingUI(false);
            });
          }
        } else {
          audio.pause();
        }
      });

      seek.addEventListener('input', () => {
        const pct = Number(seek.value);
        seek.style.setProperty('--progress', `${pct}%`);
        if (Number.isFinite(audio.duration) && audio.duration > 0) {
          audio.currentTime = (pct / 100) * audio.duration;
          currentEl.textContent = formatTime(audio.currentTime);
        }
      });

      players.push({ audio, resetPlayer });
    });

    return {
      pauseAll() {
        resetAllExcept(null);
      },
    };
  }

  /* ========================================================================
     5. DIGITALES RUBBELLOS / CANVAS SCRATCH-CARD
     ======================================================================== */
  function createScratchCard() {
    const stage = document.getElementById('scratch-stage');
    const canvas = document.getElementById('scratch-canvas');
    const statusEl = document.getElementById('scratch-status');
    const revealBtn = document.getElementById('scratch-reveal-btn');
    const resetBtn = document.getElementById('scratch-reset-btn');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    let isScratching = false;
    let isRevealed = false;
    let lastPoint = null;
    let strokeCounter = 0;
    let initialized = false;

    function paintFoil() {
      const rect = stage.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'source-over';

      // Gebürstete Champagner-Gold-Folie
      const grad = ctx.createLinearGradient(0, 0, rect.width, rect.height);
      grad.addColorStop(0, '#c8a15c');
      grad.addColorStop(0.35, '#e8cd93');
      grad.addColorStop(0.65, '#b98f49');
      grad.addColorStop(1, '#dfc082');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, rect.width, rect.height);

      // Feine schräge Linienstruktur
      ctx.strokeStyle = 'rgba(255, 248, 228, 0.14)';
      ctx.lineWidth = 1;
      for (let x = -rect.height; x < rect.width + rect.height; x += 14) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + rect.height * 0.45, rect.height);
        ctx.stroke();
      }

      // Dezenter Innenrahmen
      ctx.strokeStyle = 'rgba(255, 250, 238, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(12, 12, rect.width - 24, rect.height - 24);

      // Text auf der Rubbelschicht
      ctx.fillStyle = '#231c10';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.font = '600 13px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.fillText('✦  WEIHNACHTS-ÜBERRASCHUNG  ✦', rect.width / 2, rect.height / 2 - 20);

      ctx.font = '600 28px "Cormorant Garamond", Georgia, serif';
      ctx.fillText('Hier freirubbeln', rect.width / 2, rect.height / 2 + 12);

      ctx.restore();
    }

    function getCanvasPoint(event) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
    }

    function scratchLine(from, to) {
      const dpr = canvas.width / canvas.getBoundingClientRect().width;
      const radius = 24;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = 'destination-out';
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = radius * 2;

      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      ctx.restore();
    }

    function measureScratchedRatio() {
      const { width, height } = canvas;
      if (!width || !height) return 0;

      const data = ctx.getImageData(0, 0, width, height).data;
      const step = 16; // Jedes 4. Pixel im Alpha-Kanal prüfen -> sehr schnell auf Mobilgeräten
      let cleared = 0;
      let total = 0;

      for (let i = 3; i < data.length; i += step) {
        total += 1;
        if (data[i] < 128) cleared += 1;
      }

      return total ? cleared / total : 0;
    }

    function revealVoucher() {
      if (isRevealed) return;
      isRevealed = true;
      isScratching = false;
      stage.classList.add('is-revealed');
      revealBtn.hidden = true;
      resetBtn.hidden = false;
      statusEl.textContent = 'Überraschung aufgedeckt! Frohe Weihnachten, Mama & Papa.';
    }

    function resetVoucher() {
      isRevealed = false;
      isScratching = false;
      lastPoint = null;
      strokeCounter = 0;
      stage.classList.remove('is-revealed');
      revealBtn.hidden = false;
      resetBtn.hidden = true;
      statusEl.textContent = 'Noch verdeckt – einfach mit dem Finger freirubbeln.';
      paintFoil();
    }

    canvas.addEventListener('pointerdown', (event) => {
      if (isRevealed) return;
      event.preventDefault();
      canvas.setPointerCapture(event.pointerId);
      isScratching = true;
      const pt = getCanvasPoint(event);
      lastPoint = pt;
      scratchLine(pt, { x: pt.x + 0.1, y: pt.y + 0.1 });
    });

    canvas.addEventListener('pointermove', (event) => {
      if (!isScratching || isRevealed) return;
      event.preventDefault();
      const pt = getCanvasPoint(event);
      if (lastPoint) {
        scratchLine(lastPoint, pt);
      }
      lastPoint = pt;
      strokeCounter += 1;

      if (strokeCounter % 10 === 0) {
        const ratio = measureScratchedRatio();
        if (ratio >= CONFIG.SCRATCH_REVEAL_THRESHOLD) {
          revealVoucher();
        }
      }
    });

    const endScratch = () => {
      if (!isScratching) return;
      isScratching = false;
      lastPoint = null;
      if (!isRevealed && measureScratchedRatio() >= CONFIG.SCRATCH_REVEAL_THRESHOLD) {
        revealVoucher();
      }
    };

    canvas.addEventListener('pointerup', endScratch);
    canvas.addEventListener('pointercancel', endScratch);

    revealBtn.addEventListener('click', revealVoucher);
    resetBtn.addEventListener('click', resetVoucher);

    // Bei Größenänderung neu zeichnen, solange noch nicht aufgedeckt
    let resizeTimer;
    window.addEventListener('resize', () => {
      if (!initialized || isRevealed) return;
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(paintFoil, 180);
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        if (initialized && !isRevealed && strokeCounter === 0) {
          paintFoil();
        }
      });
    }

    return {
      mount() {
        if (!initialized) {
          initialized = true;
          paintFoil();
        } else if (!isRevealed && (canvas.width === 0 || canvas.height === 0)) {
          paintFoil();
        }
      },
    };
  }

  /* ========================================================================
     INITIALISIERUNG
     ======================================================================== */
  document.addEventListener('DOMContentLoaded', () => {
    const scratchCard = createScratchCard();
    initWrapped();
    initGalleryAndLightbox();
    const voicePlayers = initVoiceMessages();

    // Rubbellos erst malen, wenn der Hauptinhalt sichtbar ist (reale Abmessungen)
    initPasswordGate({
      onUnlock: () => scratchCard.mount(),
      onLock: () => voicePlayers.pauseAll(),
    });
  });
})();
