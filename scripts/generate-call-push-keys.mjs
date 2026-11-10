// Writes only a git-ignored local file; never print keys or overwrite an existing pair.
import { generateVAPIDKeys } from 'web-push';
import { writeFileSync } from 'node:fs';
const file = '.env.call-push.local';
const keys = generateVAPIDKeys();
writeFileSync(file, `CALL_PUSH_ENABLED=true\nCALL_PUSH_PUBLIC_KEY=${keys.publicKey}\nCALL_PUSH_PRIVATE_KEY=${keys.privateKey}\nCALL_PUSH_SUBJECT=https://robots-helper-two.vercel.app\n`, { flag:'wx', mode:0o600 });
console.log(`Created ${file}. Keep it private; copy its four named settings into your production server environment. No keys were printed.`);
