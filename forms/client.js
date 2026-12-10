/* forms.js: sends the old Elementor forms to Web3Forms (https://web3forms.com).
   Settings are written into each form by forms/inject.mjs (data-w3f-* attributes and hidden inputs).
   Without JavaScript the form posts to Web3Forms directly. */
(function () {
  'use strict';
  var forms = document.querySelectorAll('form[data-w3f-form]');
  if (!forms.length) return;
  var MSG = 'w3f-message';

  function labelOf(form, field) {
    var lab = field.id ? form.querySelector('label[for="' + field.id + '"]') : null;
    var t = (lab && lab.textContent) || field.getAttribute('placeholder') || field.name || '';
    return t.replace(/\s+/g, ' ').trim();
  }
  function clearMessages(form) {
    form.querySelectorAll('.' + MSG).forEach(function (m) { m.remove(); });
    form.querySelectorAll('[aria-invalid="true"]').forEach(function (f) { f.removeAttribute('aria-invalid'); });
  }
  function fieldError(field, text) {
    var group = field.closest('.field-group') || field.parentElement;
    field.setAttribute('aria-invalid', 'true');
    var span = document.createElement('span');
    span.className = MSG + ' message message-danger help-inline';
    span.setAttribute('role', 'alert');
    span.style.cssText = 'display:block;color:#d9534f;font-size:12px;margin-top:4px';
    span.textContent = text;
    group.appendChild(span);
  }
  function formMessage(form, ok, text) {
    var div = document.createElement('div');
    div.className = MSG + ' message ' + (ok ? 'message-success' : 'message-danger');
    div.setAttribute('role', ok ? 'status' : 'alert');
    div.style.cssText = 'margin-top:10px;font-size:1em;color:' + (ok ? '#5cb85c' : '#d9534f');
    div.textContent = text;
    form.appendChild(div);
  }

  forms.forEach(function (form) {
    form.setAttribute('novalidate', 'novalidate');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      e.stopImmediatePropagation();
      clearMessages(form);

      var fields = Array.prototype.filter.call(form.querySelectorAll('input, textarea, select'), function (f) {
        return f.type !== 'hidden' && f.type !== 'submit' && f.name !== 'botcheck';
      });
      var firstBad = null;
      fields.forEach(function (f) {
        var v = (f.value || '').trim();
        var bad = '';
        if (f.required && !v) bad = 'This field is required.';
        else if (f.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) bad = 'Please enter a valid email address.';
        if (bad) { fieldError(f, bad); if (!firstBad) firstBad = f; }
      });
      if (firstBad) { firstBad.focus(); return; }

      var bot = form.querySelector('[name="botcheck"]');
      var btn = form.querySelector('button[type="submit"]');
      var success = form.getAttribute('data-w3f-success');
      var failure = form.getAttribute('data-w3f-error');
      if (bot && (bot.type === 'checkbox' ? bot.checked : bot.value)) { form.reset(); formMessage(form, true, success); return; }

      var data = {
        access_key: form.querySelector('[name="access_key"]').value,
        subject: form.querySelector('[name="subject"]').value,
        from_name: form.querySelector('[name="from_name"]').value,
        form: form.getAttribute('data-w3f-form'),
        page: location.href
      };
      var message = '';
      fields.forEach(function (f) {
        var v = (f.value || '').trim();
        if (f.name === 'email') data.email = v;
        else if (f.name === 'name') data.name = v;
        else if (f.name === 'message') message = v;
        else if (f.name) data[f.name || labelOf(form, f)] = v;
      });
      data.message = message || '(no message)';
      if (!data.name) data.name = data.email || 'Website visitor';

      if (btn) btn.disabled = true;
      fetch(form.getAttribute('data-w3f-endpoint'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(data)
      })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return r.ok && j.success !== false; }); })
        .then(function (ok) {
          if (ok) { form.reset(); formMessage(form, true, success); }
          else formMessage(form, false, failure);
        })
        .catch(function () { formMessage(form, false, failure); })
        .then(function () { if (btn) btn.disabled = false; });
    }, true);
  });
})();
