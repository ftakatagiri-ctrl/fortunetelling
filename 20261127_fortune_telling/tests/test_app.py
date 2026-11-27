import os
import unittest
from unittest.mock import patch
from urllib.error import URLError

from app import app, extract_candidates


class RecipeGatewayTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()

    def test_index_and_health(self):
        response = self.client.get("/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("星のごはん便り", response.get_data(as_text=True))
        with self.client.get("/static/guides.webp") as asset:
            self.assertEqual(asset.status_code, 200)
        self.assertEqual(self.client.get("/healthz").json, {"status": "ok"})

    def test_invalid_and_extra_query_values(self):
        for query in ("category=other", "category=11-70&birth=1990",
                      "category=11-70&category=14-133"):
            self.assertEqual(self.client.get("/api/recipes?" + query).status_code, 400)

    @patch.dict(os.environ, {"RAKUTEN_APPLICATION_ID": "", "RAKUTEN_ACCESS_KEY": ""})
    def test_no_credentials_uses_fallback_contract(self):
        response = self.client.get("/api/recipes?category=11-70")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json["error"], "not_configured")

    @patch.dict(os.environ, {"RAKUTEN_APPLICATION_ID": "fixture", "RAKUTEN_ACCESS_KEY": "fixture"})
    @patch("app.fetch_candidates")
    def test_provider_success_and_failure(self, fetch):
        fetch.return_value = [{"title": "鮭の献立", "url": "https://recipe.rakuten.co.jp/recipe/123/"}]
        response = self.client.get("/api/recipes?category=11-70")
        self.assertEqual(response.json["candidates"], fetch.return_value)
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        fetch.assert_called_once_with("11-70", "fixture", "fixture")
        fetch.side_effect = URLError("private fixture")
        response = self.client.get("/api/recipes?category=11-70")
        self.assertEqual(response.status_code, 502)
        self.assertNotIn("private fixture", response.get_data(as_text=True))

    def test_candidate_validation(self):
        candidate = {"recipeTitle": "雑炊", "recipeUrl": "https://recipe.rakuten.co.jp/recipe/12/"}
        unsafe = {"recipeTitle": "偽", "recipeUrl": "https://recipe.rakuten.co.jp.example/recipe/12/"}
        self.assertEqual(extract_candidates({"result": [candidate, candidate, unsafe]}),
                         [{"title": "雑炊", "url": candidate["recipeUrl"]}])
        with self.assertRaises(ValueError):
            extract_candidates({"result": 4})
