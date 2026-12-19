"""Shared Gemini generation client for text and image tasks."""
import json
import os
import urllib.request


def gemini_model() -> str:
    return os.environ.get("GEMINI_MODEL", "gemini-3.8-flash").strip() or "gemini-3.8-flash"


def generate_json(prompt: str, image_data: str | None = None, mime_type: str = "image/jpeg", timeout: int = 30) -> dict:
    key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not key or key == "your_gemini_api_key_here":
        raise ValueError("Gemini is not configured")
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
    with urllib.request.urlopen(req, timeout=timeout) as response:
        payload = json.load(response)
    parts = payload["candidates"][0]["content"]["parts"]
    return json.loads("".join(part.get("text", "") for part in parts if not part.get("thought")))
