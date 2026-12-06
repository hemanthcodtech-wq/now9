import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import * as models from '../src/models/index.js';

async function run() {
  await connectDatabase();
  for (const [name, Model] of Object.entries(models)) {
    if (typeof Model?.syncIndexes === 'function') {
      await Model.syncIndexes();
      console.log(`Synced indexes for ${name}`);
    }
  }
  await disconnectDatabase();
  console.log('All MongoDB indexes synchronized.');
}

run().catch((err) => {
  console.error('Index creation failed:', err);
  process.exit(1);
});
