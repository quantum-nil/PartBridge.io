"""Shared Gemini generation client for text and image tasks."""
import json
import os
import urllib.error
import urllib.request


class GeminiError(RuntimeError):
    """A user-facing explanation without request or credential details."""


def gemini_http_error(status: int) -> GeminiError:
    messages = {
        400: "Gemini rejected the request. Check the model and image format.",
        401: "Gemini could not authenticate the request. Check the backend API key.",
        403: "Gemini denied access for this project or model.",
        404: "The configured Gemini model is unavailable. Check GEMINI_MODEL.",
        429: "Gemini quota or rate limit reached. Try again later.",
        503: "Gemini is temporarily unavailable. Try again later.",
    }
    return GeminiError(messages.get(status, f"Gemini returned HTTP {status}. Try again later."))


def gemini_model() -> str:
    return os.environ.get("GEMINI_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"


def generate_json(prompt: str, image_data: str | None = None, mime_type: str = "image/jpeg", timeout: int = 30) -> dict:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key or key == "your_gemini_api_key_here":
        raise GeminiError("GEMINI_API_KEY is missing on the backend.")
    parts = [{"text": prompt}]
    if image_data:
        parts.append({"inline_data": {"mime_type": mime_type, "data": image_data}})
    body = {
        "contents": [{"parts": parts}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.1},
    }
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{gemini_model()}:generateContent"
    req = urllib.request.Request(
        url, data=json.dumps(body).encode("utf-8"),
        headers={"Content-Type": "application/json", "x-goog-api-key": key}, method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            payload = json.load(response)
    except urllib.error.HTTPError as exc:
        raise gemini_http_error(exc.code) from None
    except (urllib.error.URLError, TimeoutError, OSError):
        raise GeminiError("The backend could not reach Gemini. Try again later.") from None
    except (ValueError, UnicodeError):
        raise GeminiError("Gemini returned an unreadable response.") from None
    try:
        parts = payload["candidates"][0]["content"]["parts"]
        return json.loads("".join(part.get("text", "") for part in parts if not part.get("thought")))
    except (KeyError, IndexError, TypeError, ValueError):
        raise GeminiError("Gemini returned no usable JSON result. Try a clearer image.") from None
