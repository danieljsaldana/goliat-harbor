// This initializer can only target the Compose emulator.
import { setTimeout as delay } from 'node:timers/promises';
import { CreateBucketCommand, HeadBucketCommand, S3Client } from '@aws-sdk/client-s3';
import { storageOptions } from '../src/cloud.mjs';

const client = new S3Client({ ...storageOptions({ MAREA_COMPOSE: '1' }), maxAttempts: 1 });
const params = { Bucket: 'marea-local' };
try {
  for (let attempt = 0; ; attempt++) {
    try {
      await client.send(new HeadBucketCommand(params));
      break;
    } catch (error) {
      if (error.$metadata?.httpStatusCode === 404) {
        await client.send(new CreateBucketCommand(params));
        break;
      }
      if (attempt === 59) throw new Error('Local object store unavailable');
      await delay(1000);
    }
  }
} finally {
  client.destroy();
}
