// utils/generatePdf.js
const fs = require('fs');
const os = require('os');
const path = require('path');

const puppeteer = require('puppeteer-core');

/**
 * Try to find a system-installed Chrome/Chromium.
 * Order of preference:
 *   1. PUPPETEER_EXECUTABLE_PATH env var (if you set one)
 *   2. Common Windows install paths
 *   3. Common Linux install paths
 *   4. Common macOS install paths
 */
function findChromePath() {
  // 1. Env var override
  if (process.env.PUPPETEER_EXECUTABLE_PATH) {
    const p = process.env.PUPPETEER_EXECUTABLE_PATH;
    if (fs.existsSync(p)) return p;
  }

  const platform = os.platform();

  const candidates = {
    win32: [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    ],
    darwin: [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ],
    linux: [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser',
      '/snap/bin/chromium',
    ],
  };

  const list = candidates[platform] || [];

  for (const p of list) {
    if (p && fs.existsSync(p)) return p;
  }

  return null;
}

async function generatePdf(html, options = {}) {
  const executablePath = findChromePath();

  if (!executablePath) {
    throw new Error(
      'No Chrome/Chromium executable found. Install Google Chrome, or set PUPPETEER_EXECUTABLE_PATH.'
    );
  }

  const browser = await puppeteer.launch({
    headless: 'new',
    executablePath,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage', // helps on small VPS / Docker
      '--disable-gpu',
    ],
  });

  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'networkidle0' });

    const pdfData = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '10mm', right: '10mm', bottom: '10mm', left: '10mm' },
      ...options,
    });

    return Buffer.from(pdfData);
  } finally {
    await browser.close();
  }
}

module.exports = generatePdf;
