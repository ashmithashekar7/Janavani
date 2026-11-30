# Janavani (जनवाणी)

# Janavani (जनवाणी)

A voice-first web app that helps people in India find and complete government services, in **Hindi and English**. Speak or type a question, and Janavani explains the steps and reads the answer aloud. If it has no ready answer, it searches the internet and marks which sources are official government sites.

## Features

- 🎤 **Ask by voice or text**: driving licence, certificates, ID cards, schemes and more
- 📋 **Step-by-step guidance** for popular government services, with a searchable services list
- 🌐 **Live internet search**: sources are labelled *Official* or *Other*
- 📄 **Document scan**: take a photo or upload one; text is read on your device with OCR (Tesseract.js), and 12-digit ID numbers are masked
- 🔤 **Translate page**: translate text, photos and PDFs between Hindi and English
- 🔊 **Read aloud**: play, pause, resume and stop controls
- 🌏 **Bilingual interface**: switch between हिंदी and English at any time
- ♿ **Accessibility**: high-contrast mode and adjustable text size
- 🧭 **Guided tour** for first-time users

## Tech stack

- HTML, CSS and vanilla JavaScript (no frontend framework)
- Web Speech API for voice input and text-to-speech
- Tesseract.js for in-browser OCR; pdf.js for PDF reading
- Backend endpoints `/api/ask` and `/api/translate`
- Docker, GitHub, VS Code

## Project structure

| File | Purpose |
|---|---|
| `index.html` | Page layout and all views |
| `app.js` | Main app logic: voice input, service flow, answers |
| `i18n.js` | Hindi/English text and language switching |
| `i18n_extra.js` | Extra strings (mic, internet search, scan, translate). Load right after `i18n.js` |
| `intent.js` | Matches what the user says to a service |
| `speech.js` | Text-to-speech |
| `web.js` | Client for internet lookup (`/api/ask`) |
| `scan.js`, `ocr.js` | Document scanning and OCR |
| `translate.js` | Translate page |
| `router.js` | Page navigation and guided tour |

## Run locally with Docker

```bash
docker build -t janavani .
docker run -p 3000:3000 janavani
```

Then open **http://localhost:3000**.

> Voice input needs a secure page. `localhost` counts as secure, but if you deploy it, use HTTPS.

If you use Docker Compose:

```bash
docker compose up --build
```

## Youtube video link demo: https://youtu.be/pWl5zSO5ngE

## Browser support

Use **Chrome or Edge** for voice input. Other browsers may not support speech recognition. Hindi read-aloud needs a Hindi voice installed on the device.

## Privacy

- Photos and scanned text are processed in the browser and are not uploaded.
- Only the text you choose to translate, or a short document heading for internet search, is sent to the server.
- Names, addresses and ID numbers are never included in internet searches.

## Disclaimer

Janavani is a guide, not an official government site. Always confirm details on the official portal before you apply.

## License

Add your license here (for example, MIT).
