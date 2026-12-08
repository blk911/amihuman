import { chromium } from 'playwright';
import { mkdir } from 'fs/promises';

const BASE_URL = 'http://localhost:3001';
const ARTIFACTS_DIR = '/opt/cursor/artifacts';

async function main() {
  await mkdir(ARTIFACTS_DIR, { recursive: true });
  
  const browser = await chromium.launch({ headless: true });
  
  // Desktop screenshots
  const desktopContext = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const desktopPage = await desktopContext.newPage();

  // Landing page - hero with updated trust badge
  console.log('Taking landing page screenshot (desktop)...');
  await desktopPage.goto(BASE_URL, { waitUntil: 'networkidle' });
  await desktopPage.waitForTimeout(1000);
  await desktopPage.screenshot({ path: `${ARTIFACTS_DIR}/landing-hero-desktop.png`, fullPage: false });
  
  // Scroll to Why Now section
  console.log('Taking Why Now section screenshot...');
  await desktopPage.evaluate(() => {
    const section = document.querySelector('section:nth-of-type(2)');
    if (section) section.scrollIntoView({ behavior: 'instant' });
  });
  await desktopPage.waitForTimeout(500);
  await desktopPage.screenshot({ path: `${ARTIFACTS_DIR}/why-now-desktop.png`, fullPage: false });

  // Mobile screenshots
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
  });
  const mobilePage = await mobileContext.newPage();

  // Landing mobile
  console.log('Taking landing page screenshot (mobile)...');
  await mobilePage.goto(BASE_URL, { waitUntil: 'networkidle' });
  await mobilePage.waitForTimeout(1000);
  await mobilePage.screenshot({ path: `${ARTIFACTS_DIR}/landing-hero-mobile.png`, fullPage: false });

  // Login page
  console.log('Taking login page screenshot...');
  await desktopPage.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle' });
  await desktopPage.waitForTimeout(500);
  await desktopPage.screenshot({ path: `${ARTIFACTS_DIR}/login-page.png`, fullPage: false });

  // Register page
  console.log('Taking register page screenshot...');
  await desktopPage.goto(`${BASE_URL}/register`, { waitUntil: 'networkidle' });
  await desktopPage.waitForTimeout(500);
  await desktopPage.screenshot({ path: `${ARTIFACTS_DIR}/register-page.png`, fullPage: false });

  await browser.close();
  console.log('Screenshots complete!');
}

main().catch(console.error);
