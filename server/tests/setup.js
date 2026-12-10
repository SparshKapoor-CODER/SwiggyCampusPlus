// Loaded before tests (node --import). Keeps tests away from the demo's runtime data and fixes the simulated OTP.
process.env.CAMPUS_NO_PERSIST = '1';
process.env.DEMO_OTP = '123456';
process.env.DEMO_MODE = 'true';
