"""Build a Niigata-only catalog from MHLW snapshots and the official 2025 census."""
import argparse
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
import csv
import io
import json
from pathlib import Path
import re
import subprocess
import tempfile
import unicodedata
from urllib.parse import urlsplit
from urllib.request import Request, urlopen
import zipfile

ROOT = Path(__file__).resolve().parents[1]
MEDICAL_DATE = '2026-06-01'
POPULATION_DATE = '2025-10-01'
PHONE_DATE = '2026-12-01'
MEDICAL_PAGE = 'https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/kenkou_iryou/iryou/newpage_43373.html'
MEDICAL_TERMS = 'https://www.digital.go.jp/resources/open_data/public_data_license_v1.0'
POPULATION_PAGE = 'https://www.pref.niigata.lg.jp/site/tokei/2025kokucho-kakuhou.html'
POPULATION_FILE = 'https://www.pref.niigata.lg.jp/uploaded/attachment/512836.pdf'
PHONE_PAGE = 'https://kouseikyoku.mhlw.go.jp/kantoshinetsu/chousa/shitei.html'
NAVI_NIIGATA = 'https://www.iryou.teikyouseido.mhlw.go.jp/znk-web/juminkanja/S2310/initialize?pref=15'
FILES = {
    'hospital': ('01-1_hospital_facility_info', '01-2_hospital_speciality_hours'),
    'clinic': ('02-1_clinic_facility_info', '02-2_clinic_speciality_hours'),
    'dental': ('03-1_dental_facility_info', '03-2_dental_speciality_hours'),
    'pharmacy': ('05_pharmacy',),
}
BUREAU = {
    'medical': '151shitei_ika_niigata_r0812',
    'dental': '153shitei_shika_niigata_r0812',
    'pharmacy': '155shitei_yakkyoku_niigata_r0812',
}
MUNICIPAL_CODES = dict((item[:3], item[3:]) for item in (
    '100新潟市 101新潟市 102新潟市 103新潟市 104新潟市 105新潟市 106新潟市 107新潟市 108新潟市 '
    '202長岡市 204三条市 205柏崎市 206新発田市 208小千谷市 209加茂市 210十日町市 211見附市 212村上市 '
    '213燕市 216糸魚川市 217妙高市 218五泉市 222上越市 223阿賀野市 224佐渡市 225魚沼市 '
    '226南魚沼市 227胎内市 307聖籠町 342弥彦村 361田上町 385阿賀町 405出雲崎町 '
    '461湯沢町 482津南町 504刈羽村 581関川村 586粟島浦村'
).split())
DAYS = '月火水木金土日祝'
TIME = re.compile(r'(?:[01]\d|2[0-3]):[0-5]\d|24:00')


def get_file(directory, name, url):
    f = directory / name
    if not f.is_file() or f.stat().st_size == 0:
        print('Downloading', url, flush=True)
        request = Request(url, headers={'User-Agent': 'NiigataMedicalMap open-data catalog generator/1.0'})
        with urlopen(request, timeout=60) as body:
            blob = body.read()
        pending = f.with_suffix(f.suffix + '.tmp')
        pending.write_bytes(blob)
        pending.replace(f)
    return f


def rows(path):
    with zipfile.ZipFile(path) as z:
        name = next(n for n in z.namelist() if n.lower().endswith('.csv'))
        with io.TextIOWrapper(z.open(name), encoding='utf-8-sig', newline='') as f:
            yield from csv.DictReader(f)


def census_population(path):
    result = subprocess.run(
        ['pdftotext', '-f', '18', '-l', '18', '-layout', str(path), '-'],
        text=True, encoding='utf-8', capture_output=True, check=True,
    )
    found = {}
    for city in dict.fromkeys(MUNICIPAL_CODES.values()):
        m = re.search(rf'^\s*{re.escape(city)}\s+([\d,]+)\s+', result.stdout, re.M)
        if not m:
            raise ValueError(f'Census row missing: {city}')
        found[city] = int(m.group(1).replace(',', ''))
    if len(found) != 30 or sum(found.values()) != 2067144:
        raise ValueError(f'Population coverage mismatch: {len(found)} municipalities, {sum(found.values())} residents')
    return found


def cleaned(text):
    return re.sub(r'\s+', ' ', (text or '').replace('（改行）', ' ')).strip()


def coordinates(record):
    try:
        lat = float(record['所在地座標（緯度）'])
        lon = float(record['所在地座標（経度）'])
    except (ValueError, TypeError):
        return None, None
    # Includes the whole prefecture and its islands; reject out-of-region/bogus points
    # instead of depicting them as valid. This coarse bounds check is not geocoding.
    return (lat, lon) if 36.65 <= lat <= 38.65 and 137.59 <= lon <= 139.94 else (None, None)


def public_site(text):
    s = cleaned(text)
    try:
        p = urlsplit(s)
        host = p.hostname
        if p.scheme.lower() in ('https', 'http') and host and '.' in host and not p.username and not p.password and not re.search(r'\s', s):
            # Do not preserve suspicious control characters or explicitly local URLs.
            if not host.endswith(('.local', '.internal')) and not re.fullmatch(r'[\d.]+', host):
                return s
    except ValueError:
        pass
    return None


def normalized(value):
    s = unicodedata.normalize('NFKC', value or '')
    return re.sub(r'\s+', '', s).strip()


def address_key(value):
    s = re.sub(r'^〒?\d{3}[-ー−‐]\d{4}', '', normalized(value)).removeprefix('新潟県')
    s = re.sub(r'[ー−‐–―−－]', '-', s)
    s = re.sub(r'(?<=\d)(?:丁目|番地|番|の)(?=\d)', '-', s)
    return re.sub(r'(?<=\d)(?:丁目|番地|番|号)$', '', s)


def read_phones(directory):
    # Deliberately do not use fuzzy matches, IDs from another system, or contact
    # fields not belonging to the facility. Ambiguous exact matches are omitted.
    phones = {}
    for key, filename in BUREAU.items():
        index = defaultdict(set)
        phone_file = directory / f'{filename}.phones.csv'
        with phone_file.open(encoding='utf-8', newline='') as f:
            for name, address, phone in csv.reader(f):
                if name and address:
                    index[(normalized(name), address_key(address))].add(phone)
        phones[key] = index
    return phones


def contact_for(record, kind, phone_index):
    candidates = set()
    group = 'medical' if kind in ('hospital', 'clinic') else kind
    index = phone_index.get(group, {})
    names = {record.get('正式名称'), record.get('略称'), record.get('名称')}
    for name in names:
        if name:
            candidates.update(index.get((normalized(name), address_key(record['所在地'])), ()))
    return next(iter(candidates)) if len(candidates) == 1 else None


def interval(record, start, end):
    a, b = str(record.get(start, '') or '').strip(), str(record.get(end, '') or '').strip()
    return [a, b] if TIME.fullmatch(a) and TIME.fullmatch(b) and a < b else None


def put_interval(data, day, value):
    if value is not None:
        entries = data.setdefault(day, [])
        if value not in entries:
            entries.append(value)


def build(cache, with_phones=False):
    med_zip_names = [name for names in FILES.values() for name in names]
    tasks = [
        (name + '.zip', f'https://www.mhlw.go.jp/content/11121000/{name}_{MEDICAL_DATE.replace("-", "")}.csv.zip')
        for name in med_zip_names
    ] + [('census.pdf', POPULATION_FILE)]
    if with_phones:
        tasks += [(name + '.pdf', f'https://kouseikyoku.mhlw.go.jp/kantoshinetsu/{name}.pdf') for name in BUREAU.values()]
    with ThreadPoolExecutor(max_workers=5) as pool:
        list(pool.map(lambda t: get_file(cache, *t), tasks))
    populations = census_population(cache / 'census.pdf')
    if with_phones:
        for filename in BUREAU.values():
            csv_path = cache / f'{filename}.phones.csv'
            if not csv_path.exists() or csv_path.stat().st_size == 0:
                process = subprocess.run(
                    ['python3', str(ROOT/'scripts/extract_bureau_phones.py'), str(cache/f'{filename}.pdf')],
                    capture_output=True, check=True,
                )
                if not process.stdout:
                    raise RuntimeError(f'No phone records in {filename}')
                csv_path.write_bytes(process.stdout)
    phones = read_phones(cache) if with_phones else {}
    facilities = {}
    hours = {}
    counts = Counter()
    for kind, names in FILES.items():
        for row in rows(cache / f'{names[0]}.zip'):
            if row['都道府県コード'] != '15':
                continue
            city = MUNICIPAL_CODES.get(row['市区町村コード'])
            if city is None:
                raise ValueError(f'Unknown municipal code {row["市区町村コード"]}')
            id_ = row['ID']
            if not id_ or id_ in facilities:
                raise ValueError(f'Missing or duplicate ID: {id_}')
            lat, lon = coordinates(row)
            facilities[id_] = {
                'id': id_, 'city': city, 'name': cleaned(row.get('正式名称') or row.get('名称')),
                'type': kind, 'lat': lat, 'lon': lon, 'address': cleaned(row['所在地']),
                'phone': contact_for(row, kind, phones),
                'departments': [], 'website': public_site(row.get('案内用ホームページアドレス') or row.get('薬局のホームページアドレス')),
            }
            counts[kind] += 1
            if kind == 'pharmacy':
                schedule = {}
                for day in DAYS:
                    if row.get(f'営業日（{day}）') == '0':
                        continue
                    for n in range(1, 5):
                        put_interval(schedule, day, interval(row, f'{day}_開店時間帯{n}_開始時間', f'{day}_開店時間帯{n}_終了時間'))
                if schedule:
                    hours[id_] = {'薬局の営業時間': schedule}
        if len(names) == 2:
            for row in rows(cache / f'{names[1]}.zip'):
                id_ = row['ID']
                facility = facilities.get(id_)
                if not facility or facility['type'] != kind:
                    continue
                department = cleaned(row['診療科目名'])
                if not department or department in ('-', '－', 'その他（記載なし）'):
                    continue
                if department not in facility['departments']:
                    facility['departments'].append(department)
                schedule = {}
                for day in DAYS:
                    put_interval(schedule, day, interval(row, f'{day}_外来受付開始時間', f'{day}_外来受付終了時間'))
                if schedule:
                    target = hours.setdefault(id_, {}).setdefault(department, {})
                    for day, slots in schedule.items():
                        for slot in slots:
                            put_interval(target, day, slot)
    for groups in hours.values():
        for week in groups.values():
            for slots in week.values():
                slots.sort()
    if not facilities or any(not x['name'] for x in facilities.values()):
        raise ValueError('Empty catalog or facility name')
    catalog = {
        'facilities': sorted(facilities.values(), key=lambda f: (f['city'], f['type'], f['id'])),
        'municipalities': [{'name': city, 'population': population} for city, population in populations.items()],
        'medicalDate': MEDICAL_DATE, 'populationDate': POPULATION_DATE,
        'phoneDate': PHONE_DATE if with_phones else None,
        'sources': {
            'medical': MEDICAL_PAGE, 'medicalTerms': MEDICAL_TERMS,
            'population': POPULATION_PAGE, 'populationFile': POPULATION_FILE,
            'phones': PHONE_PAGE if with_phones else None,
            'navi': NAVI_NIIGATA,
        },
    }
    return catalog, hours, counts


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--cache', type=Path, default=Path(tempfile.gettempdir())/'niigata-medical-map-sources')
    p.add_argument('--out', type=Path, default=ROOT/'data')
    p.add_argument('--with-phones', action='store_true', help='Join public insurance contacts (requires pdfplumber).')
    a = p.parse_args()
    a.cache.mkdir(parents=True, exist_ok=True)
    a.out.mkdir(parents=True, exist_ok=True)
    catalog, hours, counts = build(a.cache, a.with_phones)
    for name, data in [('catalog.json', catalog), ('hours.json', hours)]:
        (a.out/name).write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':'))+'\n', encoding='utf-8')
    facilities = catalog['facilities']
    summary = dict(counts=counts, coordinates=sum(f['lat'] is not None for f in facilities),
                   phones=sum(bool(f['phone']) for f in facilities), hours=len(hours),
                   population=sum(m['population'] for m in catalog['municipalities']))
    print(json.dumps(summary, ensure_ascii=False, sort_keys=True))


if __name__ == '__main__':
    main()
