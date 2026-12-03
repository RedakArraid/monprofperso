/* Mon Prof Perso, interactions de la page vitrine (vanilla JS, sans dépendance). */
(function () {
  "use strict";

  // --- Année courante dans le pied de page ---
  var year = document.getElementById("year");
  if (year) year.textContent = String(new Date().getFullYear());

  // --- Navigation de la vitrine ---
  var toggle = document.getElementById("homeMenu");
  var nav = document.getElementById("homeNav");
  var header = toggle && toggle.closest(".home-header");

  if (header && nav) {
    var mobileNav = window.matchMedia("(max-width: 1059px)");
    var links = Array.from(nav.querySelectorAll("a[href]"));
    header.setAttribute("data-menu-enhanced", "");

    function setNavOpen(open, restoreFocus) {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Fermer le menu" : "Ouvrir le menu");
      if (restoreFocus) toggle.focus();
    }

    function updateCurrentSection() {
      links.forEach(function (link) {
        if (link.getAttribute("href") === window.location.hash) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    }

    toggle.addEventListener("click", function () {
      var open = (toggle.getAttribute("aria-expanded") !== "true");
      setNavOpen(open, !open);
      if (open && links.length) links[0].focus();
    });
    document.addEventListener("click", function (event) {
      if (!header.contains(event.target) && nav.classList.contains("is-open")) setNavOpen(false);
    });
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && nav.classList.contains("is-open")) setNavOpen(false, true);
    });
    header.addEventListener("focusout", function (event) {
      if (event.relatedTarget && !header.contains(event.relatedTarget) && nav.classList.contains("is-open")) setNavOpen(false);
    });
    mobileNav.addEventListener("change", function () { setNavOpen(false); });
    window.addEventListener("hashchange", updateCurrentSection);
    updateCurrentSection();

    links.forEach(function (link) {
      link.addEventListener("click", function () {
        setNavOpen(false);
        var href = link.getAttribute("href");
        if (href.charAt(0) !== "#") return;
        var section = document.getElementById(href.slice(1));
        if (section) {
          section.setAttribute("tabindex", "-1");
          section.focus({ preventScroll: true });
        }
      });
    });
  }

  // --- Apparition au défilement (IntersectionObserver) ---
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );
    reveals.forEach(function (el) { io.observe(el); });
  } else {
    reveals.forEach(function (el) { el.classList.add("in"); });
  }

  // --- Retrait des anciens jetons locaux ---
  localStorage.removeItem("mpp_user_jwt");
  localStorage.removeItem("mpp_admin_jwt");

  // --- Met en avant le store correspondant au système de l'utilisateur ---
  var ua = navigator.userAgent || "";
  var isIOS = /iPhone|iPad|iPod/i.test(ua);
  var isAndroid = /Android/i.test(ua);
  var target = isIOS ? "ios" : isAndroid ? "android" : null;
  if (target) {
    document.querySelectorAll('.store-badge[data-store="' + target + '"]').forEach(function (b) {
      b.classList.add("highlight");
    });
  }

  // --- Réseaux sociaux, contact et documents légaux depuis l'API ---
  var API_BASE = (location.hostname === "localhost" || location.hostname === "127.0.0.1")
    ? "http://localhost:8099"
    : location.origin;

  // Capabilities are shared with the API and native clients. Unavailable modules remain hidden.
  fetch(API_BASE + "/api/capabilities", { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error("capabilities"); return r.json(); })
    .then(function (capabilities) {
      document.querySelectorAll("[data-capability]").forEach(function (element) {
        var enabled = capabilities[element.getAttribute("data-capability")] === true;
        element.hidden = !enabled;
        element.querySelectorAll("input,button,select").forEach(function (input) { input.disabled = !enabled; });
      });
    }).catch(function () { /* Initially hidden; never enable a service on a failed request. */ });

  // Liens légaux : pointent vers le PDF géré par l'admin (s'il existe).
  fetch(API_BASE + "/api/legal")
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (docs) {
      var bySlug = {};
      (docs || []).forEach(function (d) { bySlug[d.slug] = d; });
      document.querySelectorAll("[data-legal]").forEach(function (a) {
        var d = bySlug[a.getAttribute("data-legal")];
        if (d && d.hasFile) {
          a.setAttribute("href", API_BASE + "/api/legal/" + d.slug + "/file");
          a.setAttribute("target", "_blank");
          a.setAttribute("rel", "noopener");
        } else {
          a.removeAttribute("href");
          a.setAttribute("aria-disabled", "true");
          a.setAttribute("title", "Document temporairement indisponible");
        }
      });
    })
    .catch(function () {});

  // Réseaux sociaux + contact : affiche uniquement les liens renseignés par l'admin.
  fetch(API_BASE + "/api/settings")
    .then(function (r) { return r.ok ? r.json() : {}; })
    .then(function (s) {
      s = s || {};
      document.querySelectorAll("[data-social]").forEach(function (a) {
        var url = s[a.getAttribute("data-social")];
        if (typeof url === "string" && /^https:\/\//i.test(url)) {
          a.setAttribute("href", url);
          a.setAttribute("target", "_blank");
          a.setAttribute("rel", "noopener");
          a.hidden = false;
        } else {
          a.hidden = true;
        }
      });
      var contact = document.getElementById("footerContact");
      if (contact) {
        contact.replaceChildren();
        if (s.contact_email) {
          var emailLink = document.createElement("a"); emailLink.href = "mailto:" + s.contact_email;
          emailLink.textContent = s.contact_email; contact.appendChild(emailLink);
        }
        if (s.contact_phone) {
          if (contact.childNodes.length) contact.appendChild(document.createTextNode(" · "));
          var phoneLink = document.createElement("a"); phoneLink.href = "tel:" + s.contact_phone.replace(/\s+/g, "");
          phoneLink.textContent = s.contact_phone; contact.appendChild(phoneLink);
        }
        if (contact.childNodes.length) contact.hidden = false;
        else if (contact.hasAttribute("data-support")) { contact.textContent = "Les coordonnées du support sont temporairement indisponibles. Réessayez plus tard."; contact.hidden = false; }
      }
    })
    .catch(function () {
      var contact = document.querySelector("[data-support]");
      if (contact) { contact.textContent = "Impossible de charger les coordonnées du support. Actualisez la page pour réessayer."; contact.hidden = false; }
    });

  // Note moyenne réelle des professeurs (moyenne pondérée par le nombre d'avis).
  fetch(API_BASE + "/api/teachers")
    .then(function (r) { return r.ok ? r.json() : []; })
    .then(function (teachers) {
      teachers = teachers || [];
      var totalReviews = 0, weighted = 0;
      teachers.forEach(function (t) {
        var count = Number(t.reviewsCount || t.reviews_count || 0);
        var rating = Number(t.rating || 0);
        totalReviews += count;
        weighted += rating * count;
      });
      var title = document.getElementById("trustRatingTitle");
      var text = document.getElementById("trustRatingText");
      if (totalReviews > 0 && title && text) {
        var avg = (weighted / totalReviews).toFixed(1).replace(".", ",");
        title.textContent = "Notés " + avg + "/5 par les familles";
        text.textContent = "Moyenne calculée sur " + totalReviews + " avis, " + teachers.length + " professeurs actifs sur la plateforme.";
      }
    })
    .catch(function () {});
})();
