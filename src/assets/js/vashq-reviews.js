/* =========================================
   VASHQ REVIEW PREVIEW

   Active review detection and the customer
   preview panel (#vashqReviews). The review
   list is read lazily, so it keeps working
   when review cards are rendered dynamically
   from the API.

   This is a no-op on pages without the
   #vashqReviews preview markup.
========================================= */

import {
    REVIEWS_RENDERED_EVENT,
    getInitials
} from "./vashq-review-api.js";


const ITEM_SELECTOR = ".vashq-review-item, .vashq-review-card";


function init() {

    const section = document.getElementById("vashqReviews");

    if (!section) return;

    const reviewList = section.querySelector(".vashq-reviews-list");

    const logo = document.getElementById("vashqCompanyLogo");

    const logoFallback = document.getElementById("vashqLogoFallback");

    const title = document.getElementById("vashqPreviewTitle");

    const reviewText = document.getElementById("vashqPreviewReview");

    const company = document.getElementById("vashqPreviewCompany");

    const role = document.getElementById("vashqPreviewRole");

    const stars = document.getElementById("vashqPreviewStars");

    const preview = section.querySelector(".vashq-review-preview-inner");

    if (!reviewList || !logo || !title || !logoFallback) {
        return;
    }


    /* Current review items (never cached, cards can change) */

    function getReviews() {

        return Array.from(
            reviewList.querySelectorAll(ITEM_SELECTOR)
        ).filter(function (item) {
            // Ignore the aria-hidden marquee copies
            return !item.closest('[aria-hidden="true"]');
        });
    }


    /* Read preview data from data attributes,
       or from the card markup when they are missing */

    function readItem(item) {

        const heading = item.querySelector("h3");

        const paragraph =
            item.querySelector(".vashq-review-text") ||
            item.querySelector(":scope > p");

        const companyLine = item.querySelector(
            ".vashq-review-author-info p"
        );

        const avatarImage = item.querySelector(
            ".vashq-review-avatar img"
        );

        const starsElement = item.querySelector(".vashq-review-stars");

        let rating = Number(item.dataset.rating);

        if (!rating && starsElement) {
            rating = (starsElement.textContent.match(/\u2605/g) || []).length;
        }

        return {
            heading: heading ? heading.textContent.trim() : "",

            company:
                item.dataset.company ||
                (companyLine ? companyLine.textContent.trim() : "") ||
                "Customer",

            role: item.dataset.role || "",

            review:
                item.dataset.review ||
                (paragraph ? paragraph.textContent.trim() : ""),

            logo:
                item.dataset.logo ||
                (avatarImage ? avatarImage.getAttribute("src") : ""),

            rating: Math.max(0, Math.min(5, rating || 0))
        };
    }


    function showLogoFallback(companyName) {

        logo.removeAttribute("src");

        logo.style.display = "none";

        logoFallback.hidden = false;

        logoFallback.textContent = getInitials(companyName, 3);
    }


    /* Update the right-side customer preview */

    function updateReview(item) {

        getReviews().forEach(function (review) {
            review.classList.remove("active");
        });

        item.classList.add("active");


        /* Customer information */

        const data = readItem(item);

        title.textContent = data.heading || data.company;

        reviewText.textContent = data.review;

        company.textContent = data.company;

        role.textContent = data.role;

        stars.textContent =
            "\u2605".repeat(data.rating) +
            "\u2606".repeat(5 - data.rating);

        stars.setAttribute(
            "aria-label",
            data.rating + " out of 5 stars"
        );


        /* Update company logo */

        const logoPath = data.logo;

        if (!logoPath) {

            showLogoFallback(data.company);

        } else {

            const tempImage = new Image();

            tempImage.onload = function () {

                // Ignore late results for a review that is no longer active
                if (!item.classList.contains("active")) return;

                logo.src = logoPath;

                logo.alt = data.company + " logo";

                logo.style.display = "block";

                logoFallback.hidden = true;
            };

            tempImage.onerror = function () {

                if (!item.classList.contains("active")) return;

                showLogoFallback(data.company);
            };

            tempImage.src = logoPath;
        }


        /* Restart the preview animation */

        if (preview) {

            preview.style.animation = "none";

            void preview.offsetWidth;

            preview.style.animation = "";
        }
    }


    /* Detect the review closest to the centre */

    function detectActiveReview() {

        const reviews = getReviews();

        if (!reviews.length) return;

        const listRect = reviewList.getBoundingClientRect();

        const listCenter = listRect.top + listRect.height / 2;

        let closestReview = null;

        let shortestDistance = Infinity;


        reviews.forEach(function (item) {

            const rect = item.getBoundingClientRect();

            const itemCenter = rect.top + rect.height / 2;

            const distance = Math.abs(itemCenter - listCenter);

            if (distance < shortestDistance) {

                shortestDistance = distance;

                closestReview = item;
            }
        });


        if (
            closestReview &&
            !closestReview.classList.contains("active")
        ) {
            updateReview(closestReview);
        }
    }


    /* Initialise (also used after the list is re-rendered) */

    function refresh() {

        const reviews = getReviews();

        if (!reviews.length) return;

        const active = reviews.find(function (item) {
            return item.classList.contains("active");
        });

        updateReview(active || reviews[0]);

        requestAnimationFrame(detectActiveReview);
    }


    /* Scroll without showing a scrollbar (bound once) */

    reviewList.addEventListener(
        "scroll",
        detectActiveReview,
        { passive: true }
    );


    /* Clicking a review activates it (delegated, works for new cards) */

    reviewList.addEventListener("click", function (event) {

        const item = event.target.closest(ITEM_SELECTOR);

        if (item && reviewList.contains(item)) {
            updateReview(item);
        }
    });


    /* Reviews were rendered from the API */

    document.addEventListener(REVIEWS_RENDERED_EVENT, refresh);

    refresh();
}


if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
} else {
    init();
}
