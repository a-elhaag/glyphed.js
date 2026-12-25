# model

Learns how real pens stray from a clean letter and writes `library/src/learned.ts`, which the text engine uses.

Handwriting stays in `data/`, which git ignores. Only use writing whose authors agreed. The library gets a few
numbers, never anyone's pen lines.

```bash
python -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python pages.py ~/photos/first-writer latin/first-writer   # photos, scans or PDFs, one folder per writer
.venv/bin/python pages.py ~/photos/second-writer arabic/second-writer
npm run build -w library && .venv/bin/python learn.py && npm run build -w library
```
