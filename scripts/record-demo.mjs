import { copyFile, mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import ffmpegPath from "ffmpeg-static";
import { chromium } from "playwright";


const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outputDir = path.join(root, "output");
const captureDir = path.join(root, ".codex-tmp", `demo-video-${Date.now()}`);
const webmOutput = path.join(outputDir, "aileron-copilot-demo-1920x1080.webm");
const mp4Output = path.join(outputDir, "aileron-copilot-demo-1920x1080.mp4");
const baseUrl = process.env.AILERON_DEMO_URL || "http://localhost:4173";
let server;


async function isAvailable(url) {
  try {
    const response = await fetch(url);
    return response.ok;
  } catch {
    return false;
  }
}


async function waitForServer(url) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (await isAvailable(url)) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`Demo server did not become available at ${url}`);
}


async function startServerIfNeeded() {
  if (await isAvailable(baseUrl)) return;
  server = spawn(
    "python",
    ["-m", "http.server", "4173", "--directory", "web"],
    { cwd: root, stdio: "ignore", windowsHide: true }
  );
  await waitForServer(baseUrl);
}


async function convertToMp4(input, output) {
  if (!ffmpegPath) throw new Error("ffmpeg-static did not provide a recording binary");
  await new Promise((resolve, reject) => {
    const processHandle = spawn(
      ffmpegPath,
      [
        "-y",
        "-i", input,
        "-c:v", "libx264",
        "-preset", "medium",
        "-crf", "18",
        "-pix_fmt", "yuv420p",
        "-movflags", "+faststart",
        output
      ],
      { stdio: "inherit", windowsHide: true }
    );
    processHandle.on("error", reject);
    processHandle.on("exit", code => code === 0 ? resolve() : reject(new Error(`ffmpeg exited with code ${code}`)));
  });
}


async function main() {
  await mkdir(outputDir, { recursive: true });
  await mkdir(captureDir, { recursive: true });
  await startServerIfNeeded();

  const browser = await chromium.launch({ headless: true });
  const warmContext = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1
  });
  const warmPage = await warmContext.newPage();
  await warmPage.goto(`${baseUrl}/?capture=1`, { waitUntil: "networkidle" });
  await warmPage.waitForFunction(() => window.demoPrefetchReady === true, null, { timeout: 150000 });
  const prefetchedResponses = await warmPage.evaluate(() => experienceState.demoResponses);
  await warmContext.close();

  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    recordVideo: {
      dir: captureDir,
      size: { width: 1920, height: 1080 }
    }
  });
  const page = await context.newPage();
  await page.goto(`${baseUrl}/?capture=1`, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("#demo-tour-button");
  await page.evaluate(responses => {
    experienceState.demoResponses=responses;
    experienceState.demoPrefetchPromise=Promise.resolve(responses);
    window.demoPrefetchReady=true;
  }, prefetchedResponses);
  await page.evaluate(() => startDemoTour());
  await page.waitForFunction(() => document.body.dataset.demoComplete === "true", null, { timeout: 150000 });
  await page.waitForTimeout(2200);
  const video = page.video();
  await context.close();
  const recordedPath = await video.path();
  await browser.close();

  await copyFile(recordedPath, webmOutput);
  await convertToMp4(webmOutput, mp4Output);
  process.stdout.write(`${mp4Output}\n`);
}


main()
  .catch(error => {
    process.stderr.write(`${error.stack || error.message}\n`);
    process.exitCode = 1;
  })
  .finally(() => {
    if (server && !server.killed) server.kill();
  });
