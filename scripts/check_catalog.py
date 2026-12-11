"""Check referential integrity, coverage and privacy-oriented schema of this snapshot."""
import gzip
import json
from pathlib import Path
import re
import sys
from collections import Counter
from build_catalog import DAYS, ROOT, TIME

FIELDS = set('id city name type lat lon address phone departments website'.split())


def load(root, file):
    plain = root / file
    if plain.exists():
        return json.loads(plain.read_text(encoding='utf-8'))
    with gzip.open(root / (file + '.gz'), 'rt', encoding='utf-8') as stream:
        return json.load(stream)


def main():
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'data'
    catalog, hours = (load(root, name) for name in ('catalog.json', 'hours.json'))
    cities = {r['name']: r['population'] for r in catalog['municipalities']}
    assert len(cities) == len(catalog['municipalities']) == 30
    assert sum(cities.values()) == 2067144 and cities['新発田市'] == 89570
    facilities = {r['id']: r for r in catalog['facilities']}
    assert len(facilities) == len(catalog['facilities']) == 3308
    assert set(cities) == {r['city'] for r in facilities.values()}
    assert Counter(r['type'] for r in facilities.values()) == dict(hospital=115, clinic=1112, dental=923, pharmacy=1158)
    for r in facilities.values():
        assert r.keys() == FIELDS and r['name'] and r['address']
        assert (r['lat'] is None) == (r['lon'] is None)
        if r['lat'] is not None:
            assert 36.65 <= r['lat'] <= 38.65 and 137.59 <= r['lon'] <= 139.94
        if r['phone']:
            assert re.fullmatch(r'0\d{1,4}-\d{1,4}-\d{3,4}', r['phone'])
    assert sum(r['lat'] is not None for r in facilities.values()) == 3095
    assert sum(bool(r['phone']) for r in facilities.values()) == (2486 if catalog['phoneDate'] else 0)
    assert len(hours) == 2863 and hours.keys() <= facilities.keys()
    for key, groups in hours.items():
        f = facilities[key]
        source_categories = f['departments'] if f['type'] != 'pharmacy' else ['薬局の営業時間']
        assert groups.keys() <= set(source_categories)
        for week in groups.values():
            assert week.keys() <= set(DAYS)
            for slots in week.values():
                assert slots == sorted(slots) and len(slots) == len({tuple(s) for s in slots})
                assert all(TIME.fullmatch(a) and TIME.fullmatch(b) and a < b for a, b in slots)
    print('Validated 30 municipalities, 3,308 facilities, and 2,863 schedule records.')


if __name__ == '__main__':
    main()
