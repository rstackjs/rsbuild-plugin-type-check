# @rsbuild/plugin-type-check

An Rsbuild plugin to run TypeScript type checker in a separate process.

<p>
  <a href="https://npmjs.com/package/@rsbuild/plugin-type-check">
   <img src="https://img.shields.io/npm/v/@rsbuild/plugin-type-check?style=flat-square&colorA=564341&colorB=EDED91" alt="npm version" />
  </a>
  <img src="https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square&colorA=564341&colorB=EDED91" alt="license" />
  <a href="https://npmcharts.com/compare/@rsbuild/plugin-type-check?minimal=true"><img src="https://img.shields.io/npm/dm/@rsbuild/plugin-type-check.svg?style=flat-square&colorA=564341&colorB=EDED91" alt="downloads" /></a>
</p>

<img width="1472" alt="Screenshot 2025-02-14 at 23 08 37" src="https://github.com/user-attachments/assets/15d38419-34af-4a69-8841-8f9c608d8b68" />

## Introduction

This plugin internally integrates with [ts-checker-rspack-plugin](https://github.com/rstackjs/ts-checker-rspack-plugin).

The type checking logic of `ts-checker-rspack-plugin` is similar to the native `tsc` command of TypeScript. It automatically reads the configuration options from `tsconfig.json` and can also be modified via the configuration options provided by the Type Check plugin.

- In development mode, the plugin checks types asynchronously by default when watching for changes. Type errors appear in the terminal and the browser error overlay without blocking compilation.
- Production builds wait for type checking and fail on type errors.

If the checker itself fails, the plugin logs the error in asynchronous watch mode. In one-off builds and synchronous watch mode, the error causes the build to fail.

## Usage

This plugin requires Node.js `^20.19.0 || >=22.12.0`, Rsbuild `^2.0.0`, and TypeScript `>=5.8.0`.

If you need to use an older version of Node.js, Rsbuild, or TypeScript, install `@rsbuild/plugin-type-check@1` and see the [1.x README](https://github.com/rstackjs/rsbuild-plugin-type-check/blob/v1.x/README.md).

```bash
npm add @rsbuild/plugin-type-check -D
```

Add plugin to your `rsbuild.config.ts`:

```ts
// rsbuild.config.ts
import { pluginTypeCheck } from '@rsbuild/plugin-type-check';

export default {
  plugins: [pluginTypeCheck()],
};
```

### Configuring tsconfig.json

The Type Check plugin by default performs checks based on the `tsconfig.json` file in the root directory of the current project. Below is an example of a `tsconfig.json` file, which you can also adjust according to the needs of your project.

```json title="tsconfig.json"
{
  "compilerOptions": {
    "target": "ES2020",
    "lib": ["DOM", "ES2020"],
    "module": "ESNext",
    "strict": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "moduleResolution": "bundler"
  },
  "include": ["src"]
}
```

## Options

### enable

Whether to enable TypeScript type checking.

- **Type:** `boolean`
- **Default:** `true`
- **Example:**

Disable TypeScript type checking:

```js
pluginTypeCheck({
  enable: false,
});
```

Enable type checking only in production mode:

```js
pluginTypeCheck({
  enable: process.env.NODE_ENV === 'production',
});
```

Enable type checking only in development mode (it is not recommended to disable type checking in production mode, as it may reduce the stability of the production code):

```js
pluginTypeCheck({
  enable: process.env.NODE_ENV === 'development',
});
```

### tsCheckerOptions

Modify the options of `ts-checker-rspack-plugin`, please refer to [ts-checker-rspack-plugin - README](https://github.com/rstackjs/ts-checker-rspack-plugin#readme) to learn about available options.

- **Type:** `Object | Function | Array`
- **Default:**

```ts
const defaultOptions = {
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
    exclude: [({ file = '' }) => /[\\/]node_modules[\\/]/.test(file)],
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
```

#### TypeScript 7+ support

By default, the plugin resolves `typescript` from the Rsbuild project root. It automatically uses the native checker for TypeScript 7+ and the JavaScript checker for earlier versions.

To use the native checker, install TypeScript 7 or later.

```sh
# with npm
npm install -D typescript@latest

# with yarn
yarn add -D typescript@latest

# with pnpm
pnpm add -D typescript@latest
```

If you set `tsCheckerOptions.typescript.typescriptPath` manually for TypeScript 7+, use the absolute path to `typescript/package.json`.

With project references, the default `readonly` mode requires the entire project graph to be up to date. Run `tsc -b` from the project root first, or set `tsCheckerOptions.typescript.mode` to `'write-references'` to let the checker build the projects and write the outputs to disk.

See [TypeScript 7+ support in ts-checker-rspack-plugin](https://github.com/rstackjs/ts-checker-rspack-plugin#typescript-7-support) for supported options and limitations.

#### Object Type

When the value of `tsCheckerOptions` is an object, it will be deeply merged with the default configuration.

```ts
pluginTypeCheck({
  tsCheckerOptions: {
    issue: {
      exclude: [({ file = '' }) => /[\\/]some-folder[\\/]/.test(file)],
    },
  },
});
```

#### Function Type

`tsCheckerOptions` accepts synchronous and asynchronous functions. The function receives the default configuration and can modify it in place or return a new configuration. The plugin waits for the function to finish before registering the checker.

```ts
pluginTypeCheck({
  tsCheckerOptions(options) {
    options.async = false;
    return options;
  },
});
```

#### Array Type

You can pass an array of objects and functions. The plugin applies them in order, passing the current configuration to each function and awaiting its result before continuing.

#### exclude Example

The `exclude` option can filter based on the `code`, `message`, or `file` from TS errors.

For example, the type mismatch error can be excluded using `code: 'TS2345'`:

```ts
pluginTypeCheck({
  tsCheckerOptions: {
    issue: {
      // Ignore "Argument of type 'string' is not assignable to parameter of type 'number'.ts(2345)"
      exclude: [{ code: 'TS2345' }],
    },
  },
});
```

Or exclude files under `/some-folder/` using `file`:

```ts
pluginTypeCheck({
  tsCheckerOptions: {
    issue: {
      exclude: [({ file = '' }) => /[\\/]some-folder[\\/]/.test(file)],
    },
  },
});
```

#### Hide type errors in the browser overlay

When `tsCheckerOptions.async` is `true`, set `devServer` to `false` to hide type errors in the overlay. The plugin still reports them in the terminal.

```ts
pluginTypeCheck({
  tsCheckerOptions: {
    devServer: false,
  },
});
```

## Notes

- If you use `ts-loader` with `transpileOnly: false`, disable the Type Check plugin to avoid duplicate type checking.
- Some errors will be displayed as warnings in IDEs such as VS Code, but they will still be displayed as errors in the `ts-checker-rspack-plugin` check. For details, please refer to: [Why are some errors reported as warnings?](https://code.visualstudio.com/docs/typescript/typescript-compiling#_why-are-some-errors-reported-as-warnings).

## Performance Optimization

This plugin delegates type checking to TypeScript, so overall performance is mostly determined by `tsc` itself.

If you need faster type checks, start by optimizing your TypeScript setup using the [official TypeScript performance guide](https://github.com/microsoft/TypeScript/wiki/Performance).

For example, properly configuring the `include` and `exclude` scopes in `tsconfig.json` can significantly reduce unnecessary type checking and improve TypeScript performance:

```json title="tsconfig.json"
{
  "include": ["src"],
  "exclude": ["**/node_modules", "**/.*/"]
}
```

## Vue Components

With TypeScript 7.1+ and Vue 3.3+, you can check `.vue` files during development and production builds using [`@vue/content-mapper`](https://github.com/vuejs/language-tools/tree/feat/vue-content-mapper/packages/content-mapper). The mapper is currently in alpha.

If your Vue project uses `vue-tsc` for type checking, remove it before upgrading TypeScript to avoid peer dependency conflicts. Then install the mapper and the Type Check plugin.

```bash
npm add -D @rsbuild/plugin-type-check typescript@^7.1.0 @vue/content-mapper@alpha
```

Register both plugins in `rsbuild.config.ts`.

```ts
import { pluginTypeCheck } from '@rsbuild/plugin-type-check';
import { pluginVue } from '@rsbuild/plugin-vue';

export default {
  plugins: [pluginVue(), pluginTypeCheck()],
};
```

Add `contentMappers` at the top level of `tsconfig.json`. Adjust the mapper's `include` to match your source files so that dependencies can still use their published type declarations.

```json
{
  "contentMappers": [
    { "package": "@vue/content-mapper", "include": ["src/**/*"] }
  ],
  "include": ["src"]
}
```

The checker automatically enables `--runExternalCode` when `contentMappers` is configured. Only use mappers you trust. If your build script runs `vue-tsc && rsbuild build`, change it to `rsbuild build`.

If you use TypeScript 6 or prefer to check Vue files separately, run [`vue-tsc`](https://vuejs.org/guide/typescript/overview.html#overview) outside Rsbuild.

```bash
npm add vue-tsc -D
npx vue-tsc --noEmit
```

## License

[MIT](./LICENSE).
