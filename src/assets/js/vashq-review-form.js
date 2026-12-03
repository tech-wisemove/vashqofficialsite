/* =========================================
   VASHQ "WRITE A REVIEW" MODAL

   Validation, submission and error handling.
   The profile photo is optional. Without one,
   the testimonial card shows the customer's
   initials. A review with a photo is sent as
   multipart/form-data, otherwise as JSON.
========================================= */

import { Modal } from "bootstrap";

import {
    REVIEW_ADDED_EVENT,
    ReviewApiError,
    getInitials,
    submitReview
} from "./vashq-review-api.js";


// Added to <body> while the review modal is open
const MODAL_OPEN_CLASS = "vashq-review-open";

// The form only exists on the dedicated link: /?review=1
const REVIEW_PARAM = "review";

// How long the Thank You message stays before going home
const REDIRECT_DELAY_MS = 4000;

// Session-only marker (cleared when the tab closes). It is set only
// after the API accepted a review, never after a failed attempt, and
// it only stops this browser session from being shown the form again.
// The backend still rejects a duplicate email on its own.
const SUBMITTED_KEY = "vashq:review-submitted";

function hasSubmittedThisSession() {

    try {
        return window.sessionStorage.getItem(SUBMITTED_KEY) === "1";
    } catch (error) {
        return false;
    }
}

function markSubmittedThisSession() {

    try {
        window.sessionStorage.setItem(SUBMITTED_KEY, "1");
    } catch (error) {
        // Storage blocked: the URL cleanup and backend check still apply
    }
}


function isReviewMode() {

    return new URLSearchParams(window.location.search)
        .get(REVIEW_PARAM) === "1";
}

// The current address without the review parameter
function getHomeUrl() {

    const url = new URL(window.location.href);

    url.searchParams.delete(REVIEW_PARAM);

    return url.href;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

const PHOTO_MAX_BYTES = 2 * 1024 * 1024;

const LIMITS = {
    nameMin: 2,
    nameMax: 80,
    companyMax: 80,
    emailMax: 120,
    messageMax: 600
};


function init() {

    const modal = document.getElementById("reviewModal");
    const form = document.getElementById("reviewForm");

    if (!modal || !form) {
        return;
    }

    // Normal visit: the review form does not exist on the page
    if (!isReviewMode()) {
        modal.remove();
        return;
    }

    // Never bind twice
    if (form.dataset.bound === "true") {
        return;
    }

    form.dataset.bound = "true";


    /* ---------- elements ---------- */

    const formView = document.getElementById("reviewFormView");
    const successView = document.getElementById("reviewSuccessView");

    const nameInput = document.getElementById("reviewName");
    const emailInput = document.getElementById("reviewEmail");
    const companyInput = document.getElementById("reviewCompany");
    const messageInput = document.getElementById("reviewMessage");

    const ratingField = form.querySelector(".vashq-rating-field");
    const ratingInputs = form.querySelectorAll('input[name="rating"]');

    const counter = document.getElementById("reviewMessageCount");
    const formError = document.getElementById("reviewFormError");
    const submitButton = document.getElementById("reviewSubmit");

    const errorElements = {
        name: document.getElementById("reviewNameError"),
        email: document.getElementById("reviewEmailError"),
        company: document.getElementById("reviewCompanyError"),
        rating: document.getElementById("reviewRatingError"),
        message: document.getElementById("reviewMessageError")
    };

    const submitLabel = submitButton.querySelector(".vashq-submit-label");
    const submitIcon = submitButton.querySelector("i");

    const defaultLabel = submitLabel.textContent;

    let isSubmitting = false;

    // Set only after the API accepts the review. Stops the form
    // from being shown again on this page.
    let reviewSubmitted = false;


    /* ---------- optional profile photo ---------- */

    const photoInput = document.getElementById("reviewPhoto");
    const photoPreview = document.getElementById("reviewPhotoPreview");
    const photoRemove = document.getElementById("reviewPhotoRemove");
    const photoLabel = document.getElementById("reviewPhotoLabel");
    const photoError = document.getElementById("reviewPhotoError");

    let photoFile = null;
    let photoUrl = "";

    // Shows the chosen photo, or the initials of the typed name
    function renderPhotoPreview() {

        photoPreview.replaceChildren();

        if (photoUrl) {

            const image = document.createElement("img");

            image.alt = "";
            image.src = photoUrl;

            photoPreview.appendChild(image);

            return;
        }

        photoPreview.textContent = getInitials(nameInput.value);
    }

    function showPhotoError(message) {

        photoError.textContent = message;
        photoError.hidden = !message;
    }

    function clearPhoto() {

        if (photoUrl) {
            URL.revokeObjectURL(photoUrl);
        }

        photoFile = null;
        photoUrl = "";

        photoInput.value = "";
        photoRemove.hidden = true;
        photoLabel.textContent = "Choose photo";

        renderPhotoPreview();
    }

    photoInput.addEventListener("change", function () {

        const file = photoInput.files && photoInput.files[0];

        if (!file) {
            clearPhoto();
            return;
        }

        if (PHOTO_TYPES.indexOf(file.type) === -1) {

            clearPhoto();
            showPhotoError("Please choose a JPG, PNG or WebP image.");

            return;
        }

        if (file.size > PHOTO_MAX_BYTES) {

            clearPhoto();
            showPhotoError("The image must be 2 MB or smaller.");

            return;
        }

        showPhotoError("");

        if (photoUrl) {
            URL.revokeObjectURL(photoUrl);
        }

        photoFile = file;
        photoUrl = URL.createObjectURL(file);

        photoRemove.hidden = false;
        photoLabel.textContent = "Change photo";

        renderPhotoPreview();
    });

    photoRemove.addEventListener("click", function () {

        showPhotoError("");
        clearPhoto();
        photoInput.focus();
    });

    // Initials follow the name while no photo is chosen
    nameInput.addEventListener("input", function () {

        if (!photoUrl) {
            renderPhotoPreview();
        }
    });

    renderPhotoPreview();


    /* ---------- value helpers ---------- */

    function cleanSingleLine(value) {
        return String(value || "").replace(/\s+/g, " ").trim();
    }

    function cleanMessage(value) {

        return String(value || "")
            .replace(/\r\n?/g, "\n")
            .replace(/[ \t]+/g, " ")
            .replace(/\n{3,}/g, "\n\n")
            .trim();
    }

    function getRating() {

        const checked = form.querySelector(
            'input[name="rating"]:checked'
        );

        return checked ? Number(checked.value) : 0;
    }

    function readValues() {

        return {
            name: cleanSingleLine(nameInput.value),
            email: cleanSingleLine(emailInput.value),
            companyName: cleanSingleLine(companyInput.value),
            rating: getRating(),
            message: cleanMessage(messageInput.value)
        };
    }


    /* ---------- error display ---------- */

    function getInvalidTarget(key) {

        if (key === "name") {
            return nameInput;
        }

        if (key === "email") {
            return emailInput;
        }

        if (key === "company") {
            return companyInput;
        }

        if (key === "message") {
            return messageInput;
        }

        return ratingField;
    }

    function setInvalidState(key, isInvalid) {

        const target = getInvalidTarget(key);

        if (key === "rating") {
            ratingField.classList.toggle("is-invalid", isInvalid);
            return;
        }

        target.setAttribute("aria-invalid", isInvalid ? "true" : "false");

        const wrap = target.closest(".vashq-demo-input-wrap");

        (wrap || target).classList.toggle("is-invalid", isInvalid);
    }

    function showError(key, message) {

        const element = errorElements[key];

        element.textContent = message;
        element.hidden = false;

        setInvalidState(key, true);
    }

    function clearError(key) {

        const element = errorElements[key];

        element.textContent = "";
        element.hidden = true;

        setInvalidState(key, false);
    }

    function clearAllErrors() {

        Object.keys(errorElements).forEach(clearError);

        hideFormError();
    }

    function showFormError(message) {

        formError.textContent = message;
        formError.hidden = false;
    }

    function hideFormError() {

        formError.textContent = "";
        formError.hidden = true;
    }


    /* ---------- validation ---------- */

    function validateField(key, values) {

        if (key === "name") {

            if (!values.name) {
                return "Please enter your full name.";
            }

            if (values.name.length < LIMITS.nameMin) {
                return "Your name must have at least 2 characters.";
            }

            if (values.name.length > LIMITS.nameMax) {
                return "Your name must be 80 characters or fewer.";
            }
        }

        if (key === "company") {

            if (!values.companyName) {
                return "Please enter your company name.";
            }

            if (values.companyName.length > LIMITS.companyMax) {
                return "Your company name must be 80 characters or fewer.";
            }
        }

        if (key === "email") {

            if (!values.email) {
                return "Please enter your email address.";
            }

            if (
                values.email.length > LIMITS.emailMax ||
                !EMAIL_PATTERN.test(values.email)
            ) {
                return "Please enter a valid email address.";
            }
        }

        if (key === "rating") {

            if (
                !Number.isInteger(values.rating) ||
                values.rating < 1 ||
                values.rating > 5
            ) {
                return "Please select a rating from 1 to 5 stars.";
            }
        }

        if (key === "message") {

            if (!values.message) {
                return "Please write your review.";
            }

            if (values.message.length > LIMITS.messageMax) {
                return "Your review must be 600 characters or fewer.";
            }
        }

        return "";
    }

    function validateForm() {

        const values = readValues();

        let firstInvalid = null;

        ["name", "email", "company", "rating", "message"].forEach(function (key) {

            const message = validateField(key, values);

            if (message) {

                showError(key, message);

                if (!firstInvalid) {
                    firstInvalid = key;
                }

            } else {
                clearError(key);
            }
        });

        return { values: values, firstInvalid: firstInvalid };
    }

    function focusField(key) {

        if (key === "rating") {

            const target = ratingInputs[ratingInputs.length - 1];

            if (target) {
                target.focus();
            }

            return;
        }

        getInvalidTarget(key).focus();
    }


    /* ---------- live feedback ---------- */

    function updateCounter() {

        counter.textContent =
            messageInput.value.length + " / " + LIMITS.messageMax;
    }

    // Re-check a field as soon as it was flagged and the user edits it
    function bindLiveValidation(key, element, eventName) {

        element.addEventListener(eventName, function () {

            if (!errorElements[key].hidden) {

                const message = validateField(key, readValues());

                if (message) {
                    showError(key, message);
                } else {
                    clearError(key);
                }
            }

            hideFormError();
        });
    }

    bindLiveValidation("name", nameInput, "input");
    bindLiveValidation("email", emailInput, "input");
    bindLiveValidation("company", companyInput, "input");
    bindLiveValidation("message", messageInput, "input");

    ratingInputs.forEach(function (input) {
        bindLiveValidation("rating", input, "change");
    });

    messageInput.addEventListener("input", updateCounter);


    /* ---------- submit button state ---------- */

    function setSubmitting(state) {

        isSubmitting = state;

        submitButton.disabled = state;
        submitButton.classList.toggle("is-loading", state);
        submitButton.setAttribute("aria-busy", state ? "true" : "false");

        submitLabel.textContent = state ? "Submitting\u2026" : defaultLabel;

        if (submitIcon) {
            submitIcon.hidden = state;
        }

        const existing = submitButton.querySelector(".vashq-spinner");

        if (state && !existing) {

            const spinner = document.createElement("span");

            spinner.className = "vashq-spinner";
            spinner.setAttribute("aria-hidden", "true");

            submitButton.insertBefore(spinner, submitLabel);

        } else if (!state && existing) {
            existing.remove();
        }
    }


    /* ---------- views ---------- */

    function showFormView() {

        successView.hidden = true;
        formView.hidden = false;
    }

    const closeButton = modal.querySelector(".vashq-demo-close");
    const homeLink = document.getElementById("reviewHomeLink");

    let redirectTimer = 0;

    function goHome() {

        clearTimeout(redirectTimer);

        // Replaces the current history entry, so Back cannot
        // return to the submitted review form
        window.location.replace(getHomeUrl());
    }

    if (homeLink) {
        homeLink.href = getHomeUrl();

        // A normal link click would push a new entry and leave
        // the review URL behind it
        homeLink.addEventListener("click", function (event) {
            event.preventDefault();
            goHome();
        });
    }

    function showSuccessView() {

        reviewSubmitted = true;

        // Drop ?review=1 from this history entry before the user
        // can press Back. Earlier pages are left untouched.
        window.history.replaceState(null, "", getHomeUrl());

        formView.hidden = true;
        successView.hidden = false;

        // The Thank You message cannot be dismissed, the page
        // goes back to the normal homepage by itself
        if (closeButton) {
            closeButton.hidden = true;
        }

        const done = successView.querySelector("a, button");

        if (done) {
            done.focus();
        }

        // Only reached after a successful submission
        clearTimeout(redirectTimer);

        redirectTimer = setTimeout(goHome, REDIRECT_DELAY_MS);
    }

    function resetForm() {

        if (reviewSubmitted) {
            return;
        }

        form.reset();

        clearPhoto();
        showPhotoError("");

        clearAllErrors();
        updateCounter();
        setSubmitting(false);
        showFormView();
    }


    /* ---------- submit ---------- */

    form.addEventListener("submit", async function (event) {

        event.preventDefault();

        // Block repeated clicks and Enter key presses
        if (isSubmitting) {
            return;
        }

        hideFormError();

        const result = validateForm();

        if (result.firstInvalid) {
            focusField(result.firstInvalid);
            return;
        }

        const values = result.values;

        // Reflect the trimmed values back in the form
        nameInput.value = values.name;
        emailInput.value = values.email;
        companyInput.value = values.companyName;
        messageInput.value = values.message;

        updateCounter();

        setSubmitting(true);

        try {

            const review = await submitReview({
                name: values.name,
                email: values.email,
                companyName: values.companyName,
                profileImage: "",
                rating: values.rating,
                message: values.message
            }, photoFile);

            // Shown immediately, without reloading the page
            document.dispatchEvent(
                new CustomEvent(REVIEW_ADDED_EVENT, {
                    detail: {
                        review: review || {
                            name: values.name,
                            companyName: values.companyName,
                            profileImage: "",
                            rating: values.rating,
                            message: values.message,
                            createdAt: new Date().toISOString()
                        }
                    }
                })
            );

            // Leave isSubmitting true so a second submit cannot start
            markSubmittedThisSession();
            showSuccessView();

        } catch (error) {

            setSubmitting(false);

            if (error instanceof ReviewApiError && error.type === "duplicate") {

                showError("email", error.message);
                emailInput.focus();

                return;
            }

            if (error instanceof ReviewApiError) {
                showFormError(error.message);
                return;
            }

            console.error("VASHQ review submission failed:", error);

            showFormError("Something went wrong. Please try again.");
        }
    });


    /* ---------- modal lifecycle ---------- */

    modal.addEventListener("show.bs.modal", function () {

        // Pauses the page's background animations (see style.scss
        // and vashq-marquee.js) while the review modal is open
        document.body.classList.add(MODAL_OPEN_CLASS);

        // A finished review must not come back as an empty form
        if (reviewSubmitted) {
            return;
        }

        if (!successView.hidden) {
            resetForm();
        }
    });

    modal.addEventListener("hidden.bs.modal", function () {

        // Background animations resume
        document.body.classList.remove(MODAL_OPEN_CLASS);

        // Closed without a review: show the normal homepage URL
        window.history.replaceState(null, "", getHomeUrl());
    });

    modal.addEventListener("shown.bs.modal", function () {

        if (!formView.hidden) {
            nameInput.focus();
        }
    });

    updateCounter();


    /* ---------- already reviewed in this session ---------- */

    // Opening /?review=1 again (refresh, pasted link, Back/Forward)
    // shows the confirmation instead of an empty form
    if (hasSubmittedThisSession()) {
        showSuccessView();
    }


    /* ---------- open the form for the dedicated link ---------- */

    // "static": a click outside the form never discards what was typed
    Modal.getOrCreateInstance(modal, {
        backdrop: "static",
        keyboard: false
    }).show();


    // Mobile browsers can restore this page from the back-forward
    // cache. After a successful submit the URL no longer has
    // review=1, so the form must not come back with it.
    window.addEventListener("pageshow", function (event) {

        if (!event.persisted || isReviewMode()) {
            return;
        }

        clearTimeout(redirectTimer);

        document.body.classList.remove(MODAL_OPEN_CLASS);
        document.body.classList.remove("modal-open");
        document.body.style.removeProperty("overflow");
        document.body.style.removeProperty("padding-right");

        document.querySelectorAll(".modal-backdrop").forEach(function (node) {
            node.remove();
        });

        modal.remove();
    });
}


if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
} else {
    init();
}
