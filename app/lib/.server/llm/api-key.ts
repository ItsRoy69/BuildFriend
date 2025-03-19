import { env } from 'node:process';

export function getAPIKey(cloudflareEnv: Env): string {
  /**
   * The `cloudflareEnv` is only used when deployed or when previewing locally.
   * In development the environment variables are available through `env`.
   */
  const apiKey = env.OPENAI_API_KEY || cloudflareEnv.OPENAI_API_KEY;
  
  if (!apiKey) {
    throw new Error('OPENAI_API_KEY is not defined');
  }
  
  return apiKey;
}