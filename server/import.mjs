import { openStore } from './store.mjs';
import { createStartggClient, findEvents, readEvent } from './startgg.mjs';

async function main(inputs) {
  if (!inputs.length) throw new Error('Usage: npm run import -- <start.gg tournament or event URL> [...]');
  const token = process.env.STARTGG_TOKEN?.trim();
  if (!token) throw new Error('Set STARTGG_TOKEN in .env before importing tournaments.');

  const request = createStartggClient(token);
  const store = openStore();
  const seen = new Set();
  try {
    for (const input of inputs) {
      const events = await findEvents(request, input);
      if (!events.length) console.log(`No Ultimate events found for ${input}`);
      for (const event of events) {
        if (seen.has(String(event.id))) continue;
        seen.add(String(event.id));
        const result = await readEvent(request, event);
        if (!result) {
          console.log(`Skipped ${event.name} (requires a completed Ultimate singles event)`);
          continue;
        }
        store.saveEvent(result);
        console.log(`${result.tournament} · ${result.name}: ${result.sets.length} played sets`);
      }
    }
  } finally {
    store.close();
  }
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
