"""Flask app and a narrow gateway to the Rakuten Recipe API."""
import json
import os
import re
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener

from flask import Flask, jsonify, render_template, request

app = Flask(__name__)
API_URL = "https://openapi.rakuten.co.jp/recipems/api/Recipe/CategoryRanking/20170426"
CATEGORIES = frozenset({"14-129-560", "11-70", "17-169", "14-133"})
RECIPE_URL = re.compile(r"https://recipe\.rakuten\.co\.jp/recipe/[0-9]+/?")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def extract_candidates(payload):
    results = payload.get("result") if isinstance(payload, dict) else None
    if not isinstance(results, list):
        raise ValueError("Unexpected recipe response")
    meals = {}
    for item in results[:4]:
        if not isinstance(item, dict):
            continue
        title = item.get("recipeTitle")
        url = item.get("recipeUrl")
        if (isinstance(title, str) and 0 < len(title.strip()) <= 160
                and isinstance(url, str) and RECIPE_URL.fullmatch(url)):
            canonical = url.rstrip("/") + "/"
            meals[canonical] = {"title": title.strip(), "url": canonical}
    return list(meals.values())


def fetch_candidates(category, application_id, access_key):
    query = urlencode({
        "applicationId": application_id, "accessKey": access_key,
        "categoryId": category, "format": "json", "formatVersion": 2,
        "elements": "recipeTitle,recipeUrl",
    })
    outbound = Request(f"{API_URL}?{query}", headers={"Accept": "application/json"})
    with build_opener(NoRedirect()).open(outbound, timeout=4) as response:
        return extract_candidates(json.loads(response.read(64_001)))


@app.after_request
def set_headers(response):
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self'; "
        "connect-src 'self'; object-src 'none'; base-uri 'none'; "
        "frame-ancestors 'none'; form-action 'none'"
    )
    response.headers["Referrer-Policy"] = "no-referrer"
    response.headers["X-Content-Type-Options"] = "nosniff"
    if request.path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.get("/")
def home():
    return render_template("index.html")


@app.get("/healthz")
def health():
    return jsonify(status="ok")


@app.get("/api/recipes")
def recipes():
    category = request.args.get("category", "")
    if category not in CATEGORIES or list(request.args.keys()) != ["category"] or len(request.args.getlist("category")) != 1:
        return jsonify(error="invalid_category"), 400
    application_id = os.environ.get("RAKUTEN_APPLICATION_ID", "").strip()
    access_key = os.environ.get("RAKUTEN_ACCESS_KEY", "").strip()
    if not (application_id and access_key):
        return jsonify(error="not_configured"), 503
    try:
        candidates = fetch_candidates(category, application_id, access_key)
    except (URLError, OSError):
        # Provider exceptions may contain a URL with credentials.
        app.logger.warning("Recipe provider unavailable")
        return jsonify(error="unavailable"), 502
    except (ValueError, RecursionError):
        return jsonify(error="invalid_response"), 502
    return jsonify(candidates=candidates)


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "5000")))
