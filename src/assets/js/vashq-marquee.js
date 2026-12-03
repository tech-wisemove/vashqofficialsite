/* =========================================
   VASHQ INFINITE TESTIMONIAL MARQUEE

   One requestAnimationFrame loop owns the
   track position, so automatic scrolling,
   arrow buttons, mouse drag and touch swipe
   can never fight each other.

   DOM structure expected inside the track:

   .vashq-testimonial-track
     .vashq-testimonial-group   (real cards)

   The controller adds (and removes again on
   every rebuild, so clones never pile up):
   - repeated cards inside the real group, only
     when the group is narrower than the screen
   - one aria-hidden copy of the whole group
========================================= */

const AUTO_SPEED_PX_PER_SECOND = 34;
const RESUME_DELAY_MS = 2500;
const GLIDE_DURATION_MS = 650;
const DRAG_THRESHOLD_PX = 6;
const FALLBACK_STEP_PX = 384;

// Set on <body> by vashq-review-form.js while the review modal is open
const MODAL_OPEN_CLASS = "vashq-review-open";

const CLONE_ATTR = "data-marquee-clone";
const REPEAT_ATTR = "data-marquee-repeat";


function mod(value, size) {
    return ((value % size) + size) % size;
}

function easeOutCubic(progress) {
    return 1 - Math.pow(1 - progress, 3);
}


export function createMarquee(options) {

    const marquee = options.marquee;
    const track = options.track;
    const prevButton = options.prevButton || null;
    const nextButton = options.nextButton || null;

    if (!marquee || !track) {
        return null;
    }

    // Never initialise twice (no duplicate listeners)
    if (marquee.dataset.marqueeReady === "true") {
        return marquee.__vashqMarquee || null;
    }

    marquee.dataset.marqueeReady = "true";


    /* ---------------- state ---------------- */

    const reducedMotionQuery = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    );

    let reducedMotion = reducedMotionQuery.matches;

    let halfWidth = 0;
    let stepWidth = FALLBACK_STEP_PX;
    let offset = 0;

    let glide = null;
    let dragging = false;
    let pointerDown = null;
    let samples = [];

    let hovering = false;
    let keyboardFocus = false;
    let holdUntil = 0;
    let inViewport = true;
    let lastFrame = 0;
    let lastWidth = 0;
    let suppressClick = false;
    let rafId = 0;
    let started = false;


    /* ---------------- helpers ---------------- */

    function getPrimaryGroup() {
        return track.querySelector(
            ".vashq-testimonial-group:not([" + CLONE_ATTR + "])"
        );
    }

    function hold(ms) {
        holdUntil = Math.max(holdUntil, performance.now() + ms);
    }

    function applyTransform() {

        if (!halfWidth) {
            return;
        }

        const x = -mod(offset, halfWidth);

        // "important" so it also wins over the reduced-motion
        // reset, which still has to allow manual navigation
        track.style.setProperty(
            "transform",
            "translate3d(" + x.toFixed(2) + "px, 0, 0)",
            "important"
        );
    }

    function normaliseOffset() {

        if (halfWidth && !glide && !dragging) {
            offset = mod(offset, halfWidth);
        }
    }


    /* ---------------- build / rebuild ---------------- */

    function rebuild() {

        const primary = getPrimaryGroup();

        if (!primary) {
            return;
        }

        // 1. Remove everything this controller added before

        track.querySelectorAll("[" + CLONE_ATTR + "]").forEach(function (node) {
            node.remove();
        });

        primary.querySelectorAll("[" + REPEAT_ATTR + "]").forEach(function (node) {
            node.remove();
        });

        const cards = Array.from(primary.children);

        if (!cards.length) {
            halfWidth = 0;
            track.style.removeProperty("transform");
            return;
        }

        // 2. Repeat the cards until one half fills the screen

        const viewportWidth = marquee.clientWidth || window.innerWidth;

        const cardGroupWidth = primary.getBoundingClientRect().width;

        if (cardGroupWidth > 0) {

            const needed = viewportWidth + cardGroupWidth / cards.length;

            const repeats = Math.max(
                0,
                Math.ceil(needed / cardGroupWidth) - 1
            );

            for (let copy = 0; copy < repeats; copy += 1) {

                cards.forEach(function (card) {

                    const repeat = card.cloneNode(true);

                    repeat.setAttribute("aria-hidden", "true");
                    repeat.setAttribute(REPEAT_ATTR, "");

                    primary.appendChild(repeat);
                });
            }
        }

        // 3. Duplicate the complete group once for the -50% loop

        const duplicate = primary.cloneNode(true);

        duplicate.setAttribute("aria-hidden", "true");
        duplicate.setAttribute(CLONE_ATTR, "");

        track.appendChild(duplicate);

        // Keeps the original CSS animation as a safe fallback
        track.dataset.cloned = "true";

        // 4. Measure

        halfWidth = primary.getBoundingClientRect().width;

        if (cards.length > 1) {

            const step = cards[1].offsetLeft - cards[0].offsetLeft;

            stepWidth = step > 0 ? step : FALLBACK_STEP_PX;

        } else {
            stepWidth = cards[0].offsetWidth || FALLBACK_STEP_PX;
        }

        lastWidth = marquee.clientWidth;

        // 5. From now on JavaScript owns the movement

        track.dataset.marquee = "js";

        offset = halfWidth ? mod(offset, halfWidth) : 0;

        applyTransform();

        if (!started) {
            started = true;
            lastFrame = 0;
            rafId = requestAnimationFrame(tick);
        }
    }


    /* ---------------- animation loop ---------------- */

    function isAutoPaused(now) {

        return (
            reducedMotion ||
            hovering ||
            keyboardFocus ||
            dragging ||
            !!glide ||
            !inViewport ||
            document.hidden ||
            now < holdUntil
        );
    }

    function tick(now) {

        rafId = requestAnimationFrame(tick);

        const delta = lastFrame
            ? Math.min(now - lastFrame, 100)
            : 0;

        lastFrame = now;

        if (!halfWidth) {
            return;
        }

        // The review modal is open: freeze everything, including a
        // running glide, and continue from the same point afterwards
        if (document.body.classList.contains(MODAL_OPEN_CLASS)) {

            if (glide) {
                glide.start += delta;
            }

            return;
        }

        if (glide) {

            const progress = Math.min(
                1,
                (now - glide.start) / glide.duration
            );

            offset = glide.from +
                (glide.to - glide.from) * easeOutCubic(progress);

            if (progress >= 1) {
                offset = glide.to;
                glide = null;
                normaliseOffset();
            }

        } else if (!isAutoPaused(now)) {

            offset += (AUTO_SPEED_PX_PER_SECOND * delta) / 1000;

            normaliseOffset();
        }

        applyTransform();
    }

    function glideTo(target, duration) {

        if (!halfWidth) {
            return;
        }

        if (reducedMotion || duration <= 0) {

            glide = null;
            offset = target;
            normaliseOffset();
            applyTransform();

            return;
        }

        glide = {
            from: offset,
            to: target,
            start: performance.now(),
            duration: duration
        };
    }


    /* ---------------- arrows ---------------- */

    function getStepDistance() {

        const visibleCards = Math.floor(
            marquee.clientWidth / stepWidth
        );

        return stepWidth * Math.max(1, visibleCards - 1);
    }

    function moveBy(direction) {

        hold(RESUME_DELAY_MS);

        const base = glide ? glide.to : offset;

        glideTo(base + direction * getStepDistance(), GLIDE_DURATION_MS);
    }

    if (prevButton) {
        prevButton.addEventListener("click", function () {
            moveBy(-1);
        });
    }

    if (nextButton) {
        nextButton.addEventListener("click", function () {
            moveBy(1);
        });
    }


    /* ---------------- drag and swipe ---------------- */

    function onPointerDown(event) {

        if (event.pointerType === "mouse" && event.button !== 0) {
            return;
        }

        pointerDown = {
            id: event.pointerId,
            startX: event.clientX,
            startOffset: offset
        };

        samples = [{ x: event.clientX, t: event.timeStamp }];
    }

    function onPointerMove(event) {

        if (!pointerDown || event.pointerId !== pointerDown.id) {
            return;
        }

        const distance = event.clientX - pointerDown.startX;

        if (!dragging) {

            if (Math.abs(distance) < DRAG_THRESHOLD_PX) {
                return;
            }

            dragging = true;
            glide = null;

            pointerDown.startOffset = offset;
            pointerDown.startX = event.clientX;

            marquee.classList.add("is-dragging");

            try {
                marquee.setPointerCapture(event.pointerId);
            } catch (error) {
                /* pointer capture is optional */
            }

            return;
        }

        offset = pointerDown.startOffset -
            (event.clientX - pointerDown.startX);

        samples.push({ x: event.clientX, t: event.timeStamp });

        if (samples.length > 6) {
            samples.shift();
        }

        applyTransform();
    }

    function endDrag(event) {

        if (!pointerDown || event.pointerId !== pointerDown.id) {
            return;
        }

        const wasDragging = dragging;

        pointerDown = null;
        dragging = false;

        marquee.classList.remove("is-dragging");

        try {
            marquee.releasePointerCapture(event.pointerId);
        } catch (error) {
            /* nothing to release */
        }

        if (!wasDragging) {
            return;
        }

        // Block the click that follows a drag
        suppressClick = true;

        setTimeout(function () {
            suppressClick = false;
        }, 0);

        hold(RESUME_DELAY_MS);

        // Short inertia based on the release speed

        let momentum = 0;

        if (event.type === "pointerup" && samples.length > 1) {

            const first = samples[0];
            const last = samples[samples.length - 1];
            const elapsed = last.t - first.t;

            if (elapsed > 0 && elapsed < 200) {

                const velocity = -(last.x - first.x) / elapsed;

                momentum = Math.max(
                    -stepWidth * 3,
                    Math.min(stepWidth * 3, velocity * 260)
                );
            }
        }

        samples = [];

        if (Math.abs(momentum) > 8) {
            glideTo(offset + momentum, 700);
        } else {
            normaliseOffset();
        }
    }

    marquee.addEventListener("pointerdown", onPointerDown);
    marquee.addEventListener("pointermove", onPointerMove);
    marquee.addEventListener("pointerup", endDrag);
    marquee.addEventListener("pointercancel", endDrag);

    marquee.addEventListener("click", function (event) {

        if (suppressClick) {
            event.preventDefault();
            event.stopPropagation();
        }

    }, true);

    marquee.addEventListener("dragstart", function (event) {
        event.preventDefault();
    });


    /* ---------------- pause rules ---------------- */

    marquee.addEventListener("pointerenter", function (event) {

        if (event.pointerType === "mouse") {
            hovering = true;
        }
    });

    marquee.addEventListener("pointerleave", function (event) {

        if (event.pointerType === "mouse") {
            hovering = false;
        }
    });

    // Keyboard users who focus the arrows keep control
    [prevButton, nextButton].forEach(function (button) {

        if (!button) {
            return;
        }

        button.addEventListener("focus", function () {
            keyboardFocus = button.matches(":focus-visible");
        });

        button.addEventListener("blur", function () {
            keyboardFocus = false;
            hold(RESUME_DELAY_MS);
        });
    });

    if ("IntersectionObserver" in window) {

        new IntersectionObserver(function (entries) {

            inViewport = entries[entries.length - 1].isIntersecting;

        }).observe(marquee);
    }

    function onMotionPreferenceChange(event) {

        reducedMotion = event.matches;

        if (reducedMotion) {
            glide = null;
        }
    }

    if (reducedMotionQuery.addEventListener) {
        reducedMotionQuery.addEventListener("change", onMotionPreferenceChange);
    } else if (reducedMotionQuery.addListener) {
        reducedMotionQuery.addListener(onMotionPreferenceChange);
    }


    /* ---------------- resize ---------------- */

    let resizeTimer = 0;

    function onResize() {

        clearTimeout(resizeTimer);

        resizeTimer = setTimeout(function () {

            if (marquee.clientWidth !== lastWidth) {
                rebuild();
            }

        }, 150);
    }

    if ("ResizeObserver" in window) {
        new ResizeObserver(onResize).observe(marquee);
    } else {
        window.addEventListener("resize", onResize);
    }

    window.addEventListener("load", function () {
        rebuild();
    });


    /* ---------------- public API ---------------- */

    // Brings the first card back into view (new review)
    function revealStart(holdMs) {

        if (!halfWidth) {
            return;
        }

        hold(holdMs || 6000);

        normaliseOffset();

        const target = offset > halfWidth / 2 ? halfWidth : 0;

        glideTo(target, 800);
    }

    const api = {
        rebuild: rebuild,
        revealStart: revealStart
    };

    marquee.__vashqMarquee = api;

    rebuild();

    return api;
}
