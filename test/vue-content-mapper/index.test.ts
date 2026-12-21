import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRsbuild } from '@rsbuild/core';
import { pluginTypeCheck } from '@rsbuild/plugin-type-check';
import { pluginVue } from '@rsbuild/plugin-vue';
import { getRandomPort, proxyConsole } from '@rstackjs/test-utils';
import { expect, test } from '@rstest/playwright';
import { rstest } from 'rstack/test';

const cwd = import.meta.dirname;

async function withInvalidProp(check: () => Promise<void>) {
  const app = join(cwd, 'src/App.vue');
  const original = await readFile(app, 'utf8');
  try {
    await writeFile(app, original.replace(':count="42"', 'count="wrong"'));
    await check();
  } finally {
    await writeFile(app, original);
  }
}

test.sequential(
  'should fail the build on a Vue template type error',
  async () => {
    const { logs, restore } = proxyConsole();
    try {
      const rsbuild = await createRsbuild({
        cwd,
        rsbuildConfig: { plugins: [pluginVue(), pluginTypeCheck()] },
      });

      await withInvalidProp(async () => {
        await expect(rsbuild.build()).rejects.toThrow('build failed');
      });
      const output = logs.join('\n');
      expect(output).toMatch(/App\.vue:\d+:\d+/);
      expect(output).toContain(
        "TS2322: Type 'string' is not assignable to type 'number'",
      );
    } finally {
      restore();
    }
  },
);

test.sequential(
  'should show and clear Vue template errors in the dev overlay',
  async ({ page }) => {
    using _nodeEnv = rstest.stubEnv('NODE_ENV', 'development');
    const rsbuild = await createRsbuild({
      cwd,
      rsbuildConfig: {
        plugins: [pluginVue(), pluginTypeCheck()],
        server: { port: await getRandomPort() },
      },
    });
    const { server, urls } = await rsbuild.startDevServer();
    const { restore } = proxyConsole();
    try {
      await page.goto(urls[0]);
      const counter = page.locator('#root span');
      await expect(counter).toHaveText('42');

      const overlay = page.locator('rsbuild-error-overlay');
      await withInvalidProp(async () => {
        const content = overlay.locator('.content');
        await expect(content).toContainText('TS2322');
        await expect(content).toContainText('App.vue');
      });
      await expect(counter).toHaveText('42');
      await expect(overlay).toHaveCount(0);
    } finally {
      restore();
      await server.close();
    }
  },
);
