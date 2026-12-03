/* =========================================
   VASHQ REVIEW API + SHARED HELPERS

   - API base URL is configurable through
     VITE_API_BASE_URL (see .env.example).
   - Nothing else in the project hardcodes
     the API address.
========================================= */

const DEFAULT_API_BASE_URL = "http://localhost:5000";

const rawBaseUrl =
    (import.meta.env && import.meta.env.VITE_API_BASE_URL) ||
    DEFAULT_API_BASE_URL;

export const API_BASE_URL = String(rawBaseUrl).replace(/\/+$/, "");

export const REVIEWS_ENDPOINT = API_BASE_URL + "/api/reviews";

const REQUEST_TIMEOUT_MS = 12000;

// Custom DOM events shared by the review scripts
export const REVIEW_ADDED_EVENT = "vashq:review-added";
export const REVIEWS_RENDERED_EVENT = "vashq:reviews-rendered";


/* =========================================
   ERROR TYPE
   type: "validation" | "duplicate" |
         "server" | "network"
========================================= */

export class ReviewApiError extends Error {

    constructor(type, message, status) {
        super(message);
        this.name = "ReviewApiError";
        this.type = type;
        this.status = status || 0;
    }
}


/* =========================================
   LOW LEVEL REQUEST
========================================= */

async function request(options) {

    const controller = new AbortController();

    const timer = setTimeout(function () {
        controller.abort();
    }, REQUEST_TIMEOUT_MS);

    let response;

    try {

        response = await fetch(REVIEWS_ENDPOINT, Object.assign({}, options, {
            signal: controller.signal
        }));

    } catch (error) {

        throw new ReviewApiError(
            "network",
            "We could not reach the server. " +
            "Please check your connection and try again."
        );

    } finally {
        clearTimeout(timer);
    }

    let data = null;

    try {
        data = await response.json();
    } catch (error) {
        data = null;
    }

    return { response: response, data: data };
}


function toApiError(response, data) {

    const serverMessage =
        data && typeof data.message === "string"
            ? data.message
            : "";

    if (response.status === 400) {
        return new ReviewApiError(
            "validation",
            serverMessage ||
            "Some details are missing or invalid. " +
            "Please check the form.",
            400
        );
    }

    if (response.status === 409) {
        return new ReviewApiError(
            "duplicate",
            "This email address has already submitted a review.",
            409
        );
    }

    return new ReviewApiError(
        "server",
        "Something went wrong on our side. " +
        "Please try again in a moment.",
        response.status
    );
}


/* =========================================
   GET /api/reviews
   Resolves with an array of reviews.
========================================= */

export async function fetchReviews() {

    const result = await request({
        method: "GET",
        headers: { Accept: "application/json" }
    });

    if (!result.response.ok) {
        throw toApiError(result.response, result.data);
    }

    const reviews = result.data && result.data.reviews;

    return Array.isArray(reviews) ? reviews : [];
}


/* =========================================
   POST /api/reviews
   Resolves with the created review.
========================================= */

export async function submitReview(payload, imageFile) {

    let options;

    if (imageFile) {

        // With a profile photo: multipart (the browser sets the boundary)
        const data = new FormData();

        data.append("name", payload.name);
        data.append("email", payload.email);
        data.append("companyName", payload.companyName || "");
        data.append("rating", String(payload.rating));
        data.append("message", payload.message);
        data.append("profileImage", imageFile);

        options = {
            method: "POST",
            headers: { Accept: "application/json" },
            body: data
        };

    } else {

        // Without a photo: the original JSON request
        options = {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/json"
            },
            body: JSON.stringify(payload)
        };
    }

    const result = await request(options);

    if (result.response.status !== 201) {
        throw toApiError(result.response, result.data);
    }

    return (result.data && result.data.review) || null;
}


/* =========================================
   SHARED HELPERS
========================================= */

/* Maria George -> MG, Shon -> S */

export function getInitials(name, maxLetters) {

    const limit = maxLetters || 2;

    const words = String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean);

    if (!words.length) {
        return "?";
    }

    // First letter or digit of each word ("(Arun)" -> A)
    const letters = words
        .map(function (word) {
            const match = word.match(/[\p{L}\p{N}]/u);
            return match ? match[0] : "";
        })
        .filter(Boolean);

    if (!letters.length) {
        return "?";
    }

    let picked = letters;

    if (letters.length > limit) {
        picked = [letters[0], letters[letters.length - 1]];
    }

    return picked.slice(0, limit).join("").toUpperCase();
}


/* Only http(s) or relative image paths are allowed */

export function safeImageUrl(value) {

    const raw = String(value || "").trim();

    if (!raw) {
        return "";
    }

    try {

        // Uploaded photos are stored by the API and served from it
        const base = raw.startsWith("/uploads/")
            ? API_BASE_URL + "/"
            : window.location.href;

        const url = new URL(raw, base);

        if (url.protocol !== "http:" && url.protocol !== "https:") {
            return "";
        }

        return url.href;

    } catch (error) {
        return "";
    }
}


export function normalizeName(name) {

    return String(name || "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();
}
