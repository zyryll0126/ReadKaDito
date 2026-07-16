# AeroRead — Responsive E-Book Reader

AeroRead is a lightweight, high-performance, and beautifully minimalist e-book reader tailored for the browser. Built on pure HTML5, CSS3, and modern vanilla JavaScript, it relies exclusively on Mozilla's `PDF.js` library to parse and render local PDF files directly within your browser.

## Key Features

- **Local PDF Support:** Easily open and parse any localized document with an upload trigger or intuitive Drag & Drop capabilities.
- **Sleek Glassmorphism UI:** Elegant visual design matching premium modern platforms (like Kindle, Google Play Books, or Apple Books).
- **Collapsible Functional Sidebar:** Multi-panel interface featuring:
  - Table of Contents (TOC) direct jumping.
  - Interactive page thumbnails.
  - Document bookmark logging.
  - Page-by-page personalized annotations & notes.
  - Fast in-text search tracking.
- **Smart Adaptive Themes:** Switch instantly between high-contrast Light and Slate-Dark viewing profiles.
- **Autosave Reading Memory:** Instantly restores your reading progress, bookmark positions, annotations, and theme preferences between sessions.
- **Mobile Friendly:** Supports touch swipe gestures (left/right swipe to flip pages) and fully responsive viewport transformations.

## Shortcut Commands

Improve reading efficiency using standard keyboard shortcuts:

| Shortcut Key | Action Performed |
| :--- | :--- |
| `Left Arrow`  | Previous Page |
| `Right Arrow`  | Next Page |
| `Ctrl + Plus`  | Zoom In |
| `Ctrl + Minus` | Zoom Out |
| `Ctrl + 0` | Reset Zoom to 100% |
| `Ctrl + F` | Open Document Search |
| `F` | Toggle Fullscreen Mode |
| `D` | Toggle Light/Dark Mode |
| `B` | Bookmark Current Page |

## 📱 Touch Gestures (Mobile)

Navigate the document using simple touch gestures:

| Gesture | Action Performed |
| :------ | :--------------- |
| 👆 Tap | Show/Hide Reader Controls |
| 👉 Swipe Left | Next Page |
| 👈 Swipe Right | Previous Page |
| 👆 Swipe Up | Scroll Down (Continuous Mode) |
| 👇 Swipe Down | Scroll Up (Continuous Mode) |
| 🤏 Pinch Out | Zoom In |
| 🤏 Pinch In | Zoom Out |
| 👆 Double Tap | Reset Zoom to 100% |
| 📂 Tap **Choose PDF** | Open PDF from Phone Storage |

## How to Run locally

Since the project uses vanilla JavaScript and links libraries via public CDNs, you do not need complex compilations or package installations. 

1. Download or copy the files (`index.html`, `style.css`, `script.js`) into a single folder on your machine.
2. Open the `index.html` file in any modern browser (Chrome, Firefox, Safari, Edge).
3. Select an ebook PDF and start reading immediately!