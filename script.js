// Configure PDF.js Worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// Application State Managers

let pdfDoc = null;
let pageNum = 1;
let pageRendering = false;
let pageNumPending = null;
let scale = 1.0;
let defaultScale = 1.0;
let renderContext = null;
let currentTheme = 'light';
let readingMode = 'single'; // 'single' or 'continuous'
let documentTitle = '';
let docHash = ''; // Local file key storage lookup identifier

// Book Features State Lists
let bookmarks = [];
let notes = {};
let searchMatches = [];
let activeSearchIndex = -1;

//

// Elements DOM selections
const canvas = document.getElementById('pdf-render-canvas');
const ctx = canvas.getContext('2d');
const documentScroller = document.getElementById('document-scroller');
const sidebar = document.getElementById('sidebar');
const viewport = document.getElementById('viewport');
const dropzone = document.getElementById('dropzone');
const pdfUploader = document.getElementById("pdf-uploader");
const chooseFileBtn = document.getElementById('choose-file-btn');

// Navigation / Header Button DOM Elements
const toggleSidebarBtn = document.getElementById('toggle-sidebar-btn');
const prevPageBtn = document.getElementById('prev-page-btn');
const nextPageBtn = document.getElementById('next-page-btn');
const currentPageInput = document.getElementById('current-page-input');
const totalPagesLabel = document.getElementById('total-pages-label');
const zoomInBtn = document.getElementById('zoom-in-btn');
const zoomOutBtn = document.getElementById('zoom-out-btn');
const zoomResetBtn = document.getElementById('zoom-reset-btn');
const readingModeSelect = document.getElementById('reading-mode-select');
const bookmarkToggleBtn = document.getElementById('bookmark-toggle-btn');
const themeToggleBtn = document.getElementById('theme-toggle-btn');
const themeIconSun = document.getElementById('theme-icon-sun');
const themeIconMoon = document.getElementById('theme-icon-moon');
const fullscreenBtn = document.getElementById('fullscreen-btn');

// Bottom Area elements
const progressBar = document.getElementById('progress-bar');
const progressPercentageLabel = document.getElementById('progress-percentage-label');
const documentTitleLabel = document.getElementById('document-title-label');
const progressContainer = document.querySelector('.progress-container');

// Sidebar Tabs & Features DOM Elements
const tabBtns = document.querySelectorAll('.tab-btn');
const tabPanels = document.querySelectorAll('.tab-panel');
const tocList = document.getElementById('toc-list');
const bookmarksList = document.getElementById('bookmarks-list');
const notesList = document.getElementById('notes-list');
const pageNoteInput = document.getElementById('page-note-input');
const saveNoteBtn = document.getElementById('save-note-btn');
const searchInput = document.getElementById('search-input');
const searchBtn = document.getElementById('search-btn');
const searchNav = document.querySelector('.search-navigation');
const searchResultsCount = document.getElementById('search-results-count');
const searchResultsList = document.getElementById('search-results-list');
const prevSearchBtn = document.getElementById('prev-search-btn');
const nextSearchBtn = document.getElementById('next-search-btn');
const thumbnailsContainer = document.getElementById('thumbnails-container');

/* --------------------------------------------------------
   INITIALIZATION & PERSISTED SETTINGS LOAD
-------------------------------------------------------- */
function init() {
  loadSavedSettings();
  setupEventListeners();
  checkForAutoReload();
}

// Loads non-document settings such as UI Theme
function loadSavedSettings() {
  const savedTheme = localStorage.getItem('theme') || 'light';
  setTheme(savedTheme);

  const savedSidebar = localStorage.getItem('sidebarVisible');
  if (savedSidebar === 'true') {
    sidebar.classList.remove('collapsed');
  } else {
    sidebar.classList.add('collapsed');
  }

  readingMode = localStorage.getItem('readingMode') || 'single';
  readingModeSelect.value = readingMode;
  adjustScrollerLayout();
}

// Check if a previously uploaded file is stored in browser cache
function checkForAutoReload() {
  const lastActiveFileHash = localStorage.getItem('lastActiveFileHash');
  if (lastActiveFileHash) {
    const cachedFile = localStorage.getItem(`pdf_data_${lastActiveFileHash}`);
    const cachedMeta = localStorage.getItem(`pdf_meta_${lastActiveFileHash}`);
    if (cachedFile && cachedMeta) {
      const metadata = JSON.parse(cachedMeta);
      const arrayBuffer = base64ToArrayBuffer(cachedFile);
      loadPDFDocument(arrayBuffer, metadata.name, lastActiveFileHash);
    }
  }
}

/* --------------------------------------------------------
   PDF PARSING & RENDERING CONTROLLERS
-------------------------------------------------------- */
function loadPDFDocument(arrayBuffer, name, customHash) {
  documentTitle = name;
  documentTitleLabel.textContent = name;
  docHash = customHash || generateSimpleHash(name + arrayBuffer.byteLength);

  // Set visual visibility state
  dropzone.classList.add('hidden');

  pdfjsLib.getDocument({ data: arrayBuffer }).promise.then(pdf => {
    pdfDoc = pdf;
    totalPagesLabel.textContent = pdf.numPages;
    currentPageInput.max = pdf.numPages;

    // Load state specific to this file
    loadBookSpecificState();

    // Trigger UI panels dynamic render
    renderTOC();
    renderThumbnails();
    
    // Resume at last read position
    if (window.innerWidth <= 768) {
    fitToViewportWidth();
} else {
    renderPage(pageNum);
}
    
    // Cache the document file in storage
    cacheDocumentLocally(arrayBuffer, name, docHash);
  }).catch(err => {
    alert("Could not load selected PDF: " + err.message);
  });
}

function renderPage(num) {
  if (num < 1 || num > pdfDoc.numPages) return;
  pageRendering = true;
  pageNum = num;
  currentPageInput.value = num;

  pdfDoc.getPage(num).then(page => {
    const viewportMetrics = page.getViewport({ scale: scale });
    canvas.height = viewportMetrics.height;
    canvas.width = viewportMetrics.width;

    const renderContextArgs = {
      canvasContext: ctx,
      viewport: viewportMetrics
    };

    const renderTask = page.render(renderContextArgs);

    renderTask.promise.then(() => {
      pageRendering = false;
      if (pageNumPending !== null) {
        renderPage(pageNumPending);
        pageNumPending = null;
      }
      updateActivePageHighlighting();
      updateProgress();
      loadActivePageNote();
    });
  });
}

function queueRenderPage(num) {
  if (pageRendering) {
    pageNumPending = num;
  } else {
    renderPage(num);
  }
}

/* --------------------------------------------------------
   LAYOUT ADAPTATIONS & ZOOM CONTROLS
-------------------------------------------------------- */
function zoom(factor) {
  if (factor === 'reset') {
    scale = defaultScale;
  } else if (factor === 'fitWidth') {
    fitToViewportWidth();
    return;
  } else {
    scale = Math.min(Math.max(scale + factor, 0.5), 3.0);
  }
  zoomResetBtn.textContent = `${Math.round(scale * 100)}%`;
  queueRenderPage(pageNum);
}

function fitToViewportWidth() {
    if (!pdfDoc) return;

    pdfDoc.getPage(pageNum).then(page => {

        const viewport = page.getViewport({ scale: 1 });

        let padding = 48;

        // Smaller padding on phones
        if (window.innerWidth <= 768) {
            padding = 16;
        }

        const availableWidth = documentScroller.clientWidth - padding;

        scale = availableWidth / viewport.width;

        // Prevent zooming too far
        scale = Math.max(0.5, Math.min(scale, 3));

        defaultScale = scale;

        zoomResetBtn.textContent = `${Math.round(scale * 100)}%`;

        queueRenderPage(pageNum);
    });
}

function adjustScrollerLayout() {
  if (readingMode === 'continuous') {
    documentScroller.classList.add('continuous-view');
    documentScroller.classList.remove('single-page-view');
    // For simplicity, render viewport continuous scroll or single render setup
  } else {
    documentScroller.classList.add('single-page-view');
    documentScroller.classList.remove('continuous-view');
  }
}

/* --------------------------------------------------------
   BOOKMARKS, NOTES, SEARCH & PORTIONS STATE SAVES
-------------------------------------------------------- */
function loadBookSpecificState() {
  // Page Location State resume
  const savedPos = localStorage.getItem(`pos_${docHash}`);
  pageNum = savedPos ? parseInt(savedPos, 10) : 1;

  // Bookmarks loads
  const savedBookmarks = localStorage.getItem(`bookmarks_${docHash}`);
  bookmarks = savedBookmarks ? JSON.parse(savedBookmarks) : [];
  renderBookmarksList();

  // Notes loads
  const savedNotes = localStorage.getItem(`notes_${docHash}`);
  notes = savedNotes ? JSON.parse(savedNotes) : {};
  renderNotesList();
  
  updateActiveBookmarkUI();
}

function updateProgress() {
  if (!pdfDoc) return;
  const progressPercent = (pageNum / pdfDoc.numPages) * 100;
  progressBar.style.width = `${progressPercent}%`;
  progressPercentageLabel.textContent = `${Math.round(progressPercent)}% completed`;
  
  // Persist Page Position
  localStorage.setItem(`pos_${docHash}`, pageNum);
}

// Bookmarking System
function toggleBookmark() {
  if (!pdfDoc) return;
  const index = bookmarks.indexOf(pageNum);
  if (index === -1) {
    bookmarks.push(pageNum);
    bookmarks.sort((a, b) => a - b);
  } else {
    bookmarks.splice(index, 1);
  }
  localStorage.setItem(`bookmarks_${docHash}`, JSON.stringify(bookmarks));
  updateActiveBookmarkUI();
  renderBookmarksList();
}

function updateActiveBookmarkUI() {
  if (bookmarks.includes(pageNum)) {
    bookmarkToggleBtn.classList.add('active');
    bookmarkToggleBtn.style.color = 'var(--accent-color)';
  } else {
    bookmarkToggleBtn.classList.remove('active');
    bookmarkToggleBtn.style.color = 'inherit';
  }
}

function renderBookmarksList() {
  bookmarksList.innerHTML = '';
  if (bookmarks.length === 0) {
    bookmarksList.innerHTML = '<li class="empty-state">No bookmarked pages yet.</li>';
    return;
  }
  bookmarks.forEach(page => {
    const li = document.createElement('li');
    li.innerHTML = `<span>Page ${page}</span><button class="btn-text">Jump</button>`;
    li.querySelector('button').addEventListener('click', () => queueRenderPage(page));
    bookmarksList.appendChild(li);
  });
}

// Annotation/Notes Engine Implementation
function loadActivePageNote() {
  pageNoteInput.value = notes[pageNum] || '';
}

function savePageNote() {
  if (!pdfDoc) return;
  const noteText = pageNoteInput.value.trim();
  if (noteText) {
    notes[pageNum] = noteText;
  } else {
    delete notes[pageNum];
  }
  localStorage.setItem(`notes_${docHash}`, JSON.stringify(notes));
  renderNotesList();
}

function renderNotesList() {
  notesList.innerHTML = '';
  const entries = Object.entries(notes);
  if (entries.length === 0) {
    notesList.innerHTML = '<li class="empty-state">No notes recorded on this document.</li>';
    return;
  }
  entries.forEach(([page, text]) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div style="flex: 1; margin-right: 8px;">
        <strong style="color: var(--accent-color);">Page ${page}:</strong>
        <p style="font-size: 0.85rem; margin-top: 4px;">${text}</p>
      </div>
      <button class="note-delete-btn" aria-label="Delete note">🗑️</button>
    `;
    li.querySelector('strong').style.cursor = 'pointer';
    li.querySelector('strong').addEventListener('click', () => queueRenderPage(parseInt(page, 10)));
    li.querySelector('.note-delete-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      delete notes[page];
      localStorage.setItem(`notes_${docHash}`, JSON.stringify(notes));
      renderNotesList();
      if (parseInt(page, 10) === pageNum) {
        pageNoteInput.value = '';
      }
    });
    notesList.appendChild(li);
  });
}

// Table of Contents Render
function renderTOC() {
  tocList.innerHTML = '';
  pdfDoc.getOutline().then(outline => {
    if (!outline || outline.length === 0) {
      tocList.innerHTML = '<li class="empty-state">No table of contents discovered.</li>';
      return;
    }
    
    // Parse outline items
    outline.forEach(item => {
      const li = document.createElement('li');
      li.textContent = item.title;
      li.addEventListener('click', () => {
        // Find destination page
        if (item.dest) {
          pdfDoc.getPageIndex(item.dest[0]).then(idx => {
            queueRenderPage(idx + 1);
          });
        }
      });
      tocList.appendChild(li);
    });
  }).catch(() => {
    tocList.innerHTML = '<li class="empty-state">No table of contents discovered.</li>';
  });
}

// Thumbnails Generator Outlines
function renderThumbnails() {
  thumbnailsContainer.innerHTML = '';
  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const card = document.createElement('div');
    card.className = 'thumbnail-card';
    card.dataset.page = i;
    
    const label = document.createElement('div');
    label.className = 'page-num';
    label.textContent = i;
    
    const thCanvas = document.createElement('canvas');
    card.appendChild(thCanvas);
    card.appendChild(label);
    thumbnailsContainer.appendChild(card);

    card.addEventListener('click', () => {
      queueRenderPage(i);
    });

    // Lazy render thumb when needed or sequentially
    renderThumbItem(i, thCanvas);
  }
}

function renderThumbItem(pageIndex, targetCanvas) {
  pdfDoc.getPage(pageIndex).then(page => {
    const viewportMetrics = page.getViewport({ scale: 0.2 });
    const thCtx = targetCanvas.getContext('2d');
    targetCanvas.height = viewportMetrics.height;
    targetCanvas.width = viewportMetrics.width;

    page.render({
      canvasContext: thCtx,
      viewport: viewportMetrics
    });
  });
}

function updateActivePageHighlighting() {
  // Highlight currently viewing thumbnail cards
  document.querySelectorAll('.thumbnail-card').forEach(card => {
    if (parseInt(card.dataset.page, 10) === pageNum) {
      card.style.borderColor = 'var(--accent-color)';
      card.style.boxShadow = '0 0 8px rgba(0,102,204,0.3)';
    } else {
      card.style.borderColor = 'var(--glass-border)';
      card.style.boxShadow = 'none';
    }
  });
}

// Search Feature Process
async function executePDFSearch() {
  const query = searchInput.value.trim();
  if (!query) return;

  searchMatches = [];
  activeSearchIndex = -1;
  searchResultsList.innerHTML = '<li class="empty-state">Searching pages...</li>';

  for (let i = 1; i <= pdfDoc.numPages; i++) {
    const page = await pdfDoc.getPage(i);
    const textContent = await page.getTextContent();
    const text = textContent.items.map(item => item.str).join(" ");
    
    if (text.toLowerCase().includes(query.toLowerCase())) {
      searchMatches.push({
        pageNumber: i,
        snippet: text.substring(0, 80) + '...'
      });
    }
  }

  renderSearchResults(query);
}

function renderSearchResults(query) {
  searchResultsList.innerHTML = '';
  if (searchMatches.length === 0) {
    searchResultsList.innerHTML = '<li class="empty-state">No search matches found.</li>';
    searchNav.classList.add('hidden');
    return;
  }

  searchNav.classList.remove('hidden');
  searchResultsCount.textContent = `0/${searchMatches.length} matches`;

  searchMatches.forEach((match, idx) => {
    const li = document.createElement('li');
    li.innerHTML = `
      <div style="flex:1;">
        <span style="font-weight:600; color:var(--accent-color);">Page ${match.pageNumber}</span>
        <p style="font-size: 0.8rem; margin-top:4px;">${match.snippet}</p>
      </div>
    `;
    li.addEventListener('click', () => {
      activeSearchIndex = idx;
      searchResultsCount.textContent = `${idx + 1}/${searchMatches.length} matches`;
      queueRenderPage(match.pageNumber);
    });
    searchResultsList.appendChild(li);
  });
}

function navigateSearch(direction) {
  if (searchMatches.length === 0) return;
  if (direction === 'next') {
    activeSearchIndex = (activeSearchIndex + 1) % searchMatches.length;
  } else {
    activeSearchIndex = (activeSearchIndex - 1 + searchMatches.length) % searchMatches.length;
  }
  searchResultsCount.textContent = `${activeSearchIndex + 1}/${searchMatches.length} matches`;
  queueRenderPage(searchMatches[activeSearchIndex].pageNumber);
}

/* --------------------------------------------------------
   THEMES & GENERAL INTERACTION UTILITIES
-------------------------------------------------------- */
function setTheme(theme) {
  currentTheme = theme;
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('theme', theme);
  if (theme === 'dark') {
    themeIconSun.classList.remove('hidden');
    themeIconMoon.classList.add('hidden');
  } else {
    themeIconSun.classList.add('hidden');
    themeIconMoon.classList.remove('hidden');
  }
}

function toggleTheme() {
  setTheme(currentTheme === 'light' ? 'dark' : 'light');
}

function toggleSidebar() {
    sidebar.classList.toggle('collapsed');

    localStorage.setItem(
        'sidebarVisible',
        !sidebar.classList.contains('collapsed')
    );

    if (!sidebar.classList.contains('collapsed') &&
        window.innerWidth <= 768) {

        document.body.style.overflow = 'hidden';

    } else {

        document.body.style.overflow = '';

    }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(err => {
      alert(`Error trying to enable full-screen mode: ${err.message}`);
    });
  } else {
    document.exitFullscreen();
  }
}

/* --------------------------------------------------------
   COMPACT RAW ARRAYBUFFERS CACHING DRIVERS
-------------------------------------------------------- */
function cacheDocumentLocally(arrayBuffer, name, hash) {
  try {
    const base64String = arrayBufferToBase64(arrayBuffer);
    localStorage.setItem(`pdf_data_${hash}`, base64String);
    localStorage.setItem(`pdf_meta_${hash}`, JSON.stringify({ name: name }));
    localStorage.setItem('lastActiveFileHash', hash);
  } catch (e) {
    console.warn("Storage quotas too restricted to preserve file. Reading normally.");
  }
}

function arrayBufferToBase64(buffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

function base64ToArrayBuffer(base64) {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes.buffer;
}

function generateSimpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash |= 0; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(16);
}

/* --------------------------------------------------------
   USER ACTIONS & SWIPE/GESTURES INTERFACES
-------------------------------------------------------- */
function setupEventListeners() {

    // Drag Over zones
    viewport.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropzone.classList.add('dragover');
    });

    //Open File Picker
    chooseFileBtn.addEventListener("click", () => {
        pdfUploader.click();
    });

    //PDF Upload
    pdfUploader.addEventListener("change", (e) => {
        const file = e.target.files[0];
        if (!file) return;
        if (file.type !== "application/pdf") {
            alert("Please choose a PDF file.");
            return;
        }
        const reader = new FileReader();

        reader.onload = function(event) {
            loadPDFDocument(event.target.result, file.name);
        };

        reader.readAsArrayBuffer(file);
    });
}
  // Drag Over zones
  viewport.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  viewport.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  viewport.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    const files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type === "application/pdf") {
      const reader = new FileReader();
      reader.onload = function(evt) {
        loadPDFDocument(evt.target.result, files[0].name);
      };
      reader.readAsArrayBuffer(files[0]);
    }
    document.addEventListener('click', (e) => {

    if (
        window.innerWidth <= 768 &&
        !sidebar.classList.contains('collapsed') &&
        e.target.closest('.thumbnail-card')
    ) {
        toggleSidebar();
    }
    });
  });

  // Local selector uploads
  pdfUploader.addEventListener('change', (e) => {
    const files = e.target.files;
    if (files.length > 0) {
      const reader = new FileReader();
      reader.onload = function(evt) {
        loadPDFDocument(evt.target.result, files[0].name);
      };
      reader.readAsArrayBuffer(files[0]);
    }
  });

  // Controls triggers
  toggleSidebarBtn.addEventListener('click', toggleSidebar);
  prevPageBtn.addEventListener('click', () => queueRenderPage(pageNum - 1));
  nextPageBtn.addEventListener('click', () => queueRenderPage(pageNum + 1));
  zoomInBtn.addEventListener('click', () => zoom(0.1));
  zoomOutBtn.addEventListener('click', () => zoom(-0.1));
  zoomResetBtn.addEventListener('click', () => zoom('reset'));
  bookmarkToggleBtn.addEventListener('click', toggleBookmark);
  themeToggleBtn.addEventListener('click', toggleTheme);
  fullscreenBtn.addEventListener('click', toggleFullscreen);
  saveNoteBtn.addEventListener('click', savePageNote);
  searchBtn.addEventListener('click', executePDFSearch);
  prevSearchBtn.addEventListener('click', () => navigateSearch('prev'));
  nextSearchBtn.addEventListener('click', () => navigateSearch('next'));

  readingModeSelect.addEventListener('change', (e) => {
    readingMode = e.target.value;
    localStorage.setItem('readingMode', readingMode);
    adjustScrollerLayout();
  });

  currentPageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      const targetVal = parseInt(currentPageInput.value, 10);
      if (targetVal >= 1 && targetVal <= pdfDoc.numPages) {
        queueRenderPage(targetVal);
      } else {
        currentPageInput.value = pageNum;
      }
    }
  });

  // Navigation Progress Click
  progressContainer.addEventListener('click', (e) => {
    if (!pdfDoc) return;
    const rect = progressContainer.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const targetPercentage = clickX / rect.width;
    const targetPage = Math.max(1, Math.min(pdfDoc.numPages, Math.round(targetPercentage * pdfDoc.numPages)));
    queueRenderPage(targetPage);
  });

  // Sidebar dynamic tab switches
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      tabPanels.forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById(btn.dataset.target).classList.add('active');
    });
  });

  // Touch Screen Swiping Handling Gestures
  let touchStartX = 0;
  let touchEndX = 0;
  documentScroller.addEventListener('touchstart', (e) => {
    touchStartX = e.changedTouches[0].screenX;
  }, { passive: true });

  documentScroller.addEventListener('touchend', (e) => {
    touchEndX = e.changedTouches[0].screenX;
    handleSwipeGesture();
  }, { passive: true });

  function handleSwipeGesture() {
    if (touchStartX - touchEndX > 100) {
      queueRenderPage(pageNum + 1); // Swipe Left -> Next Page
    }
    if (touchEndX - touchStartX > 100) {
      queueRenderPage(pageNum - 1); // Swipe Right -> Prev Page
    }
  }

  // Window sizing events tracking
  window.addEventListener('resize', () => {

    if (!pdfDoc) return;

    // Always refit on phones/tablets
    if (window.innerWidth <= 768) {
        fitToViewportWidth();
    }
});

  // Global Hotkey Controllers
  document.addEventListener('keydown', (e) => {
    // Avoid hotkeys when typing inside fields
    if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;

    if (e.key === 'ArrowLeft') {
      queueRenderPage(pageNum - 1);
    } else if (e.key === 'ArrowRight') {
      queueRenderPage(pageNum + 1);
    } else if (e.ctrlKey && e.key === '=') {
      e.preventDefault();
      zoom(0.1);
    } else if (e.ctrlKey && e.key === '-') {
      e.preventDefault();
      zoom(-0.1);
    } else if (e.ctrlKey && e.key === '0') {
      e.preventDefault();
      zoom('reset');
    } else if (e.ctrlKey && e.key === 'f') {
      e.preventDefault();
      toggleSidebar();
      document.querySelector('[data-target="tab-search"]').click();
      searchInput.focus();
    } else if (e.key === 'f' || e.key === 'F') {
      toggleFullscreen();
    } else if (e.key === 'd' || e.key === 'D') {
      toggleTheme();
    } else if (e.key === 'b' || e.key === 'B') {
      toggleBookmark();
    }
  });

// Start application
window.addEventListener('DOMContentLoaded', init);
window.addEventListener("orientationchange", () => {
    setTimeout(() => {
        if (pdfDoc) {
            fitToViewportWidth();
        }
    }, 250);
});