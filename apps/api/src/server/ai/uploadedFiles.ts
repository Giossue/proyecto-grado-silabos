import type { Redis } from "ioredis"
import { redisPrefix, sharedRedis } from "../redis/connection"
import type { UploadedFiles } from "./documentReader"

export function uploadedFilesOn(redis: () => Redis = sharedRedis, prefix: () => string = redisPrefix): UploadedFiles {
  const safe = async <T>(work: Promise<T>): Promise<T | null> => work.catch(() => null)
  return {
    get: (key) => safe(redis().get(prefix() + key)),
    set: (key, value, seconds) => safe(redis().set(prefix() + key, value, "EX", seconds)),
    forget: (key) => safe(redis().del(prefix() + key)),
  }
}
