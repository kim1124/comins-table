// 요청을 붙잡았다가 늦게 완료하는 가짜 서버. 취소를 일부러 무시해 늦은 resolve/reject를 만든다.
type Held = { resolve: () => void; reject: () => void };
let held: Held[] = [];
let holding = false;

export const holdRequests = (value: boolean) => { holding = value; };

export function request<T>(make: () => T): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    if (holding) held.push({ resolve: () => resolve(make()), reject: () => reject(new Error("late failure")) });
    else setTimeout(() => resolve(make()), 0);
  });
}

/** 붙잡은 요청을 resolve와 reject로 번갈아 끝낸다. */
export function settleHeld() {
  const current = held;
  held = [];
  for (const [index, entry] of current.entries()) (index % 2 ? entry.reject : entry.resolve)();
  return current.length;
}
export const heldCount = () => held.length;

/** 소비자 쪽 대기는 취소 즉시 끝낸다. 남는 보유가 있다면 raw promise를 받은 SDK 쪽이다. */
export function untilAborted<T>(promise: Promise<T>, signal: AbortSignal): Promise<T | undefined> {
  // raw promise의 반응에는 비울 수 있는 상자만 연결한다.
  const box: { current?: { resolve: (value: T | undefined) => void; reject: (error: unknown) => void } } = {};
  const result = new Promise<T | undefined>((resolve, reject) => { box.current = { resolve, reject }; });
  relay(promise, box);
  const abort = () => { box.current?.resolve(undefined); box.current = undefined; };
  signal.addEventListener("abort", abort, { once: true });
  if (signal.aborted) abort();
  return result;
}

function relay<T>(promise: Promise<T>, box: { current?: { resolve: (value: T) => void; reject: (error: unknown) => void } }) {
  promise.then(value => { box.current?.resolve(value); box.current = undefined; }, error => { box.current?.reject(error); box.current = undefined; });
}
