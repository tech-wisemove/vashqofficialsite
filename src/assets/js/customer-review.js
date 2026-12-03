/* =========================================
   VASHQ TESTIMONIALS

   - Keeps the hardcoded testimonials in index.html
     as the first paint and offline fallback.
   - Loads reviews once from the API and renders
     them with safe DOM methods (no innerHTML).
   - A static card is hidden only when the API
     returns a review with the same customer name,
     so migrated testimonials never appear twice.
   - Starts the infinite marquee and rebuilds it
     whenever the card list changes.
========================================= */

import {
    REVIEW_ADDED_EVENT,
    REVIEWS_RENDERED_EVENT,
    fetchReviews,
    formatDate,
    getInitials,
    normalizeName,
    safeImageUrl
} from "./vashq-review-api.js";

import { createMarquee } from "./vashq-marquee.js";


function init() {

    const section = document.getElementById("testimonials");

    if (!section) {
        return;
    }

    const marqueeElement = section.querySelector(
        ".vashq-testimonial-marquee"
    );

    const track = section.querySelector(
        ".vashq-testimonial-track"
    );

    const group = section.querySelector(
        ".vashq-testimonial-group"
    );

    if (!marqueeElement || !track || !group) {
        return;
    }

    const status = document.getElementById("vashqReviewStatus");


    /* ---------- hardcoded testimonials ---------- */

    const staticEntries = Array.from(
        group.querySelectorAll(":scope > .vashq-review-card")
    ).map(function (card) {

        const heading = card.querySelector(
            ".vashq-review-author-info h3"
        );

        card.dataset.reviewSource = "static";

        return {
            node: card,
            key: normalizeName(heading ? heading.textContent : "")
        };
    });


    /* ---------- state ---------- */

    let fetchedReviews = [];

    // Reviews submitted during this visit
    let localReviews = [];


    /* ---------- card builder (safe DOM only) ---------- */

    function createElement(tag, className, text) {

        const element = document.createElement(tag);

        if (className) {
            element.className = className;
        }

        if (text !== undefined) {
            element.textContent = text;
        }

        return element;
    }

    function createAvatar(name, imageUrl) {

        const avatar = createElement("div", "vashq-review-avatar");

        const initials = getInitials(name);

        const source = safeImageUrl(imageUrl);

        if (!source) {
            avatar.textContent = initials;
            return avatar;
        }

        const image = document.createElement("img");

        image.alt = name;
        image.loading = "lazy";
        image.decoding = "async";

        // A broken or blocked image falls back to initials
        image.addEventListener("error", function () {
            avatar.textContent = initials;
        }, { once: true });

        image.src = source;

        avatar.appendChild(image);

        return avatar;
    }

    function createReviewCard(review) {

        const name = String(review.name || "").trim() || "Customer";

        const company = String(review.companyName || "").trim();

        const rating = Math.max(
            1,
            Math.min(5, Math.round(Number(review.rating)) || 5)
        );

        const card = createElement("article", "vashq-review-card");

        card.dataset.reviewSource = "api";

        if (review._id) {
            card.dataset.reviewId = String(review._id);
        }

        /* top row */

        const top = createElement("div", "vashq-review-top");

        const quote = createElement("span", "vashq-review-quote", "\u201C");

        quote.setAttribute("aria-hidden", "true");

        const stars = createElement(
            "div",
            "vashq-review-stars",
            "\u2605".repeat(rating) + "\u2606".repeat(5 - rating)
        );

        stars.setAttribute("aria-label", rating + " out of 5 stars");

        top.appendChild(quote);
        top.appendChild(stars);

        /* review text */

        const text = createElement(
            "p",
            "vashq-review-text",
            String(review.message || "").trim()
        );

        /* author */

        const author = createElement("div", "vashq-review-author");

        const info = createElement("div", "vashq-review-author-info");

        info.appendChild(createElement("h3", "", name));

        if (company) {
            info.appendChild(createElement("p", "", company));
        }

        const dateLabel = formatDate(review.createdAt);

        if (dateLabel) {

            const time = createElement(
                "time",
                "vashq-review-date",
                dateLabel
            );

            time.dateTime = new Date(review.createdAt).toISOString();

            info.appendChild(time);
        }

        author.appendChild(createAvatar(name, review.profileImage));
        author.appendChild(info);

        card.appendChild(top);
        card.appendChild(text);
        card.appendChild(author);

        return card;
    }


    /* ---------- marquee ---------- */

    const marquee = createMarquee({
        marquee: marqueeElement,
        track: track,
        prevButton: document.getElementById("vashqReviewPrev"),
        nextButton: document.getElementById("vashqReviewNext")
    });


    /* ---------- render ---------- */

    function getAllApiReviews() {

        const seen = new Set();

        return localReviews.concat(fetchedReviews).filter(function (review) {

            const id = review && review._id;

            if (!id) {
                return true;
            }

            if (seen.has(id)) {
                return false;
            }

            seen.add(id);

            return true;
        });
    }

    function render() {

        const apiReviews = getAllApiReviews();

        const apiNames = new Set(
            apiReviews.map(function (review) {
                return normalizeName(review.name);
            })
        );

        const nodes = apiReviews.map(createReviewCard);

        staticEntries.forEach(function (entry) {

            // The API copy replaces the hardcoded one
            if (!apiNames.has(entry.key)) {
                nodes.push(entry.node);
            }
        });

        // Replaces the whole card list, including any marquee repeats
        group.replaceChildren.apply(group, nodes);

        if (marquee) {
            marquee.rebuild();
        }

        document.dispatchEvent(
            new CustomEvent(REVIEWS_RENDERED_EVENT, {
                detail: { count: nodes.length }
            })
        );
    }


    /* ---------- a visitor submitted a review ---------- */

    document.addEventListener(REVIEW_ADDED_EVENT, function (event) {

        const review = event.detail && event.detail.review;

        if (!review) {
            return;
        }

        const exists = localReviews.some(function (item) {
            return review._id && item._id === review._id;
        });

        if (!exists) {
            localReviews.unshift(review);
        }

        render();

        if (marquee) {
            marquee.revealStart(6000);
        }

        if (status) {
            status.textContent =
                "Your review has been added to the testimonials.";
        }
    });


    /* ---------- single API request ---------- */

    fetchReviews()
        .then(function (reviews) {

            // Empty response: keep the hardcoded testimonials
            if (!reviews.length && !localReviews.length) {
                return;
            }

            fetchedReviews = reviews;

            render();
        })
        .catch(function (error) {

            // Network or server failure: hardcoded testimonials stay
            console.warn("VASHQ reviews could not be loaded:", error.message);
        });
}


if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
} else {
    init();
}
