import sys
from pathlib import Path
from urllib.error import HTTPError

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import gemini_client


def test_missing_gemini_key(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with pytest.raises(gemini_client.GeminiError, match="missing on the backend"):
        gemini_client.generate_json("test")


@pytest.mark.parametrize("status, message", [(404, "model is unavailable"), (429, "quota"), (503, "temporarily unavailable")])
def test_gemini_response_errors(monkeypatch, status, message):
    monkeypatch.setenv("GEMINI_API_KEY", "test-placeholder")

    def fail(*args, **kwargs):
        raise HTTPError("https://example.invalid", status, "error", {}, None)

    monkeypatch.setattr(gemini_client.urllib.request, "urlopen", fail)
    with pytest.raises(gemini_client.GeminiError, match=message):
        gemini_client.generate_json("test")
