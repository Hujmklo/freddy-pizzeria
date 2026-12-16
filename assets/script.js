/* Freddy Fazbear's Pizza: інтерактивність сайту (практична робота №6).
   Сторінки малюються скриптом dc.js, тому обробники подій
   навішуються на document (делегування) і працюють після будь-якого рендеру. */
(function () {
  'use strict';

  /* 1. Показати / приховати інформаційний блок */
  document.addEventListener('click', function (event) {
    var button = event.target.closest('#showMessage');
    if (!button) return;
    var info = document.getElementById('info');
    if (!info) return;
    info.hidden = !info.hidden;
    button.textContent = info.hidden ? 'Показати, як нас знайти' : 'Приховати, як нас знайти';
    button.setAttribute('aria-expanded', String(!info.hidden));
  });

  /* 2. Мобільне меню: відкриття, закриття, Esc, клік поза меню */
  function setMenu(open) {
    var toggle = document.getElementById('menuToggle');
    var nav = document.getElementById('mainNav');
    if (!toggle || !nav) return;
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Закрити меню' : 'Відкрити меню');
    toggle.textContent = open ? '✕ Закрити' : '☰ Меню';
  }

  document.addEventListener('click', function (event) {
    var toggle = event.target.closest('#menuToggle');
    var nav = document.getElementById('mainNav');
    if (toggle) {
      setMenu(!nav.classList.contains('open'));
    } else if (nav && nav.classList.contains('open') && !event.target.closest('#mainNav')) {
      setMenu(false);
    }
  });

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') setMenu(false);
  });

  window.addEventListener('resize', function () {
    if (window.innerWidth > 900) setMenu(false);
  });

  /* 3. Форма зворотного зв'язку */
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

  function showError(input, text) {
    var box = document.getElementById(input.id + '-error');
    if (box) box.textContent = text;
    input.classList.toggle('is-invalid', Boolean(text));
    input.setAttribute('aria-invalid', text ? 'true' : 'false');
  }

  function checkField(input) {
    var value = input.value.trim();
    var text = '';
    if (input.id === 'c-name') {
      if (!value) text = 'Вкажіть ім\u2019я.';
      else if (value.length < 2) text = 'Ім\u2019я має містити щонайменше 2 символи.';
    } else if (input.id === 'c-email') {
      if (!value) text = 'Вкажіть електронну пошту.';
      else if (!EMAIL_RE.test(value)) text = 'Адреса має вигляд name@example.com.';
    } else if (input.id === 'c-msg') {
      if (!value) text = 'Напишіть повідомлення.';
      else if (value.length < 10) text = 'Повідомлення занадто коротке (мінімум 10 символів).';
    }
    showError(input, text);
    return !text;
  }

  document.addEventListener('submit', function (event) {
    var form = event.target;
    if (form.id !== 'contactForm') return;
    event.preventDefault();

    var result = document.getElementById('result');
    var fields = form.querySelectorAll('#c-name, #c-email, #c-msg');
    var allValid = true;
    var firstBad = null;
    fields.forEach(function (input) {
      if (!checkField(input)) {
        allValid = false;
        if (!firstBad) firstBad = input;
      }
    });

    if (!allValid) {
      result.className = 'form-result fail';
      result.textContent = 'Перевірте правильність заповнення полів.';
      firstBad.focus();
      return;
    }

    var name = form.querySelector('#c-name').value.trim();
    result.className = 'form-result ok';
    result.textContent = 'Дякуємо, ' + name + '! Ваше повідомлення прийнято. Ми відповімо на вказану пошту.';
    form.reset();
    fields.forEach(function (input) { showError(input, ''); });
  });

  /* Підказки одразу після введення: помилка зникає, коли поле виправлено */
  document.addEventListener('focusout', function (event) {
    var input = event.target;
    if (input.closest && input.closest('#contactForm') && /^c-(name|email|msg)$/.test(input.id)) {
      checkField(input);
    }
  });
  document.addEventListener('input', function (event) {
    var input = event.target;
    if (input.classList && input.classList.contains('is-invalid')) checkField(input);
  });
})();
