# Niigata Medical Map

**[Open the map on GitHub Pages](https://kumi0708.github.io/niigata-medical-map/)** | [日本語 README](README.md)

An unofficial web app for finding care and comparing the distribution of facilities across all 30 municipalities in Niigata Prefecture. It includes 3,308 public listings and starts in Shibata City. The app interface is in Japanese and works on mobile and desktop browsers.

## Find facilities

<img src="docs/images/eva-finder-desktop.webp" alt="Desktop view showing Shibata on the map and its facility list" width="840">

- Choose Shibata, another municipality, or the whole prefecture.
- Browse hospitals, clinics, dental clinics, and pharmacies. Search by facility name, address, or medical department.
- Select a pin or result for address, published specialties and reception hours, and links for directions or official verification. Telephone and website links are shown where available.
- With your permission, sort results by straight-line distance. Your location is not stored.

## Compare municipalities

<img src="docs/images/eva-compare-mobile.webp" alt="Mobile comparison showing Shibata and prefecture-wide facility totals per 10,000 residents" width="310">

Switch between raw facility counts and **facilities per 10,000 residents**. Select a municipality in the chart to open its map. Facilities without coordinates are included in the list and counts, but have no map pin. These are not measures of quality, appointment availability, or travel time. A single facility can significantly change the figure for a sparsely populated municipality.

## Data and caveats

- Facility, pharmacy, department and reception-hour snapshots: [MHLW Medical Information Network](https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/kenkou_iryou/iryou/newpage_43373.html), June 1, 2026. The app extracts Niigata records and joins facility and department records for display. [Public Data License](https://www.digital.go.jp/resources/open_data/public_data_license_v1.0).
- Population: [2025 census final counts for Niigata](https://www.pref.niigata.lg.jp/site/tokei/2025kokucho-kakuhou.html), October 1, 2025. Niigata City's wards are not counted separately.
- Phone numbers are added only where facility name and address match the [regional bureau's insurance-designated provider lists](https://kouseikyoku.mhlw.go.jp/kantoshinetsu/chousa/shitei.html).
- Published hours do not account for closures, reservations, or real-time availability. Contact the facility or check the [official Niigata finder](https://www.iryou.teikyouseido.mhlw.go.jp/znk-web/juminkanja/S2310/initialize?pref=15) before visiting.
- Basemap: [GSI Japan Pale Map](https://maps.gsi.go.jp/development/ichiran.html). Map libraries: Leaflet and Leaflet.markercluster, licenses in `vendor/`.

## Run locally

```sh
git clone https://github.com/kumi0708/niigata-medical-map.git
cd niigata-medical-map
python3 -m http.server 8000
```

Open `http://localhost:8000/` in a modern browser. The compressed releases are in `data/*.json.gz`. To rebuild:

```sh
python3 scripts/build_catalog.py --cache /tmp/niigata-medical
gzip -n -9 -c data/catalog.json > data/catalog.json.gz
gzip -n -9 -c data/hours.json > data/hours.json.gz
node --test
```

Use `--with-phones` if you also have `pdftotext` and Python's `pdfplumber` installed.

## Design

The interface draws on [evangelion-console-design](https://github.com/TakuroFukamizu/anime-design-skills): the map is the main panel for search, while large numbers and bars lead the comparison view. Amber is used for controls and labels, and cyan for selection and comparison. No official logos or character assets are used.
