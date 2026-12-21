import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRsbuild } from '@rsbuild/core';
import { pluginTypeCheck } from '@rsbuild/plugin-type-check';
import { pluginVue } from '@rsbuild/plugin-vue';
import { getRandomPort, proxyConsole } from '@rstackjs/test-utils';
import { expect, test } from '@rstest/playwright';
import { rstest } from 'rstack/test';

test('should fail the build on a Vue template type error', async () => {
  const { logs, restore } = proxyConsole();
  try {
    const rsbuild = await createRsbuild({
      cwd: import.meta.dirname,
      rsbuildConfig: { plugins: [pluginVue(), pluginTypeCheck()] },
    });

    await expect(rsbuild.build()).rejects.toThrow('build failed');
    const output = logs.join('\n');
    expect(output).toMatch(/App\.vue:\d+:\d+/);
    expect(output).toContain(
      "TS2322: Type 'string' is not assignable to type 'number'",
    );
  } finally {
    restore();
  }
});

test('should show and clear Vue template errors in the dev overlay', async ({
  page,
}) => {
  using _nodeEnv = rstest.stubEnv('NODE_ENV', 'development');
  const cwd = await mkdtemp(join(import.meta.dirname, 'dev-'));
  const { restore } = proxyConsole();
  try {
    await cp(join(import.meta.dirname, 'src'), join(cwd, 'src'), {
      recursive: true,
    });
    await cp(
      join(import.meta.dirname, 'tsconfig.json'),
      join(cwd, 'tsconfig.json'),
    );
    const app = join(cwd, 'src/App.vue');
    const invalid = await readFile(app, 'utf8');
    const valid = invalid.replace('count="wrong"', ':count="42"');
    await writeFile(app, valid);

    const rsbuild = await createRsbuild({
      cwd,
      rsbuildConfig: {
        plugins: [pluginVue(), pluginTypeCheck()],
        server: { port: await getRandomPort() },
      },
    });
    const { server, urls } = await rsbuild.startDevServer();
    try {
      await page.goto(urls[0]);
      const counter = page.locator('#root span');
      await expect(counter).toHaveText('42');

      await writeFile(app, invalid);
      const overlay = page.locator('rsbuild-error-overlay');
      await expect(overlay.locator('.content')).toContainText('TS2322');
      await expect(overlay.locator('.content')).toContainText('App.vue');

      await writeFile(app, valid);
      await expect(counter).toHaveText('42');
      await expect(overlay).toHaveCount(0);
    } finally {
      await server.close();
    }
  } finally {
    restore();
    await rm(cwd, { recursive: true, force: true });
  }
});
