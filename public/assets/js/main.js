(function () {
  'use strict';

  document.documentElement.classList.add('js');

  function languageFromPath(pathname) {
    var match = pathname.match(/^\/(zh|en|es)\//);
    return match ? match[1] : '';
  }

  function saveLanguagePreference(language) {
    if (!/^(zh|en|es)$/.test(language)) return;
    document.cookie = 'longwhale_lang=' + language
      + '; Path=/; Max-Age=31536000; SameSite=Lax'
      + (window.location.protocol === 'https:' ? '; Secure' : '');
  }

  function initPage() {
    var header = document.querySelector('.site-header');
    var menuToggle = document.querySelector('[data-menu-toggle]');
    var nav = document.querySelector('.nav');

    document.querySelectorAll('[data-current-year]').forEach(function (el) {
      el.textContent = String(new Date().getFullYear());
    });

    var currentLanguage = languageFromPath(window.location.pathname);
    if (currentLanguage && document.referrer) {
      try {
        var referrer = new URL(document.referrer);
        var referrerLanguage = languageFromPath(referrer.pathname);
        if (referrer.origin === window.location.origin && referrerLanguage && referrerLanguage !== currentLanguage) {
          saveLanguagePreference(currentLanguage);
        }
      } catch (error) {
        // Ignore malformed or unavailable referrer values.
      }
    }

    document.querySelectorAll('[data-language-menu]').forEach(function (menu) {
      var trigger = menu.querySelector('[data-language-trigger]');
      var options = menu.querySelector('[data-language-options]');
      var links = Array.prototype.slice.call(options.querySelectorAll('a'));
      var close = function (restoreFocus) {
        options.hidden = true;
        trigger.setAttribute('aria-expanded', 'false');
        if (restoreFocus) trigger.focus();
      };
      var open = function (focusIndex) {
        options.hidden = false;
        trigger.setAttribute('aria-expanded', 'true');
        if (typeof focusIndex === 'number') links[focusIndex].focus();
      };
      trigger.addEventListener('click', function () {
        if (options.hidden) open(); else close(false);
      });
      trigger.addEventListener('keydown', function (event) {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          open(event.key === 'ArrowDown' ? 0 : links.length - 1);
        }
      });
      options.addEventListener('keydown', function (event) {
        var index = links.indexOf(document.activeElement);
        if (event.key === 'Escape') {
          event.preventDefault();
          close(true);
        } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          links[(index + (event.key === 'ArrowDown' ? 1 : -1) + links.length) % links.length].focus();
        } else if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          links[event.key === 'Home' ? 0 : links.length - 1].focus();
        }
      });
      links.forEach(function (link) {
        link.addEventListener('click', function () {
          var targetLanguage = languageFromPath(new URL(link.getAttribute('href'), window.location.href).pathname);
          saveLanguagePreference(targetLanguage);
          link.href = link.getAttribute('href').split('#')[0] + window.location.hash;
        });
      });
      document.addEventListener('click', function (event) {
        if (!menu.contains(event.target)) close(false);
      });
      document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && !options.hidden) close(true);
      });
    });

    if (header) {
      var updateHeader = function () { header.classList.toggle('is-scrolled', window.scrollY > 20); };
      updateHeader();
      window.addEventListener('scroll', updateHeader, { passive: true });
    }

    if (menuToggle && nav) {
      menuToggle.addEventListener('click', function () {
        var open = nav.classList.toggle('is-open');
        menuToggle.setAttribute('aria-expanded', String(open));
      });
      nav.querySelectorAll('a').forEach(function (link) {
        link.addEventListener('click', function () {
          nav.classList.remove('is-open');
          menuToggle.setAttribute('aria-expanded', 'false');
        });
      });
    }

    document.querySelectorAll('.js-mail').forEach(function (link) {
      var user = link.getAttribute('data-u');
      var domain = link.getAttribute('data-d');
      if (user && domain) link.href = 'mailto:' + user + '@' + domain;
    });

    var privacyModal = document.querySelector('[data-privacy-modal]');
    var privacyClose = privacyModal && privacyModal.querySelector('[data-privacy-close]');
    var previousFocus = null;
    var closePrivacy = function () {
      if (!privacyModal) return;
      privacyModal.hidden = true;
      document.body.classList.remove('is-locked');
      if (previousFocus) previousFocus.focus();
    };
    document.querySelectorAll('[data-privacy-open]').forEach(function (trigger) {
      trigger.addEventListener('click', function (event) {
        event.preventDefault();
        if (!privacyModal) return;
        previousFocus = document.activeElement;
        privacyModal.hidden = false;
        document.body.classList.add('is-locked');
        if (privacyClose) privacyClose.focus();
      });
    });
    if (privacyClose) privacyClose.addEventListener('click', closePrivacy);
    if (privacyModal) privacyModal.addEventListener('click', function (event) {
      if (event.target === privacyModal) closePrivacy();
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') closePrivacy();
    });

    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!reduced && 'IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.12 });
      document.querySelectorAll('.reveal').forEach(function (el) { observer.observe(el); });
    } else {
      document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('is-visible'); });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initPage, { once: true });
  } else {
    initPage();
  }
}());
