import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';

const png = (path: string) => {
  const bytes = readFileSync(path);
  expect(bytes.subarray(0, 8), path).toEqual(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
};

const ico = (path: string) => {
  const bytes = readFileSync(path);
  expect(bytes.readUInt16LE(0), path).toBe(0);
  expect(bytes.readUInt16LE(2), path).toBe(1);
  return bytes.readUInt16LE(4);
};

describe('application icons', () => {
  it('ships the favicon, PWA and installer icons generated from the OpenPlan3D Pro icon', () => {
    expect(png('docs/assets/icon.png')).toEqual({ width: 2048, height: 2048 });
    expect(png('static/favicon-16x16.png')).toEqual({ width: 16, height: 16 });
    expect(png('static/favicon-32x32.png')).toEqual({ width: 32, height: 32 });
    expect(png('static/apple-touch-icon.png')).toEqual({ width: 180, height: 180 });
    expect(png('static/icon-192.png')).toEqual({ width: 192, height: 192 });
    expect(png('static/icon-512.png')).toEqual({ width: 512, height: 512 });
    expect(ico('static/favicon.ico')).toBeGreaterThan(1);
    expect(ico('installer/OpenPlan3DProSetup/app.ico')).toBeGreaterThan(1);
    expect(readFileSync('static/favicon.ico')).toEqual(readFileSync('installer/OpenPlan3DProSetup/app.ico'));
  });

  it('links the icons from the app and wires the Windows installer to them', () => {
    const manifest = JSON.parse(readFileSync('static/site.webmanifest', 'utf8'));
    expect(manifest.name).toBe('OpenPlan3D Pro');
    for (const icon of manifest.icons) {
      expect(existsSync(`static/${icon.src}`), icon.src).toBe(true);
      expect(png(`static/${icon.src}`).width).toBe(Number(icon.sizes.split('x')[0]));
    }

    const layout = readFileSync('src/routes/+layout.svelte', 'utf8');
    for (const icon of ['favicon.ico', 'favicon-32x32.png', 'favicon-16x16.png', 'apple-touch-icon.png']) {
      expect(layout, icon).toContain(`asset('${icon}')`);
    }
    expect(layout).toContain("asset('site.webmanifest')");

    const setup = readFileSync('installer/OpenPlan3DProSetup/OpenPlan3DProSetup.csproj', 'utf8');
    expect(setup).toContain('<ApplicationIcon>app.ico</ApplicationIcon>');
    expect(setup).toContain('<Resource Include="app.ico" />');
    const installer = readFileSync('installer/OpenPlan3DProSetup/MainWindow.xaml.cs', 'utf8');
    expect(installer).toContain('shortcut.IconLocation');
    expect(installer).toContain('DisplayIcon');
    expect(readFileSync('installer/OpenPlan3DProSetup/MainWindow.xaml', 'utf8')).toContain('Icon="app.ico"');
  });
});
