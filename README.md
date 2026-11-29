# Janavani (जनवाणी)

Voice-first helper for Indian government services (Hindi / English).

## Run
```
pip install -r requirements.txt
python app.py          # http://localhost:3000
```
Voice input needs Chrome or Edge, an internet connection, and `https://` or `localhost`.

## How a question is answered
1. A predefined service in `data/services.json` (35 services) -> step-by-step help
2. A short command (next / back / repeat / documents)
3. Anything else -> automatic internet lookup (`/api/ask`, official `.gov.in` / `.nic.in` sites first)

This works for spoken text, typed text, the Services page search box and scanned (OCR) documents.
Scanned documents send only the document heading to the search, never names or numbers.

## Add a service
Add an entry to `data/services.json` (same fields as the others) and run the tests.

## Tests
```
python -m unittest test_backend
python -m unittest discover -s tests
```
