import { afterEach, expect, test, vi } from "vitest";
import { DailyError } from "@/lib/daily/api";
import { waitForDailyRoom } from "@/lib/daily/rooms";
afterEach(()=>vi.useRealTimers());

test("only live room contention is retried and a freed lease is reused",async()=>{
  vi.useFakeTimers();const work=vi.fn().mockRejectedValueOnce(new DailyError("busy")).mockResolvedValue("ready");
  const pending=waitForDailyRoom(work);await vi.advanceTimersByTimeAsync(250);
  await expect(pending).resolves.toBe("ready");expect(work).toHaveBeenCalledTimes(2);
});

test.each(["backoff","unavailable","provider_auth","provider_rate_limit","provider_invalid_response"] as const)("%s is never automatically retried",async code=>{
  const work=vi.fn().mockRejectedValue(new DailyError(code));
  await expect(waitForDailyRoom(work)).rejects.toHaveProperty("code",code);expect(work).toHaveBeenCalledOnce();
});

test("an abandoned live lease stops waiting after the bounded budget",async()=>{
  vi.useFakeTimers();const work=vi.fn().mockRejectedValue(new DailyError("busy"));
  const result=waitForDailyRoom(work).catch(error=>error);
  await vi.advanceTimersByTimeAsync(4000);
  expect(await result).toHaveProperty("code","busy");expect(work).toHaveBeenCalledTimes(7);
});
