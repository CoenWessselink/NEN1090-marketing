// New Pages assets can briefly return 404 after release.json has propagated.
// Share one short retry budget across the release, never across each file.
// A response with content is returned unchanged for the caller's exact hash check.
export function publishedFileReader(fetchFile, {
  budgetMs = 60_000,
  intervalMs = 3_000,
  now = () => Date.now(),
  sleep = ms => new Promise(resolve => setTimeout(resolve, ms)),
} = {}) {
  let deadline;
  return async path => {
    deadline ??= now() + budgetMs;
    let response = await fetchFile(path, 20_000);
    while (response.status === 404) {
      const remaining = deadline - now();
      if (remaining <= 0) break;
      await response.body?.cancel();
      await sleep(Math.min(intervalMs, remaining));
      const attemptBudget = deadline - now();
      if (attemptBudget <= 0) break;
      response = await fetchFile(path, Math.min(20_000, Math.floor(attemptBudget)));
    }
    return response;
  };
}
