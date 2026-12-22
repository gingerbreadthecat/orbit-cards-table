process.argv[2]??='all'
process.argv.push('--vertical')
await import('./checks.mjs')