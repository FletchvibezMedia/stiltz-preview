(() => {
  const initialize = () => {
    document.querySelectorAll('form[data-consultation-form]').forEach((form) => {
      if (form.dataset.deliveryReady) return;
      form.dataset.deliveryReady = 'direct';
      const button = form.querySelector('button[type="submit"]');
      const status = form.querySelector('.consultation-form-status');
      const idleLabel = button.innerHTML;
      let sending = false;
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (sending || !form.reportValidity()) return;
        sending = true;
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
        button.textContent = 'Sending…';
        status.hidden = true;
        status.removeAttribute('data-state');
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 20000);
        try {
          const payload = Object.fromEntries(new FormData(form));
          payload.sourcePage = location.pathname;
          const response = await fetch(new URL('/api/consultation', location.origin), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify(payload),
            signal: controller.signal,
            credentials: 'same-origin',
          });
          const result = await response.json().catch(() => null);
          if (!response.ok || result?.ok !== true) throw new Error('Delivery not confirmed');
          form.reset();
          status.setAttribute('role', 'status');
          status.dataset.state = 'success';
          status.textContent = 'Thank you — your request has been sent. Our Stiltz of Florida team will contact you soon.';
        } catch {
          status.setAttribute('role', 'alert');
          status.dataset.state = 'error';
          status.textContent = 'Your request could not be sent. Your details are still here so you can try again, or call 877-361-3381.';
        } finally {
          clearTimeout(timer);
          sending = false;
          button.disabled = false;
          button.removeAttribute('aria-busy');
          button.innerHTML = idleLabel;
          status.hidden = false;
          status.focus({ preventScroll: true });
        }
      });
    });
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialize);
  else initialize();
})();
