(() => {
  document.querySelectorAll('[data-testimonial-carousel]').forEach(root => {
    const slides = [...root.querySelectorAll('.home-testimonial-slide')];
    if (slides.length < 2) return;
    const pause = root.querySelector('[data-review-pause]');
    const count = root.querySelector('[data-review-count]');
    const status = root.querySelector('[data-review-status]');
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let index = 0, paused = motion.matches, hovered = false, visible = false, focused = false, startWhileFocused = false, timer, start, suppressClickUntil = 0;
    const schedule = () => {
      clearInterval(timer);
      if (!paused && !hovered && visible && !document.hidden && (!focused || startWhileFocused))
        timer = setInterval(() => show(index + 1, false), 8000);
    };
    const show = (next, manual = true) => {
      index = (next + slides.length) % slides.length;
      slides.forEach((slide, i) => { slide.setAttribute('aria-hidden', String(i !== index)); slide.inert = i !== index; });
      count.textContent = `${index + 1} / ${slides.length}`;
      if (manual) { paused = true; status.textContent = `Testimonial ${index + 1} of ${slides.length}: ${slides[index].querySelector('strong').textContent}`; }
      pause.textContent = paused ? 'Start rotation' : 'Pause rotation';
      schedule();
    };
    root.querySelector('.home-testimonials-controls').hidden = false;
    root.querySelector('[data-review-prev]').addEventListener('click', () => show(index - 1));
    root.querySelector('[data-review-next]').addEventListener('click', () => show(index + 1));
    pause.textContent = paused ? 'Start rotation' : 'Pause rotation';
    pause.addEventListener('click', () => { paused = !paused; startWhileFocused = !paused; pause.textContent = paused ? 'Start rotation' : 'Pause rotation'; schedule(); });
    root.addEventListener('mouseenter', () => { hovered = true; schedule(); });
    root.addEventListener('mouseleave', () => { hovered = false; schedule(); });
    root.addEventListener('focusin', () => { focused = true; startWhileFocused = false; schedule(); });
    root.addEventListener('focusout', event => { focused = root.contains(event.relatedTarget); schedule(); });
    root.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
      event.preventDefault(); show(index + (event.key === 'ArrowRight' ? 1 : -1));
    });
    const stage = root.querySelector('.home-testimonials-stage');
    stage.addEventListener('pointerdown', event => { start = event.pointerType === 'touch' ? {x:event.clientX,y:event.clientY} : null; });
    stage.addEventListener('pointerup', event => {
      if (!start) return;
      const dx = event.clientX-start.x, dy = event.clientY-start.y; start = null;
      if (Math.abs(dx)>45 && Math.abs(dx)>Math.abs(dy)*1.5) { suppressClickUntil = performance.now() + 600; show(index+(dx<0?1:-1)); }
    });
    stage.addEventListener('click', event => { if (performance.now() < suppressClickUntil) { event.preventDefault(); event.stopPropagation(); } }, true);
    stage.addEventListener('pointercancel', () => { start=null; });
    document.addEventListener('visibilitychange', schedule);
    motion.addEventListener('change', () => { if(motion.matches){paused=true;pause.textContent='Start rotation';schedule();} });
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; schedule(); }, {threshold:0.2}).observe(root);
  });
})();
