import { existsSync } from 'node:fs';
import { readdir, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { expect, test } from '@rstest/playwright';
import { createRsbuild } from '@rsbuild/core';
import { pluginTypeCheck } from '@rsbuild/plugin-type-check';
import { getRandomPort, proxyConsole } from '@rstackjs/test-utils';
import { rstest } from 'rstack/test';

const __dirname = dirname(fileURLToPath(import.meta.url));

test('should throw error when exist type errors', async () => {
  const { logs, restore } = proxyConsole();

  const rsbuild = await createRsbuild({
    cwd: __dirname,
    rsbuildConfig: {
      plugins: [pluginTypeCheck()],
    },
  });

  await expect(rsbuild.build()).rejects.toThrow('build failed');

  expect(
    logs.find((log) => log.includes('File:') && log.includes('/src/index.ts')),
  ).toBeTruthy();

  expect(
    logs.find((log) =>
      log.includes(
        `Argument of type 'string' is not assignable to parameter of type 'number'.`,
      ),
    ),
  ).toBeTruthy();

  restore();
});

test('should not emit assets when exist type errors', async () => {
  const { restore } = proxyConsole();
  const distPath = join(__dirname, 'dist');

  await rm(distPath, { recursive: true, force: true });

  try {
    const rsbuild = await createRsbuild({
      cwd: __dirname,
      rsbuildConfig: {
        plugins: [pluginTypeCheck()],
      },
    });

    await expect(rsbuild.build()).rejects.toThrow('build failed');

    const outputFiles = existsSync(distPath)
      ? await readdir(distPath, { recursive: true })
      : [];

    expect(outputFiles).not.toContain('index.html');
    expect(outputFiles.some((file) => file.endsWith('.js'))).toBe(false);
  } finally {
    restore();
  }
});

test('should throw error when exist type errors in dev mode', async ({
  page,
}) => {
  const { logs, restore } = proxyConsole();

  const rsbuild = await createRsbuild({
    cwd: __dirname,
    rsbuildConfig: {
      plugins: [
        pluginTypeCheck({
          tsCheckerOptions: {
            async: false,
          },
        }),
      ],
      server: {
        port: await getRandomPort(),
      },
    },
  });

  const { server, urls } = await rsbuild.startDevServer();

  await page.goto(urls[0]);

  expect(
    logs.find((log) => log.includes('File:') && log.includes('/src/index.ts')),
  ).toBeTruthy();

  expect(
    logs.find((log) =>
      log.includes(
        `Argument of type 'string' is not assignable to parameter of type 'number'.`,
      ),
    ),
  ).toBeTruthy();

  restore();
  await server.close();
});

test('should display error in overlay when exist type errors in dev mode', async ({
  page,
}) => {
  using _nodeEnv = rstest.stubEnv('NODE_ENV', 'development');
  const { restore } = proxyConsole();

  try {
    const rsbuild = await createRsbuild({
      cwd: __dirname,
      rsbuildConfig: {
        plugins: [pluginTypeCheck()],
        server: {
          port: await getRandomPort(),
        },
      },
    });

    const { server, urls } = await rsbuild.startDevServer();

    try {
      await new Promise((resolve) => setTimeout(resolve, 1000));

      await page.goto(urls[0]);

      const OVERLAY_ID = 'rsbuild-error-overlay';
      await page.waitForSelector(OVERLAY_ID, { state: 'attached' });
      const errorOverlay = page.locator(OVERLAY_ID);

      const overlayContent = await errorOverlay
        .locator('.content')
        .allInnerTexts();
      expect(
        overlayContent.find((txt) =>
          stripVTControlCharacters(txt).includes('TS2345: Argument of type'),
        ),
      ).toBeDefined();
    } finally {
      await server.close();
    }
  } finally {
    restore();
  }
});

test('should not throw error when the file is excluded', async () => {
  const rsbuild = await createRsbuild({
    cwd: __dirname,
    rsbuildConfig: {
      plugins: [
        pluginTypeCheck({
          tsCheckerOptions: {
            issue: {
              exclude: [{ file: '**/index.ts' }],
            },
          },
        }),
      ],
    },
  });

  await expect(rsbuild.build()).resolves.toBeTruthy();
});

test('should not throw error when the file is excluded by code', async () => {
  const rsbuild = await createRsbuild({
    cwd: __dirname,
    rsbuildConfig: {
      plugins: [
        pluginTypeCheck({
          tsCheckerOptions: {
            issue: {
              exclude: [{ code: 'TS2345' }],
            },
          },
        }),
      ],
    },
  });

  await expect(rsbuild.build()).resolves.toBeTruthy();
});

test('should not throw error when the type checker is not enabled', async () => {
  const rsbuild = await createRsbuild({
    cwd: __dirname,
    rsbuildConfig: {
      plugins: [
        pluginTypeCheck({
          enable: false,
        }),
      ],
    },
  });

  await expect(rsbuild.build()).resolves.toBeTruthy();
});

test('should exclude errors by code with async tsCheckerOptions', async () => {
  const rsbuild = await createRsbuild({
    cwd: __dirname,
    rsbuildConfig: {
      plugins: [
        pluginTypeCheck({
          async tsCheckerOptions(options) {
            return {
              ...options,
              issue: {
                exclude: [{ code: 'TS2345' }],
              },
            };
          },
        }),
      ],
    },
  });

  await expect(rsbuild.build()).resolves.toBeTruthy();
});
