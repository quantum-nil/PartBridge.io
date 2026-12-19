# Demo workspace and Gemini

Choose **Demo Sign In** on the sign-in page or a demo role on the landing page. The preview exposes the workspace navigation and all 39 Operations Studio tools. It starts from bundled simulated industrial records. Changes are held in memory for the preview and disappear on exit or reload.

The demo runs photo classification and text recognition in the browser. The first scan downloads model files from Hugging Face and OCR assets from the internet and may take several minutes. Uploaded photos are processed locally and are not sent to Gemini. The browser suggests categories from overlapping crops. Review quantities and OCR markings manually. Demo inventory and sellers remain synthetic. Other AI responses and external actions are simulated or unavailable in the preview.

## Gemini setup

Set `GEMINI_API_KEY` in the backend environment. The default model is `gemini-3.8-flash`. Set `GEMINI_MODEL` to select another compatible Gemini model available to your project. Restart the backend after changing its environment.

Text extraction, component photos, nameplate reading and the Studio insight summaries use the shared Gemini integration. Matching, compatibility checks, stock calculations, quote totals and forecasts retain deterministic calculations. Text extraction can fall back to local rules when Gemini is unavailable. Image analysis and generated insights require a working Gemini configuration.

The live Gemini calls have not been verified with a project key. Check model availability and usage in your Google AI project before release. See the [Gemini model documentation](https://ai.google.dev/gemini-api/docs/models).

The bundled fixture can be regenerated from the application's simulated seed data with `python scripts/generate_demo_fixture.py`. This requires the backend dependencies and `httpx` and uses a temporary database.
