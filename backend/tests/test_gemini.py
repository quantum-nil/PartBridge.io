import io
import json
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ai_services import extract_with_llm_or_fallback
from gemini_client import generate_json, gemini_model


class GeminiTests(unittest.TestCase):
    @patch.dict(os.environ, {"GEMINI_API_KEY": "sample", "GEMINI_MODEL": "gemini-test"})
    def test_generation_parses_json_response(self):
        response = io.BytesIO(json.dumps({
            "candidates": [{"content": {"parts": [{"text": '{"summary":"Sample"}'}]}}]
        }).encode())
        with patch("urllib.request.urlopen", return_value=response) as request:
            self.assertEqual(generate_json("Summarize"), {"summary": "Sample"})
        self.assertIn("gemini-test", request.call_args.args[0].full_url)

    @patch.dict(os.environ, {"GEMINI_API_KEY": "sample", "GEMINI_MODEL": "gemini-test"})
    @patch("ai_services.generate_json", return_value={"manufacturer": "SKF"})
    def test_extraction_records_model(self, generate):
        result = extract_with_llm_or_fallback("Need 4 bearings")
        self.assertEqual(result["model_version"], "gemini-test")
        self.assertEqual(result["fields"]["manufacturer"]["value"], "SKF")
        generate.assert_called_once()

    @patch.dict(os.environ, {"GEMINI_API_KEY": ""})
    def test_extraction_without_gemini_uses_local_rules(self):
        result = extract_with_llm_or_fallback("Need 4 SKF 6205-2RS bearings")
        self.assertEqual(result["model_version"], "deterministic-rules-v1")


if __name__ == "__main__":
    unittest.main()
