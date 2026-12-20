import { defineConfig } from 'tsdown'

export default defineConfig({
  // narrowings.ts is an entry of its own, imported by the host page's suites,
  // which run in jsdom: the package's index starts containers through
  // testcontainers, whose undici needs Node's ReadableStream, which jsdom's
  // environment does not hold, so a jsdom file importing the index fails to
  // load (0193). It imports a type alone, so nothing else comes with it.
  entry: ['src/index.ts', 'src/narrowings.ts'],
  format: ['esm'],
  dts: true,
  clean: true,
  // Nothing from node_modules is inlined (0046): tsdown inlines a package
  // this one imports at run time without declaring it, and the dist -- and
  // an app's bundle or a tarball made from it -- would carry that code as
  // this repository's own, under its licence. With this list empty, such a
  // build fails instead, naming the package.
  deps: { onlyBundle: [] },
})
