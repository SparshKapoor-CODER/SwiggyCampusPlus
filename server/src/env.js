import { config } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Always load the .env in the project root, whatever folder the server was started from.
config({ path: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '.env') });