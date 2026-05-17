// Test setup — runs before every test file
// For now, just sets up the test environment.
// When we connect a test DB, this will handle truncation.

beforeAll(() => {
  // Set test environment variables
  process.env.NODE_ENV = "test";
});
