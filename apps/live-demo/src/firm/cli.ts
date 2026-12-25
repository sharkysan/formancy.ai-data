/*
 * Writes the building services firm's SQL to standard output: `node
 * dist/firm/cli.mjs > firm-data.sql`, as the image's build runs it. A
 * composition root, as data/cli.ts is: it fails, writing nothing, on data
 * that breaks an invariant.
 */
import { firmSql } from './render.js'

process.stdout.write(firmSql())
