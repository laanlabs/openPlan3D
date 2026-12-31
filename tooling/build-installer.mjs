import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = process.cwd();
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const VERSION = PKG.version || '0.9.0';
const DIST_DIR = path.join(ROOT, 'dist');
const SETUP_DIR = path.join(ROOT, 'installer', 'OpenPlan3DProSetup');
const PAYLOAD_DIR = path.join(SETUP_DIR, 'payload');
const PAYLOAD_ZIP = path.join(PAYLOAD_DIR, 'app.zip');
const PUBLISH_DIR = path.join(DIST_DIR, 'publish');
const FINAL_EXE = path.join(DIST_DIR, `OpenPlan3D-Pro-Setup-v${VERSION}.exe`);

const EXCLUDE_DIRS = new Set([
  'node_modules',
  '.git',
  '.svelte-kit',
  'dist',
  'build',
  'installer',
  'test-results',
  'playwright-report',
  'benchmark-results',
  '.claude',
  '.vscode',
]);

function copyFiltered(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isDirectory() && EXCLUDE_DIRS.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyFiltered(srcPath, destPath);
    } else if (entry.isFile()) {
      if (entry.name.startsWith('.env') && entry.name !== '.env.example') continue;
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'openplan3d-pro-stage-'));
try {
  console.log('1/4 Staging clean application files...');
  copyFiltered(ROOT, stageDir);

  console.log('2/4 Compressing payload/app.zip...');
  fs.mkdirSync(PAYLOAD_DIR, { recursive: true });
  if (fs.existsSync(PAYLOAD_ZIP)) fs.rmSync(PAYLOAD_ZIP, { force: true });
  execFileSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-Command',
      `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${stageDir.replaceAll("'", "''")}', '${PAYLOAD_ZIP.replaceAll("'", "''")}', [System.IO.Compression.CompressionLevel]::Optimal, $false)`,
    ],
    { stdio: 'inherit' },
  );

  console.log('3/4 Publishing WPF installer...');
  fs.mkdirSync(DIST_DIR, { recursive: true });
  if (fs.existsSync(PUBLISH_DIR)) fs.rmSync(PUBLISH_DIR, { recursive: true, force: true });
  execFileSync(
    'dotnet',
    [
      'publish',
      path.join(SETUP_DIR, 'OpenPlan3DProSetup.csproj'),
      '-c',
      'Release',
      '-r',
      'win-x64',
      '--self-contained',
      'true',
      '-p:PublishSingleFile=true',
      '-p:IncludeNativeLibrariesForSelfExtract=true',
      '-p:EnableCompressionInSingleFile=true',
      '-p:DebugType=None',
      '-p:DebugSymbols=false',
      '--source',
      'https://api.nuget.org/v3/index.json',
      '-o',
      PUBLISH_DIR,
    ],
    { stdio: 'inherit' },
  );

  console.log('4/4 Finalizing dist/ output...');
  const builtExe = path.join(PUBLISH_DIR, 'OpenPlan3D-Pro-Setup.exe');
  if (!fs.existsSync(builtExe)) {
    throw new Error(`Expected built executable at ${builtExe}`);
  }
  fs.copyFileSync(builtExe, FINAL_EXE);
  // Older framework-dependent builds left these beside the executable; the
  // self-contained single-file installer needs none of them.
  for (const stale of ['OpenPlan3D-Pro-Setup.dll', 'OpenPlan3D-Pro-Setup.deps.json', 'OpenPlan3D-Pro-Setup.runtimeconfig.json']) {
    fs.rmSync(path.join(DIST_DIR, stale), { force: true });
  }
  fs.rmSync(PUBLISH_DIR, { recursive: true, force: true });

  const bytes = fs.readFileSync(FINAL_EXE);
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  const sizeMb = (bytes.length / (1024 * 1024)).toFixed(2);
  fs.writeFileSync(
    path.join(DIST_DIR, 'SHA256SUMS.txt'),
    `${sha256}  ${path.basename(FINAL_EXE)}\n`,
    'utf8',
  );
  console.log(`Done! ${FINAL_EXE} (${sizeMb} MB)`);
  console.log(`SHA-256: ${sha256}`);
} finally {
  fs.rmSync(stageDir, { recursive: true, force: true });
}
