// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
    testDir: 'tests/e2e',
    timeout: 30_000,
    expect: { timeout: 5_000 },
    use: {
        baseURL: 'http://localhost:3000',
        headless: true
    },
    webServer: {
        command: 'node server.js',
        port: 3000,
        reuseExistingServer: !process.env.CI
    }
});
