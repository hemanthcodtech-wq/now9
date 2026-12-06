import { S3Client } from '@aws-sdk/client-s3';
import { env } from './env.js';

let s3Client = null;

export function isS3Configured() {
  if (process.env.NODE_ENV === 'test' && process.env.TEST_S3_ENABLED !== 'true') {
    return false;
  }
  return Boolean(env.AWS_S3_BUCKET);
}

export function getS3Client() {
  if (!isS3Configured()) {
    return null;
  }

  if (!s3Client) {
    const clientConfig = {
      region: env.AWS_REGION
    };

    // On EC2 with an attached IAM role, explicit keys are optional and the SDK
    // resolves instance metadata credentials automatically.
    if (env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY) {
      clientConfig.credentials = {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY
      };
    }

    s3Client = new S3Client(clientConfig);
  }

  return s3Client;
}
