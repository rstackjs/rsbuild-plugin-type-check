import fs from 'node:fs';
import type { RsbuildPlugin } from '@rsbuild/core';
import deepmerge from 'deepmerge';
import json5 from 'json5';
import { type ConfigChain, reduceConfigs } from 'reduce-configs';
import { TsCheckerRspackPlugin } from 'ts-checker-rspack-plugin';

type TsCheckerOptions = NonNullable<
  ConstructorParameters<typeof TsCheckerRspackPlugin>[0]
>;

export type PluginTypeCheckerOptions = {
  /**
   * Whether to enable TypeScript type checking.
   * @default true
   */
  enable?: boolean;
  /**
   * To modify the options of `ts-checker-rspack-plugin`.
   * @see https://github.com/rstackjs/ts-checker-rspack-plugin#readme
   */
  tsCheckerOptions?: ConfigChain<TsCheckerOptions>;
};

export const PLUGIN_TYPE_CHECK_NAME = 'rsbuild:type-check';

export const pluginTypeCheck = (
  options: PluginTypeCheckerOptions = {},
): RsbuildPlugin => {
  return {
    name: PLUGIN_TYPE_CHECK_NAME,

    setup(api) {
      const NODE_MODULES_REGEX: RegExp = /[\\/]node_modules[\\/]/;
      const checkedTsconfig = new Map<
        // tsconfig path
        string,
        // environment
        string
      >();

      api.modifyBundlerChain(
        async (chain, { isProd, environment, CHAIN_ID }) => {
          const { enable = true, tsCheckerOptions } = options;
          const { tsconfigPath } = environment;

          if (!tsconfigPath || enable === false) {
            return;
          }

          // If there are identical tsconfig.json files,
          // apply type checker only once to avoid duplicate checks.
          if (
            checkedTsconfig.has(tsconfigPath) &&
            checkedTsconfig.get(tsconfigPath) !== environment.name
          ) {
            return;
          }
          checkedTsconfig.set(tsconfigPath, environment.name);

          const { references } = json5.parse(
            fs.readFileSync(tsconfigPath, 'utf-8'),
          );
          const useReference =
            Array.isArray(references) && references.length > 0;

          const defaultOptions: TsCheckerOptions = {
            typescript: {
              // Avoid emitting TypeScript outputs. TypeScript 7+ may still
              // write .tsbuildinfo files in incremental builds.
              mode: 'readonly',
              // enable build when using project reference
              build: useReference,
              // Memory limit in MB for the JavaScript checker (TypeScript < 7.0).
              memoryLimit: 8192,
              // use tsconfig of user project
              configFile: tsconfigPath,
              // resolve the default TypeScript package from user project
              resolveRoot: api.context.rootPath,
            },
            issue: {
              // ignore types errors from node_modules
              exclude: [({ file = '' }) => NODE_MODULES_REGEX.test(file)],
            },
            logger: {
              log() {
                // do nothing
                // we only want to display error messages
              },
              error(message: string) {
                console.error(
                  message
                    .replace(/ERROR/g, 'Type Error')
                    .replace(/WARNING/g, 'Type Warning'),
                );
              },
            },
          };

          const mergedOptions = await reduceConfigs({
            initial: defaultOptions,
            config: tsCheckerOptions,
            mergeFn: deepmerge,
          });

          if (isProd) {
            api.logger.info('Type checker is enabled.');
          }

          chain
            .plugin(CHAIN_ID.PLUGIN.TS_CHECKER)
            .use(TsCheckerRspackPlugin, [mergedOptions]);
        },
      );
    },
  };
};
