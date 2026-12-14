import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@rstest/playwright';
import { createRsbuild } from '@rsbuild/core';
import { pluginTypeCheck } from '@rsbuild/plugin-type-check';
import { proxyConsole } from '@rstackjs/test-utils';

const __dirname = dirname(fileURLToPath(import.meta.url));

test('should report type errors with the TypeScript 7 native checker', async () => {
  const require = createRequire(import.meta.url);
  expect(require('typescript/package.json').version).toMatch(/^7\./);

  const { logs, restore } = proxyConsole();

  try {
    const rsbuild = await createRsbuild({
      cwd: __dirname,
      rsbuildConfig: {
        plugins: [pluginTypeCheck()],
      },
    });

    await expect(rsbuild.build()).rejects.toThrowError('build failed');

    expect(logs.some((log) => log.includes('TS2345'))).toBeTruthy();
    expect(
      logs.some((log) =>
        log.includes(
          `Argument of type 'string' is not assignable to parameter of type 'number'.`,
        ),
      ),
    ).toBeTruthy();
  } finally {
    restore();
  }
});

test('should respect issue.exclude with the TypeScript 7 native checker', async () => {
  const { logs, restore } = proxyConsole();

  try {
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
    expect(logs.some((log) => log.includes('TS2345'))).toBeFalsy();
  } finally {
    restore();
  }
});
