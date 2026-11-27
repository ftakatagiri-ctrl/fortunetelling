# 星のごはん便り

生年月日と占う日から運勢を算出し、そのランクに合う料理を一品提案するWebアプリです。運勢の計算と当日の結果の保存はブラウザ内で行い、Flaskは画面の配信とレシピ候補の取得を担当します。

## 手元で動かす

1. Python 3.12環境で、ZIPを展開したフォルダを開きます。
2. 次のコマンドを実行します（Mac・Linux）。

```sh
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python app.py
```

3. ブラウザで [http://127.0.0.1:5000](http://127.0.0.1:5000) を開きます。WindowsのPowerShellでは環境の有効化に ` .venv\Scripts\Activate.ps1` を使います。

APIの設定が空の場合は、同梱された料理候補で入力・占い・当日中の再表示を試せます。

## Renderで起動する

1. 展開したフォルダ内のファイルを、`render.yaml` と `.python-version` がルートに来るように、GitHubなどのリポジトリへ登録します。
2. Renderの **New > Blueprint** でリポジトリを接続し、`render.yaml` を指定します。学習用のFreeプランと、起動確認用の `/healthz` を設定済みです。
3. レシピ取得を使う場合は、次節の2つの環境変数を入力します。空の場合は同梱候補で動作します。
4. 発行されたHTTPSのURLを開き、占いを実行してください。同じ生年月日と対象日で再実行すると、当日の一品を再表示します。日付が変わると次回実行時に新たに選びます。

Web Serviceを手動で作る場合は、ランタイムを **Python**、ビルドを `pip install -r requirements.txt`、起動を `gunicorn --no-control-socket --bind 0.0.0.0:$PORT --workers 1 --threads 4 app:app`、ヘルスチェックを `/healthz` に設定します。Pythonは `.python-version` の3.12.10を基準にしています。

参考：[RenderのFlask手順](https://render.com/docs/deploy-flask)・[Blueprint設定](https://render.com/docs/blueprint-spec)・[Pythonバージョン](https://render.com/docs/python-version)

## 楽天レシピを接続する

[楽天レシピのカテゴリ別ランキングAPI](https://webservice.rakuten.co.jp/documentation/recipe-category-ranking)を候補提供元として組み込んでいます。実際の公開前に、用途と1品分のタイトル・出典URLを当日中だけ保持する運用が提供元の利用条件に合うか確認し、必要なクレジット表示を設定してください。[楽天ウェブサービスのクレジット案内](https://webservice.rakuten.co.jp/guide/credit)

| 環境変数 | 設定値 |
|---|---|
| `RAKUTEN_APPLICATION_ID` | 自分の楽天ウェブサービスのアプリID |
| `RAKUTEN_ACCESS_KEY` | 自分のアプリのアクセスキー |

認証情報はRenderの環境変数に設定します。ローカルでは起動前にシェルから設定します。ソース・ブラウザ・Gitには含めません。他人のキーやサンプルのキーは使用しないでください。

| 運勢 | カテゴリ |
|---|---|
| 大吉 | ちらし寿司（14-129-560） |
| 中吉 | サーモン・鮭（11-70） |
| 小吉 | 野菜スープ（17-169） |
| リセット日 | おかゆ・雑炊（14-133） |

楽天レシピの応答が得られないときは同梱候補を選びます。その後通信が復旧しても、当日は既に選んだ料理を表示します。実APIを接続する際は、初回の料理に「出典：楽天レシピ」が表示され、出典リンクを開けることを確認します。同日に同梱候補が既に保存されている場合は、新規ブラウザプロファイルまたは別の入力で初回取得を確認できます。

## 当日の結果の扱い

- 端末の暦日を使用し、同じブラウザ・生年月日・占う日の組み合わせごとに一品を保存します。翌日0時から再取得の対象になり、期限切れの記録は表示中の期限確認・次回起動時に片付けます。
- 生年月日と占う日は外部送信せず、生年月日の原文も保存しません。照合にはブラウザ内で作った秘密値によるHMACを使用します。ウェブ取得時にサーバーへ送る検索条件は料理カテゴリだけです。
- ブラウザの保存が無効な場合は、開いている画面のメモリを使います。ブラウザの保存データを削除した場合や、別のブラウザ・別のURLを使った場合は再選択になります。
- ゲスト利用を前提とし、登録・履歴機能や食事条件フィルタは含めていません。アレルギーや食事制限がある場合は出典・原材料の確認が必要です。

## 主なファイル

| ファイル | 役割 |
|---|---|
| `app.py` | Flaskの画面・レシピ候補取得・起動確認 |
| `templates/index.html` | 入力と結果の画面 |
| `static/app.mjs` / `static/fortune.mjs` | 画面操作・日付検証・運勢計算・当日保存 |
| `requirements.txt` | Flaskと本番起動に使うGunicorn |
| `render.yaml` / `.python-version` | Renderのビルド・起動・Python環境の設定 |

検証は `python -m unittest discover -s tests` と `node --test tests/daily.test.mjs`（Node.js 20以上）で再実行できます。テストのレシピ応答には模擬データを使用しています。
