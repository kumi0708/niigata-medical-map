# 新潟 医療マップ

**[地図を開く（GitHub Pages）](https://kumi0708.github.io/niigata-medical-map/)** ｜ [English README](README.en.md)

新発田市を起点に、新潟県30市町村の**受診先を探す**、**施設の分布を比べる**ための非公式Webアプリです。病院・診療所・歯科・薬局の3,308件を収録。スマホ・PCのブラウザで使えます。

## 受診先を探す

<img src="docs/images/eva-finder-desktop.webp" alt="新発田市を表示したPCの受診先検索画面。地図と施設一覧が並ぶ。" width="840">

1. 初期表示は **新発田市**。上部の「表示エリア」で他の市町村や県全体に切り替えられます。
2. **病院・診療所・歯科・薬局**を切り替え、施設名・住所・診療科で検索します。例：`小児科`。
3. 地図のピンや一覧を選ぶと、住所、診療科、掲載されている受付時間、確認先リンクが表示されます。電話番号や施設サイトは確認できたものだけ掲載しています。
4. 「現在地から並べる」は任意。許可した場合だけ、選んだ地域内で直線距離の近い順に並べます。位置は保存しません。

## 市町村を比較

<img src="docs/images/eva-compare-mobile.webp" alt="スマホの市町村比較画面。新発田市と県全体の人口1万人あたりの掲載件数を表示。" width="310">

- 施設の種類を選び、**実数**と**人口1万人あたり**（施設数 ÷ 人口 × 10,000）を切り替えます。
- 新発田市と県全体の値を表示。グラフから市町村を選ぶと、その地域の地図が開きます。
- 座標がない施設も、一覧と施設数には含めています。
- **施設数は診療の質、受け入れ状況、移動時間を表しません。** 人口が少ない自治体では、1施設の増減で比率が大きく動きます。

## データと注意事項

- 医療機関・薬局：[厚生労働省「医療情報ネットのオープンデータ」](https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/kenkou_iryou/iryou/newpage_43373.html)、2026年6月1日時点。施設票と診療科・診療時間票を結合し、新潟県のレコードと表示項目のみを抽出しています。[公共データ利用規約](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0)。
- 人口：[新潟県・令和7年国勢調査人口等基本集計結果](https://www.pref.niigata.lg.jp/site/tokei/2025kokucho-kakuhou.html)の確定値（2025年10月1日）。新潟市は区の内訳を二重計上していません。
- 電話番号は関東信越厚生局の[保険医療機関等の指定一覧](https://kouseikyoku.mhlw.go.jp/kantoshinetsu/chousa/shitei.html)と施設名・住所が一致した場合のみ掲載します。
- 診療・受付時間は公表時点の情報で、臨時休診・予約・空き状況は反映しません。受診前に施設または[公式の医療情報ネット（新潟県）](https://www.iryou.teikyouseido.mhlw.go.jp/znk-web/juminkanja/S2310/initialize?pref=15)で確認してください。
- 背景地図：[国土地理院の淡色地図](https://maps.gsi.go.jp/development/ichiran.html)。ナビはGoogle マップへのリンクです。Leaflet / Leaflet.markerclusterのライセンスは `vendor/` に同梱。

## ローカルで起動・データを作り直す

```sh
git clone https://github.com/kumi0708/niigata-medical-map.git
cd niigata-medical-map
python3 -m http.server 8000
```

`http://localhost:8000/` を開いてください。公開版のデータは `data/*.json.gz` に収録。近年のブラウザでそのまま使えます。ローカルでデータを再生成する場合：

```sh
python3 scripts/build_catalog.py --cache /tmp/niigata-medical
gzip -n -9 -c data/catalog.json > data/catalog.json.gz
gzip -n -9 -c data/hours.json > data/hours.json.gz
node --test
```

電話番号の照合も行う場合は、`pdftotext` と Python の `pdfplumber` を用意し、`build_catalog.py` に `--with-phones` を追加します。

## デザイン

[evangelion-console-design](https://github.com/TakuroFukamizu/anime-design-skills) を参照。受診先検索は地図を主図に、比較画面は数値と棒グラフを主役にしています。橙は操作とラベル、青は選択と比較。公式ロゴ・キャラクター素材を使用していません。
