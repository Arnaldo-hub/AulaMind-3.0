/* Aviso comercial común para respuestas 402 con paywall. */
(function () {
    "use strict";

    var DEFAULT_MESSAGE = "Tu trial de 3 días terminó. Suscríbete para seguir generando.";
    var overlay = null;
    var dialog = null;
    var message = null;
    var subscribe = null;
    var previousFocus = null;
    var lastPageFocus = null;
    var previousOverflow = "";

    function PaywallHandled() {
        this.name = "PaywallHandled";
        this.paywallHandled = true;
        this.message = "Aviso de suscripción ya presentado.";
    }

    PaywallHandled.prototype = Object.create(Error.prototype);
    PaywallHandled.prototype.constructor = PaywallHandled;

    function safePlanUrl(value) {
        if (typeof value === "string" && value.charAt(0) === "/" && value.charAt(1) !== "/") {
            return value;
        }
        return "/plan/#plan-pro";
    }

    function ensureUI() {
        if (overlay) return;

        overlay = document.createElement("div");
        overlay.className = "am-paywall";
        overlay.hidden = true;
        overlay.innerHTML =
            '<section class="am-paywall__dialog" role="alertdialog" aria-modal="true" aria-labelledby="am-paywall-message">' +
                '<button type="button" class="am-paywall__close" aria-label="Cerrar aviso">×</button>' +
                '<div class="am-paywall__content">' +
                    '<div class="am-paywall__icon" aria-hidden="true"><i class="fa-solid fa-clock"></i></div>' +
                    '<p class="am-paywall__message" id="am-paywall-message"></p>' +
                    '<a class="am-paywall__subscribe" href="/plan/#plan-pro">' +
                        '<i class="fa-solid fa-gem" aria-hidden="true"></i><span>Suscribirse</span>' +
                    '</a>' +
                '</div>' +
            '</section>';

        document.body.appendChild(overlay);
        dialog = overlay.querySelector(".am-paywall__dialog");
        message = overlay.querySelector(".am-paywall__message");
        subscribe = overlay.querySelector(".am-paywall__subscribe");

        overlay.querySelector(".am-paywall__close").addEventListener("click", hide);
        overlay.addEventListener("click", function (event) {
            if (event.target === overlay) hide();
        });
        dialog.addEventListener("keydown", trapFocus);
    }

    function trapFocus(event) {
        if (event.key !== "Tab") return;
        var controls = [overlay.querySelector(".am-paywall__close"), subscribe];
        var first = controls[0];
        var last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
            event.preventDefault();
            last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
            event.preventDefault();
            first.focus();
        }
    }

    function present(data) {
        data = data || {};
        ensureUI();

        if (overlay.hidden) {
            previousFocus = document.activeElement && document.activeElement !== document.body
                ? document.activeElement
                : lastPageFocus;
            previousOverflow = document.body.style.overflow;
            overlay.hidden = false;
            document.body.style.overflow = "hidden";
        }

        message.textContent = data.reason === "trial_expired"
            ? DEFAULT_MESSAGE
            : (data.error || data.message || DEFAULT_MESSAGE);
        subscribe.href = safePlanUrl(data.plan_url);
        subscribe.focus({ preventScroll: true });
    }

    function hide() {
        if (!overlay || overlay.hidden) return;
        overlay.hidden = true;
        document.body.style.overflow = previousOverflow;
        if (previousFocus && typeof previousFocus.focus === "function") {
            previousFocus.focus({ preventScroll: true });
        }
    }

    function handleResponse(response, data) {
        if (!response || response.status !== 402 || !data || data.paywall !== true) {
            return false;
        }
        present(data);
        return true;
    }

    function throwIfPaywall(response, data) {
        if (handleResponse(response, data)) {
            throw new PaywallHandled();
        }
    }

    function isHandled(error) {
        return Boolean(error && error.paywallHandled === true);
    }

    document.addEventListener("focusin", function (event) {
        if (!overlay || !overlay.contains(event.target)) {
            lastPageFocus = event.target;
        }
    });

    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && overlay && !overlay.hidden) {
            event.preventDefault();
            hide();
        }
    });

    window.AulaMindPaywall = {
        show: present,
        hide: hide,
        handleResponse: handleResponse,
        throwIfPaywall: throwIfPaywall,
        isHandled: isHandled
    };

    /* Respaldo para cualquier página que aún no tenga el manejo explícito. */
    if (window.fetch) {
        var originalFetch = window.fetch.bind(window);
        window.fetch = function () {
            return originalFetch.apply(null, arguments).then(function (response) {
                if (response.status === 402) {
                    response.clone().json().then(function (data) {
                        if (data && data.paywall === true) present(data);
                    }).catch(function () { /* La página conserva su manejo original. */ });
                }
                return response;
            });
        };
    }
})();
