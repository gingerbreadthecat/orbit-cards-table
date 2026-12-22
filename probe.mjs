process.argv[2]??='all'
process.argv.push('--diagnostics')
await import('./checks.mjs')