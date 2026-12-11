"""Extract public switchboard fields from the three regional bureau PDFs only."""
import argparse
import csv
import re
import sys
from pathlib import Path

import pdfplumber


def extract(path):
    with pdfplumber.open(path) as pdf:
        for page in pdf.pages:
            for table in page.extract_tables():
                for row in table:
                    if len(row) < 10 or not re.fullmatch(r'[\d,]+', row[1] or ''):
                        continue
                    if '現存' not in (row[9] or '') or '休止' in (row[9] or ''):
                        continue
                    phone = ((row[4] or '').splitlines() or [''])[0]
                    if re.fullmatch(r'0\d{1,4}-\d{1,4}-\d{3,4}',phone.strip()):
                        yield row[2], row[3], phone.strip()


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('pdf', type=Path)
    args=p.parse_args()
    csv.writer(sys.stdout).writerows(extract(args.pdf))


if __name__ == '__main__':
    main()
